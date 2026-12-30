// A ordem das mãos que o painel de ajuda mostra. Só ensina: quem decide a mão vencedora é o motor.
import type { Effect } from '../replay/events.ts';

/** Da mais forte à mais fraca, com 5 cartas de exemplo. */
export const HANDS: { name: string; cards: string[] }[] = [
  { name: 'STRAIGHT FLUSH', cards: ['9h', '8h', '7h', '6h', '5h'] },
  { name: 'FOUR OF A KIND', cards: ['Qs', 'Qh', 'Qd', 'Qc', '4h'] },
  { name: 'FULL HOUSE', cards: ['Js', 'Jd', 'Jc', '8h', '8s'] },
  { name: 'FLUSH', cards: ['Ks', 'Ts', '7s', '4s', '2s'] },
  { name: 'STRAIGHT', cards: ['9d', '8s', '7c', '6h', '5d'] },
  { name: 'THREE OF A KIND', cards: ['7h', '7s', '7c', 'Kd', '2s'] },
  { name: 'TWO PAIR', cards: ['Ah', 'Ac', '5d', '5s', '9c'] },
  { name: 'PAIR', cards: ['Td', 'Tc', 'Ks', '6h', '3d'] },
  { name: 'HIGH CARD', cards: ['Ad', 'Js', '8c', '6d', '3h'] },
];
const NORMAL = [0, 1, 2, 3, 4, 5, 6, 7, 8], SMALL = [0, 1, 2, 6, 7, 3, 4, 5, 8]; // SMALL_IS_BIG: dois pares e par acima do flush

/** Índices de HANDS, de quem ganha para quem perde, com as regras ativas. */
export function ranking(active: Effect[]): number[] {
  const order = active.includes('SMALL_IS_BIG') ? SMALL : NORMAL; return active.includes('UPSIDE_DOWN') ? [...order].reverse() : [...order];
}
/** Cartas de exemplo. Flush de naipe morto não existe: o exemplo passa para um naipe vivo. */
export function example(i: number, dead?: string): string[] {
  const { cards } = HANDS[i]; return cards.every(c => c[1] === dead) ? cards.map(c => c[0] + (dead === 'h' ? 'd' : 'c')) : cards;
}
