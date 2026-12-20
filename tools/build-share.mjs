// consoles.json から機種ごとのシェア用ページ r/<id>.html と、ファビコンを生成する。
// 使い方: node tools/build-share.mjs
import { readFileSync, writeFileSync, readdirSync, unlinkSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { releaseYear } from '../js/engine.js';
import { mascotSvgString } from '../js/mascot.js';

export const SITE = 'https://gritchbreed.github.io/first-console/';
const TITLE = 'はじめてのゲーム機、当てます';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const consoles = JSON.parse(readFileSync(join(root, 'data/consoles.json'), 'utf8'));

const esc = (s) => String(s)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

function page(c) {
  const year = releaseYear(c, 'jp');
  const meta = `${c.maker}・${year}年発売`;
  const title = `はじめてのゲーム機は${c.name}でした`;
  const desc = `${meta}。質問に答えるだけで、あなたのはじめてのゲーム機もハジメが当てます。`;
  const url = `${SITE}r/${c.id}.html`;
  return `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}｜${esc(TITLE)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="${esc(TITLE)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${SITE}assets/og.png">
<meta property="og:url" content="${esc(url)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#cfceca">
<link rel="icon" href="../assets/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="../css/style.css">
<script type="module" src="r.js"></script>
</head>
<body>
<main class="app">
  <header class="app-header">
    <p class="logo">はじめてのゲーム機、<span>当てます</span></p>
  </header>
  <section class="screen">
    <div class="panel card">
      <p class="card-label">はじめてのゲーム機は</p>
      <h1 class="card-name">${esc(c.name)}</h1>
      <p class="card-meta">${esc(meta)}</p>
      <p class="card-comment">${esc(c.comment)}</p>
      <p class="card-score" id="result" hidden></p>
    </div>
    <a class="btn btn-primary" href="../">あなたのはじめてのゲーム機も当ててもらう</a>
  </section>
  <footer class="app-footer">
    <p>機種データには誤りが含まれる場合があります。記載の製品名は各社の商標です。本サイトは各社とは関係のないファンメイドのネタサイトです。</p>
  </footer>
</main>
</body>
</html>
`;
}

const rDir = join(root, 'r');
mkdirSync(rDir, { recursive: true });
const ids = new Set(consoles.map((c) => c.id));
// 機種が消えたときに古いページが残らないようにする
for (const f of readdirSync(rDir)) {
  if (f.endsWith('.html') && !ids.has(f.replace(/\.html$/, ''))) unlinkSync(join(rDir, f));
}
for (const c of consoles) writeFileSync(join(rDir, `${c.id}.html`), page(c));
writeFileSync(join(root, 'assets/favicon.svg'), `${mascotSvgString('normal')}\n`);
console.log(`r/*.html を ${consoles.length} 件生成し、assets/favicon.svg を更新しました`);
