import type { Effect } from '../replay/events.ts';
import { creature } from './dealer-faces.ts';
import { token } from './tokens.ts';

export type Face = 'idle' | 'thinking' | 'bars' | 'no_signal' | Effect;
// O rosto e o peito do Dealer da Sofia em SVG. Viram textura no corpo 3D (scene/dealer.ts).
// Sem regra, o sorriso do desenho dela: tinta sobre a tela ciano. Com regra, as criaturas no escuro de dealer-faces.ts. Coordenadas com o centro da tela em 0,0 (±31 × ±19).
const ink = (d: string) => `<path d="${d}" fill="var(--ink)" stroke="none"/>`, lit = (d: string) => `<path d="${d}" fill="var(--cyan)" stroke="none"/>`;
const flip = (s: string) => `<g transform="scale(-1 1)">${s}</g>`, both = (s: string) => s + flip(s);
const EVIL = ink('M-28 -15L-5 -6Q-7 3 -16 3Q-26 2 -28 -15Z') + lit('M-15 -7Q-12 -3 -15 1Q-18 -3 -15 -7Z'); // olho esquerdo, com pupila em fenda
const GRIN = ink('M-25 4Q0 12 25 4Q21 18 0 18Q-21 18 -25 4Z') + lit('M-20 7.4Q0 13 20 7.4L16 13L11.5 9.4L7.5 14.6L3.5 10.2L0 15.4L-3.5 10.2L-7.5 14.6L-11.5 9.4L-16 13Z');
// os rostos sem regra; o de repouso é o sorriso do desenho da Sofia
const FACES: Partial<Record<Face, string>> = {
  idle: both(EVIL) + GRIN,
  no_signal: '<path d="M-18 1H18" fill="none" stroke="var(--muted)" stroke-width="4"/>',
};
/** Os rostos foram desenhados com folga em volta; aqui crescem até perto da moldura (pedido da Sofia, 29/12). */
const fill = (f: Face) => f === 'no_signal' ? FACES[f] ?? '' : `<g transform="scale(1.17 1.29)">${FACES[f] ?? ''}</g>`;
/** Área visível da tela, na unidade do desenho. */
export const SCREEN_W = 71, SCREEN_H = 52;
export const RULED: Effect[] = ['OPEN_HAND', 'THIRD_CARD', 'DEAD_SUIT', 'UPSIDE_DOWN', 'SMALL_IS_BIG', 'BET_LID', 'TABLE_TAX', 'BOUNTY'];
export const BARS = ['paper', 'cyan', 'ok', 'npc-vera', 'suit-red', 'npc-iris'];
const svg = (box: string, w: number, h: number, body: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${box}">${body}</svg>`.replace(/var\(--([\w-]+)\)/g, (_, name: string) => token(name)))}`;
export const faceUrl = (f: Face, wide = false) => {
  const x = -SCREEN_W / 2, y = -SCREEN_H / 2, bars = BARS.map((c, i) => `<rect x="${x + i * SCREEN_W / 6}" y="${y}" width="${SCREEN_W / 6 + .5}" height="${SCREEN_H}" fill="var(--${c})"/>`).join('');
  if (RULED.includes(f as Effect)) return svg(`${x} ${y} ${SCREEN_W} ${SCREEN_H}`, 852, 624, creature(f as Effect, wide));
  return svg(`${x} ${y} ${SCREEN_W} ${SCREEN_H}`, 852, 624, f === 'bars' ? bars : `<rect x="${x}" y="${y}" width="${SCREEN_W}" height="${SCREEN_H}" fill="var(--${f === 'no_signal' ? 'screen' : 'cyan'})"/>${fill(f)}`);
};
/** Colete, camisa e lapelas. Origem na borda da mesa, centro do corpo. */
export const chestUrl = () => svg('-32 -58 64 124', 512, 992, `<g stroke="var(--ink)" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"><rect x="-40" y="-70" width="80" height="150" fill="var(--wine)"/>
  <path d="M-13 -58L0 -26L13 -58Z" fill="var(--paper)"/><path d="M-26 -50L-12 -58L0 -26L-9 -17ZM26 -50L12 -58L0 -26L9 -17Z" fill="var(--suit-red)" fill-opacity=".5"/><path d="M0 -24V60" fill="none"/>
  ${[-14, -3, 8].map(y => `<circle cx="5" cy="${y}" r="2.1" fill="var(--paper)" stroke="none"/>`).join('')}</g>`);
