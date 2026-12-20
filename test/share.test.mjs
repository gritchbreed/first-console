import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  shareText, withHashtag, shareUrl, intentUrl, weightedLength, parseResultParams, resultLine,
  wikiLink, MAX_WEIGHTED_LENGTH, LIMITS,
} from '../js/share.js';

const BASE = 'https://gritchbreed.github.io/first-console/';

test('shareText: 3パターンの文面', () => {
  assert.equal(shareText({ name: 'ファミコン', n: 12, g: 1, win: true }), '私のはじめてのゲーム機は「ファミコン」！ ハジメに12問で当てられた🎮');
  assert.match(shareText({ name: 'メガドライブ', n: 18, g: 3, win: true }), /18問・3回目の推測でやっと当てた/);
  assert.match(shareText({ name: 'PCエンジン', n: 35, g: 3, win: false }), /^ハジメ敗北….*「PCエンジン」.*35問かけても当てられず/);
  assert.match(shareText({ name: null, n: 35, g: 3, win: false }), /当てられなかった/);
});

test('shareUrl: 機種ありはシェア用ページ、なしはトップ', () => {
  assert.equal(shareUrl(BASE, 'fc', { n: 12, g: 1, win: true }), `${BASE}r/fc.html?n=12&g=1&w=1`);
  assert.equal(shareUrl(`${BASE}index.html`, null, { n: 35, g: 3, win: false }), BASE);
});

test('intentUrl: x.com の intent にエンコードして渡す', () => {
  const u = new URL(intentUrl('テスト & 100%', `${BASE}r/fc.html?n=1&g=1&w=1`));
  assert.equal(u.origin + u.pathname, 'https://x.com/intent/tweet');
  assert.equal(u.searchParams.get('text'), withHashtag('テスト & 100%'));
  assert.equal(u.searchParams.get('url'), `${BASE}r/fc.html?n=1&g=1&w=1`);
});

test('weightedLength: 日本語と絵文字は2、ASCII は1、URL は23', () => {
  assert.equal(weightedLength('abc'), 3);
  assert.equal(weightedLength('あい'), 4);
  assert.equal(weightedLength('🎮'), 2);
  assert.equal(weightedLength('', 1), 24);
});

test('全機種・最悪ケースでも 280 の重み付き文字数に収まる', () => {
  const consoles = JSON.parse(readFileSync(new URL('../data/consoles.json', import.meta.url)));
  for (const c of consoles) {
    for (const [lang, name] of [['ja', c.name], ['en', c.name_en]]) {
      for (const args of [
        { name, n: LIMITS.n[1], g: 1, win: true },
        { name, n: LIMITS.n[1], g: LIMITS.g[1], win: true },
        { name, n: LIMITS.n[1], g: LIMITS.g[1], win: false },
      ]) {
        const len = weightedLength(withHashtag(shareText(args, lang), lang), 1);
        assert.ok(len <= MAX_WEIGHTED_LENGTH, `${c.id} (${lang}): ${len}`);
      }
    }
  }
});

test('parseResultParams: 正しい値を読む', () => {
  assert.deepEqual(parseResultParams('?n=12&g=1&w=1'), { n: 12, g: 1, win: true });
  assert.deepEqual(parseResultParams('?n=35&g=3&w=0'), { n: 35, g: 3, win: false });
  assert.deepEqual(parseResultParams('?n=35&w=0'), { n: 35, g: null, win: false });
});

test('parseResultParams: 不正値・範囲外・スクリプト文字列は null', () => {
  for (const s of [
    '', '?n=0&g=1&w=1', '?n=36&g=1&w=1', '?n=12&g=4&w=1', '?n=12&g=1&w=2', '?n=12&w=1',
    '?n=1e1&g=1&w=1', '?n=-1&g=1&w=1', '?n=12.0&g=1&w=1', '?n=%3Cscript%3E&g=1&w=1',
    '?n=12&g=1&w=<img src=x onerror=alert(1)>', '?n=012&g=1&w=1',
  ]) {
    assert.equal(parseResultParams(s), null, s);
  }
});

test('resultLine', () => {
  assert.equal(resultLine({ n: 9, g: 1, win: true }), 'ハジメは9問で当てた！');
  assert.equal(resultLine({ n: 20, g: 2, win: true }), 'ハジメは20問・2回目の推測で当てた！');
  assert.equal(resultLine({ n: 35, g: null, win: false }), 'ハジメは35問かけても当てられなかった…');
});

test('英語版: shareText・withHashtag・resultLine', () => {
  assert.equal(shareText({ name: 'NES', n: 12, g: 1, win: true }, 'en'), 'My first game console was the NES! Hajime guessed it in 12 questions 🎮');
  assert.match(shareText({ name: 'NES', n: 18, g: 3, win: true }, 'en'), /got it in 18 questions, on guess #3/);
  assert.match(shareText({ name: 'NES', n: 35, g: 3, win: false }, 'en'), /^Hajime lost… .*the NES\. Not even 35 questions/);
  assert.match(shareText({ name: null, n: 35, g: 3, win: false }, 'en'), /couldn't guess my first game console/);
  assert.equal(withHashtag('x', 'en'), 'x\n#MyFirstConsole');
  assert.match(intentUrl('x', BASE, 'en'), /%23MyFirstConsole/);
  assert.equal(resultLine({ n: 1, g: 1, win: true }, 'en'), 'Hajime guessed it in 1 question!');
  assert.equal(resultLine({ n: 20, g: 2, win: true }, 'en'), 'Hajime got it in 20 questions, on guess #2!');
  // 英語版のベース URL からは en/r/ になる
  assert.equal(shareUrl(`${BASE}en/`, 'fc', { n: 12, g: 1, win: true }), `${BASE}en/r/fc.html?n=12&g=1&w=1`);
});

test('wikiLink: 日本語版は ja 優先で en に戻る、英語版は en のみ、なければ null', () => {
  const both = { ja: 'ファミリーコンピュータ', en: 'Nintendo Entertainment System' };
  assert.deepEqual(wikiLink(both, 'ja'), { url: `https://ja.wikipedia.org/wiki/${encodeURIComponent('ファミリーコンピュータ')}`, lang: 'ja' });
  assert.deepEqual(wikiLink(both, 'en'), { url: 'https://en.wikipedia.org/wiki/Nintendo_Entertainment_System', lang: 'en' });
  assert.equal(wikiLink({ en: 'Magnavox Odyssey 2' }, 'ja').lang, 'en');
  assert.equal(wikiLink({ ja: 'Let\'s! TV プレイ' }, 'en'), null);
  assert.equal(wikiLink({}, 'ja'), null);
  assert.equal(wikiLink(undefined, 'ja'), null);
  // 記号はエンコードし、スラッシュだけはそのまま残す
  assert.equal(wikiLink({ en: 'Game & Watch' }, 'en').url, 'https://en.wikipedia.org/wiki/Game_%26_Watch');
  assert.equal(wikiLink({ ja: 'Xbox Series X/S' }, 'ja').url, 'https://ja.wikipedia.org/wiki/Xbox_Series_X/S');
  assert.equal(wikiLink({ en: '"><script>' }, 'en').url, 'https://en.wikipedia.org/wiki/%22%3E%3Cscript%3E');
});
