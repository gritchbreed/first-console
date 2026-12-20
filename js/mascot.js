// マスコット「ハジメ」をドット絵の SVG として描く（このサイトのオリジナル）。
// k: 輪郭 / b: 体 / d: 体の影 / w: 白目 / e: 黒目 / r: ほっぺ / m: 口 / a: アンテナの玉

const BASE = [
  '......aa......',
  '......kk......',
  '....kkkkkk....',
  '...kbbbbbbk...',
  '..kbbbbbbbbk..',
  '.kbbbbbbbbbbk.',
  '.kbbwwbbwwbbk.',
  '.kbbEEbbEEbbk.',
  '.kbrbbbbbbrbk.',
  '.kbbbMMMMbbbk.',
  '.kdbbbbbbbbdk.',
  '..kddbbbbddk..',
  '...kk.kk.kk...',
];

const FACES = {
  normal: { eyes: '.kbbwebbwebbk.', mouth: '.kbbbbmmbbbbk.' },
  think: { eyes: '.kbbewbbewbbk.', mouth: '.kbbbbbmmbbbk.' },
  happy: { eyes: '.kbbkkbbkkbbk.', mouth: '.kbbbmbbmbbbk.', mouth2: '.kdbbbmmbbbdk.' },
  sad: { eyes: '.kbbwebbwebbk.', mouth: '.kbbbbmmbbbbk.', mouth2: '.kdbbmbbmbbdk.' },
  surprise: { eyes: '.kbbeebbeebbk.', mouth: '.kbbbbmmbbbbk.', mouth2: '.kdbbbmmbbbdk.' },
};

const COLORS = {
  k: '#1b1b33',
  b: '#ffd23f',
  d: '#e0a92a',
  w: '#ffffff',
  e: '#1b1b33',
  r: '#ff8fa3',
  m: '#1b1b33',
  a: '#ff5d73',
};

export function mascotRows(face = 'normal') {
  const f = FACES[face] ?? FACES.normal;
  return BASE.map((row, i) => {
    if (i === 6 && face === 'happy') return '.kbbbbbbbbbbk.';
    if (i === 7) return f.eyes;
    if (i === 9) return f.mouth;
    if (i === 10 && f.mouth2) return f.mouth2;
    return row;
  });
}

const NS = 'http://www.w3.org/2000/svg';

export function createMascot(doc, face = 'normal') {
  const rows = mascotRows(face);
  const svg = doc.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${rows[0].length} ${rows.length}`);
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'ハジメ');
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      const color = COLORS[ch];
      if (!color) return;
      const r = doc.createElementNS(NS, 'rect');
      r.setAttribute('x', x);
      r.setAttribute('y', y);
      r.setAttribute('width', 1);
      r.setAttribute('height', 1);
      r.setAttribute('fill', color);
      svg.appendChild(r);
    });
  });
  return svg;
}

// 文字列としての SVG（ファビコンや OGP 画像の生成用）
export function mascotSvgString(face = 'normal') {
  const rows = mascotRows(face);
  const rects = [];
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (COLORS[ch]) rects.push(`<rect x="${x}" y="${y}" width="1" height="1" fill="${COLORS[ch]}"/>`);
  }));
  return `<svg xmlns="${NS}" viewBox="0 0 ${rows[0].length} ${rows.length}" shape-rendering="crispEdges">${rects.join('')}</svg>`;
}
