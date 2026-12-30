// O que a mesa mostra agora. Função pura: estado + evento = estado novo. Não decide nada do jogo.
import { handOver, newAudience, nextHand, played, type Audience } from './audience.ts';
import type { ActionKind, DealerStatus, GameEvent, Intent, Payloads, RuleInfo } from './events.ts';

export interface Seat {
  seat: number; name: string; stack: number; cards: (string | null)[];
  folded: boolean; last: string; bet: number; acted: boolean; // bet e acted valem para a rua atual
  paid: number; // o que já pôs no pote desta mão
  result: 'win' | 'lose' | null;
}
export interface Rule extends RuleInfo { handsLeft: number; active: boolean }
export interface TableState {
  seats: Seat[]; button: number; hand: number; pot: number; board: string[]; rules: Rule[];
  mine: string[]; // as cartas do jogador, que só ele vê ao clicar
  street: string; turn: { seat: number; kind: ActionKind; amount: number } | null; // rua atual e última ação dela
  dealer: { status: DealerStatus | 'idle'; intent: Intent | null; focus: number | null };
  audience: Audience; metrics: Payloads['metrics'] | null; notice: { title: string; detail: string } | null;
}
/** Assento do jogador. */
export const PLAYER = 0;
/** Tempo do jogador para escolher, em segundos. O front só mostra: quem age quando ele acaba é o motor. */
export const TURN_TIME = 15;
export const emptyState = (): TableState => ({
  seats: [], button: 0, hand: 0, pot: 0, board: [], rules: [], street: '', turn: null, mine: [],
  dealer: { status: 'idle', intent: null, focus: null }, audience: newAudience(), metrics: null, notice: null,
});
/** Quem fala agora, ou null se a rodada de apostas acabou. Acende os controles do jogador e guia o olhar do Dealer. */
export function toAct(s: TableState): number | null {
  const n = s.seats.length, top = Math.max(0, ...s.seats.map(x => x.bet)); if (!s.hand || s.notice || s.seats.filter(x => !x.folded).length < 2) return null;
  if (s.seats.some(x => x.stack > 0 && !x.cards.length)) return null; // ainda distribuindo
  const can = s.seats.filter(x => !x.folded && x.stack > 0); if (can.length < 2 && can.every(x => x.bet >= top)) return null; // o resto está all in
  const from = s.turn?.seat ?? (s.street === 'PREFLOP' ? s.button + 2 : s.button);
  for (let k = 1; k <= n; k++) { const x = s.seats[(from + k) % n]; if (!x.folded && x.stack > 0 && x.cards.length && (!x.acted || x.bet < top)) return x.seat; }
  return null;
}
/** Quanto falta para um assento pagar a aposta. */
export const toCall = (s: TableState, i: number) => Math.min(s.seats[i]?.stack ?? 0, Math.max(0, ...s.seats.map(x => x.bet)) - (s.seats[i]?.bet ?? 0));
export const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

const actionText = (a: Payloads['action']) =>
  a.kind === 'fold' || a.kind === 'check' ? a.kind.toUpperCase() : a.kind === 'all_in' ? 'ALL IN' : `${a.kind.toUpperCase()} ${fmt(a.amount)}`;

/** Quem acabou de pagar a TAX: o stack caiu no meio da mão sem que houvesse aposta. -1 se ninguém. */
export const taxed = (was: TableState | null, s: TableState) => !was || was.hand !== s.hand || s.notice ? -1 : s.seats.findIndex((x, i) => was.seats[i] && x.paid > was.seats[i].paid && x.bet === was.seats[i].bet);

export function reduce(s: TableState, e: GameEvent): TableState {
  const seat = (id: number | undefined, change: Partial<Seat> | ((x: Seat) => Partial<Seat>)) =>
    s.seats.map(x => x.seat === id ? { ...x, ...(typeof change === 'function' ? change(x) : change) } : x);

  switch (e.type) {
    case 'table_snapshot': {
      const p = e.payload, known = s.seats.length > 0;
      const back = known ? p.seats.filter(n => n.stack > 0 && s.seats.find(o => o.seat === n.seat)?.stack === 0) : [];
      const fresh = known && p.seats.every(x => x.stack === p.seats[0].stack) && s.seats.some(o => o.stack !== p.seats[0].stack);
      // no meio da mão, ficha que sumiu de um stack foi para o pote (TAX)
      const tax = (n: { seat: number; stack: number }) => s.hand && !s.notice ? Math.max(0, (s.seats.find(o => o.seat === n.seat)?.stack ?? n.stack) - n.stack) : 0;
      return {
        ...s, audience: fresh ? newAudience() : s.audience /* mesa nova, episódio novo */, button: p.button, pot: s.pot + p.seats.reduce((a, n) => a + tax(n), 0),
        seats: p.seats.map(n => ({ cards: [], folded: false, last: '', bet: 0, acted: false, result: null, ...s.seats.find(o => o.seat === n.seat), ...n, paid: (s.seats.find(o => o.seat === n.seat)?.paid ?? 0) + tax(n), ...(tax(n) ? { last: `TAX ${fmt(tax(n))}` } : {}) })),
        rules: p.active_rules.map(({ hands_left, ...r }) => ({ ...r, handsLeft: hands_left, active: true }))
          .concat(s.rules.filter(r => !r.active && !p.active_rules.some(a => a.rule_id === r.rule_id))),
        notice: fresh ? { title: 'NEW TABLE', detail: '' } : back.length ? { title: back.map(b => `${b.name.toUpperCase()} ${b.name === 'You' ? 'ARE' : 'IS'} BACK`).join(' · '), detail: '' } : s.notice,
      };
    }
    case 'hand_started': {
      const { hand, button, blinds } = e.payload, n = s.seats.length;
      const pay = (i: number) => n && i === (button + 1) % n ? blinds[0] : n && i === (button + 2) % n ? blinds[1] : 0;
      const seats = s.seats.map(x => ({ ...x, cards: [], folded: false, last: '', bet: Math.min(x.stack, pay(x.seat)), paid: Math.min(x.stack, pay(x.seat)), acted: false, result: null, stack: x.stack - Math.min(x.stack, pay(x.seat)) }));
      return { ...s, audience: nextHand(s.audience, hand), hand, button, board: [], mine: [], street: 'PREFLOP', turn: null, notice: null, seats, pot: s.seats.reduce((a, x) => a + Math.min(x.stack, pay(x.seat)), 0) };
    }
    case 'cards_dealt': {
      const { seat: id, cards, visible } = e.payload;
      if (id == null) return s; // as cartas comuns chegam completas em "street"
      return { ...s, mine: id === PLAYER ? cards : s.mine, seats: seat(id, { cards: visible ? cards : cards.map(() => null) }) };
    }
    case 'action': {
      const a = e.payload;
      return { ...s, audience: a.seat === PLAYER ? played(s.audience, a) : s.audience, pot: a.pot, turn: { seat: a.seat, kind: a.kind, amount: a.amount }, seats: seat(a.seat, x => ({ stack: a.stack, last: actionText(a), folded: a.kind === 'fold', bet: x.bet + a.amount, paid: x.paid + a.amount, acted: true })) };
    }
    case 'street':
      return { ...s, board: e.payload.board, street: e.payload.name.toUpperCase(), turn: null, seats: s.seats.map(x => ({ ...x, last: x.folded ? x.last : '', bet: 0, acted: false })) };
    case 'rule_announced':
      return { ...s, rules: [...s.rules.filter(r => r.rule_id !== e.payload.rule_id), { ...e.payload, handsLeft: e.payload.duration, active: false }] };
    case 'rule_active':
      return { ...s, rules: s.rules.map(r => r.rule_id === e.payload.rule_id ? { ...r, active: true, handsLeft: e.payload.hands_left } : r) };
    case 'rule_expired':
      return { ...s, rules: s.rules.filter(r => r.rule_id !== e.payload.rule_id) };
    case 'pot_awarded': {
      const { winners, hand_name } = e.payload, won = (id: number) => winners.find(w => w.seat === id)?.amount ?? 0;
      const seats = s.seats.map((x): Seat => ({ ...x, stack: x.stack + won(x.seat), paid: 0, last: '', result: won(x.seat) ? 'win' : x.folded ? null : 'lose' }));
      const title = winners.map(w => { const name = s.seats.find(x => x.seat === w.seat)?.name ?? ''; return `${name.toUpperCase()} ${name === 'You' ? 'WIN' : 'WINS'} ${fmt(w.amount)}`; }).join(' · ');
      return { ...s, audience: handOver(s.audience, won(PLAYER), !!hand_name, s.rules.some(r => r.active && r.target_seat === PLAYER)), pot: 0, turn: null, seats, notice: { title, detail: hand_name ?? '' } };
    }
    case 'dealer_status':
      return { ...s, dealer: { status: e.payload.status, intent: e.payload.intent ?? null, focus: e.payload.focus_seat ?? null } };
    case 'metrics':
      return { ...s, metrics: e.payload };
  }
}
