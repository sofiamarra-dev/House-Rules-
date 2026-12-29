import gsap from 'gsap';
import { HANDS_PER_GAME, handOf } from '../replay/audience.ts';
import { fmt, PLAYER, toAct, toCall, type TableState } from '../replay/table-state.ts';
import { portraitUrl } from './npc-art.ts';
import { isHit } from '../scene/npc-tv.ts';
import type { TableScene } from '../scene/table-scene.ts';
import { AudienceSign } from './audience-sign.ts';
import { icon } from './icons.ts';
import { ACTION, AUDIENCE, clock, evidence, FRAME, handsLeft, RULE_NAME } from './texts.ts';
import { SEAT_NAMES } from './tokens.ts';
import { Vcr } from './vcr.ts';

export const el = (cls: string, html = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
/** Um salto curto do texto que acabou de mudar. */
const pop = (e: Element) => e.animate([{ scale: 1.18 }, { scale: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.9,.3,1)' });
/** Texto que veio de fora (nome, modelo) entra como texto, nunca como HTML. */
export const esc = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
export type Mode = { kind: 'live' | 'replay'; paused: boolean; rewinding: boolean; connected: boolean };

/** Textos em HTML por cima da cena: topo, jogadores, mesa, ação da vez, Dealer, regras e rodapé. */
export class Hud {
  private mode = el('mode'); private hand = el('hand'); private dealer = el('dealer-status'); private rules = el('rules'); private street = el('street'); private foot = el('foot'); private pot = el('pot'); private rew = el('rew', '◀◀ REW');
  private seats = SEAT_NAMES.map((n, i) => { const e = el('seat', '<div class="name"></div><div class="last"></div>'); e.style.setProperty('--npc', `var(--npc-${n})`); e.dataset.seat = String(i); e.hidden = true; return e; });
  private stacks = SEAT_NAMES.map((_, i) => { const e = el('chips'); e.hidden = i === PLAYER; return e; }); // o do jogador fica na barra
  private you = el('you', `<img src="${portraitUrl()}" alt=""><b></b><span></span><div class="gauge share"><i></i></div>`);
  private vcr = new Vcr();
  private shown = new Map<Element, { v: number }>(); private stage: HTMLElement; private columnHtml = ''; private potWas: string | number = 0;
  private audience = new AudienceSign(); private finale = el('finale'); private ended: string | null = null;
  private hole = el('hole'); private dealerBox = el('dealer');
  constructor(stage: HTMLElement, scene: TableScene) {
    this.stage = stage; const top = el('status'); this.rew.hidden = true;
    top.append(this.foot, this.dealer, this.mode); const brand = el('brand', `<i>HR</i><b>${FRAME.brand}</b><small>${FRAME.tagline}</small>`);
    const frame = el('box frame'), bar = el('bar'), where = el('where'); where.append(this.hand, this.street); bar.append(this.you, this.audience.box, where); frame.append(brand); this.finale.style.visibility = 'hidden'; frame.append(bar);
    this.dealerBox.append(el('quote', FRAME.quote));
    this.hole.addEventListener('pointerdown', () => scene.peek()); // clicar nas próprias cartas
    stage.append(this.dealerBox, this.pot, ...this.stacks, ...this.seats, frame, this.hole, this.rules, this.vcr.box, top, this.finale, this.rew);
  }
  private count(e: Element, to: number, snap: boolean, draw: (n: number) => string = fmt, delay = 0) { // número contando: 400 ms
    const o = this.shown.get(e) ?? { v: to }; this.shown.set(e, o); gsap.killTweensOf(o); const put = () => { e.textContent = draw(o.v); };
    if (snap) { o.v = to; put(); } else gsap.to(o, { v: to, delay, duration: .4, ease: 'power1.out', onUpdate: put, onComplete: put });
  }
  sync(s: TableState, snap = false) {
    this.hand.innerHTML = s.hand ? `<b>HAND</b> ${handOf(s.hand)}/${HANDS_PER_GAME}` : '';
    this.dealer.textContent = s.dealer.status === 'thinking' ? 'TRACKING…' : s.dealer.status === 'timeout' || s.dealer.status === 'invalid' || (s.dealer.status === 'ok' && s.dealer.intent === 'PASS') ? 'NO NEW RULE' : '';
    this.seats.forEach((e, i) => {
      const x = s.seats[i]; e.hidden = !x; if (!x) return; const [name, last] = e.children, icons = s.rules.filter(r => r.active && r.target_seat === i).map(r => icon(r.effect)).join('');
      name.innerHTML = `${esc(x.name.toUpperCase())}${icons}`; e.classList.toggle('hit', isHit(s, i)); this.stacks[i].classList.toggle('folded', x.folded);
      const chips = i === PLAYER ? this.you.children[2] : this.stacks[i];
      this.count(chips, x.stack, snap); if (!snap && x.last && last.textContent !== x.last) pop(last); last.textContent = x.last; e.classList.toggle('folded', x.folded);
    });
    this.hole.hidden = !s.mine.length || !!s.seats[PLAYER]?.folded || !!s.seats[PLAYER]?.cards.some(c => c);
    this.street.textContent = s.street; const me = s.seats[PLAYER], total = s.pot + s.seats.reduce((a, x) => a + x.stack, 0);
    this.you.hidden = !me; this.you.classList.toggle('hit', isHit(s, PLAYER)); this.you.children[1].textContent = me?.name.toUpperCase() ?? '';
    (this.you.querySelector('i') as HTMLElement).style.width = `${total ? (me?.stack ?? 0) / total * 100 : 0}%`; // fatia de todas as fichas
    this.watch(s, snap);
    // controles do jogador, simulados: acendem na vez dele e mostram o que a gravação jogou
    const mine = s.turn?.seat === PLAYER ? s.turn : null, turn = toAct(s) === PLAYER, owed = toCall(s, PLAYER), open = !s.seats.some(x => x.bet);
    const now = [['FOLD', ''], owed ? ['CALL', fmt(owed)] : ['CHECK', ''], [open ? 'BET' : 'RAISE', ''], ['ALL IN', '']], done = mine && !turn ? { fold: 0, check: 1, call: 1, bet: 2, raise: 2, all_in: 3 }[mine.kind] : -1;
    if (mine && done > 0) now[done] = [ACTION[mine.kind], mine.amount ? fmt(mine.amount) : ''];
    for (const e of [this.hole, this.seats[PLAYER]]) e.classList.toggle('turn', turn);
    this.vcr.sync(turn, now, done, snap);
    this.pot.classList.toggle('notice', !!s.notice);
    const tax = !snap && !s.notice && s.pot !== this.potWas && s.turn == null && s.seats.some(x => x.last.startsWith('TAX')); // o pote só sobe quando as fichas da TAX chegam
    if (!snap && !tax && (s.notice?.title ?? s.pot) !== this.potWas) pop(this.pot); this.potWas = s.notice?.title ?? s.pot;
    if (s.notice) { gsap.killTweensOf(this.shown.get(this.pot) ?? {}); this.shown.delete(this.pot); this.pot.innerHTML = `<small>${esc(s.notice.detail)}</small>${esc(s.notice.title)}`; }
    else if (s.pot) this.count(this.pot, s.pot, snap, n => `POT ${fmt(n)}`, tax ? 1.2 : 0); else this.pot.textContent = '';
    const html = s.rules.map(r => `<div class="rule${r.active ? '' : ' waiting'}">${icon(r.effect)}<h2>${RULE_NAME[r.effect]}</h2><div class="info">${r.target_seat == null ? '' : `<b>${esc(s.seats[r.target_seat]?.name.toUpperCase() ?? '')}</b> · `}${handsLeft(r.handsLeft)}<br>${evidence(r.evidence)}</div></div>`).join('') || '<div class="none">NO RULES ACTIVE</div>';
    if (html !== this.columnHtml) this.rules.innerHTML = this.columnHtml = html;
    const m = s.metrics; this.foot.textContent = m ? `MODEL ${m.model} · CALLS ${m.calls} · LATENCY ${(m.latency_ms / 1000).toFixed(1)} s · COST $${m.cost.toFixed(2)}` : '';
  }
  /** O nível da audiência e o letreiro do OFF THE AIR. */
  private watch(s: TableState, snap: boolean) {
    const { value, ending } = s.audience; this.audience.show(value, snap);
    if (ending === this.ended && !snap) return; this.ended = ending; gsap.killTweensOf(this.finale); gsap.set(this.finale, { autoAlpha: 0 }); if (ending !== 'off_air') return; // a fuga tem a cena dela (escape-show.ts)
    this.finale.textContent = AUDIENCE[ending]; this.finale.className = `finale ${ending}`; const wait = snap ? 0 : 1.4;
    gsap.set(this.finale, { autoAlpha: 1, delay: wait }); gsap.fromTo(this.finale, { scale: 1.4 }, { scale: 1, duration: .25, ease: 'power2.in', delay: wait }); gsap.set(this.finale, { autoAlpha: 0, delay: wait + 3.2 });
  }
  focus(target: number | null | undefined) { // undefined = nada em destaque
    this.stage.classList.toggle('dim', target !== undefined); [this.seats, this.stacks].forEach(l => l.forEach((e, i) => e.classList.toggle('focus', target === null || target === i)));
  }
  tick(scene: TableScene, m: Mode, t: number) {
    this.stage.classList.toggle('paused', m.paused); this.stage.dataset.vhs = String(scene.vhs.level);
    const text = m.rewinding ? '◀◀ REW' : m.paused ? '❚❚ PAUSE' : m.kind === 'replay' ? `▶ REPLAY ${clock(t)}` : m.connected ? '● LIVE' : 'NO SIGNAL';
    if (this.mode.textContent !== text) this.mode.textContent = text;
    this.mode.classList.toggle('live', m.kind === 'live' && m.connected && !m.paused && !m.rewinding); this.rew.hidden = !m.rewinding;
    this.seats.forEach((e, i) => { const p = scene.project(i); e.style.left = p.x + 'px'; e.style.top = p.y + 'px'; });
    this.stacks.forEach((e, i) => { const c = scene.project('chips', i); e.style.left = c.x + 'px'; e.style.top = c.y + 'px'; });
    const d = scene.head(); this.dealerBox.style.transform = `translate(${d.x}px,${d.y}px) scale(${Math.max(1, d.k)})`;
    const h = scene.project('hand'); this.hole.classList.toggle('open', scene.peeking); this.hole.style.left = h.x + 'px'; this.hole.style.top = h.y + 'px'; this.hole.style.transform = `translate(-50%,-50%) scale(${scene.scale})`;
    const p = scene.project('pot'); this.pot.style.left = p.x + 'px'; this.pot.style.top = p.y + 'px';
  }
}
