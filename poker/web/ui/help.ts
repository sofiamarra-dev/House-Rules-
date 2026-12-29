import gsap from 'gsap';
import type { TableState } from '../replay/table-state.ts';
import { SUITS } from '../scene/cards.ts';
import type { TableScene } from '../scene/table-scene.ts';
import { example, HANDS, ranking } from './hands.ts';
import { el } from './hud.ts';
import { icon } from './icons.ts';
import { HELP } from './texts.ts';

const OPEN_TIME = 20, ROW = 48; // s até fechar sozinho; px de cada linha
/** Lista das mãos ao lado da mesa, que encolhe para dar lugar: nada fica coberto. Muda de ordem com as regras do Dealer. */
export class Help {
  open = false;
  private stage: HTMLElement; private scene: TableScene; private panel = el('box help'); private button = el('ask', HELP.button, 'button'); private icons = el('icons');
  private rows = HANDS.map(h => el('row', `<i></i><b>${h.name}</b><div class="minis"></div>`)); private dead: string | undefined | null = null;
  constructor(stage: HTMLElement, scene: TableScene, toggle: () => void) {
    this.stage = stage; this.scene = scene; const head = el('head', `<b>${HELP.title}</b>`), list = el('list'), acts = el('acts', HELP.actions.map(([k, v]) => `<b>${k}</b><span>${v}</span>`).join(''));
    head.append(this.icons); list.append(...this.rows); list.style.height = HANDS.length * ROW + 'px'; this.panel.append(head, list, acts);
    this.button.addEventListener('click', () => { this.button.blur(); toggle(); }); this.panel.addEventListener('click', toggle);
    stage.querySelector('.where')!.append(this.button); stage.append(this.panel);
  }
  sync(s: TableState) {
    const on = s.rules.filter(r => r.active), dead = on.find(r => r.effect === 'DEAD_SUIT')?.suit;
    ranking(on.map(r => r.effect)).forEach((hand, place) => { const e = this.rows[hand]; e.style.transform = `translateY(${place * ROW}px)`; e.firstElementChild!.textContent = String(place + 1); });
    this.icons.innerHTML = on.filter(r => r.effect === 'SMALL_IS_BIG' || r.effect === 'UPSIDE_DOWN' || r.effect === 'DEAD_SUIT').map(r => icon(r.effect)).join(''); // as regras que mexem na lista
    if (dead === this.dead) return; this.dead = dead;
    this.rows.forEach((e, i) => { e.lastElementChild!.innerHTML = example(i, dead).map(c => `<span class="mini${'hd'.includes(c[1]) ? ' red' : ''}${c[1] === dead ? ' dead' : ''}">${c[0] === 'T' ? '10' : c[0]}<svg viewBox="0 0 100 100"><path d="${SUITS[c[1]]}"/></svg></span>`).join(''); });
  }
  /** `snap`: sem deslizar, para quando o jogo está em pausa. */
  show(on: boolean, snap = false) {
    gsap.killTweensOf(this.close); if (on) gsap.delayedCall(OPEN_TIME, this.close); if (on === this.open) return;
    this.open = on; this.stage.classList.toggle('aside', on); this.scene.aside(on, snap);
  }
  private close = () => this.show(false);
}
