// Formato das mensagens (CLAUDE.md, "Formato das mensagens"). Rascunho do front até o contrato oficial do Y1.
export type Effect = 'OPEN_HAND' | 'THIRD_CARD' | 'DEAD_SUIT' | 'UPSIDE_DOWN' | 'SMALL_IS_BIG' | 'BET_LID' | 'TABLE_TAX' | 'BOUNTY';
export type Trigger = 'NEXT_HAND' | 'ON_FLOP' | 'ON_TURN' | 'ON_SHOWDOWN';
export type Intent = 'PUNISH_LEADER' | 'RESCUE_SHORT' | 'EXPOSE' | 'RAISE_STAKES' | 'COOL_DOWN' | 'PASS';
export type Signal = 'LEADER_DOMINANCE' | 'BLUFF_STREAK' | 'FOLD_STREAK' | 'BIG_POT' | 'SHORT_STACK' | 'NO_SHOWDOWN';
export type ActionKind = 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'all_in';
export type DealerStatus = 'thinking' | 'ok' | 'timeout' | 'invalid';
export type Suit = 's' | 'h' | 'd' | 'c';

export interface RuleInfo {
  rule_id: string; effect: Effect; trigger: Trigger; target_seat: number | null; duration: number;
  intent: Intent; evidence: { signal: Signal; value: number }; suit?: Suit;
}
export interface Payloads {
  table_snapshot: { seats: { seat: number; name: string; stack: number }[]; button: number; active_rules: (RuleInfo & { hands_left: number })[] };
  hand_started: { hand: number; button: number; blinds: [number, number]; seed: number };
  cards_dealt: { seat?: number; board?: boolean; cards: string[]; visible: boolean };
  action: { seat: number; kind: ActionKind; amount: number; stack: number; pot: number };
  street: { name: string; board: string[] };
  rule_announced: RuleInfo;
  rule_active: { rule_id: string; hands_left: number };
  rule_expired: { rule_id: string; hands_left: number };
  pot_awarded: { winners: { seat: number; amount: number }[]; hand_name: string | null };
  dealer_status: { status: DealerStatus; intent?: Intent; focus_seat?: number };
  metrics: { model: string; calls: number; latency_ms: number; cost: number };
}
export type EventType = keyof Payloads;
export type GameEvent = { [K in EventType]: { v: number; seq: number; t: number; type: K; payload: Payloads[K] } }[EventType];

const TYPES = new Set<string>(['table_snapshot', 'hand_started', 'cards_dealt', 'action', 'street', 'rule_announced', 'rule_active', 'rule_expired', 'pot_awarded', 'dealer_status', 'metrics']);

/** Confere só o envelope. Linha estranha vira null e a tela segue sem ela. */
export function parseEvent(line: string): GameEvent | null {
  try {
    const e = JSON.parse(line);
    const ok = e && e.v === 1 && Number.isFinite(e.seq) && Number.isFinite(e.t) && TYPES.has(e.type) && e.payload && typeof e.payload === 'object';
    return ok ? (e as GameEvent) : null;
  } catch { return null; }
}
export const parseTape = (text: string): GameEvent[] =>
  text.split('\n').filter(l => l.trim()).map(parseEvent).filter(e => e !== null).sort((a, b) => a.seq - b.seq);
