// consoles.json の wiki（記事名）が Wikipedia に実在するかを MediaWiki API で確認する。
// リダイレクトは正式な記事名に置き換え、存在しない記事・曖昧さ回避ページは削除する。
// 使い方: node tools/check-wiki.mjs          … 確認だけ（問題があれば終了コード1）
//         node tools/check-wiki.mjs --write  … 結果を consoles.json に書き戻す
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const path = join(root, 'data/consoles.json');
const consoles = JSON.parse(readFileSync(path, 'utf8'));
const write = process.argv.includes('--write');
// 個人情報を含まない汎用の User-Agent（Wikimedia の API ポリシーで UA の指定が求められている）
const UA = 'first-console-wiki-check/1.0 (static quiz site; contact via GitHub repository)';

async function query(lang, titles) {
  const params = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', redirects: '1',
    prop: 'pageprops', ppprop: 'disambiguation', titles: titles.join('|'),
  });
  const res = await fetch(`https://${lang}.wikipedia.org/w/api.php?${params}`, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${lang}.wikipedia.org: HTTP ${res.status}`);
  return (await res.json()).query;
}

async function resolve(lang, titles) {
  const result = new Map(); // 元の記事名 → { title, status }
  for (let i = 0; i < titles.length; i += 50) {
    const batch = titles.slice(i, i + 50);
    const q = await query(lang, batch);
    const norm = new Map((q.normalized || []).map((x) => [x.from, x.to]));
    const redir = new Map((q.redirects || []).map((x) => [x.from, x.to]));
    const pages = new Map((q.pages || []).map((p) => [p.title, p]));
    for (const t of batch) {
      let cur = norm.get(t) ?? t;
      cur = redir.get(cur) ?? cur;
      const page = pages.get(cur);
      if (!page || page.missing || page.invalid) result.set(t, { title: null, status: 'missing' });
      else if (page.pageprops && 'disambiguation' in page.pageprops) result.set(t, { title: null, status: 'disambiguation' });
      else result.set(t, { title: cur, status: cur === t ? 'ok' : 'renamed' });
    }
    await new Promise((r) => setTimeout(r, 1000)); // API への負荷を抑える
  }
  return result;
}

let problems = 0;
for (const lang of ['ja', 'en']) {
  const titles = [...new Set(consoles.map((c) => c.wiki?.[lang]).filter(Boolean))];
  const res = await resolve(lang, titles);
  for (const c of consoles) {
    const t = c.wiki?.[lang];
    if (!t) continue;
    const r = res.get(t);
    if (r.status === 'ok') continue;
    if (r.status === 'renamed') {
      console.log(`${lang} ${c.id}: 「${t}」→「${r.title}」（リダイレクト先に置き換え）`);
      c.wiki[lang] = r.title;
    } else {
      console.log(`${lang} ${c.id}: 「${t}」は ${r.status === 'missing' ? '存在しない' : '曖昧さ回避ページ'}（削除）`);
      delete c.wiki[lang];
      problems++;
    }
  }
}
const withJa = consoles.filter((c) => c.wiki?.ja).length;
const withEn = consoles.filter((c) => c.wiki?.en).length;
const none = consoles.filter((c) => !c.wiki?.ja && !c.wiki?.en).map((c) => c.id);
console.log(`日本語の記事あり ${withJa} / 英語の記事あり ${withEn} / どちらもなし ${none.length}${none.length ? `（${none.join(', ')}）` : ''}`);

if (write) {
  const lines = consoles.map((c) => JSON.stringify(c));  // 1機種1行
  writeFileSync(path, `[\n${lines.join(',\n')}\n]\n`);
  console.log('consoles.json を更新しました');
} else if (problems) {
  process.exit(1);
}
