// 単純な二分探索と、ベイズ推定のエンジン（js/engine.js）を比べる。あわせて、質問の種類ごとの絞り込み力と出題割合を出す。
// 使い方: node tools/compare.mjs [--runs 20]
//
// 比べるもの
//   二分探索      : はい確率が0.5以上なら「はい」の機種とみなし、残りの候補をいちばん均等に割る質問を選んで、答えに合わない機種を消す
//   ベイズ推定    : js/engine.js。最初の見込み（事前確率）・weight・最低質問数を外したものと、本番の設定
// 回答モデル
//   理想          : 条件どおりに答える（はい確率が0.5以上なら「はい」）
//   誤答 x%       : 理想の回答を、x% の質問で逆にする
// 質問の種類（weight で分ける）
//   あるある 1.15以上 / 直球 0.8未満 / 普通 それ以外
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CONFIG, createGame, nextStep, applyAnswer, rejectGuess, createRng, questionCount, questionsForLang,
  questionProb, entropy, expectedEntropy,
} from '../js/engine.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const consoles = JSON.parse(readFileSync(join(root, 'data/consoles.json'), 'utf8'));
const questions = questionsForLang(JSON.parse(readFileSync(join(root, 'data/questions.json'), 'utf8')), 'ja');
const args = process.argv.slice(2);
const runsIdx = args.indexOf('--runs');
const RUNS = runsIdx >= 0 ? Number(args[runsIdx + 1]) : 20;

// simulate.mjs と同じく、日本語版のユーザーは日本で手に入れたことが多いと想定する
function playerRegion(c) {
  for (const r of ['jp', 'na', 'eu', 'other']) if (c.year[r] != null) return r;
  return 'jp';
}

function kindOf(q) {
  const w = q.weight ?? 1;
  if (w >= 1.15) return 'あるある';
  if (w < 0.8) return '直球';
  return '普通';
}
const KINDS = ['あるある', '普通', '直球'];

// 単純な二分探索。noise の割合で答えを逆にする
function playBinary(target, noise, seed) {
  const ctx = { region: playerRegion(consoles[target]), lang: 'ja' };
  const yes = questions.map((q) => consoles.map((c) => questionProb(q, c, ctx) >= 0.5));
  const rng = createRng(seed);
  const asked = new Set();
  let cand = consoles.map((_, i) => i);
  let n = 0;
  while (cand.length > 1) {
    let best = -1;
    let bestSkew = Infinity;
    for (let qi = 0; qi < questions.length; qi++) {
      if (asked.has(qi)) continue;
      const y = cand.filter((i) => yes[qi][i]).length;
      if (y === 0 || y === cand.length) continue;
      const skew = Math.abs(y - cand.length / 2);
      if (skew < bestSkew) { bestSkew = skew; best = qi; }
    }
    if (best < 0) break;
    asked.add(best);
    n++;
    let ans = yes[best][target];
    if (rng() < noise) ans = !ans;
    cand = cand.filter((i) => yes[best][i] === ans);
    if (!cand.length) return { win: false, n };
  }
  return { win: cand.length === 1 && cand[0] === target, n };
}

// ベイズ推定のエンジン。uniformPrior: 最初の見込みを全機種同じにする / noWeight: weight を外す / minQuestions: 最低質問数
function playBayes(target, noise, seed, { uniformPrior = false, noWeight = false, minQuestions } = {}) {
  const saved = CONFIG.minQuestions;
  if (minQuestions !== undefined) CONFIG.minQuestions = minQuestions;
  try {
    const qs = noWeight ? questions.map((q) => ({ ...q, weight: 1 })) : questions;
    const state = createGame({ consoles, questions: qs, region: playerRegion(consoles[target]), seed, lang: 'ja' });
    if (uniformPrior) state.post.fill(1 / state.post.length);
    const rng = createRng(seed * 7919 + 13);
    for (let guard = 0; guard < 200; guard++) {
      const step = nextStep(state);
      if (step.type === 'end') return { win: false, n: questionCount(state) };
      if (step.type === 'guess') {
        if (step.index === target) return { win: true, n: questionCount(state) };
        rejectGuess(state, step.index);
        continue;
      }
      let ans = state.probs[step.index][target] >= 0.5;
      if (noise > 0 && rng() < noise) ans = !ans;
      applyAnswer(state, step.index, ans ? 'yes' : 'no');
    }
    throw new Error('終わらないゲームがあります');
  } finally {
    CONFIG.minQuestions = saved;
  }
}

// 全機種 × RUNS 回の的中率と、当たったときの平均質問数（単純平均と、販売台数の比で重み付けしたもの）
function run(play) {
  let wins = 0;
  let games = 0;
  let nSum = 0;
  let nWeighted = 0;
  let weightSum = 0;
  consoles.forEach((c, ci) => {
    const weight = c.sales ?? CONFIG.nullSales;
    for (let s = 1; s <= RUNS; s++) {
      const r = play(ci, s * 1000 + ci);
      games++;
      if (!r.win) continue;
      wins++;
      nSum += r.n;
      nWeighted += r.n * weight;
      weightSum += weight;
    }
  });
  return { winRate: wins / games, avgN: nSum / wins, salesAvgN: nWeighted / weightSum };
}

const pct = (x) => `${(x * 100).toFixed(1)}%`;
function print(label, r) {
  console.log(`  ${label.padEnd(36)} 的中率 ${pct(r.winRate).padStart(6)}  平均 ${r.avgN.toFixed(1)} 問（販売台数の比で重み付け ${r.salesAvgN.toFixed(1)} 問）`);
}

console.log(`[ja] 機種 ${consoles.length} / 質問 ${questions.length} / 1機種あたり ${RUNS} 回 / log2(機種数) = ${Math.log2(consoles.length).toFixed(2)}`);

console.log('\n全員が正しく答える場合');
print('二分探索', run((t, s) => playBinary(t, 0, s)));
print('ベイズ・最初の見込みなし（全機種同じ）', run((t, s) => playBayes(t, 0, s, { uniformPrior: true, noWeight: true, minQuestions: 0 })));
print('ベイズ・販売台数による最初の見込みあり', run((t, s) => playBayes(t, 0, s, { noWeight: true, minQuestions: 0 })));
print('ベイズ・本番の設定', run((t, s) => playBayes(t, 0, s)));

for (const noise of [0.1, 0.2]) {
  console.log(`\n誤答 ${noise * 100}%（「はい」「いいえ」を逆に答える）`);
  print('二分探索', run((t, s) => playBinary(t, noise, s)));
  print('ベイズ・本番の設定', run((t, s) => playBayes(t, noise, s)));
}

// 最初の質問を選ぶ時点（日本で手に入れた場合）の絞り込み力（期待情報利得）
{
  const state = createGame({ consoles, questions, region: 'jp', seed: 1, lang: 'ja' });
  const h0 = entropy(state.post);
  console.log('\n質問の種類ごとの絞り込み力（最初の質問を選ぶ時点・日本）');
  for (const kind of KINDS) {
    const gains = questions.flatMap((q, qi) => (kindOf(q) === kind ? [h0 - expectedEntropy(state.post, state.probs[qi])] : []));
    const avg = gains.reduce((a, b) => a + b, 0) / gains.length;
    console.log(`  ${kind.padEnd(5)} ${String(gains.length).padStart(3)} 問（${pct(gains.length / questions.length)}）  平均 ${avg.toFixed(3)} bit`);
  }
}

// 本番の設定で、確率どおりに答える人（simulate.mjs の model）が遊んだときの、質問の種類ごとの出題割合
{
  const all = Object.fromEntries(KINDS.map((k) => [k, 0]));
  const first3 = Object.fromEntries(KINDS.map((k) => [k, 0]));
  consoles.forEach((c, target) => {
    for (let s = 1; s <= RUNS; s++) {
      const state = createGame({ consoles, questions, region: playerRegion(c), seed: s * 1000 + target, lang: 'ja' });
      const rng = createRng(s * 7919 + target);
      for (let guard = 0; guard < 200; guard++) {
        const step = nextStep(state);
        if (step.type === 'end') break;
        if (step.type === 'guess') {
          if (step.index === target) break;
          rejectGuess(state, step.index);
          continue;
        }
        const kind = kindOf(questions[step.index]);
        all[kind]++;
        if (questionCount(state) < 3) first3[kind]++;
        applyAnswer(state, step.index, rng() < state.probs[step.index][target] ? 'yes' : 'no');
      }
    }
  });
  const share = (m) => {
    const total = KINDS.reduce((a, k) => a + m[k], 0);
    return KINDS.map((k) => `${k} ${pct(m[k] / total)}`).join(' / ');
  };
  console.log('\n質問の種類ごとの出題割合（本番の設定・確率どおりに答える人）');
  console.log(`  全体       ${share(all)}`);
  console.log(`  最初の3問  ${share(first3)}`);
}
