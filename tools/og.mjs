// 共通の OGP 画像 assets/og.png（日本語版）と assets/og-en.png（英語版、北米版風の配色）を、
// ローカルの Chrome（headless）で生成する。サイズは 1200×630。
// 使い方: node tools/og.mjs
import { writeFileSync, mkdtempSync, rmSync, existsSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mascotSvgString } from '../js/mascot.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if (!existsSync(CHROME)) {
  console.error(`Chrome が見つかりません: ${CHROME}（CHROME_PATH で指定できます）`);
  process.exit(1);
}

const htmlJa = `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8">
<style>
  html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
  body {
    font-family: "Hiragino Sans", "Hiragino Kaku Gothic ProN", system-ui, sans-serif;
    background:
      repeating-linear-gradient(180deg, rgba(0,0,0,0.04) 0 3px, transparent 3px 12px),
      #cfceca;
    color: #2a2a31;
    display: flex; align-items: center; justify-content: center; gap: 64px;
  }
  .m { width: 300px; height: 279px; }
  .m svg { width: 100%; height: 100%; }
  h1 { margin: 0; font-size: 76px; line-height: 1.25; font-weight: 800; letter-spacing: 0.02em; }
  h1 span {
    background: linear-gradient(90deg, #d32f2f 0 25%, #e0a800 25% 50%, #16924a 50% 75%, #2457b3 75% 100%);
    -webkit-background-clip: text; background-clip: text; color: transparent;
  }
  p { margin: 24px 0 0; font-size: 34px; color: #5f5f68; font-weight: 700; }
  .frame { position: absolute; inset: 24px; box-shadow: 0 0 0 8px #5b5b63; pointer-events: none; }
  .bar { position: absolute; left: 24px; right: 24px; bottom: 24px; height: 16px;
    background: linear-gradient(90deg, #d32f2f 0 25%, #f2b705 25% 50%, #16924a 50% 75%, #2457b3 75% 100%); }
</style></head>
<body>
  <div class="frame"></div>
  <div class="bar"></div>
  <div class="m">${mascotSvgString('happy')}</div>
  <div>
    <h1>はじめての<br>ゲーム機、<span>当てます</span></h1>
    <p>質問に答えるだけで、ハジメが当てる</p>
  </div>
</body></html>`;

const htmlEn = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<style>
  html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
  body {
    font-family: system-ui, -apple-system, "Helvetica Neue", sans-serif;
    background:
      repeating-linear-gradient(180deg, rgba(0,0,0,0.04) 0 3px, transparent 3px 12px),
      #c8c8d2;
    color: #25222f;
    display: flex; align-items: center; justify-content: center; gap: 64px;
  }
  .m { width: 300px; height: 279px; }
  .m svg { width: 100%; height: 100%; }
  h1 { margin: 0; font-size: 80px; line-height: 1.1; font-weight: 800; letter-spacing: -0.01em; }
  h1 span {
    background: linear-gradient(90deg, #5b3f99 0%, #8270c0 100%);
    -webkit-background-clip: text; background-clip: text; color: transparent;
  }
  p { margin: 28px 0 0; font-size: 34px; color: #4a4660; font-weight: 700; }
  .frame { position: absolute; inset: 24px; box-shadow: 0 0 0 8px #504c63; pointer-events: none; }
  .bar { position: absolute; left: 24px; right: 24px; bottom: 24px; height: 16px;
    background: linear-gradient(90deg, #5b3f99 0 50%, #b4a6e2 50% 100%); }
</style></head>
<body>
  <div class="frame"></div>
  <div class="bar"></div>
  <div class="m">${mascotSvgString('happy')}</div>
  <div>
    <h1>I'll Guess<br>Your <span>First<br>Console</span></h1>
    <p>Answer a few questions. Hajime guesses.</p>
  </div>
</body></html>`;

function render(html, rel) {
const work = mkdtempSync(join(tmpdir(), 'og-'));
const htmlPath = join(work, 'og.html');
writeFileSync(htmlPath, html);
const out = join(root, rel);
try {
  execFileSync(CHROME, [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--no-first-run',
    '--no-default-browser-check',
    `--user-data-dir=${join(work, 'profile')}`,
    '--window-size=1200,630',
    '--force-device-scale-factor=1',
    `--screenshot=${out}`,
    pathToFileURL(htmlPath).href,
  ], { stdio: 'pipe', timeout: 60000 });
} finally {
  rmSync(work, { recursive: true, force: true });
}
console.log(`${rel} を生成しました（${statSync(out).size} bytes）`);
}

render(htmlJa, 'assets/og.png');
render(htmlEn, 'assets/og-en.png');
