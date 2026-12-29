import type { Effect } from '../replay/events.ts';

// Ícones das regras (pedido da Sofia, 29/12): cartas e fichas que mostram o que a regra faz. Coroa é sempre "quem ganha".
// Só pares de coordenadas absolutas (M, L, C, Z), para girar e mudar de lugar com `at`. Grade de 100 × 100.
const at = (d: string, x: number, y: number, k = 1, deg = 0) => { const c = Math.cos(deg * Math.PI / 180) * k, s = Math.sin(deg * Math.PI / 180) * k; return d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, a, b) => `${+(x + a * c - b * s).toFixed(2)} ${+(y + a * s + b * c).toFixed(2)}`); };
const box = (w: number, h: number, r: number) => { const a = w / 2, b = h / 2; return `M${r - a} ${-b}L${a - r} ${-b}C${a} ${-b} ${a} ${-b} ${a} ${r - b}L${a} ${b - r}C${a} ${b} ${a} ${b} ${a - r} ${b}L${r - a} ${b}C${-a} ${b} ${-a} ${b} ${-a} ${b - r}L${-a} ${r - b}C${-a} ${-b} ${-a} ${-b} ${r - a} ${-b}Z`; };
const ring = (r: number) => { const k = +(r * .552).toFixed(2); return `M0 ${-r}C${k} ${-r} ${r} ${-k} ${r} 0C${r} ${k} ${k} ${r} 0 ${r}C${-k} ${r} ${-r} ${k} ${-r} 0C${-r} ${-k} ${-k} ${-r} 0 ${-r}Z`; };
/** Naipes e coroa, centrados na origem, com cerca de 20 de lado. */
export const SHAPES = {
  spade: 'M0 -11C3 -6 11 -2 11 4C11 9 5 10 2 6L5 12L-5 12L-2 6C-5 10 -11 9 -11 4C-11 -2 -3 -6 0 -11Z',
  heart: 'M0 11C-4 6 -11 2 -11 -4C-11 -11 -3 -12 0 -6C3 -12 11 -11 11 -4C11 2 4 6 0 11Z',
  diamond: 'M0 -12C2 -7 6 -3 10 0C6 3 2 7 0 12C-2 7 -6 3 -10 0C-6 -3 -2 -7 0 -12Z',
  club: 'M0 -12C6 -12 7 -6 4 -3C9 -5 12 -1 11 3C10 8 4 8 2 5L5 12L-5 12L-2 5C-4 8 -10 8 -11 3C-12 -1 -9 -5 -4 -3C-7 -6 -6 -12 0 -12Z',
  crown: 'M-18 10L-20 -8L-9 0L0 -11L9 0L20 -8L18 10Z',
};
const TWO = 'M-9 -5C-9 -15 9 -15 9 -5C9 1 1 3 -1 6L9 6L9 12L-9 12L-9 6C-9 0 3 -1 3 -5C3 -8 -3 -8 -3 -5Z', SEVEN = 'M-9 -12L9 -12L9 -7L1 12L-6 12L1 -6L-9 -6Z';
const ACE = 'M-3 -12L3 -12L10 12L4 12L2 6L-2 6L-4 12L-10 12ZM0 -4L-1 1L1 1Z', KING = 'M-9 -12L-3 -12L-3 -3L4 -12L11 -12L3 -1L11 12L4 12L-1 4L-3 6L-3 12L-9 12Z', PLUS = 'M-4 -12L4 -12L4 -4L12 -4L12 4L4 4L4 12L-4 12L-4 4L-12 4L-12 -4L-4 -4Z';
const { spade, heart, diamond, club, crown } = SHAPES;
/** Carta cheia, com o desenho vazado. */
const card = (x: number, y: number, w: number, h: number, art: string, k: number, deg = 0) => at(box(w, h, 5), x, y, 1, deg) + at(art, x, y, k, deg);
/** Ficha de lado, com os dois cortes da borda. */
const slab = (x: number, y: number, w: number) => at(box(w, 11, 4), x, y) + at(box(6, 5, 1), x - w * .24, y) + at(box(6, 5, 1), x + w * .24, y);
const pile = (x: number, y: number, w: number, n: number) => Array.from({ length: n }, (_, i) => slab(x, y - i * 13, w)).join('');

/** `solid` e `soft` são preenchidos (evenodd; `soft` mais fraco) e `line` é traço de 7. */
export const ART: Record<Effect, { solid: string; soft?: string; line?: string }> = {
  // PLAYS OPEN: um olho lê as duas cartas abertas
  OPEN_HAND: { solid: card(27, 68, 38, 54, spade, 1.15, -7) + card(73, 68, 38, 54, heart, 1.15, 7) + at(ring(7), 50, 18), line: 'M22 18C34 0 66 0 78 18C66 36 34 36 22 18Z' },
  // EXTRA CARD: duas cartas e mais uma
  THIRD_CARD: { soft: card(16, 60, 27, 44, spade, .8) + card(47, 60, 27, 44, club, .8), solid: card(80, 46, 36, 60, PLUS, 1.05) },
  // DEAD SUIT: a carta com o naipe riscado
  DEAD_SUIT: { solid: '', soft: at(spade, 50, 50, 2.3), line: at(box(66, 90, 9), 50, 50) + 'M6 88L94 12' },
  // LOWEST WINS: o 2 leva a coroa, no meio do ás e do rei
  UPSIDE_DOWN: { solid: at(crown, 50, 15) + card(50, 64, 42, 64, TWO, 1.55), soft: card(13, 76, 25, 40, ACE, .8) + card(87, 76, 25, 40, KING, .8) },
  // PAIRS BEAT FLUSHES: o par coroado, em cima das cinco cartas do mesmo naipe
  SMALL_IS_BIG: { solid: at(crown, 50, 10, .8) + card(30, 46, 35, 48, SEVEN, 1.2) + card(70, 46, 35, 48, SEVEN, 1.2), soft: [10, 30, 50, 70, 90].map(x => card(x, 87, 17, 25, heart, .5)).join('') },
  // BET LIMIT: a aposta sobe e bate no teto
  BET_LID: { solid: at(box(96, 13, 3), 50, 9) + pile(32, 92, 50, 4), line: 'M80 94L80 34M64 50L80 34L96 50' },
  // TAX: a ficha sai do jogador e vai para o pote
  TABLE_TAX: { solid: at(ring(23), 25, 27) + at(ring(15), 25, 27) + at(diamond, 25, 27, .85), line: 'M58 20C72 20 79 26 79 44M66 34L79 47L92 34', soft: pile(79, 93, 36, 3) + pile(38, 93, 36, 2) },
  // WANTED: o jogador na mira, com a recompensa ao lado
  BOUNTY: { solid: at(ring(11), 42, 33) + 'M22 65C22 42 62 42 62 65C52 73 32 73 22 65Z' + pile(82, 92, 32, 2), line: at(ring(33), 42, 43) + 'M42 2L42 14M42 72L42 84M2 43L13 43M71 43L82 43' },
};
/** SVG com currentColor: a cor vem de quem usa. `tape` dá a imagem de fita (cor separada e uma faixa fora do lugar), só para tamanhos grandes. */
export const icon = (e: Effect, tape = false) => {
  const a = ART[e], soft = a.soft ? `<path opacity=".5" d="${a.soft}"/>` : '', main = `<path d="${a.solid}"/>${a.line ? `<path d="${a.line}" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>` : ''}`, one = soft + main;
  const id = `tape-${e}`, open = '<svg viewBox="-3 -3 106 106" fill="currentColor" fill-rule="evenodd" aria-hidden="true">';
  if (!tape) return `${open}${one}</svg>`;
  return `${open}<clipPath id="${id}a"><path d="M-9 -9H109V57H-9ZM-9 64H109V109H-9Z"/></clipPath><clipPath id="${id}b"><path d="M-9 57H109V64H-9Z"/></clipPath><g style="color:var(--suit-red)" transform="translate(-2.4 0)">${main}</g><g style="color:var(--cyan)" transform="translate(2.4 0)">${main}</g><g clip-path="url(#${id}a)">${one}</g><g clip-path="url(#${id}b)"><g transform="translate(5 0)">${one}</g></g></svg>`;
};
