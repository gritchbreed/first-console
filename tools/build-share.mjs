// 生成物をまとめて作る。
// - r/<id>.html：日本語のシェア用ページ
// - en/r/<id>.html：英語のシェア用ページ
// - en/index.html：英語版トップ（index.html の data-i18n を js/i18n.js の PAGE_EN に置き換える）
// - assets/favicon.svg
// 使い方: node tools/build-share.mjs
// validate.mjs からは buildAll({ dryRun: true }) で「生成されるはずの内容」を受け取り、ファイルと比べる。
import { readFileSync, writeFileSync, readdirSync, unlinkSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { releaseYear } from '../js/engine.js';
import { mascotSvgString } from '../js/mascot.js';
import { wikiLink } from '../js/share.js';
import { STRINGS, HEAD_EN, PAGE_EN } from '../js/i18n.js';

export const SITE = 'https://gritchbreed.github.io/first-console/';
const TITLE = { ja: 'はじめてのゲーム機、当てます', en: HEAD_EN.title };
// 各テーマの本体色（css/style.css の --body と同じ）
const THEME_COLOR = { ja: '#cfceca', en: '#c8c8d2' };

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export const escapeHtml = (s) => String(s)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');
const esc = escapeHtml;

// from がちょうど1回出てくることを確かめてから置き換える（index.html の変更で置換漏れが起きないように）
function replaceOnce(html, from, to) {
  const n = html.split(from).length - 1;
  if (n !== 1) throw new Error(`置換対象が ${n} 回見つかりました: ${from}`);
  return html.replace(from, () => to);
}

const SHARE_TEXT = {
  ja: {
    title: (name) => `はじめてのゲーム機は${name}でした`,
    desc: (meta) => `${meta}。質問に答えるだけで、あなたのはじめてのゲーム機もハジメが当てます。`,
    label: 'はじめてのゲーム機は',
    cta: 'あなたのはじめてのゲーム機も当ててもらう',
    footer: '機種データには誤りが含まれる場合があります。記載の製品名は各社の商標です。本サイトは各社とは関係のないファンメイドのネタサイトです。',
    logo: ['はじめてのゲーム機、', '当てます'],
  },
  en: {
    title: (name) => `I guessed it: my first console was the ${name}`,
    desc: (meta) => `${meta}. Answer a few questions and Hajime will guess your first game console too.`,
    label: 'My first game console was',
    cta: 'Let Hajime guess your first console',
    footer: PAGE_EN.footer,
    logo: [PAGE_EN['logo-main'], PAGE_EN['logo-accent']],
  },
};

function sharePage(c, lang) {
  const en = lang === 'en';
  const t = SHARE_TEXT[lang];
  const name = en ? c.name_en : c.name;
  const meta = STRINGS[lang].meta(en ? c.maker_en : c.maker, releaseYear(c, en ? 'na' : 'jp'));
  const title = t.title(name);
  const desc = t.desc(meta);
  const base = en ? `${SITE}en/` : SITE;
  const up = en ? '../../' : '../';
  const link = wikiLink(c.wiki, lang);
  const wiki = link
    ? `\n      <p class="card-wiki"><a href="${esc(link.url)}" target="_blank" rel="noopener noreferrer"${link.lang !== lang ? ` hreflang="${link.lang}"` : ''}>${esc(STRINGS[lang].wiki[link.lang])}</a></p>`
    : '';
  return `<!DOCTYPE html>
<html lang="${lang}"${en ? ' data-theme="snes"' : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}${en ? ' | ' : '｜'}${esc(TITLE[lang])}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="article">
<meta property="og:locale" content="${en ? 'en_US' : 'ja_JP'}">
<meta property="og:site_name" content="${esc(TITLE[lang])}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${SITE}assets/${en ? 'og-en.png' : 'og.png'}">
<meta property="og:url" content="${esc(`${base}r/${c.id}.html`)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="${THEME_COLOR[lang]}">
<link rel="icon" href="${up}assets/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${up}css/style.css">
<script type="module" src="${up}r/r.js"></script>
</head>
<body>
<main class="app">
  <header class="app-header">
    <p class="logo">${esc(t.logo[0])}<span class="accent">${esc(t.logo[1])}</span></p>
  </header>
  <section class="screen">
    <div class="panel card">
      <p class="card-label">${esc(t.label)}</p>
      <h1 class="card-name">${esc(name)}</h1>
      <p class="card-meta">${esc(meta)}</p>
      <p class="card-comment">${esc(en ? c.comment_en : c.comment)}</p>
      <p class="card-score" id="result" hidden></p>${wiki}
    </div>
    <a class="btn btn-primary" href="../">${esc(t.cta)}</a>
  </section>
  <footer class="app-footer">
    <p>${esc(t.footer)}</p>
  </footer>
</main>
</body>
</html>
`;
}

// index.html（日本語版）から en/index.html を作る
export function englishIndex(src) {
  let html = src;
  html = replaceOnce(html, '<html lang="ja">', '<html lang="en" data-theme="snes">');
  html = replaceOnce(html, '<title>はじめてのゲーム機、当てます</title>', `<title>${esc(HEAD_EN.title)}</title>`);
  html = html.replace(/<meta (name|property)="(description|og:title|og:description)" content="[^"]*">/g,
    (_, attr, key) => `<meta ${attr}="${key}" content="${esc(key === 'og:title' ? HEAD_EN.title : HEAD_EN.description)}">`);
  html = replaceOnce(html, '<meta property="og:locale" content="ja_JP">', '<meta property="og:locale" content="en_US">');
  html = replaceOnce(html, `content="${SITE}assets/og.png"`, `content="${SITE}assets/og-en.png"`);
  html = replaceOnce(html, `<meta property="og:url" content="${SITE}">`, `<meta property="og:url" content="${SITE}en/">`);
  html = replaceOnce(html, `<meta name="theme-color" content="${THEME_COLOR.ja}">`, `<meta name="theme-color" content="${THEME_COLOR.en}">`);
  html = replaceOnce(html, 'href="assets/favicon.svg"', 'href="../assets/favicon.svg"');
  html = replaceOnce(html, 'href="css/style.css"', 'href="../css/style.css"');
  html = replaceOnce(html, 'src="js/main.js"', 'src="../js/main.js"');
  html = replaceOnce(html, 'href="en/" hreflang="en" lang="en"', 'href="../" hreflang="ja" lang="ja"');

  const seen = new Set();
  // 子要素を持たない（<span id="console-count"> を除く）要素の中身を置き換える
  html = html.replace(/(<(\w+)\b[^>]*\sdata-i18n="([\w-]+)"[^>]*>)([\s\S]*?)(<\/\2>)/g, (_, open, tag, key, inner, close) => {
    if (!(key in PAGE_EN)) throw new Error(`PAGE_EN に ${key} がない`);
    seen.add(key);
    const text = esc(PAGE_EN[key]).replace('{count}', '<span id="console-count">--</span>');
    return `${open}${text}${close}`;
  });
  html = html.replace(/placeholder="[^"]*"(\s+data-i18n-placeholder="([\w-]+)")/g, (_, attr, key) => {
    if (!(key in PAGE_EN)) throw new Error(`PAGE_EN に ${key} がない`);
    seen.add(key);
    return `placeholder="${esc(PAGE_EN[key])}"${attr}`;
  });
  const unused = Object.keys(PAGE_EN).filter((k) => !seen.has(k));
  if (unused.length) throw new Error(`index.html で使われていない PAGE_EN のキー: ${unused.join(', ')}`);
  // コメント・インラインスクリプト・切り替えリンク以外に日本語が残っていないか
  const rest = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script>[\s\S]*?<\/script>/g, '')
    .replace(`>${PAGE_EN['lang-switch']}<`, '><');
  const left = rest.match(/[^<>\n]*[\u3040-\u30ff\u4e00-\u9fff][^<>\n]*/);
  if (left) throw new Error(`en/index.html に日本語が残っています（data-i18n の付け忘れ）: ${left[0].trim()}`);
  return html;
}

// 生成するファイルの一覧（相対パス → 内容）
export function buildAll({ dryRun = false } = {}) {
  const consoles = JSON.parse(readFileSync(join(root, 'data/consoles.json'), 'utf8'));
  const files = new Map();
  for (const c of consoles) {
    files.set(`r/${c.id}.html`, sharePage(c, 'ja'));
    files.set(`en/r/${c.id}.html`, sharePage(c, 'en'));
  }
  files.set('en/index.html', englishIndex(readFileSync(join(root, 'index.html'), 'utf8')));
  files.set('assets/favicon.svg', `${mascotSvgString('normal')}\n`);
  if (dryRun) return files;

  const ids = new Set(consoles.map((c) => c.id));
  for (const dir of ['r', 'en/r']) {
    const abs = join(root, dir);
    mkdirSync(abs, { recursive: true });
    // 機種が消えたときに古いページが残らないようにする
    for (const f of readdirSync(abs)) {
      if (f.endsWith('.html') && !ids.has(f.replace(/\.html$/, ''))) unlinkSync(join(abs, f));
    }
  }
  for (const [rel, content] of files) writeFileSync(join(root, rel), content);
  return files;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const files = buildAll();
  const count = [...files.keys()].filter((k) => k.startsWith('r/')).length;
  console.log(`r/*.html と en/r/*.html を ${count} 件ずつ、en/index.html と assets/favicon.svg を生成しました`);
  if (!existsSync(join(root, 'assets/og-en.png'))) console.log('注意: assets/og-en.png がありません（node tools/og.mjs で生成）');
}
