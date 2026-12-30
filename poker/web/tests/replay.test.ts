import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { handOf, handOver, newAudience, nextHand, played } from '../replay/audience.ts';
import { parseEvent, parseTape } from '../replay/events.ts';
import { emptyState, PLAYER, reduce, toAct, TURN_TIME } from '../replay/table-state.ts';
import { evaluate } from '../tools/evaluate.ts';
import { example, HANDS, ranking } from '../ui/hands.ts';

const text = readFileSync(new URL('../../contract/example-front.jsonl', import.meta.url), 'utf8'), tape = parseTape(text);

test('a fita inteira é lida, em ordem', () => {
  assert.equal(tape.length, text.trim().split('\n').length);
  tape.forEach((e, i) => { assert.equal(e.seq, i); if (i) assert.ok(e.t >= tape[i - 1].t); });
});
test('os 8 efeitos e as falhas do Dealer aparecem na fita', () => {
  assert.equal(new Set(tape.flatMap(e => e.type === 'rule_announced' ? [e.payload.effect] : [])).size, 8);
  const st = new Set(tape.flatMap(e => e.type === 'dealer_status' ? [e.payload.status] : []));
  assert.deepEqual([...st].sort(), ['invalid', 'ok', 'thinking', 'timeout']);
});
test('fichas fecham, nunca há mais de 2 regras nem carta escondida à mostra', () => {
  let s = emptyState();
  for (const e of tape) {
    s = reduce(s, e);
    assert.ok(s.rules.length <= 2); assert.ok(s.seats.every(x => x.stack >= 0));
    if (e.type === 'pot_awarded') assert.equal(s.seats.reduce((a, x) => a + x.stack, 0), 8000);
    if (e.type === 'cards_dealt' && !e.payload.visible) assert.ok(s.seats[e.payload.seat!].cards.every(c => c === null));
  }
});
test('linha estragada é ignorada', () => {
  assert.equal(parseEvent('{"v":1'), null); assert.equal(parseEvent('{"v":1,"seq":0,"t":0,"type":"chat","payload":{}}'), null);
});
test('avaliador da fita', () => {
  const v = (c: string, m = {}) => evaluate(c.split(' '), m);
  assert.equal(v('As 2d 3c 4h 5s 9d Kd').cat, 4); assert.equal(v('As Ks Qs Js Ts 2d 2c').cat, 8);
  assert.equal(v('As Ad Ac Kd Ks 2h 3h').cat, 6); assert.equal(v('2h 5h 9h Jh Kh As Ad').cat, 5);
  assert.equal(v('2h 5h 9h Jh Kh As Ad', { small: true }).cat, 1);
  assert.equal(v('2h 5h 9h Jh Kh As Ad', { dead: 'h' }).cat, 1);
  assert.ok(v('As Ad 2c 3c 9d Jh Kd', { small: true }).score > v('2h 5h 9h Jh Kh As 3d', { small: true }).score);
});

test('toAct acerta quem joga em todas as ações da gravação', () => {
  let s = emptyState(), n = 0;
  for (const e of tape) { if (e.type === 'action') { assert.equal(toAct(s), e.payload.seat, `seq ${e.seq}`); n++; } s = reduce(s, e); }
  assert.ok(n > 0);
});

test('na gravação, o jogador tem ao menos 4 s para a barra aparecer e joga antes de o tempo acabar', () => {
  let s = emptyState(), since: number | null = null;
  for (const e of tape) {
    if (e.type === 'action' && e.payload.seat === PLAYER) { assert.ok(since != null); const wait: number = e.t - since; assert.ok(wait >= 3900 && wait < TURN_TIME * 1000, `seq ${e.seq}: ${wait} ms`); }
    s = reduce(s, e); if (toAct(s) !== PLAYER) since = null; else since ??= e.t;
  }
});

test('a lista de mãos do painel segue a ordem do avaliador, com e sem regra', () => {
  for (const small of [false, true]) for (const low of [false, true]) {
    // com par acima de trinca, o avaliador joga a trinca como par: ela sai da comparação
    const want = HANDS.map((h, i) => ({ i, score: evaluate(h.cards, { small }).score * (low ? -1 : 1) })).sort((a, b) => b.score - a.score).map(x => x.i).filter(i => !small || i !== 5);
    assert.deepEqual(ranking([...(small ? ['SMALL_IS_BIG' as const] : []), ...(low ? ['UPSIDE_DOWN' as const] : [])]).filter(i => !small || i !== 5), want);
  }
  for (const dead of 'shdc') HANDS.forEach((_, i) => assert.ok(example(i, dead).some(c => c[1] !== dead)));
});

test('o que cada um pôs na mão soma o pote, inclusive com TAX', () => {
  let s = emptyState(), n = 0;
  for (const e of tape) {
    s = reduce(s, e); if (e.type !== 'action' && e.type !== 'hand_started' && e.type !== 'table_snapshot') continue;
    assert.equal(s.seats.reduce((a, x) => a + x.paid, 0), s.pot, `seq ${e.seq}`); if (e.type === 'action') { assert.equal(s.pot, e.payload.pot); n++; }
  }
  assert.ok(n > 0);
});

test('audiência: fica entre 0 e 100, cansa de jogada repetida e só acaba no fim da mão', () => {
  const act = (kind: 'all_in' | 'fold' | 'check') => ({ seat: 0, kind, amount: kind === 'all_in' ? 500 : 0, stack: kind === 'all_in' ? 0 : 500, pot: 500 });
  const one = played(newAudience(), act('all_in')), two = played(one, act('all_in')); assert.ok(one.value > 50 && two.value - one.value < one.value - 50);
  let low = newAudience(5); for (let i = 0; i < 9; i++) low = played(low, act('fold')); assert.equal(low.value, 0); assert.equal(low.ending, null);
  low = handOver(low, 0, true, false); assert.equal(low.ending, 'off_air'); assert.deepEqual(nextHand(low, 5), newAudience());
  assert.deepEqual([1, 10, 11, 27].map(handOf), [1, 10, 1, 7]); assert.equal(nextHand(newAudience(80), 21).value, 50); assert.equal(nextHand(newAudience(80), 22).value, 80);
  assert.equal(handOver(newAudience(95), 600, true, false).ending, 'escaped'); assert.equal(handOver(newAudience(), 0, true, true).value, 50);
  let s = emptyState(); for (const e of tape) { s = reduce(s, e); assert.ok(s.audience.value >= 0 && s.audience.value <= 100); if (e.type === 'action') assert.equal(s.audience.ending, null); }
});
