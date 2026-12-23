// Avaliador só para montar a fita de exemplo (veio do protótipo). O oficial é o do motor em Python.
const R = '23456789TJQKA';
export const CATS = ['HIGH CARD', 'PAIR', 'TWO PAIR', 'THREE OF A KIND', 'STRAIGHT', 'FLUSH', 'FULL HOUSE', 'FOUR OF A KIND', 'STRAIGHT FLUSH'];
const NORMAL = [8, 7, 6, 5, 4, 3, 2, 1, 0], SMALL = [8, 7, 6, 2, 1, 5, 4, 3, 0];
export interface Mods { dead?: string; small?: boolean }

export function evaluate(all: string[], mods: Mods = {}): { cat: number; score: number } {
  const cards = all.filter(c => c[1] !== mods.dead), count = Array(13).fill(0) as number[];
  for (const c of cards) count[R.indexOf(c[0])]++;
  const desc = [...count.keys()].reverse(), of = (n: number) => desc.filter(r => count[r] >= n);
  const straight = (rs: number[]) => { for (let h = 12; h >= 3; h--) if ([0, 1, 2, 3, 4].every(k => rs.includes(h - k < 0 ? 12 : h - k))) return h; return -1; };
  const kick = (used: number[], n: number) => desc.filter(r => count[r] && !used.includes(r)).slice(0, n);
  const suit = [...'shdc'].find(s => cards.filter(c => c[1] === s).length >= 5);
  const fl = suit ? desc.filter(r => cards.includes(R[r] + suit)) : [], pairs = of(2), trips = of(3), quads = of(4);
  const find = (cat: number): number[] | null => {
    switch (cat) {
      case 8: { const h = suit ? straight(fl) : -1; return h >= 0 ? [h] : null; }
      case 7: return quads.length ? [quads[0], ...kick([quads[0]], 1)] : null;
      case 6: { const p = pairs.find(r => r !== trips[0]); return trips.length && p != null ? [trips[0], p] : null; }
      case 5: return suit ? fl.slice(0, 5) : null;
      case 4: { const h = straight(of(1)); return h >= 0 ? [h] : null; }
      case 3: return trips.length ? [trips[0], ...kick([trips[0]], 2)] : null;
      case 2: return pairs.length > 1 ? [pairs[0], pairs[1], ...kick(pairs.slice(0, 2), 1)] : null;
      case 1: return pairs.length ? [pairs[0], ...kick([pairs[0]], 3)] : null;
      default: return kick([], 5);
    }
  };
  const order = mods.small ? SMALL : NORMAL;
  for (const [i, cat] of order.entries()) {
    const k = find(cat);
    if (k) return { cat, score: [0, 1, 2, 3, 4].reduce((v, j) => v * 14 + (k[j] ?? -1) + 1, 8 - i) };
  }
  throw new Error('sem mão');
}
