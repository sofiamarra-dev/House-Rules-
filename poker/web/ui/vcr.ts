import gsap from 'gsap';
import { TURN_TIME } from '../replay/table-state.ts';

// O videocassete das jogadas (ideia da Sofia, 29/12, no lugar dos botões fixos): sobe só na vez do jogador, o visor conta o tempo e a fita entra quando ele joga.
const SHOWN = 1.1; // s em que a jogada escolhida fica na tela
/** As teclas do aparelho: parar, pausar, tocar, avançar e avançar até o fim. */
const ICONS = { fold: 'M4 4H20V20H4Z', check: 'M4 3H10V21H4ZM14 3H20V21H14Z', call: 'M5 2L21 12L5 22Z', raise: 'M1 3L12 12L1 21ZM12 3L23 12L12 21Z', all_in: 'M0 4L9 12L0 20ZM9 4L18 12L9 20ZM19 4H23V20H19Z' };
const LAMPS = 15;

export class Vcr {
  readonly box = document.createElement('div'); private keys: { key: Element; icon: Element; name: Element; sum: Element }[]; private lamps: Element[]; private read: Element; private on = false; private time = { left: TURN_TIME };
  constructor() {
    this.box.className = 'vcr';
    this.box.innerHTML = `<div class="pad"></div><div class="case"><div class="slot"><div class="tape"><i></i><b>YOU</b><i></i></div><div class="flap"></div></div><div class="display"><span></span><div class="lamps">${'<i></i>'.repeat(LAMPS)}</div></div><div class="keys">${'<div class="key"><svg width="24" height="24" viewBox="0 0 24 24"><path/></svg><b></b><span></span></div>'.repeat(4)}</div></div>`;
    this.keys = [...this.box.querySelectorAll('.key')].map(key => ({ key, icon: key.querySelector('path')!, name: key.querySelector('b')!, sum: key.querySelector('span')! }));
    this.lamps = [...this.box.querySelectorAll('.lamps i')]; this.read = this.box.querySelector('.display span')!;
  }
  /** `kinds`: nome e valor de cada tecla. `done`: a que o jogador apertou, ou -1. */
  sync(turn: boolean, kinds: string[][], done: number, snap: boolean) {
    if (turn) this.keys.forEach((k, i) => { k.name.textContent = kinds[i][0]; k.sum.textContent = kinds[i][1]; k.icon.setAttribute('d', [ICONS.fold, kinds[1][0] === 'CHECK' ? ICONS.check : ICONS.call, ICONS.raise, ICONS.all_in][i]); });
    if (turn === this.on) { if (snap && !turn) this.hide(); return; }
    this.on = turn; gsap.killTweensOf([this.time, this.hide]); this.box.classList.remove('low');
    if (turn) {
      this.keys.forEach(k => k.key.classList.remove('on')); this.box.classList.remove('picked'); this.box.classList.add('open'); this.time.left = TURN_TIME; this.count();
      gsap.to(this.time, { left: 0, duration: TURN_TIME, ease: 'none', onUpdate: this.count });
    } else if (snap || done < 0) this.hide();
    else { this.keys.forEach((k, i) => k.key.classList.toggle('on', i === done)); this.read.textContent = kinds[done].join(' ').trim(); this.box.classList.add('picked'); gsap.delayedCall(SHOWN, this.hide); }
  }
  private count = () => {
    const left = Math.ceil(this.time.left), text = `0:${String(left).padStart(2, '0')}`; if (this.read.textContent === text) return;
    this.read.textContent = text; this.lamps.forEach((e, i) => e.classList.toggle('on', i < left / TURN_TIME * LAMPS)); this.box.classList.toggle('low', left <= 5);
  };
  private hide = () => this.box.classList.remove('open');
}
