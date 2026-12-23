import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseEvent, parseTape } from '../replay/events.ts';
import { emptyState, reduce } from '../replay/table-state.ts';
import { evaluate } from '../tools/evaluate.ts';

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
    if (e.type === 'pot_awarded') assert.equal(s.seats.reduce((a, x) => a + x.stack, 0), 10000);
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
