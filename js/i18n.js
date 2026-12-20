// 言語ごとの文言。DOM に依存しない（ブラウザとビルドツールの両方から読む）。
// 日本語版の静的な文言は index.html にそのまま書き、英語版の静的な文言は PAGE_EN に置く。
// tools/build-share.mjs が index.html の data-i18n 属性を見て PAGE_EN に置き換え、en/index.html を作る。

const plural = (n, one, many) => (n === 1 ? one : many);

export const STRINGS = {
  ja: {
    lines: {
      start: 'あなたが初めて手にしたゲーム機、ぼくが当ててみせるよ！',
      region: 'まずは、どこで手に入れたか教えて。',
      firstQuestion: 'じゃあ、質問をはじめるよ！',
      thinking: ['ふむふむ…', 'なるほど…', '見えてきたぞ…', 'うーん、どれだろう…', 'あと少しで分かりそう…'],
      guess: 'ひらめいた！ これでしょ？',
      wrong: 'くっ…！ もう少し質問させて！',
      win: 'やった！ 当たった！',
      lose: 'まいった…！ 正解を教えて。',
      loadError: 'うわっ、データが読めなかった…',
    },
    revealed: (name) => `${name}だったのか…！ 次は当てるよ。`,
    meta: (maker, year) => `${maker}・${year}年発売`,
    score: (n, g) => (g === 1 ? `${n}問で正解！` : `${n}問・${g}回目の推測で正解！`),
    wiki: { ja: 'Wikipediaで見る', en: 'Wikipedia（英語）で見る' },
  },
  en: {
    lines: {
      start: "Think of the first game console you ever owned. I'll guess it!",
      region: 'First, tell me where you got it.',
      firstQuestion: "Okay, here's my first question!",
      thinking: ['Hmm…', 'I see…', "It's coming to me…", 'Which one could it be…', 'Almost there…'],
      guess: 'Got it! Is it this one?',
      wrong: 'Argh…! Let me ask a few more!',
      win: 'Yes! I got it!',
      lose: 'You win…! Tell me the answer.',
      loadError: "Whoops, I couldn't load my data…",
    },
    revealed: (name) => `So it was the ${name}…! I'll get it next time.`,
    meta: (maker, year) => `${maker} · ${year}`,
    score: (n, g) => {
      const q = plural(n, 'question', 'questions');
      return g === 1 ? `Got it in ${n} ${q}!` : `Got it in ${n} ${q}, on guess #${g}!`;
    },
    wiki: { en: 'Read on Wikipedia' },
  },
};

// 機種名・メーカー・コメント・質問文を言語に合わせて取り出す
export function localized(obj, key, lang) {
  return lang === 'en' ? (obj[`${key}_en`] ?? obj[key]) : obj[key];
}

// 英語版ページ（en/index.html）の <head> と静的な文言
export const HEAD_EN = {
  title: "I'll Guess Your First Console",
  description: 'Answer a few questions and Hajime will guess the very first game console you owned.',
};

// {count} は機種数の <span> に置き換わる。値は HTML として埋め込むので、タグを書かないこと（< > & は使わない）。
export const PAGE_EN = {
  'logo-main': "I'll Guess Your ",
  'logo-accent': 'First Console',
  loading: 'Loading data…',
  'start-lead': 'Think of the first game console that was truly yours.',
  'start-note': 'Bought it yourself, got it as a gift, or a hand-me-down: all count. Home consoles, handhelds and even a few home computers: I pick from {count} systems worldwide.',
  'start-btn': 'Start',
  'region-q': 'Where did you get that console?',
  'region-jp': 'Japan',
  'region-na': 'North America',
  'region-eu': 'Europe',
  'region-other': 'Somewhere else',
  'meter-label': "Hajime's confidence",
  'ans-yes': 'Yes',
  'ans-probably': 'Probably',
  'ans-unknown': "Don't know",
  'ans-probablyNot': 'Probably not',
  'ans-no': 'No',
  undo: 'Go back one question',
  'guess-label': 'Your first game console is…',
  'btn-correct': "That's it!",
  'btn-wrong': 'Nope',
  'win-label': 'Your first game console',
  share: 'Share on X',
  restart: 'Play again',
  'lose-lead': 'Tell me the right answer. It is only used for your share post and is never sent anywhere.',
  'lose-maybe': 'Was it one of these?',
  'lose-search-label': 'Not in the list? Search',
  'lose-search-ph': 'Part of the name (e.g. Saturn)',
  'lose-label': 'The answer was',
  'load-error': "Couldn't load the data. Please reload the page.",
  'file-lead': "This page doesn't work when opened directly as a file (file://). Please open it through a local server.",
  'file-sub': 'For example, open a terminal in the site folder and run:',
  'file-note': 'Then open http://localhost:8000/en/ in your browser.',
  footer: 'The console data may contain errors. Product names are trademarks of their respective owners. This is an unofficial fan-made joke site with no affiliation to any of these companies.',
  'lang-switch': '日本語',
};
