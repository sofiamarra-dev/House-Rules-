import type { Effect } from '../replay/events.ts';
import { token } from './tokens.ts';

export type Face = 'idle' | 'thinking' | 'bars' | 'no_signal' | Effect;
// O rosto e o peito do Dealer da Sofia em SVG. Viram textura no corpo 3D (scene/dealer.ts).
// Rostos: só duas cores, tinta sobre a tela ciano, em formas cheias. Coordenadas com o centro da tela em 0,0 (±31 × ±19).
const ink = (d: string) => `<path d="${d}" fill="var(--ink)" stroke="none"/>`, lit = (d: string) => `<path d="${d}" fill="var(--cyan)" stroke="none"/>`;
const disc = (x: number, y: number, r: number, c = 'ink') => `<circle cx="${x}" cy="${y}" r="${r}" fill="var(--${c})" stroke="none"/>`;
const flip = (s: string) => `<g transform="scale(-1 1)">${s}</g>`, both = (s: string) => s + flip(s);
const EVIL = ink('M-28 -15L-5 -6Q-7 3 -16 3Q-26 2 -28 -15Z') + lit('M-15 -7Q-12 -3 -15 1Q-18 -3 -15 -7Z'); // olho esquerdo, com pupila em fenda
const GRIN = ink('M-25 4Q0 12 25 4Q21 18 0 18Q-21 18 -25 4Z') + lit('M-20 7.4Q0 13 20 7.4L16 13L11.5 9.4L7.5 14.6L3.5 10.2L0 15.4L-3.5 10.2L-7.5 14.6L-11.5 9.4L-16 13Z');
// um rosto por regra; o de repouso é o sorriso do desenho da Sofia
const FACES: Partial<Record<Face, string>> = {
  idle: both(EVIL) + GRIN,
  // PLAYS OPEN: olhos arregalados, viu tudo
  OPEN_HAND: both(disc(-15, -6, 11) + disc(-15, -6, 7.5, 'cyan') + disc(-14, -6, 3.5)) + GRIN,
  // EXTRA CARD: abre um terceiro olho na testa
  THIRD_CARD: both(`<g transform="translate(-2 1)">${EVIL}</g>`) + ink('M0 -19Q8 -11 0 -1Q-8 -11 0 -19Z') + disc(0, -10.5, 2.6, 'cyan') + GRIN,
  // DEAD SUIT: vira caveira
  DEAD_SUIT: both(ink('M-25 -10Q-22 -17 -13 -15Q-5 -13 -6 -5Q-8 3 -16 2Q-26 1 -25 -10Z') + disc(-14, -6, 2, 'cyan')) + ink('M0 -3L4 4H-4Z') + ink('M-18 7H18Q18 18 10 18H-10Q-18 18 -18 7Z') + [-12, -6, 0, 6, 12].map(x => lit(`M${x - 2.2} 7H${x + 2.2}V14Q${x} 16.5 ${x - 2.2} 14Z`)).join(''),
  // LOWEST WINS: a cara de sempre, de cabeça para baixo
  UPSIDE_DOWN: `<g transform="rotate(180)">${both(EVIL)}${GRIN}</g>`,
  // PAIRS BEAT FLUSHES: um olho enorme e um miúdo, sorriso torto
  SMALL_IS_BIG: disc(-14, -4, 13) + disc(-14, -4, 9, 'cyan') + disc(-11, -4, 4.5) + ink('M10 -9L24 -13Q23 -4 17 -4Q11 -4 10 -9Z') + ink('M-10 12Q12 13 26 1Q25 17 6 18Q-6 18 -10 12Z') + lit('M-3 13.4Q13 12 22 5.5L19 11L15.5 9.8L12 14.5L8.5 12.4L4.5 16L1.5 13.4Z'),
  // BET LIMIT: pálpebra baixa e dentes cerrados, daqui não passa
  BET_LID: both(ink('M-28 -11H-5V-7Q-6 2 -16 2Q-26 2 -28 -11Z') + lit('M-21 -7H-11Q-12 -1.5 -16 -1.5Q-20 -1.5 -21 -7Z') + disc(-16, -6, 2.4)) + ink('M-22 6H22V17H-22Z') + [-16.5, -8.3, 0, 8.3, 16.5].map(x => lit(`M${x - 3.2} 8H${x + 3.2}V11H${x - 3.2}ZM${x - 3.2} 12.2H${x + 3.2}V15H${x - 3.2}Z`)).join(''),
  // TAX: fichas no lugar dos olhos
  TABLE_TAX: both(disc(-15, -6, 11) + [0, 60, 120, 180, 240, 300].map(d => `<rect x="-16.8" y="-16.5" width="3.6" height="4" transform="rotate(${d} -15 -6)" fill="var(--cyan)" stroke="none"/>`).join('') + disc(-15, -6, 5, 'cyan') + ink('M-15 -9.5L-12 -6L-15 -2.5L-18 -6Z')) + GRIN,
  // WANTED: um olho na mira, o outro cerrado
  BOUNTY: disc(-15, -5, 12) + disc(-15, -5, 8.5, 'cyan') + ink('M-16.3 -19H-13.7V9H-16.3ZM-29 -6.3H-1V-3.7H-29Z') + disc(-15, -5, 3) + ink('M29 -13L6 -4Q15 0 22 -2Q28 -4 29 -13Z') + ink('M-14 13Q8 5 24 8Q22 17 6 17Q-8 18 -14 13Z') + lit('M-7 12.8Q8 8 19 9.6L15 13.4L11 10.6L7 14.4L3 11.4L-1 14.8Z'),
  no_signal: '<path d="M-18 1H18" fill="none" stroke="var(--muted)" stroke-width="4"/>',
};
/** Área visível da tela, na unidade do desenho. */
export const SCREEN_W = 71, SCREEN_H = 52;
export const BARS = ['paper', 'cyan', 'ok', 'npc-vera', 'suit-red', 'npc-iris'];
const svg = (box: string, w: number, h: number, body: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${box}">${body}</svg>`.replace(/var\(--([\w-]+)\)/g, (_, name: string) => token(name)))}`;
export const faceUrl = (f: Face) => {
  const x = -SCREEN_W / 2, y = -SCREEN_H / 2, bars = BARS.map((c, i) => `<rect x="${x + i * SCREEN_W / 6}" y="${y}" width="${SCREEN_W / 6 + .5}" height="${SCREEN_H}" fill="var(--${c})"/>`).join('');
  return svg(`${x} ${y} ${SCREEN_W} ${SCREEN_H}`, 852, 624, f === 'bars' ? bars : `<rect x="${x}" y="${y}" width="${SCREEN_W}" height="${SCREEN_H}" fill="var(--${f === 'no_signal' ? 'screen' : 'cyan'})"/>${FACES[f] ?? ''}`);
};
/** Colete, camisa e lapelas. Origem na borda da mesa, centro do corpo. */
export const chestUrl = () => svg('-32 -58 64 124', 512, 992, `<g stroke="var(--ink)" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"><rect x="-40" y="-70" width="80" height="150" fill="var(--wine)"/>
  <path d="M-13 -58L0 -26L13 -58Z" fill="var(--paper)"/><path d="M-26 -50L-12 -58L0 -26L-9 -17ZM26 -50L12 -58L0 -26L9 -17Z" fill="var(--suit-red)" fill-opacity=".5"/><path d="M0 -24V60" fill="none"/>
  ${[-14, -3, 8].map(y => `<circle cx="5" cy="${y}" r="2.1" fill="var(--paper)" stroke="none"/>`).join('')}</g>`);
