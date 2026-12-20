// 推論エンジン。DOM に依存しないので、ブラウザと Node の両方から import できる。

export const ANSWER_WEIGHTS = {
  yes: 1,
  probably: 0.75,
  unknown: null,
  probablyNot: 0.25,
  no: 0,
};

export const REGIONS = ['jp', 'na', 'eu', 'other'];

export const CONFIG = {
  pMin: 0.03,
  pMax: 0.97,
  guessThreshold: 0.85,
  forcedGuessAt: [20, 28, 35],
  maxQuestions: 35,
  maxGuesses: 3,
  nullSales: 0.3,
  unavailableWeight: 0.03,
  otherRegionFallback: 0.4,
  topK: 3,
  topKRatio: 0.85,
  minQuestions: 8,
  earlyQuestions: 3,
  earlyTopK: 6,
  earlyTopKRatio: 0.6,
};

// 再現性のある乱数（mulberry32）
export function createRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// "tag:0.6" 形式のタグを Map<tag, 強さ> に変換する
export function parseTags(tags = []) {
  const map = new Map();
  for (const raw of tags) {
    const [name, w] = String(raw).split(':');
    map.set(name, w === undefined ? 1 : Number(w));
  }
  return map;
}

export function releaseYear(c, region) {
  const y = c.year || {};
  if (region && y[region] != null) return y[region];
  const vals = Object.values(y).filter((v) => v != null);
  return vals.length ? Math.min(...vals) : null;
}

export function isAvailable(c, region) {
  return Boolean(c.year && c.year[region] != null);
}

function clamp(x, lo, hi) {
  return Math.min(hi, Math.max(lo, x));
}

const tagCache = new WeakMap();

// 条件がどの程度当てはまるかを 0〜1 で返す
export function evalCondition(cond, c, ctx = {}) {
  let v;
  if (cond.tag !== undefined) {
    let tags = tagCache.get(c);
    if (!tags) tagCache.set(c, (tags = parseTags(c.tags)));
    v = tags.get(cond.tag) ?? 0;
  } else if (cond.attr !== undefined) {
    const val = c[cond.attr];
    const has = (x) => (Array.isArray(val) ? val.includes(x) : val === x);
    if (cond.eq !== undefined) v = has(cond.eq) ? 1 : 0;
    else if (cond.ne !== undefined) v = has(cond.ne) ? 0 : 1;
    else if (cond.in !== undefined) v = cond.in.some(has) ? 1 : 0;
    else throw new Error(`attr 条件に eq/ne/in がありません: ${JSON.stringify(cond)}`);
  } else if (cond.era !== undefined) {
    // 機種が主に売られていた期間 [発売年, end] と [a, b] の重なりの割合
    const [a, b] = cond.era;
    const start = releaseYear(c, ctx.region);
    const end = Math.max(start, c.end ?? start);
    const lo = Math.max(a, start);
    const hi = Math.min(b, end);
    v = hi < lo ? 0 : (hi - lo + 1) / (end - start + 1);
  } else if (cond.nameHasDigit !== undefined) {
    const name = ctx.lang === 'en' ? (c.name_en ?? c.name) : c.name;
    const has = /[0-9０-９²]/.test(name);
    v = has === cond.nameHasDigit ? 1 : 0;
  } else if (cond.any !== undefined) {
    v = Math.max(0, ...cond.any.map((x) => evalCondition(x, c, ctx)));
  } else if (cond.all !== undefined) {
    v = Math.min(1, ...cond.all.map((x) => evalCondition(x, c, ctx)));
  } else if (cond.not !== undefined) {
    v = 1 - evalCondition(cond.not, c, ctx);
  } else {
    throw new Error(`不明な条件: ${JSON.stringify(cond)}`);
  }
  return cond.w !== undefined ? v * cond.w : v;
}

// その機種のユーザーが「はい」と答える確率
export function questionProb(q, c, ctx = {}) {
  if (q.overrides && q.overrides[c.id] !== undefined) {
    return clamp(q.overrides[c.id], CONFIG.pMin, CONFIG.pMax);
  }
  const [pTrue, pFalse] = q.p ?? [0.9, 0.08];
  const d = evalCondition(q.when, c, ctx);
  return clamp(pFalse + (pTrue - pFalse) * d, CONFIG.pMin, CONFIG.pMax);
}

// 事前確率の重み。prior（0〜1）は「ゲーム機の本流ではない機種」（LSIゲームなど）の見込みを下げる倍率
export function priorWeight(c, region) {
  const base = (Math.log1p(c.sales ?? CONFIG.nullSales) + 0.1) * (c.prior ?? 1);
  let avail = 1;
  if (region === 'other') avail = isAvailable(c, 'other') ? 1 : CONFIG.otherRegionFallback;
  else if (region) avail = isAvailable(c, region) ? 1 : CONFIG.unavailableWeight;
  return base * avail;
}

function normalize(arr) {
  let s = 0;
  for (const x of arr) s += x;
  if (s <= 0) return arr.fill(1 / arr.length);
  for (let i = 0; i < arr.length; i++) arr[i] /= s;
  return arr;
}

export function entropy(arr) {
  let h = 0;
  for (const x of arr) if (x > 0) h -= x * Math.log2(x);
  return h;
}

// 「はい/いいえ」の2択で答えると仮定したときの、回答後エントロピーの期待値
export function expectedEntropy(post, probs) {
  const n = post.length;
  let py = 0;
  for (let i = 0; i < n; i++) py += post[i] * probs[i];
  const pn = 1 - py;
  let hy = 0;
  let hn = 0;
  for (let i = 0; i < n; i++) {
    if (post[i] === 0) continue;
    const y = (post[i] * probs[i]) / py;
    const no = (post[i] * (1 - probs[i])) / pn;
    if (y > 0) hy -= y * Math.log2(y);
    if (no > 0) hn -= no * Math.log2(no);
  }
  return py * hy + pn * hn;
}

// 言語に合う質問だけに絞る（locale がない質問は両方の言語で使う）
export function questionsForLang(questions, lang = 'ja') {
  return questions.filter((q) => !q.locale || q.locale === lang);
}

export function createGame({ consoles, questions, region = 'jp', seed = Date.now(), lang = 'ja' }) {
  const ctx = { region, lang };
  const probs = questions.map((q) => consoles.map((c) => questionProb(q, c, ctx)));
  const post = normalize(consoles.map((c) => priorWeight(c, region)));
  return {
    consoles,
    questions,
    region,
    lang,
    probs,
    post,
    asked: new Set(),
    excluded: new Set(),
    history: [],
    guesses: [],
    lastGuessAt: -1,
    rng: createRng(seed),
  };
}

export function questionCount(state) {
  return state.history.length;
}

export function chooseQuestion(state) {
  const h0 = entropy(state.post);
  const scored = [];
  for (let qi = 0; qi < state.questions.length; qi++) {
    if (state.asked.has(qi)) continue;
    const gain = h0 - expectedEntropy(state.post, state.probs[qi]);
    // weight: あるある系の質問を選ばれやすく、直球の質問を選ばれにくくする補正
    if (gain > 1e-3) scored.push({ qi, gain, score: gain * (state.questions[qi].weight ?? 1) });
  }
  if (!scored.length) return -1;
  scored.sort((a, b) => b.score - a.score);
  const early = questionCount(state) < CONFIG.earlyQuestions;
  const ratio = early ? CONFIG.earlyTopKRatio : CONFIG.topKRatio;
  const k = early ? CONFIG.earlyTopK : CONFIG.topK;
  const best = scored[0].score;
  const pool = scored.filter((s) => s.score >= best * ratio).slice(0, k);
  return pool[Math.floor(state.rng() * pool.length)].qi;
}

export function topCandidate(state) {
  let best = -1;
  for (let i = 0; i < state.post.length; i++) {
    if (state.excluded.has(i)) continue;
    if (best < 0 || state.post[i] > state.post[best]) best = i;
  }
  return best;
}

export function ranking(state, n = 5) {
  return state.post
    .map((p, i) => ({ i, p }))
    .filter((x) => !state.excluded.has(x.i))
    .sort((a, b) => b.p - a.p)
    .slice(0, n);
}

// 次にやること：{type:'question', index} / {type:'guess', index} / {type:'end'}
export function nextStep(state) {
  if (state.guesses.length >= CONFIG.maxGuesses) return { type: 'end' };
  const count = questionCount(state);
  const top = topCandidate(state);
  if (top < 0) return { type: 'end' };
  const alreadyGuessedNow = state.lastGuessAt === count;
  if (count >= CONFIG.maxQuestions) {
    return alreadyGuessedNow ? { type: 'end' } : { type: 'guess', index: top };
  }
  if (!alreadyGuessedNow) {
    const confident = state.post[top] >= CONFIG.guessThreshold && count >= CONFIG.minQuestions;
    if (confident) return { type: 'guess', index: top };
    const forced = CONFIG.forcedGuessAt[state.guesses.length];
    if (forced !== undefined && count >= forced) return { type: 'guess', index: top };
  }
  const qi = chooseQuestion(state);
  // 聞ける質問が残っていなければ、推測回数が残る限り続けて推測する
  if (qi < 0) return { type: 'guess', index: top };
  return { type: 'question', index: qi };
}

export function applyAnswer(state, qi, answerKey) {
  if (!(answerKey in ANSWER_WEIGHTS)) throw new Error(`不明な回答: ${answerKey}`);
  state.asked.add(qi);
  state.history.push({ qi, answer: answerKey });
  const w = ANSWER_WEIGHTS[answerKey];
  if (w === null) return state;
  const probs = state.probs[qi];
  for (let i = 0; i < state.post.length; i++) {
    if (state.excluded.has(i)) continue;
    state.post[i] *= w * probs[i] + (1 - w) * (1 - probs[i]);
  }
  normalize(state.post);
  return state;
}

export function rejectGuess(state, ci) {
  state.guesses.push({ index: ci, correct: false });
  state.lastGuessAt = questionCount(state);
  state.excluded.add(ci);
  state.post[ci] = 0;
  normalize(state.post);
  return state;
}

export function acceptGuess(state, ci) {
  state.guesses.push({ index: ci, correct: true });
  state.lastGuessAt = questionCount(state);
  return state;
}
