// X シェア用の文面と URL を作る。DOM に依存しない。

export const HASHTAGS = { ja: 'はじめてのゲーム機当てます', en: 'MyFirstConsole' };
export const HASHTAG = HASHTAGS.ja;
// 2026-12 時点の X 公式ドキュメント（docs.x.com の Web Intent）の URL
export const INTENT_BASE = 'https://x.com/intent/tweet';
export const LIMITS = { n: [1, 35], g: [1, 3] };
export const MAX_WEIGHTED_LENGTH = 280;
const URL_WEIGHT = 23;

export function shareText({ name, n, g, win }, lang = 'ja') {
  if (lang === 'en') {
    const q = n === 1 ? 'question' : 'questions';
    if (win && g === 1) return `My first game console was the ${name}! Hajime guessed it in ${n} ${q} 🎮`;
    if (win) return `My first game console was the ${name}! Hajime got it in ${n} ${q}, on guess #${g} 🎮`;
    if (name) return `Hajime lost… My first game console was the ${name}. Not even ${n} ${q} were enough 🎮`;
    return `Hajime lost… ${n} ${q} and still couldn't guess my first game console 🎮`;
  }
  if (win && g === 1) return `私のはじめてのゲーム機は「${name}」！ ハジメに${n}問で当てられた🎮`;
  if (win) return `私のはじめてのゲーム機は「${name}」！ ハジメは${n}問・${g}回目の推測でやっと当てた🎮`;
  if (name) return `ハジメ敗北…私のはじめてのゲーム機は「${name}」でした。${n}問かけても当てられず🎮`;
  return `ハジメ敗北…${n}問かけても、私のはじめてのゲーム機は当てられなかった🎮`;
}

export function withHashtag(text, lang = 'ja') {
  return `${text}\n#${HASHTAGS[lang] ?? HASHTAGS.ja}`;
}

// 機種が決まっていればシェア用ページ、決まっていなければトップページの URL
export function shareUrl(base, id, { n, g, win }) {
  if (!id) return new URL('./', base).href;
  const q = new URLSearchParams({ n: String(n), g: String(g), w: win ? '1' : '0' });
  return new URL(`r/${encodeURIComponent(id)}.html?${q}`, base).href;
}

export function intentUrl(text, url, lang = 'ja') {
  return `${INTENT_BASE}?text=${encodeURIComponent(withHashtag(text, lang))}&url=${encodeURIComponent(url)}`;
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
export function resultLine({ n, g, win }, lang = 'ja') {
  if (lang === 'en') {
    const q = n === 1 ? 'question' : 'questions';
    if (win && g === 1) return `Hajime guessed it in ${n} ${q}!`;
    if (win) return `Hajime got it in ${n} ${q}, on guess #${g}!`;
    return `Hajime couldn't guess it, even after ${n} ${q}…`;
  }
  if (win && g === 1) return `ハジメは${n}問で当てた！`;
  if (win) return `ハジメは${n}問・${g}回目の推測で当てた！`;
  return `ハジメは${n}問かけても当てられなかった…`;
}

// Wikipedia の記事 URL。日本語版は日本語の記事を優先し、なければ英語の記事を使う。
// 戻り値: { url, lang } または null
export function wikiLink(wiki, lang = 'ja') {
  if (!wiki) return null;
  const order = lang === 'en' ? ['en'] : ['ja', 'en'];
  for (const l of order) {
    const title = wiki[l];
    if (typeof title === 'string' && title) {
      return { url: `https://${l}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_')).replace(/%2F/g, '/')}`, lang: l };
    }
  }
  return null;
}
