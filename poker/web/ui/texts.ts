// Todo texto da tela sai daqui. É a lista do dossiê: o modelo nunca escreve nada.
import type { ActionKind, Effect, Intent, Signal } from '../replay/events.ts';
import { fmt } from '../replay/table-state.ts';

export const RULE_NAME: Record<Effect, string> = {
  OPEN_HAND: 'PLAYS OPEN', THIRD_CARD: 'EXTRA CARD', DEAD_SUIT: 'DEAD SUIT', UPSIDE_DOWN: 'LOWEST WINS',
  SMALL_IS_BIG: 'PAIRS BEAT FLUSHES', BET_LID: 'BET LIMIT', TABLE_TAX: 'TAX', BOUNTY: 'WANTED',
};
export const STAMP: Record<Intent, string> = {
  PUNISH_LEADER: 'PUNISH LEADER', RESCUE_SHORT: 'RESCUE SHORT', EXPOSE: 'EXPOSE', RAISE_STAKES: 'RAISE STAKES', COOL_DOWN: 'COOL DOWN', PASS: '',
};
export const ACTION: Record<ActionKind, string> = { fold: 'FOLD', check: 'CHECK', call: 'CALL', bet: 'BET', raise: 'RAISE', all_in: 'ALL IN' };
/** Textos fixos da moldura. A frase do Dealer é fixa: não vem do modelo. */
export const FRAME = { brand: 'HOUSE RULES', tagline: 'LATE NIGHT POKER', quote: '“My house. My rules.”' };
/** Audiência e os dois finais do episódio (pedido da Sofia, 29/12). */
export const AUDIENCE = { label: 'AUDIENCE', zones: ['LOW', 'MID', 'HIGH'], escaped: 'YOU ESCAPED', off_air: 'OFF THE AIR' };
/** Painel de ajuda (pedido da Sofia, 28/12). */
export const HELP = { button: 'HOW TO PLAY', title: 'BEST HANDS', actions: [['FOLD', 'GIVE UP THE HAND'], ['CHECK', 'STAY FOR FREE'], ['CALL', 'MATCH THE BET'], ['RAISE', 'BET MORE'], ['ALL IN', 'BET EVERYTHING']] };
const EVIDENCE: Record<Signal, (n: string) => string> = {
  LEADER_DOMINANCE: n => `${n}% OF ALL CHIPS`, BLUFF_STREAK: n => `${n} BLUFFS CAUGHT`, FOLD_STREAK: n => `${n} FOLDS IN A ROW`,
  BIG_POT: n => `POT IS ${n} BIG BLINDS`, SHORT_STACK: n => `ONLY ${n} CHIPS LEFT`, NO_SHOWDOWN: n => `${n} HANDS, NO SHOWDOWN`,
};
export const evidence = (e: { signal: Signal; value: number }) => EVIDENCE[e.signal]?.(fmt(e.value)) ?? '';
export const handsLeft = (n: number) => `${n} HAND${n === 1 ? '' : 'S'} LEFT`;
export const clock = (ms: number) => { const s = Math.floor(ms / 1000), p = (n: number) => String(n).padStart(2, '0'); return `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`; };
