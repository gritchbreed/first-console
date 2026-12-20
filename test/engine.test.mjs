import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  parseTags, evalCondition, questionProb, priorWeight, createGame, applyAnswer, nextStep,
  rejectGuess, acceptGuess, chooseQuestion, entropy, expectedEntropy, CONFIG, createRng,
  questionsForLang,
} from '../js/engine.js';

const A = { id: 'a', name: 'テスト機A', year: { jp: 1990 }, end: 1999, type: 'home', media: ['cartridge'], origin: 'jp', sales: 10, tags: ['x', 'y:0.5'] };
const B = { id: 'b', name: 'テスト機2', year: { na: 2000 }, end: 2009, type: 'handheld', media: ['disc'], origin: 'us', sales: null, tags: [] };

test('parseTags は強さ付きタグを読む', () => {
  const m = parseTags(['x', 'y:0.5']);
  assert.equal(m.get('x'), 1);
  assert.equal(m.get('y'), 0.5);
});

test('evalCondition: tag / attr / era / nameHasDigit / any / all / not / w', () => {
  assert.equal(evalCondition({ tag: 'x' }, A), 1);
  assert.equal(evalCondition({ tag: 'y' }, A), 0.5);
  assert.equal(evalCondition({ tag: 'z' }, A), 0);
  assert.equal(evalCondition({ attr: 'media', eq: 'cartridge' }, A), 1);
  assert.equal(evalCondition({ attr: 'origin', ne: 'jp' }, A), 0);
  assert.equal(evalCondition({ attr: 'type', in: ['handheld', 'hybrid'] }, B), 1);
  assert.equal(evalCondition({ era: [1990, 1994] }, A, { region: 'jp' }), 0.5);
  assert.equal(evalCondition({ era: [2010, 2020] }, A, { region: 'jp' }), 0);
  assert.equal(evalCondition({ nameHasDigit: true }, B), 1);
  assert.equal(evalCondition({ nameHasDigit: true }, A), 0);
  assert.equal(evalCondition({ any: [{ tag: 'z' }, { tag: 'y' }] }, A), 0.5);
  assert.equal(evalCondition({ all: [{ tag: 'x' }, { tag: 'y' }] }, A), 0.5);
  assert.equal(evalCondition({ not: { tag: 'x' } }, A), 0);
  assert.equal(evalCondition({ tag: 'x', w: 0.6 }, A), 0.6);
  assert.throws(() => evalCondition({ foo: 1 }, A));
});

test('questionProb は p を補間し、上下限で切り、overrides を優先する', () => {
  const q = { when: { tag: 'y' }, p: [0.9, 0.1] };
  assert.ok(Math.abs(questionProb(q, A) - 0.5) < 1e-9);
  assert.equal(questionProb({ when: { tag: 'x' }, p: [1, 0] }, A), CONFIG.pMax);
  assert.equal(questionProb({ when: { tag: 'x' }, p: [1, 0] }, B), CONFIG.pMin);
  assert.equal(questionProb({ ...q, overrides: { a: 0.7 } }, A), 0.7);
});

test('priorWeight は販売台数と地域で重み付けする', () => {
  assert.ok(priorWeight(A, 'jp') > priorWeight(B, 'jp'));
  assert.ok(priorWeight(B, 'na') > priorWeight(B, 'jp'));
  assert.ok(priorWeight(B, 'other') > priorWeight(B, 'jp'));
  // prior の倍率で見込みを下げられる
  assert.ok(Math.abs(priorWeight({ ...A, prior: 0.4 }, 'jp') - priorWeight(A, 'jp') * 0.4) < 1e-12);
});

test('entropy と expectedEntropy', () => {
  assert.equal(entropy([0.5, 0.5]), 1);
  assert.ok(Math.abs(expectedEntropy([0.5, 0.5], [1, 0]) - 0) < 1e-9);
  assert.ok(Math.abs(expectedEntropy([0.5, 0.5], [0.5, 0.5]) - 1) < 1e-9);
});

test('createRng は同じ seed で同じ列を返す', () => {
  const r1 = createRng(5);
  const r2 = createRng(5);
  for (let i = 0; i < 5; i++) assert.equal(r1(), r2());
});

const consoles = [A, B, { ...A, id: 'c', name: 'テスト機C', tags: [] }];
const questions = [
  { id: 'q1', text: 'x?', when: { tag: 'x' }, p: [0.95, 0.05] },
  { id: 'q2', text: 'portable?', when: { attr: 'type', eq: 'handheld' }, p: [0.95, 0.05] },
  { id: 'q3', text: 'all', when: { attr: 'media', in: ['cartridge', 'disc'] }, p: [0.9, 0.1] },
];

test('applyAnswer: はいで当てはまる機種が上がり、わからないでは変わらない', () => {
  const s = createGame({ consoles, questions, region: 'jp', seed: 1 });
  const before = [...s.post];
  applyAnswer(s, 2, 'unknown');
  assert.deepEqual(s.post, before);
  applyAnswer(s, 0, 'yes');
  assert.ok(s.post[0] > before[0]);
  assert.ok(Math.abs(s.post.reduce((x, y) => x + y, 0) - 1) < 1e-9);
  assert.throws(() => applyAnswer(s, 1, 'maybe'));
});

test('chooseQuestion は情報のない質問を選ばない', () => {
  const s = createGame({ consoles, questions, region: 'jp', seed: 1 });
  for (let i = 0; i < 20; i++) {
    const qi = chooseQuestion(s);
    assert.notEqual(qi, 2, '全機種に同じ確率の質問は選ばれない');
  }
});

test('nextStep: 質問が尽きたら推測し、推測3回で終わる', () => {
  const s = createGame({ consoles, questions, region: 'jp', seed: 1 });
  let guesses = 0;
  for (let i = 0; i < 50; i++) {
    const step = nextStep(s);
    if (step.type === 'end') break;
    if (step.type === 'question') applyAnswer(s, step.index, 'no');
    else { guesses++; rejectGuess(s, step.index); }
  }
  assert.equal(guesses, consoles.length, '3機種しかないので3回推測して終わる');
  assert.equal(nextStep(s).type, 'end');
});

test('nextStep: 最低問数より前には推測しない', () => {
  const many = Array.from({ length: 40 }, (_, i) => ({ ...A, id: `m${i}`, name: `機${i}`, tags: [`t${i}`] }));
  const qs = many.map((c, i) => ({ id: `q${i}`, text: '', when: { tag: `t${i}` }, p: [0.97, 0.03] }));
  const s = createGame({ consoles: many, questions: qs, region: 'jp', seed: 3 });
  // 正解 m0 の質問に「はい」と答えれば確信度はすぐ上がるが、最低問数までは推測しない
  applyAnswer(s, 0, 'yes');
  applyAnswer(s, 0, 'yes');
  assert.ok(s.post[0] > CONFIG.guessThreshold);
  assert.equal(nextStep(s).type, 'question');
});

test('acceptGuess は推測を記録する', () => {
  const s = createGame({ consoles, questions, region: 'jp', seed: 1 });
  acceptGuess(s, 0);
  assert.deepEqual(s.guesses, [{ index: 0, correct: true }]);
});

test('実データ: 全機種が正しく読み込め、確率が範囲内に収まる', () => {
  const cs = JSON.parse(readFileSync(new URL('../data/consoles.json', import.meta.url)));
  const qs = JSON.parse(readFileSync(new URL('../data/questions.json', import.meta.url)));
  const s = createGame({ consoles: cs, questions: qs, region: 'jp', seed: 1 });
  for (const row of s.probs) for (const p of row) assert.ok(p >= CONFIG.pMin && p <= CONFIG.pMax);
});

test('questionsForLang: locale のない質問は両方、ja/en は片方だけ', () => {
  const qs = [{ id: 'common' }, { id: 'jaonly', locale: 'ja' }, { id: 'enonly', locale: 'en' }];
  assert.deepEqual(questionsForLang(qs, 'ja').map((q) => q.id), ['common', 'jaonly']);
  assert.deepEqual(questionsForLang(qs, 'en').map((q) => q.id), ['common', 'enonly']);
  assert.deepEqual(questionsForLang(qs).map((q) => q.id), ['common', 'jaonly']);
});

test('nameHasDigit: 英語版は name_en を見る', () => {
  const c = { ...A, name: 'スーパーファミコン', name_en: 'Super NES 2' };
  assert.equal(evalCondition({ nameHasDigit: true }, c, { lang: 'ja' }), 0);
  assert.equal(evalCondition({ nameHasDigit: true }, c, { lang: 'en' }), 1);
  // name_en がなければ name に戻る
  assert.equal(evalCondition({ nameHasDigit: true }, B, { lang: 'en' }), 1);
});

test('実データ: 英語版の質問は英語の文を持ち、日本語版だけの質問は英語版に出ない', () => {
  const questions = JSON.parse(readFileSync(new URL('../data/questions.json', import.meta.url)));
  const en = questionsForLang(questions, 'en');
  const ja = questionsForLang(questions, 'ja');
  assert.ok(en.every((q) => q.text_en));
  assert.ok(ja.every((q) => q.text));
  assert.ok(!en.some((q) => q.locale === 'ja'));
  assert.ok(!ja.some((q) => q.locale === 'en'));
});
