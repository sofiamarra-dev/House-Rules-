// A audiência do programa (pedido da Sofia, 29/12, em teste). Conta feita no front, só com as jogadas que já vêm nas mensagens.
import type { ActionKind, Payloads } from './events.ts';

/** `value` vai de 0 a 100; `last` e `times` contam a mesma jogada repetida; `bold` = apostou nesta mão. */
export interface Audience { value: number; last: ActionKind | null; times: number; bold: boolean; ending: 'escaped' | 'off_air' | null }
export const START = 50;
export const newAudience = (value = START): Audience => ({ value, last: null, times: 0, bold: false, ending: null });

const BIG_BLIND = 20;
const POINTS: Record<ActionKind, number> = { all_in: 20, raise: 7, bet: 5, call: 2, check: -2, fold: -4 };
const clamp = (v: number) => Math.max(0, Math.min(100, v));

/** Uma jogada do jogador. Repetir enjoa: o ganho divide pelas vezes seguidas, a perda cresce até o triplo. */
export function played(a: Audience, p: Payloads['action']): Audience {
  const kind = p.amount && !p.stack ? 'all_in' : p.kind, times = a.last === kind ? a.times + 1 : 1, base = POINTS[kind];
  return { ...a, value: clamp(a.value + (base > 0 ? base / times : base * Math.min(3, times))), last: kind, times, bold: a.bold || kind === 'all_in' || kind === 'raise' || kind === 'bet' };
}
/** Fim da mão: `won` é o que o jogador levou. É só aqui que o episódio pode acabar. */
export function handOver(a: Audience, won: number, shown: boolean, hit: boolean): Audience {
  const gain = won ? 5 + Math.min(20, won / BIG_BLIND / 4) + (!shown && a.bold ? 6 : 0) /* levou na pressão, sem mostrar */ + (hit ? 10 : 0) /* com uma regra contra ele */ : 0, value = clamp(a.value + gain);
  return { ...a, value, ending: value >= 100 ? 'escaped' : value <= 0 ? 'off_air' : null };
}
/** Mão nova: depois de um final, ou a cada partida, começa outro episódio. */
/** Partida curta, para não cansar (pedido da Sofia, 29/12). A posição sai do número da mão, que não zera. */
export const HANDS_PER_GAME = 10, handOf = (hand: number) => (hand - 1) % HANDS_PER_GAME + 1;
export const nextHand = (a: Audience, hand: number): Audience => a.ending || handOf(hand) === 1 ? newAudience() : { ...a, bold: false };
