// X シェア用の文面と URL を作る。DOM に依存しない。

export const HASHTAG = 'はじめてのゲーム機当てます';
// 2026-12 時点の X 公式ドキュメント（docs.x.com の Web Intent）の URL
export const INTENT_BASE = 'https://x.com/intent/tweet';
export const LIMITS = { n: [1, 35], g: [1, 3] };
export const MAX_WEIGHTED_LENGTH = 280;
const URL_WEIGHT = 23;

export function shareText({ name, n, g, win }) {
  if (win && g === 1) return `私のはじめてのゲーム機は「${name}」！ ハジメに${n}問で当てられた🎮`;
  if (win) return `私のはじめてのゲーム機は「${name}」！ ハジメは${n}問・${g}回目の推測でやっと当てた🎮`;
  if (name) return `ハジメ敗北…私のはじめてのゲーム機は「${name}」でした。${n}問かけても当てられず🎮`;
  return `ハジメ敗北…${n}問かけても、私のはじめてのゲーム機は当てられなかった🎮`;
}

export function withHashtag(text) {
  return `${text}\n#${HASHTAG}`;
}

// 機種が決まっていればシェア用ページ、決まっていなければトップページの URL
export function shareUrl(base, id, { n, g, win }) {
  if (!id) return new URL('./', base).href;
  const q = new URLSearchParams({ n: String(n), g: String(g), w: win ? '1' : '0' });
  return new URL(`r/${encodeURIComponent(id)}.html?${q}`, base).href;
}

export function intentUrl(text, url) {
  return `${INTENT_BASE}?text=${encodeURIComponent(withHashtag(text))}&url=${encodeURIComponent(url)}`;
}

// X の重み付き文字数（URL は23、Latin などは1、日本語や絵文字は2として数える）
export function weightedLength(text, urlCount = 0) {
  let len = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    const light = cp <= 0x10ff || (cp >= 0x2000 && cp <= 0x200d) || (cp >= 0x2010 && cp <= 0x201f) || (cp >= 0x2032 && cp <= 0x2037);
    len += light ? 1 : 2;
  }
  // url パラメータは本文の後ろに半角スペース＋URLとして付く
  return len + urlCount * (URL_WEIGHT + 1);
}

function parseIntParam(params, key, [lo, hi]) {
  const raw = params.get(key);
  if (raw === null || !/^\d{1,2}$/.test(raw)) return null;
  const v = Number(raw);
  return v >= lo && v <= hi ? v : null;
}

// シェア用ページの URL パラメータを検証する。不正なものは null にする。
export function parseResultParams(search) {
  const params = new URLSearchParams(search);
  const n = parseIntParam(params, 'n', LIMITS.n);
  const g = parseIntParam(params, 'g', LIMITS.g);
  const wRaw = params.get('w');
  const w = wRaw === '1' ? true : wRaw === '0' ? false : null;
  if (n === null || w === null || (w && g === null)) return null;
  return { n, g, win: w };
}

// シェア用ページに表示する一文
export function resultLine({ n, g, win }) {
  if (win && g === 1) return `ハジメは${n}問で当てた！`;
  if (win) return `ハジメは${n}問・${g}回目の推測で当てた！`;
  return `ハジメは${n}問かけても当てられなかった…`;
}
