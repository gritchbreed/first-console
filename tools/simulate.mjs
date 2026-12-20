// 全機種について自動回答を流し、的中率と平均質問数を出す。
// 使い方: node tools/simulate.mjs [--runs 5] [--worst 15] [--json]
//
// 回答モデル
//   ideal : 条件どおりに答える（はい確率が0.5以上なら「はい」）
//   model : はい確率どおりにランダムに答える（データの想定どおりの人）
//   noisy : model に加えて、2割の質問でランダムな回答（5択）をする
//   drift : 15%の質問で、データと逆の認識を持っている人（データの誤りや認識違いを想定）
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createGame, nextStep, applyAnswer, rejectGuess, acceptGuess, createRng, questionCount,
} from '../js/engine.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const consoles = JSON.parse(readFileSync(join(root, 'data/consoles.json'), 'utf8'));
const questions = JSON.parse(readFileSync(join(root, 'data/questions.json'), 'utf8'));

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? Number(args[i + 1]) : def;
};
const RUNS = opt('runs', 5);
const WORST = opt('worst', 15);
const asJson = args.includes('--json');
const ANSWERS = ['yes', 'probably', 'unknown', 'probablyNot', 'no'];

function playerRegion(c) {
  for (const r of ['jp', 'na', 'eu', 'other']) if (c.year[r] != null) return r;
  return 'jp';
}

export function play(target, mode, seed) {
  const region = playerRegion(consoles[target]);
  const state = createGame({ consoles, questions, region, seed });
  const rng = createRng(seed * 7919 + 13);
  for (let guard = 0; guard < 200; guard++) {
    const step = nextStep(state);
    if (step.type === 'end') return { win: false, n: questionCount(state), confused: state.guesses.map((g) => g.index) };
    if (step.type === 'guess') {
      if (step.index === target) {
        acceptGuess(state, step.index);
        return { win: true, n: questionCount(state), g: state.guesses.length };
      }
      rejectGuess(state, step.index);
      continue;
    }
    let p = state.probs[step.index][target];
    if (mode === 'drift' && createRng(seed * 31 + step.index * 977 + target)() < 0.15) p = 1 - p;
    let ans;
    if (mode === 'ideal' || mode === 'drift') ans = p >= 0.5 ? 'yes' : 'no';
    else ans = rng() < p ? 'yes' : 'no';
    if (mode === 'noisy' && rng() < 0.2) ans = ANSWERS[Math.floor(rng() * ANSWERS.length)];
    applyAnswer(state, step.index, ans);
  }
  throw new Error('終わらないゲームがあります');
}

const summary = {};
const perConsole = consoles.map((c) => ({ id: c.id, name: c.name, sales: c.sales, modes: {} }));
for (const mode of ['ideal', 'model', 'noisy', 'drift']) {
  let wins = 0;
  let games = 0;
  let nSum = 0;
  let weightedWins = 0;
  let weightSum = 0;
  consoles.forEach((c, ci) => {
    let w = 0;
    let n = 0;
    const confused = {};
    for (let s = 1; s <= RUNS; s++) {
      const r = play(ci, mode, s * 1000 + ci);
      if (r.win) { w++; n += r.n; } else for (const x of r.confused) confused[consoles[x].id] = (confused[consoles[x].id] || 0) + 1;
    }
    wins += w;
    games += RUNS;
    nSum += n;
    const weight = Math.log1p(c.sales ?? 0.3);
    weightedWins += (w / RUNS) * weight;
    weightSum += weight;
    perConsole[ci].modes[mode] = { rate: w / RUNS, avgN: w ? n / w : null, confused };
  });
  summary[mode] = {
    winRate: wins / games,
    avgQuestions: wins ? nSum / wins : null,
    salesWeightedWinRate: weightedWins / weightSum,
  };
}

if (asJson) {
  console.log(JSON.stringify({ summary, perConsole }, null, 2));
} else {
  const pct = (x) => `${(x * 100).toFixed(1)}%`;
  console.log(`機種 ${consoles.length} / 質問 ${questions.length} / 1機種あたり ${RUNS} 回`);
  for (const [mode, s] of Object.entries(summary)) {
    console.log(`${mode.padEnd(6)} 的中率 ${pct(s.winRate)}（販売台数で重み付け ${pct(s.salesWeightedWinRate)}） 平均 ${s.avgQuestions?.toFixed(1)} 問`);
  }
  console.log(`\n当たりにくい機種（noisy の的中率が低い順）`);
  [...perConsole]
    .sort((a, b) => a.modes.noisy.rate - b.modes.noisy.rate || a.modes.ideal.rate - b.modes.ideal.rate)
    .slice(0, WORST)
    .forEach((p) => {
      const conf = Object.entries({ ...p.modes.ideal.confused, ...p.modes.noisy.confused })
        .sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => id).join(', ');
      console.log(`  ${p.id.padEnd(14)} ideal ${pct(p.modes.ideal.rate).padStart(6)}  noisy ${pct(p.modes.noisy.rate).padStart(6)}  間違えた相手: ${conf}`);
    });
}
