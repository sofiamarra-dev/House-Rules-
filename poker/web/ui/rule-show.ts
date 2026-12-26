import gsap from 'gsap';
import type { RuleInfo } from '../replay/events.ts';
import type { TableScene } from '../scene/table-scene.ts';
import { el, esc, type Hud } from './hud.ts';
import { icon } from './icons.ts';
import { evidence, RULE_NAME, STAMP } from './texts.ts';

/** A sequência de uma regra nova: 3,5 s até o jogo retomar (CLAUDE.md, "Movimento"). */
export class RuleShow {
  private box = el('show'); private tl: gsap.core.Timeline | null = null;
  private scene: TableScene; private hud: Hud;
  constructor(stage: HTMLElement, scene: TableScene, hud: Hud) { this.scene = scene; this.hud = hud; stage.append(this.box); }
  play(r: RuleInfo, targetName: string | null, onLand: () => void): Promise<void> {
    this.cancel();
    this.box.innerHTML = `<div class="rule-card"><div class="flip"><div class="side">${icon(r.effect)}</div><div class="side back"><span>CHAOS</span></div></div></div>
      <div class="words"><div class="kicker">NEW RULE${targetName ? ` · <b>${esc(targetName.toUpperCase())}</b>` : ''}</div><h1>${RULE_NAME[r.effect].split(' ').join('<br>')}</h1><div class="stamp">${STAMP[r.intent]}</div><div class="why">${evidence(r.evidence)}</div></div>`;
    const q = (s: string) => this.box.querySelector(s)!, card = q('.rule-card'), scene = this.scene;
    gsap.set(card, { y: -900 }); gsap.set(q('.flip'), { rotationY: 180 }); gsap.set([q('.words'), q('.stamp'), q('.why')], { autoAlpha: 0 });
    return new Promise(resolve => {
      this.tl = gsap.timeline()
        .call(() => { scene.dealer.setFace(r.effect); scene.vhs.glitch(.25); scene.slam(.8); }, [], 0.001)
        .call(() => scene.holdChaos(false), [], .4)
        .to(card, { y: 0, duration: .4, ease: 'power2.in' }, .4)
        .to(q('.flip'), { rotationY: 0, duration: .3, ease: 'power2.inOut' }, .8)
        .call(() => { scene.spotlight(r.target_seat); this.hud.focus(r.target_seat); }, [], 1)
        .set(q('.words'), { autoAlpha: 1 }, 1).from(q('h1'), { scale: 1.25, transformOrigin: '0 50%', duration: .2, ease: 'power1.out' }, 1)
        .set([q('.stamp'), q('.why')], { autoAlpha: 1 }, 2).from(q('.stamp'), { scale: 1.8, rotation: -6, duration: .2, ease: 'power2.in' }, 2)
        .call(() => scene.release(), [], 3.2)
        .set(q('.words'), { autoAlpha: 0 }, 3.5).call(() => { this.hud.focus(undefined); onLand(); resolve(); }, [], 3.5)
        .to(card, { x: 1682 - 960, y: 280 - 540, scale: .28, duration: .3, ease: 'power2.in' }, 3.5)
        .set(card, { autoAlpha: 0 }, 3.8).call(() => scene.holdChaos(true), [], 3.8);
    });
  }
  cancel() { this.tl?.kill(); this.tl = null; this.box.innerHTML = ''; this.scene.holdChaos(true); this.hud.focus(undefined); }
}
