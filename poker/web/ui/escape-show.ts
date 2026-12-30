import gsap from 'gsap';
import { BOOM, END } from '../scene/escape-tv.ts';
import type { TableScene } from '../scene/table-scene.ts';
import { el, type Hud } from './hud.ts';
import { AUDIENCE } from './texts.ts';

const WAIT = 1.4; // s para ler quem ganhou a mão, antes da cena
/** A fuga (pedido da Sofia, 29/12): só quando a audiência chega a 100%. A mesa escurece, a TV cai no meio da tela, o jogador a quebra e sai. O jogo espera. */
export class EscapeShow {
  playing = false;
  private sign = el('finale escaped', AUDIENCE.escaped); private tl: gsap.core.Timeline | null = null; private scene: TableScene; private hud: Hud; private stage: HTMLElement;
  constructor(stage: HTMLElement, scene: TableScene, hud: Hud) { this.stage = stage; this.scene = scene; this.hud = hud; gsap.set(this.sign, { autoAlpha: 0 }); stage.append(this.sign); }
  play(): Promise<void> {
    this.cancel(); this.playing = true; const { scene, sign } = this, clock = { v: 0 };
    return new Promise(resolve => {
      this.tl = gsap.timeline()
        .call(() => { this.stage.classList.add('escaping'); this.hud.focus(-1); scene.escape(true); }, [], WAIT)
        .to(clock, { v: END, duration: END, ease: 'none', onUpdate: () => scene.escapeAt(clock.v) }, WAIT)
        .call(() => scene.vhs.glitch(.25, 3), [], WAIT + BOOM)
        .set(sign, { autoAlpha: 1 }, WAIT + BOOM + .35).fromTo(sign, { scale: 1.5 }, { scale: 1, duration: .25, ease: 'power2.in', immediateRender: false }, WAIT + BOOM + .35)
        .to(sign, { autoAlpha: 0, duration: .2 }, WAIT + END - .3)
        .call(() => { this.stop(); resolve(); }, [], WAIT + END);
    });
  }
  cancel() { this.tl?.kill(); this.tl = null; if (this.playing) this.stop(); }
  private stop() { this.playing = false; this.stage.classList.remove('escaping'); this.hud.focus(undefined); this.scene.escape(false); gsap.set(this.sign, { autoAlpha: 0 }); }
}
