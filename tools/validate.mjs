// データ整合性チェック。エラーがあれば終了コード1で終わる。
// 使い方: node tools/validate.mjs
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseTags, evalCondition, REGIONS } from '../js/engine.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const consoles = JSON.parse(readFileSync(join(root, 'data/consoles.json'), 'utf8'));
const questions = JSON.parse(readFileSync(join(root, 'data/questions.json'), 'utf8'));

const errors = [];
const warnings = [];
const TYPES = ['home', 'handheld', 'hybrid', 'computer', 'vr'];
const MEDIA = ['cartridge', 'card', 'disc', 'builtin', 'download', 'tape', 'floppy'];
const ORIGINS = ['jp', 'us', 'uk', 'eu', 'other'];

const ids = new Set();
const consoleTags = new Set();
for (const c of consoles) {
  const where = `機種 ${c.id ?? '(idなし)'}`;
  if (!c.id || !/^[a-z0-9]+$/.test(c.id)) errors.push(`${where}: id は英小文字と数字のみ`);
  if (ids.has(c.id)) errors.push(`${where}: id が重複`);
  ids.add(c.id);
  for (const k of ['name', 'maker', 'comment']) if (!c[k]) errors.push(`${where}: ${k} がない`);
  if (!ORIGINS.includes(c.origin)) errors.push(`${where}: origin が不正 (${c.origin})`);
  if (!TYPES.includes(c.type)) errors.push(`${where}: type が不正 (${c.type})`);
  if (!Array.isArray(c.media) || !c.media.length) errors.push(`${where}: media がない`);
  else for (const m of c.media) if (!MEDIA.includes(m)) errors.push(`${where}: media が不正 (${m})`);
  const years = Object.entries(c.year || {});
  if (!years.length) errors.push(`${where}: year がない`);
  for (const [r, y] of years) {
    if (!REGIONS.includes(r)) errors.push(`${where}: year の地域が不正 (${r})`);
    if (!Number.isInteger(y) || y < 1970 || y > 2030) errors.push(`${where}: year.${r} が不正 (${y})`);
  }
  const minYear = Math.min(...years.map(([, y]) => y));
  if (!Number.isInteger(c.end) || c.end < minYear) errors.push(`${where}: end が不正 (${c.end})`);
  if (c.sales !== null && !(typeof c.sales === 'number' && c.sales > 0)) errors.push(`${where}: sales が不正`);
  if (typeof c.verified !== 'boolean') errors.push(`${where}: verified がない`);
  for (const [t, w] of parseTags(c.tags)) {
    consoleTags.add(t);
    if (!(w > 0 && w <= 1)) errors.push(`${where}: タグ ${t} の強さが不正 (${w})`);
  }
}

const qids = new Set();
const usedTags = new Set();
function collectTags(cond) {
  if (cond.tag) usedTags.add(cond.tag);
  for (const k of ['any', 'all']) if (cond[k]) cond[k].forEach(collectTags);
  if (cond.not) collectTags(cond.not);
}
for (const q of questions) {
  const where = `質問 ${q.id ?? '(idなし)'}`;
  if (!q.id) errors.push(`${where}: id がない`);
  if (qids.has(q.id)) errors.push(`${where}: id が重複`);
  qids.add(q.id);
  if (!q.text) errors.push(`${where}: text がない`);
  if (!q.when) errors.push(`${where}: when がない`);
  else {
    collectTags(q.when);
    try {
      const hits = consoles.filter((c) => evalCondition(q.when, c) > 0).length;
      if (hits === 0) warnings.push(`${where}: 当てはまる機種がない`);
      if (hits === consoles.length) warnings.push(`${where}: すべての機種に当てはまる`);
    } catch (e) {
      errors.push(`${where}: 条件の評価に失敗 (${e.message})`);
    }
  }
  if (q.p && !(q.p.length === 2 && q.p.every((x) => x >= 0 && x <= 1))) errors.push(`${where}: p が不正`);
  for (const id of Object.keys(q.overrides || {})) {
    if (!ids.has(id)) errors.push(`${where}: overrides の機種 ${id} が存在しない`);
  }
}
for (const t of usedTags) if (!consoleTags.has(t)) errors.push(`タグ ${t} は質問で使われているが、どの機種にもない`);
for (const t of consoleTags) if (!usedTags.has(t)) warnings.push(`タグ ${t} はどの質問でも使われていない`);

// シェア用ページ（生成済みのときだけ確認）
const rDir = join(root, 'r');
if (existsSync(rDir) && readdirSync(rDir).some((f) => f.endsWith('.html'))) {
  const pages = new Set(readdirSync(rDir).filter((f) => f.endsWith('.html')).map((f) => f.replace(/\.html$/, '')));
  for (const c of consoles) {
    if (!pages.has(c.id)) {
      errors.push(`r/${c.id}.html がない（node tools/build-share.mjs で再生成）`);
      continue;
    }
    const html = readFileSync(join(rDir, `${c.id}.html`), 'utf8');
    for (const m of ['og:title', 'og:description', 'og:image', 'og:url', 'twitter:card']) {
      if (!html.includes(`"${m}"`)) errors.push(`r/${c.id}.html: ${m} がない`);
    }
    if (!html.includes(c.name.replace(/&/g, '&amp;'))) errors.push(`r/${c.id}.html: 機種名が古い（再生成が必要）`);
  }
  for (const p of pages) if (!ids.has(p)) errors.push(`r/${p}.html に対応する機種がない`);
}

for (const w of warnings) console.log(`警告: ${w}`);
for (const e of errors) console.log(`エラー: ${e}`);
console.log(`機種 ${consoles.length} / 質問 ${questions.length} / エラー ${errors.length} / 警告 ${warnings.length}`);
process.exit(errors.length ? 1 : 0);
