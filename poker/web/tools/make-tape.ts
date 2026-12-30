// Gera poker/contract/example-front.jsonl: 12 mãos de mentira que passam pelos 8 efeitos e pelas falhas do Dealer.
// Semente 145: a primeira em que toda regra tem um sinal verdadeiro que combina. Se um stack zerar, o gerador para.
// As regras são roteirizadas (não há IA aqui) e as fichas são conferidas a cada mão.
import { mkdirSync, writeFileSync } from 'node:fs';
import type { ActionKind, Effect, EventType, Intent, Payloads, RuleInfo, Signal, Suit, Trigger } from '../replay/events.ts';
import { CATS, evaluate } from './evaluate.ts';

const SEED = Number(process.argv[2] ?? 145), dry = process.argv.includes('--dry'); // --dry: só confere
let seed = SEED;
const rng = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const BB = 20, TOTAL = 8000, PLAYER = 0, N = 4, THINK = 2800; // THINK: ms a mais que o jogador simulado leva para escolher. O assento 0 é o jogador
/** Quanto um NPC pensa antes de cada jogada, em ms: passar é rápido, arriscar demora. Dá respiro entre uma vez do jogador e outra. */
const PONDER = { fold: 1800, check: 2200, call: 2800, bet: 3600, raise: 3800, all_in: 4600 };
// começa no meio de uma sessão, para já haver líder e stack curto
const seats = [['You', 2300], ['Otto', 3300], ['Nina', 2000], ['Iris', 400]].map(([name, stack], seat) =>
  ({ seat, name: name as string, stack: stack as number, hole: [] as string[], folded: false, bet: 0, folds: 0, bluffs: name === 'Nina' ? 2 : 0 }));
type S = typeof seats[number];
interface Live extends RuleInfo { left: number; on: boolean }
interface Plan { status?: 'timeout' | 'invalid'; pass?: true; effect?: Effect; target?: 'LEADER' | 'SHORT' | 'BLUFFER'; trigger?: Trigger; duration?: number; intent?: Intent; signal?: Signal }
const PLAN: Plan[] = [
  { effect: 'OPEN_HAND', target: 'BLUFFER', trigger: 'ON_FLOP', duration: 1, intent: 'EXPOSE', signal: 'BLUFF_STREAK' },
  { effect: 'DEAD_SUIT', trigger: 'NEXT_HAND', duration: 1, intent: 'COOL_DOWN', signal: 'BIG_POT' },
  { effect: 'TABLE_TAX', target: 'LEADER', trigger: 'NEXT_HAND', duration: 2, intent: 'PUNISH_LEADER', signal: 'LEADER_DOMINANCE' },
  { effect: 'BET_LID', target: 'LEADER', trigger: 'ON_FLOP', duration: 1, intent: 'PUNISH_LEADER', signal: 'LEADER_DOMINANCE' },
  { status: 'timeout' },
  { effect: 'THIRD_CARD', target: 'SHORT', trigger: 'NEXT_HAND', duration: 1, intent: 'RESCUE_SHORT', signal: 'SHORT_STACK' },
  { effect: 'UPSIDE_DOWN', trigger: 'ON_FLOP', duration: 1, intent: 'RAISE_STAKES', signal: 'BIG_POT' },
  { status: 'invalid' },
  { effect: 'BOUNTY', target: 'LEADER', trigger: 'NEXT_HAND', duration: 1, intent: 'PUNISH_LEADER', signal: 'LEADER_DOMINANCE' },
  { effect: 'SMALL_IS_BIG', trigger: 'NEXT_HAND', duration: 1, intent: 'RAISE_STAKES', signal: 'BIG_POT' },
  { pass: true },
];

const lines: string[] = []; let t = 0, button = 2, wins = 0, pot = 0, lastPot = 0, calls = 0, rules: Live[] = [], board: string[] = [];
function emit<K extends EventType>(type: K, payload: Payloads[K], wait = 0) { lines.push(JSON.stringify({ v: 1, seq: lines.length, t, type, payload })); t += wait; }
const live = (e: Effect) => rules.find(r => r.on && r.effect === e);
const inHand = () => seats.filter(s => !s.folded);
const leader = () => seats.reduce((a, s) => s.stack > a.stack ? s : a), short = () => seats.reduce((a, s) => s.stack < a.stack ? s : a);
const snapshot = (wait: number) => emit('table_snapshot', { seats: seats.map(({ seat, name, stack }) => ({ seat, name, stack })), button, active_rules: rules.filter(r => r.on).map(({ left, on: _, ...r }) => ({ ...r, hands_left: left })) }, wait);
const pay = (s: S, n: number) => { if (n > s.stack) throw new Error(`${s.name} não tem ${n} fichas`); s.stack -= n; s.bet += n; pot += n; };
const mods = () => ({ dead: live('DEAD_SUIT')?.suit, small: !!live('SMALL_IS_BIG') });

let deck: string[] = [];
function trigger(when: Trigger) {
  for (const r of rules) {
    const due = !r.on ? r.trigger === when : when === 'NEXT_HAND';
    if (!due) continue;
    r.on = true; emit('rule_active', { rule_id: r.rule_id, hands_left: r.left }, 500);
    const s = r.target_seat == null ? null : seats[r.target_seat]; if (!s || s.folded) continue;
    if (r.effect === 'OPEN_HAND') emit('cards_dealt', { seat: s.seat, cards: s.hole, visible: true }, 900);
    if (r.effect === 'THIRD_CARD') { s.hole.push(deck.pop()!); emit('cards_dealt', { seat: s.seat, cards: s.hole, visible: false }, 900); }
    if (r.effect === 'TABLE_TAX') { const n = Math.min(2 * BB, s.stack); s.stack -= n; pot += n; snapshot(900); }
  }
}
function betting(first: number, preflop: boolean, heat: number) {
  let cur = Math.max(...seats.map(s => s.bet)), raises = 0;
  const todo = new Set(inHand().map(s => s.seat));
  for (let i = first; todo.size && inHand().length > 1; i = (i + 1) % N) {
    const s = seats[i]; if (!todo.delete(i) || s.folded) continue;
    const toCall = cur - s.bet, before = pot, r = rng(), cap = Math.min(...inHand().map(x => x.stack + x.bet)); // sem all-in: a fita não tem pote paralelo
    const { cat } = evaluate([...s.hole, ...board], mods()), good = board.length ? cat >= 1 : new Set(s.hole.map(c => c[0])).size === 1 || s.hole.every(c => 'TJQKA'.includes(c[0]));
    let kind: ActionKind = toCall ? 'call' : 'check', amount = toCall;
    const canFold = toCall > 0 && inHand().length > 2;
    if (canFold && !good && r < .45) { kind = 'fold'; amount = 0; }
    else if (raises < 2 && r < heat * (good ? 1 : .35)) {
      let to = cur + Math.max(BB, Math.round(pot * (.4 + rng() * .4) / 10) * 10);
      if (live('BET_LID')?.target_seat === i) to = Math.min(to, cur + Math.floor(pot / 2 / 10) * 10);
      to = Math.min(to, cap - 3 * BB); // sobra para os próximos blinds
      if (to >= cur + BB) { kind = cur ? 'raise' : 'bet'; amount = to - s.bet; cur = to; raises++; for (const x of inHand()) if (x !== s) todo.add(x.seat); }
    }
    if (kind === 'fold') { s.folded = true; if (preflop) s.folds++; } else { if (amount) s.folds = 0; pay(s, amount); }
    if (live('BET_LID')?.target_seat === i && amount - toCall > before / 2) throw new Error('BET LIMIT furado');
    t += i === PLAYER ? THINK : PONDER[kind] + lines.length * 377 % 900; // sem usar o sorteio, para as jogadas não mudarem
    emit('action', { seat: i, kind, amount, stack: s.stack, pot }, 1200);
  }
}
function playHand(hand: number, heat: number) {
  button = (button + 1) % N; pot = 0; board = [];
  deck = [...'23456789TJQKA'].flatMap(r => [...'shdc'].map(s => r + s));
  for (let i = 51; i > 0; i--) { const j = rng() * (i + 1) | 0; [deck[i], deck[j]] = [deck[j], deck[i]]; }
  for (const s of seats) Object.assign(s, { hole: [deck.pop()!, deck.pop()!], folded: false, bet: 0 });
  emit('hand_started', { hand, button, blinds: [BB / 2, BB], seed: SEED }, 600);
  pay(seats[(button + 1) % N], BB / 2); pay(seats[(button + 2) % N], BB);
  for (let k = 1; k <= N; k++) { const s = seats[(button + k) % N]; emit('cards_dealt', { seat: s.seat, cards: s.hole, visible: false }, 250); }
  t += 400; trigger('NEXT_HAND');
  betting((button + 3) % N, true, heat);
  for (const [name, n, when] of [['flop', 3, 'ON_FLOP'], ['turn', 1, 'ON_TURN'], ['river', 1, null]] as const) {
    if (inHand().length < 2) break;
    for (let k = 0; k < n; k++) board.push(deck.pop()!);
    for (const s of seats) s.bet = 0;
    emit('street', { name, board: [...board] }, 1300);
    if (when) trigger(when);
    betting((button + 1) % N, false, heat);
  }
  const left = inHand(); let winners = left, name: string | null = null;
  if (left.length > 1) {
    trigger('ON_SHOWDOWN');
    for (const s of left) emit('cards_dealt', { seat: s.seat, cards: s.hole, visible: true }, 500);
    t += 900;
    const sign = live('UPSIDE_DOWN') ? -1 : 1, val = left.map(s => ({ s, ...evaluate([...s.hole, ...board], mods()) }));
    const best = Math.max(...val.map(v => v.score * sign)), top = val.filter(v => v.score * sign === best);
    winners = top.map(v => v.s); name = CATS[top[0].cat];
  }
  const share = Math.floor(pot / winners.length);
  const awards = winners.map((s, i) => ({ seat: s.seat, amount: share + (i === 0 ? pot - share * winners.length : 0) }));
  if (awards.some(a => a.seat === PLAYER)) wins++;
  for (const a of awards) seats[a.seat].stack += a.amount;
  emit('pot_awarded', { winners: awards, hand_name: name }, 2600); lastPot = pot; pot = 0;
  const b = live('BOUNTY'), prey = b && seats[b.target_seat!];
  if (prey && left.length > 1 && left.includes(prey) && !winners.includes(prey)) {
    const n = Math.floor(Math.min(3 * BB, prey.stack) / winners.length);
    for (const w of winners) { prey.stack -= n; w.stack += n; } snapshot(900);
  }
  for (const r of rules) if (r.on && --r.left <= 0) emit('rule_expired', { rule_id: r.rule_id, hands_left: 0 }, 300);
  rules = rules.filter(r => r.left > 0);
  if (seats.reduce((a, s) => a + s.stack, 0) !== TOTAL || seats.some(s => s.stack < 0)) throw new Error(`fichas não fecham na mão ${hand}`);
}
function facts(): { signal: Signal; value: number }[] {
  const out: { signal: Signal; value: number }[] = [], pc = Math.round(leader().stack / TOTAL * 100), folder = seats.find(s => s.folds >= 5);
  if (pc >= 40) out.push({ signal: 'LEADER_DOMINANCE', value: pc });
  if (seats[2].bluffs >= 2) out.push({ signal: 'BLUFF_STREAK', value: seats[2].bluffs });
  if (folder) out.push({ signal: 'FOLD_STREAK', value: folder.folds });
  if (lastPot >= 40 * BB) out.push({ signal: 'BIG_POT', value: Math.floor(lastPot / BB) });
  if (short().stack <= 20 * BB) out.push({ signal: 'SHORT_STACK', value: short().stack });
  return out;
}
function askDealer(p: Plan, n: number) {
  emit('dealer_status', { status: 'thinking' }); const latency = p.status === 'timeout' ? 6000 : 1900 + (rng() * 900 | 0); t += latency; calls++;
  const metrics = () => emit('metrics', { model: 'gemma4:12b', calls, latency_ms: latency, cost: 0 });
  if (p.status) { emit('dealer_status', { status: p.status }); metrics(); t += 1500; return; }
  if (p.pass) { emit('dealer_status', { status: 'ok', intent: 'PASS' }); metrics(); t += 1200; return; }
  const f = facts(), evidence = f.find(x => x.signal === p.signal) ?? f[0]; if (!evidence) throw new Error(`sem sinal para ${p.effect}`);
  if (evidence.signal !== p.signal) console.warn(`${p.effect}: usei ${evidence.signal} no lugar de ${p.signal}`);
  const target = p.target === 'LEADER' ? leader().seat : p.target === 'SHORT' ? short().seat : p.target === 'BLUFFER' ? 2 : null;
  const r: RuleInfo = { rule_id: `r${n + 1}`, effect: p.effect!, trigger: p.trigger!, target_seat: target, duration: p.duration!, intent: p.intent!, evidence };
  if (p.effect === 'DEAD_SUIT') r.suit = 'shdc'[rng() * 4 | 0] as Suit;
  emit('dealer_status', { status: 'ok', intent: p.intent, ...(target == null ? {} : { focus_seat: target }) }); metrics();
  emit('rule_announced', r, 5300); rules.push({ ...r, left: r.duration, on: false });
}

snapshot(800);
for (let h = 0; h <= PLAN.length; h++) { playHand(18 + h, [1, 6, 9].includes(h) ? .95 : .4); if (h < PLAN.length) askDealer(PLAN[h], h); }
snapshot(1500);
if (!dry) {
  const dir = new URL('../../contract/', import.meta.url); mkdirSync(dir, { recursive: true });
  writeFileSync(new URL('example-front.jsonl', dir), lines.join('\n') + '\n');
}
console.log(`${lines.length} eventos, ${Math.round(t / 1000)} s; mãos ganhas pelo jogador: ${wins}`);
