// 画面の状態管理と描画。ユーザー入力や URL 由来の値は textContent でのみ表示する。
import {
  createGame, nextStep, applyAnswer, rejectGuess, acceptGuess, ranking, topCandidate,
  questionCount, releaseYear, questionsForLang,
} from './engine.js';
import { shareText, shareUrl, intentUrl, wikiLink } from './share.js';
import { createMascot } from './mascot.js';
import { STRINGS, localized } from './i18n.js';

const $ = (id) => document.getElementById(id);
const SCREENS = ['start', 'region', 'question', 'guess', 'win', 'lose', 'error'];

let consoles = [];
let questions = [];
let state = null;
let actions = []; // ひとつ前に戻るための操作ログ
let setup = null; // { region, seed }
let current = null; // nextStep の結果
let losePick = null;
let busy = false; // 「ちがう」の後の演出中は操作を受け付けない

// 言語は <html lang> で決める（en/index.html は tools/build-share.mjs が生成する）
const LANG = document.documentElement.lang === 'en' ? 'en' : 'ja';
const T = STRINGS[LANG];
const LINES = T.lines;
const nameOf = (c) => localized(c, 'name', LANG);

function show(name) {
  for (const s of SCREENS) $(`screen-${s}`).hidden = s !== name;
}

function say(text, face = 'normal') {
  $('bubble').textContent = text;
  const m = $('mascot');
  m.replaceChildren(createMascot(document, face));
  m.classList.remove('bounce');
  void m.offsetWidth; // アニメーションをやり直す
  m.classList.add('bounce');
}

function metaText(c) {
  return T.meta(localized(c, 'maker', LANG), releaseYear(c, setup?.region));
}

// Wikipedia へのリンク。記事がなければ隠す。href と textContent だけを設定する。
function renderWiki(prefix, c) {
  const link = wikiLink(c.wiki, LANG);
  const a = $(`${prefix}-wiki-link`);
  $(`${prefix}-wiki`).hidden = !link;
  if (!link) {
    a.removeAttribute('href');
    return;
  }
  a.href = link.url;
  a.textContent = T.wiki[link.lang];
  if (link.lang !== LANG) a.hreflang = link.lang;
  else a.removeAttribute('hreflang');
}

function start() {
  losePick = null;
  show('region');
  say(LINES.region);
}

function begin(region) {
  setup = { region, seed: (Math.random() * 2 ** 31) >>> 0 };
  actions = [];
  state = createGame({ consoles, questions, region, seed: setup.seed, lang: LANG });
  advance();
}

// 操作ログから状態を作り直す（ひとつ前に戻る用）
function replay() {
  state = createGame({ consoles, questions, region: setup.region, seed: setup.seed, lang: LANG });
  for (const a of actions) {
    if (a.type === 'answer') {
      nextStep(state); // 乱数の消費をそろえる
      applyAnswer(state, a.qi, a.answer);
    } else if (a.type === 'reject') {
      rejectGuess(state, a.ci);
    }
  }
}

function advance() {
  current = nextStep(state);
  if (current.type === 'question') renderQuestion();
  else if (current.type === 'guess') renderGuess();
  else renderLose();
}

function renderQuestion() {
  const n = questionCount(state) + 1;
  $('qnum').textContent = `Q.${n}`;
  $('question-text').textContent = localized(questions[current.index], 'text', LANG);
  const top = topCandidate(state);
  const conf = top >= 0 ? state.post[top] : 0;
  $('meter-fill').style.width = `${Math.round(conf * 100)}%`;
  $('btn-undo').hidden = !actions.some((a) => a.type === 'answer');
  show('question');
  const lines = LINES.thinking;
  if (n === 1) say(LINES.firstQuestion);
  else say(lines[Math.min(lines.length - 1, Math.floor(conf * lines.length))], 'think');
}

function renderGuess() {
  const c = consoles[current.index];
  $('guess-name').textContent = nameOf(c);
  $('guess-meta').textContent = metaText(c);
  show('guess');
  say(LINES.guess, 'surprise');
}

function renderWin(ci) {
  const c = consoles[ci];
  const n = questionCount(state);
  const g = state.guesses.length;
  $('win-name').textContent = nameOf(c);
  $('win-meta').textContent = metaText(c);
  $('win-comment').textContent = localized(c, 'comment', LANG);
  $('win-score').textContent = T.score(n, g);
  renderWiki('win', c);
  show('win');
  say(LINES.win, 'happy');
}

function choiceButton(c) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'chip';
  b.textContent = nameOf(c);
  b.addEventListener('click', () => pickLose(c));
  return b;
}

function renderLose() {
  const guessed = new Set(state.guesses.map((g) => g.index));
  const cands = ranking(state, 8).filter((r) => !guessed.has(r.i)).slice(0, 5);
  $('lose-candidates').replaceChildren(...cands.map((r) => choiceButton(consoles[r.i])));
  $('lose-search').value = '';
  $('lose-results').replaceChildren();
  $('lose-picked').hidden = true;
  losePick = null;
  show('lose');
  say(LINES.lose, 'sad');
}

function normalizeName(s) {
  // 全角英数を半角に、カタカナをひらがなに、記号と空白を除いて小文字化
  return s
    .normalize('NFKC')
    .replace(/[\u30a1-\u30f6]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60))
    .replace(/[\s・（）()／/、。ー\-!！&＆]/g, '')
    .toLowerCase();
}

function searchConsoles(q) {
  const key = normalizeName(q);
  if (!key) return [];
  // 日英どちらの名前・メーカー名でも探せるようにする
  return consoles
    .filter((c) => [c.name, c.name_en, c.maker, c.maker_en, c.id].some((f) => f && normalizeName(f).includes(key)))
    .slice(0, 12);
}

function pickLose(c) {
  losePick = c;
  $('lose-name').textContent = nameOf(c);
  $('lose-meta').textContent = metaText(c);
  $('lose-comment').textContent = localized(c, 'comment', LANG);
  renderWiki('lose', c);
  $('lose-picked').hidden = false;
  say(T.revealed(nameOf(c)), 'sad');
}

function openShare({ id, name, n, g, win }) {
  const url = shareUrl(new URL('./', location.href).href, id, { n, g, win });
  const text = shareText({ name, n, g, win }, LANG);
  window.open(intentUrl(text, url, LANG), '_blank', 'noopener');
}

function bind() {
  $('btn-start').addEventListener('click', start);
  document.querySelectorAll('[data-region]').forEach((b) => b.addEventListener('click', () => begin(b.dataset.region)));
  document.querySelectorAll('[data-answer]').forEach((b) => b.addEventListener('click', () => {
    if (busy || current?.type !== 'question') return;
    actions.push({ type: 'answer', qi: current.index, answer: b.dataset.answer });
    applyAnswer(state, current.index, b.dataset.answer);
    advance();
  }));
  $('btn-undo').addEventListener('click', () => {
    if (busy) return;
    // 最後の回答と、その後の推測の失敗を取り消す
    while (actions.length && actions[actions.length - 1].type !== 'answer') actions.pop();
    actions.pop();
    replay();
    advance();
  });
  $('btn-correct').addEventListener('click', () => {
    if (busy || current?.type !== 'guess') return;
    acceptGuess(state, current.index);
    renderWin(current.index);
  });
  $('btn-wrong').addEventListener('click', () => {
    if (busy || current?.type !== 'guess') return;
    actions.push({ type: 'reject', ci: current.index });
    rejectGuess(state, current.index);
    current = nextStep(state);
    if (current.type === 'end') return renderLose();
    say(LINES.wrong, 'sad');
    busy = true;
    setTimeout(() => {
      busy = false;
      if (current.type === 'question') renderQuestion();
      else renderGuess();
    }, 900);
  });
  $('lose-search').addEventListener('input', (e) => {
    $('lose-results').replaceChildren(...searchConsoles(e.target.value).map(choiceButton));
  });
  $('btn-share-win').addEventListener('click', () => {
    const g = state.guesses.find((x) => x.correct);
    const c = consoles[g.index];
    openShare({ id: c.id, name: nameOf(c), n: questionCount(state), g: state.guesses.length, win: true });
  });
  $('btn-share-lose').addEventListener('click', () => {
    openShare({ id: losePick?.id ?? null, name: losePick ? nameOf(losePick) : null, n: questionCount(state), g: state.guesses.length, win: false });
  });
  document.querySelectorAll('[data-action="restart"]').forEach((b) => b.addEventListener('click', start));
}

// js/ からの相対パスで読む（/ と /en/ のどちらのページからでも同じファイルを指す）
async function loadJson(path) {
  const r = await fetch(new URL(path, import.meta.url));
  if (!r.ok) throw new Error(r.status);
  return r.json();
}

async function init() {
  bind();
  try {
    const [c, q] = await Promise.all([
      loadJson('../data/consoles.json'),
      loadJson('../data/questions.json'),
    ]);
    consoles = c;
    questions = questionsForLang(q, LANG);
    $('console-count').textContent = String(consoles.length);
    show('start');
    say(LINES.start);
  } catch (e) {
    console.error(e);
    show('error');
    say(LINES.loadError, 'sad');
  }
}

init();
