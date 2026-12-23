import gsap from 'gsap';
import { fmt, type TableState } from '../replay/table-state.ts';
import type { TableScene } from '../scene/table-scene.ts';
import { icon } from './icons.ts';
import { clock, evidence, handsLeft, RULE_NAME, STAMP } from './texts.ts';
import { NPCS } from './tokens.ts';

export const el = (cls: string, html = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
/** Texto que veio de fora (nome, modelo) entra como texto, nunca como HTML. */
export const esc = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
export type Mode = { kind: 'live' | 'replay'; paused: boolean; rewinding: boolean; connected: boolean };

/** Textos em HTML por cima da cena: topo, assentos, pote, coluna da regra e rodapé. */
export class Hud {
  private mode = el('mode'); private hand = el('hand'); private dealer = el('dealer-status'); private column = el('column'); private foot = el('foot'); private pot = el('pot'); private rew = el('rew', '◀◀ REW');
  private seats = NPCS.map((n, i) => { const e = el('seat', '<div class="name"><span></span><i></i></div><div class="chips"></div><div class="last"></div>'); (e.querySelector('.name') as HTMLElement).style.color = `var(--npc-${n})`; e.dataset.seat = String(i); e.hidden = true; return e; });
  private shown = new Map<Element, { v: number }>(); private stage: HTMLElement; private columnHtml = '';
  constructor(stage: HTMLElement) {
    this.stage = stage; const top = el('top'); top.append(this.mode, this.hand, this.dealer); this.rew.hidden = true;
    stage.append(top, this.pot, ...this.seats, this.column, this.foot, this.rew);
  }
  private count(e: Element, to: number, snap: boolean, draw: (n: number) => string = fmt) { // número contando: 400 ms
    const o = this.shown.get(e) ?? { v: to }; this.shown.set(e, o); gsap.killTweensOf(o); const put = () => { e.textContent = draw(o.v); };
    if (snap) { o.v = to; put(); } else gsap.to(o, { v: to, duration: .4, ease: 'power1.out', onUpdate: put, onComplete: put });
  }
  sync(s: TableState, snap = false) {
    this.hand.textContent = s.hand ? `HAND ${String(s.hand).padStart(4, '0')}` : '';
    this.dealer.textContent = s.dealer.status === 'thinking' ? 'TRACKING…' : s.dealer.status === 'timeout' || s.dealer.status === 'invalid' || (s.dealer.status === 'ok' && s.dealer.intent === 'PASS') ? 'NO NEW RULE' : '';
    this.seats.forEach((e, i) => {
      const x = s.seats[i]; e.hidden = !x; if (!x) return; const [name, chips, last] = e.children;
      name.firstElementChild!.textContent = x.name.toUpperCase();
      name.lastElementChild!.innerHTML = s.rules.filter(r => r.active && r.target_seat === i).map(r => icon(r.effect)).join('');
      this.count(chips, x.stack, snap); last.textContent = x.last; e.classList.toggle('folded', x.folded);
    });
    if (s.notice) { gsap.killTweensOf(this.shown.get(this.pot) ?? {}); this.shown.delete(this.pot); this.pot.innerHTML = `<small>${esc(s.notice.detail)}</small>${esc(s.notice.title)}`; }
    else if (s.pot) this.count(this.pot, s.pot, snap, n => `POT ${fmt(n)}`); else this.pot.textContent = '';
    const html = s.rules.map(r => `<div class="panel${r.active ? '' : ' waiting'}"><div class="head">${icon(r.effect)}<h2>${RULE_NAME[r.effect]}</h2></div><div class="stamp">${STAMP[r.intent]}</div><div class="info">${r.target_seat == null ? '' : `<b>${esc(s.seats[r.target_seat]?.name.toUpperCase() ?? '')}</b> · `}${handsLeft(r.handsLeft)}<br>${evidence(r.evidence)}</div></div>`).join('') || '<div class="none">NO RULES ACTIVE</div>';
    if (html !== this.columnHtml) this.column.innerHTML = this.columnHtml = html;
    const m = s.metrics; this.foot.textContent = m ? `MODEL ${m.model} · CALLS ${m.calls} · LATENCY ${(m.latency_ms / 1000).toFixed(1)} s · COST $${m.cost.toFixed(2)}` : '';
  }
  focus(target: number | null | undefined) { // undefined = nada em destaque
    this.stage.classList.toggle('dim', target !== undefined); this.seats.forEach((e, i) => e.classList.toggle('focus', target === null || target === i));
  }
  tick(scene: TableScene, m: Mode, t: number) {
    const text = m.rewinding ? '◀◀ REW' : m.paused ? '❚❚ PAUSE' : m.kind === 'replay' ? `▶ REPLAY ${clock(t)}` : m.connected ? '● LIVE' : 'NO SIGNAL';
    if (this.mode.textContent !== text) this.mode.textContent = text;
    this.mode.classList.toggle('live', m.kind === 'live' && m.connected && !m.paused && !m.rewinding); this.rew.hidden = !m.rewinding;
    this.seats.forEach((e, i) => { const p = scene.project(i); e.style.left = p.x + 'px'; e.style.top = p.y + 'px'; });
    const p = scene.project('pot'); this.pot.style.left = p.x + 'px'; this.pot.style.top = p.y + 'px';
  }
}
