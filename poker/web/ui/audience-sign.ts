import { AUDIENCE } from './texts.ts';

/** A barra da audiência, no centro do topo (pedido da Sofia, 29/12): três zonas acesas até o valor, uma seta que anda, a palavra da zona e outra seta que diz se subiu ou caiu. */
export class AudienceSign {
  readonly box = document.createElement('div'); private last = 50; private trend: HTMLElement; private word: HTMLElement;
  constructor() {
    this.box.className = 'audience';
    this.box.innerHTML = `<b>${AUDIENCE.label}</b><div class="gauge"><div class="zones off"><i></i><i></i><i></i></div><div class="zones lit"><i></i><i></i><i></i></div><svg class="mark" width="24" height="16" viewBox="0 0 24 16"><path d="M3 2H21L12 13Z"/></svg></div><span></span><svg class="trend" width="24" height="24" viewBox="0 0 24 24"><path d="M12 3L22 19H2Z"/></svg>`;
    this.trend = this.box.querySelector('.trend')!; this.word = this.box.querySelector('span')!;
  }
  /** `value`, de 0 a 100. */
  show(value: number, snap: boolean) {
    this.box.style.setProperty('--at', `${value}%`); const zone = Math.min(2, Math.floor(value / 100 * 3)); this.box.dataset.zone = ['low', 'mid', 'high'][zone]; this.word.textContent = AUDIENCE.zones[zone];
    const by = value - this.last; this.last = value; if (snap || Math.abs(by) < .5) return;
    this.trend.classList.toggle('down', by < 0);
    this.trend.animate([{ opacity: 0, translate: `0 ${by < 0 ? -12 : 12}px` }, { opacity: 1, translate: '0 0', offset: .15 }, { opacity: 1, translate: '0 0', offset: .8 }, { opacity: 0, translate: '0 0' }], { duration: 2000, easing: 'ease-out' });
  }
}
