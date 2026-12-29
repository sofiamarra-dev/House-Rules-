import gsap from 'gsap';
import * as THREE from 'three';
import type { Effect } from '../replay/events.ts';
import { chestUrl, faceUrl, RULED, SCREEN_H, SCREEN_W, type Face } from '../ui/dealer-art.ts';
import { mix } from '../ui/npc-art.ts';
import { token } from '../ui/tokens.ts';
import { cardTexture } from './cards.ts';
import { loft, rod, Toon, type Pt } from './toon.ts';

/** Do começo do gesto até a carta sair da mão, em segundos. */
export const RELEASE = .2;
const TURN = -.42; // pose do desenho da Sofia: a TV meio de lado, com a lateral à mostra
const UNIT = .024, v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
// medidas na unidade do desenho da Sofia; y = 0 é a borda da mesa
const NECK = 50, HEAD_UP = 34, UPPER = 34, FORE = 33;
const REST = { x: -15, y: 9, z: 13 }, WIND = { x: -12, y: 40, z: 26 }; // braço livre
const THROW = [{ x: -66, y: 26, z: 34 }, { x: 0, y: 24, z: 42 }, { x: 14, y: 27, z: 38 }]; // esquerda, frente, direita
const PULL = [{ x: -72, y: 78, z: 4 }, { x: -76, y: 18, z: 14 }], GRAB = { x: -62, y: 64, z: -14 }; // na roleta: puxão para girar e mão que trava
const HOLD = { x: 70, y: 50, z: 12 }; // mão da carta CHAOS
const TRICK_GAP = 2600, LEAN = -.2; // pausa entre os truques com a CHAOS, em ms, e inclinação dela na mão
const VEST: Pt[] = [[-12, -54], [12, -54], [29, -46], [23, -14], [28, 8], [26, 60], [-26, 60], [-28, 8], [-23, -14], [-29, -46]];
const TV: Pt[] = [[-44, -31], [44, -31], [47, -28], [47, 28], [44, 31], [-44, 31], [-47, 28], [-47, -28]];
const GLASS: Pt[] = [[-41, -23], [-38, -26], [27, -26], [30, -23], [30, 23], [27, 26], [-38, 26], [-41, 23]];

/** Um braço de duas peças: o cotovelo sai da posição da mão. */
export class Arm {
  readonly hand = new THREE.Group(); private parts: THREE.Group[]; private elbow: THREE.Group; private from: THREE.Vector3; private pole: THREE.Vector3;
  constructor(toon: Toon, to: THREE.Group, from: THREE.Vector3, pole: THREE.Vector3, sleeve: string, skin = token('paper')) {
    this.from = from; this.pole = pole;
    this.parts = [UPPER, FORE].map((len, i) => { const g = new THREE.Group(); toon.solid(g, new THREE.CylinderGeometry(i ? 6 : 7, i ? 7 : 8, len, 8).translate(0, len / 2, 0), sleeve); to.add(g); return g; });
    this.elbow = new THREE.Group(); toon.solid(this.elbow, new THREE.IcosahedronGeometry(7.4, 1), sleeve, false); to.add(this.elbow, this.hand);
    // luva: palma, polegar e punho da camisa
    toon.solid(this.hand, new THREE.IcosahedronGeometry(9, 1).scale(1, .95, .8), skin); toon.solid(this.hand, new THREE.IcosahedronGeometry(4, 1).translate(-6, 6, 4), skin);
  }
  put(p: { x: number; y: number; z: number }) {
    const to = v(p.x, p.y, p.z).sub(this.from), d = Math.min(UPPER + FORE - .5, to.length()), dir = to.normalize(), a = (UPPER ** 2 - FORE ** 2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, UPPER ** 2 - a * a));
    const side = this.pole.clone().addScaledVector(dir, -this.pole.dot(dir)).normalize(), elbow = this.from.clone().addScaledVector(dir, a).addScaledVector(side, h), hand = this.from.clone().addScaledVector(dir, d), up = v(0, 1, 0);
    this.parts[0].position.copy(this.from); this.parts[0].quaternion.setFromUnitVectors(up, elbow.clone().sub(this.from).normalize());
    this.parts[1].position.copy(elbow); this.parts[1].quaternion.setFromUnitVectors(up, hand.clone().sub(elbow).normalize()); this.elbow.position.copy(elbow); this.hand.position.copy(hand);
  }
}

/** O Dealer da Sofia em 3D: cabeça de TV, pescoço de metal, colete e dois braços. Rosto e gestos vêm dos dados. */
export class Dealer extends THREE.Group {
  private toon = new Toon(1.7); private faces = new Map<Face, THREE.Texture>(); private wide = new Map<Face, THREE.Texture>(); /* o segundo quadro das criaturas */ private face: Face | null = null; private glass: THREE.MeshBasicMaterial;
  private snow = document.createElement('canvas'); private snowMap: THREE.CanvasTexture; private last = 0;
  // cabeça em camadas, para os movimentos se somarem: balanço → olhar → surto → giro no próprio centro
  private sway = new THREE.Group(); private gaze = new THREE.Group(); private mad = new THREE.Group(); private core = new THREE.Group(); private ant = new THREE.Group(); private neck = new THREE.Group();
  private free: Arm; private holder: Arm; private at = { ...REST }; private hold = { ...HOLD }; private held = new THREE.Group(); private chaos = new THREE.Group(); private card!: THREE.Group;
  private play = { x: 0, y: 0, z: 0, turn: 0 }; private trick: gsap.core.Timeline | null = null; private nth = 0; private next = 0; private clock = 0; // truques com a CHAOS
  private back: gsap.core.Tween | null = null; private grip: gsap.core.Timeline | null = null; private throws: gsap.core.Timeline[] = []; private fit: gsap.core.Timeline | null = null; private twins: THREE.Object3D[] = []; private aim: number | null = null; // para onde olha, em radianos
  constructor() {
    super(); this.scale.setScalar(UNIT); this.rotation.y = -.14; this.position.set(0, .2, -4.3); const t = this.toon, sleeve = mix(token('felt-in'), token('npc-vera'), .28), paper = token('paper'), metal = token('metal'), loader = new THREE.TextureLoader();
    const load = (url: string) => { const m = loader.load(url); m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 8; m.wrapT = THREE.RepeatWrapping; return m; };
    // corpo: colete, ombros e gravata
    t.solid(this, loft(VEST, [[0, 1], [-26, .96]]), token('wine')); t.plate(this, VEST, load(chestUrl()), [-32, -58, 64, 124], .5);
    for (const s of [-1, 1]) t.solid(this, new THREE.IcosahedronGeometry(9.5, 1).translate(s * 28, 40, -12), sleeve);
    for (const s of [-1, 1]) t.solid(this, new THREE.ConeGeometry(7.5, 13, 4).rotateZ(s * Math.PI / 2).translate(s * 7, 50, 5), sleeve); t.solid(this, new THREE.IcosahedronGeometry(3.6, 0).translate(0, 50, 7), sleeve);
    this.neck.position.set(0, NECK, -12); for (let i = 0; i < 4; i++) t.solid(this.neck, new THREE.CylinderGeometry(i % 2 ? 7 : 9, i % 2 ? 7 : 9, 5.4, 10).translate(0, 2 + i * 5.2, 0), metal); this.add(this.neck);
    // cabeça
    this.sway.position.set(0, NECK + 16, -12); this.add(this.sway); this.sway.add(this.gaze); this.gaze.rotation.order = 'YXZ'; this.gaze.add(this.mad); this.mad.add(this.core); this.core.position.y = HEAD_UP; const h = this.core;
    t.solid(h, loft(TV, [[22, .97], [19, 1], [-16, 1], [-20, .86], [-38, .62]]), token('wood')); t.solid(h, loft(GLASS, [[23.5, 1.05], [21, 1.05]]), token('void'), false);
    this.snow.width = 18; this.snow.height = 12; this.snowMap = new THREE.CanvasTexture(this.snow); this.snowMap.colorSpace = THREE.SRGBColorSpace; this.snowMap.magFilter = THREE.NearestFilter;
    for (const f of ['idle', 'bars', 'no_signal', ...RULED] as Face[]) this.faces.set(f, load(faceUrl(f)));
    for (const f of RULED) this.wide.set(f, load(faceUrl(f, true)));
    this.glass = t.plate(h, GLASS, this.faces.get('idle')!, [-5.5 - SCREEN_W / 2, -SCREEN_H / 2, SCREEN_W, SCREEN_H], 24);
    for (const y of [16, 5]) t.solid(h, new THREE.CylinderGeometry(3.4, 3.4, 4, 10).rotateX(Math.PI / 2).translate(38.5, y, 24), paper);
    for (const y of [-6, -11, -16]) t.solid(h, new THREE.BoxGeometry(8, 2, 2).translate(38.5, y, 22.5), token('wine'), false);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) t.solid(h, new THREE.BoxGeometry(2, 2, 18).translate(s * 47, 8 - i * 8, 0), token('wine'), false);
    this.ant.position.y = 31; h.add(this.ant); for (const [x, bx, by] of [[-7, -24, 24], [9, 26, 27]]) { t.solid(this.ant, rod(v(x, 0, 0), v(bx, by, 0), 1.7), token('muted')); t.solid(this.ant, new THREE.IcosahedronGeometry(4.4, 1).translate(bx, by, 0), token('cyan')); }
    // braços: o livre distribui, o outro segura a CHAOS
    this.free = new Arm(t, this, v(-28, 40, -10), v(-1, -.15, -.2), sleeve); this.holder = new Arm(t, this, v(28, 40, -10), v(.3, -1, 0), sleeve);
    const card = (to: THREE.Group, name: 'back' | 'chaos', angle: number, z: number) => { const g = new THREE.Group(), e: Pt[] = [[-13, -19], [13, -19], [13, 19], [-13, 19]]; t.solid(g, loft(e, [[.6, 1], [-.6, 1]]), paper); t.plate(g, e, cardTexture(name), [-13, -19, 26, 38], .9); g.position.set(0, 21, z); g.rotation.z = angle; to.add(g); return g; };
    this.card = card(this.chaos, 'chaos', LEAN, 2); const rear = new THREE.Group(), edge: Pt[] = [[-13, -19], [13, -19], [13, 19], [-13, 19]]; rear.rotation.y = Math.PI; t.plate(rear, edge, cardTexture('chaos'), [-13, -19, 26, 38], .9); this.card.add(rear); /* desenho dos dois lados, para girar */ this.holder.hand.add(this.chaos); card(this.held, 'back', .16, 3); card(this.held, 'back', -.16, 5); this.held.visible = false; this.free.hand.add(this.held);
    this.arms(); this.setFace('idle');
  }
  light(k: number) { this.toon.light(k); }
  setFace(f: Face) { if (f === this.face) return; this.face = f; if (f === 'thinking') this.noise(); this.glass.map = f === 'thinking' ? this.snowMap : this.faces.get(f)!; }
  /** Vira a cabeça para um ponto da mesa, ou volta à pose de repouso. Durante um surto, espera ele acabar. */
  look(to: THREE.Vector3 | null) {
    // um pouco menos que o ângulo real, para o rosto não sumir de perfil
    const yaw = to && Math.atan2(to.x - this.position.x, to.z - this.position.z) * .8; if (yaw === this.aim) return;
    this.aim = yaw; if (!this.fit) this.turn(yaw);
  }
  private turn(yaw: number | null) { gsap.to(this.gaze.rotation, { y: yaw == null ? 0 : yaw - TURN - this.rotation.y, x: yaw == null ? 0 : .1, z: -.08 * Math.sign(yaw ?? 0), duration: .4, ease: 'power2.inOut', overwrite: true }); }
  /** O braço da carta sobe e bate em `delay` segundos. */
  slam(delay: number) {
    this.settle();
    gsap.killTweensOf(this.hold); gsap.timeline({ delay: Math.max(0, delay - .3) }).to(this.hold, { x: 58, y: 84, z: 8, duration: .2, ease: 'power1.out' }).to(this.hold, { x: 40, y: 15, z: 38, duration: .1, ease: 'power2.in' }).to(this.hold, { ...HOLD, duration: .25 }, '+=.1');
  }
  /** Lança cartas para um lado (-1 esquerda, 0 frente, 1 direita), depois de `wait` segundos. */
  deal(side: number, wait: number) {
    this.grip?.kill(); this.back?.kill(); this.throws = this.throws.filter(t => t.progress() < 1);
    this.throws.push(gsap.timeline({ delay: wait }).call(() => { this.held.visible = true; }, [], .001).to(this.at, { ...WIND, duration: .12, ease: 'power1.out' }, 0).to(this.at, { ...THROW[side + 1], duration: .1, ease: 'power2.in' }, .12).call(() => { this.held.visible = false; }, [], RELEASE));
    this.back = gsap.to(this.at, { ...REST, delay: wait + .4, duration: .25, ease: 'power1.inOut' });
  }
  /** Puxa a roleta para baixo e a faz girar. */
  pull() { this.clearHand(); this.grip = gsap.timeline().to(this.at, { ...PULL[0], duration: .15, ease: 'power1.out' }).to(this.at, { ...PULL[1], duration: .14, ease: 'power2.in' }).to(this.at, { ...REST, duration: .3, ease: 'power1.inOut' }, '+=.1'); }
  /** Trava a roleta com a mão em `when` segundos, segura e solta. */
  grab(when: number) { this.clearHand(); this.grip = gsap.timeline().to(this.at, { ...PULL[0], duration: when - .12, ease: 'power1.out' }).to(this.at, { ...GRAB, duration: .12, ease: 'power3.in' }).to(this.at, { ...REST, duration: .3, ease: 'power1.inOut' }, '+=.7'); }
  private clearHand() { this.grip?.kill(); this.back?.kill(); for (const t of this.throws) t.kill(); this.throws = []; this.held.visible = false; }
  /** Onde a mão solta a carta, na cena. */
  release(side: number) { const p = THROW[side + 1]; return v(p.x, p.y, p.z).multiplyScalar(UNIT).applyEuler(this.rotation).add(this.position); }
  /** Volta tudo ao repouso, sem gesto pendente. */
  rest() { this.calm(); this.settle(); this.next = 0; this.grip?.kill(); this.aim = null; gsap.killTweensOf(this.gaze.rotation); this.gaze.rotation.set(0, 0, 0); this.back?.kill(); for (const t of this.throws) t.kill(); this.throws = []; gsap.killTweensOf(this.hold); Object.assign(this.at, REST); Object.assign(this.hold, HOLD); this.held.visible = false; this.arms(); }
  /** A carta CHAOS some da mão enquanto a regra nova é apresentada: é ela que cai na tela. */
  holdChaos(on: boolean) {
    if (on === this.chaos.visible) return; this.settle(); this.chaos.visible = on;
    if (on) this.trick = gsap.timeline().fromTo(this.card.scale, { x: .01, y: .01, z: .01 }, { x: 1, y: 1, z: 1, duration: .3, ease: 'back.out(2)' }).fromTo(this.card.rotation, { y: -Math.PI * 2 }, { y: 0, duration: .4, ease: 'power2.out' }, 0);
  }
  /** Um truque de baralho por vez, sempre na mesma ordem. */
  private juggle() {
    this.settle(); const { play, card } = this, t = this.trick = gsap.timeline();
    switch (this.nth++ % 4) {
      case 0: // gira em pé na ponta dos dedos
        t.to(play, { y: 7, duration: .25, ease: 'power2.out' }).to(card.rotation, { y: Math.PI * 4, duration: 1.1, ease: 'power2.inOut' }, .1).to(play, { y: 0, duration: .3, ease: 'power1.inOut' }, 1.1); break;
      case 1: // joga para o alto, ela capota e cai na mão
        t.to(play, { y: -9, duration: .2, ease: 'power1.inOut' }).to(play, { y: 9, duration: .1, ease: 'power2.in' }).to(card.position, { y: 71, duration: .4, ease: 'power2.out' }, .28).to(card.rotation, { x: -Math.PI * 4, duration: .8, ease: 'none' }, .28).to(play, { y: 0, duration: .3, ease: 'power1.inOut' }, .4)
          .to(card.position, { y: 21, duration: .4, ease: 'power2.in' }, .68).to(play, { y: -8, duration: .1, ease: 'power2.out' }, 1.06).to(play, { y: 0, duration: .35, ease: 'back.out(3)' }, 1.16); break;
      case 2: // dá a volta em torno da mão
        t.to(play, { turn: .35, duration: .2, ease: 'power1.out' }).to(play, { turn: -Math.PI * 2, duration: .75, ease: 'power2.inOut' }).to(play, { x: 5, y: 5, duration: .35, repeat: 1, yoyo: true, ease: 'sine.inOut' }, .25); break;
      case 3: // ameaça bater na mesa e recolhe, abanando
        t.to(play, { y: 10, z: -4, duration: .25, ease: 'power1.out' }).to(play, { y: -12, z: 18, duration: .14, ease: 'power2.in' }).to(play, { turn: .22, duration: .09, repeat: 5, yoyo: true, ease: 'sine.inOut' }, '+=.1').to(play, { x: 0, y: 0, z: 0, duration: .35, ease: 'power2.inOut' });
    }
  }
  /** Interrompe o truque e devolve a carta à mão. */
  private settle() { this.trick?.kill(); this.trick = null; Object.assign(this.play, { x: 0, y: 0, z: 0, turn: 0 }); this.card.position.y = 21; this.card.rotation.set(0, 0, LEAN); this.card.scale.setScalar(1); }
  /** O surto de cada regra: um só, de até 2 s, e a cabeça volta ao lugar. */
  freak(e: Effect) {
    this.calm(); const { mad, core, neck, ant } = this, r = mad.rotation, p = mad.position, s = mad.scale, t = this.fit = gsap.timeline({ onComplete: () => { this.calm(); this.turn(this.aim); } }); this.turn(null);
    const stretch = (up: number, duration: number, ease: string) => t.to(p, { y: up, duration, ease }).to(neck.scale, { y: 1 + up / 18, duration, ease }, '<');
    const buzz = (n: number, when: gsap.Position) => t.fromTo(ant.rotation, { z: -.16 }, { z: .16, duration: .05, repeat: n, yoyo: true, ease: 'none', immediateRender: false }, when).to(ant.rotation, { z: 0, duration: .05 });
    switch (e) {
      case 'OPEN_HAND': // o pescoço espicha e ele espia para os dois lados
        stretch(15, .2, 'back.out(3)'); t.to(r, { y: -.45, z: .14, duration: .18 }).to(r, { y: 1.25, z: -.14, duration: .22 }, '+=.2').to(r, { y: 0, z: 0, duration: .15 }, '+=.2'); stretch(0, .35, 'bounce.out'); buzz(15, .2); break;
      case 'THIRD_CARD': // vê triplo: duas cópias da cabeça saem dos lados e voltam
        for (const side of [-1, 1]) { const c = mad.clone(); this.twins.push(c); this.gaze.add(c); t.to(c.position, { x: side * 74, z: -26, duration: .3, ease: 'back.out(2)' }, 0).to(c.rotation, { y: side < 0 ? .1 : .6, z: side * -.2, duration: .3 }, 0).to(c.position, { y: 7, duration: .12, repeat: 5, yoyo: true }, side > 0 ? .41 : .35).to(c.position, { x: 0, y: 0, z: -4, duration: .25, ease: 'power2.in' }, 1.4).to(c.rotation, { y: 0, z: 0, duration: .25 }, 1.4); }
        t.to(s, { x: 1.15, y: 1.15, z: 1.15, duration: .08, repeat: 1, yoyo: true }, 1.65); break;
      case 'DEAD_SUIT': // morre: a cabeça despenca, balança e volta num tranco
        t.to(r, { z: -1.25, x: .25, duration: .35, ease: 'bounce.out' }).to(p, { x: 12, y: -6, duration: .35, ease: 'bounce.out' }, 0).to(ant.rotation, { z: -.6, duration: .3 }, .1).to(r, { z: -1.1, duration: .18, repeat: 3, yoyo: true, ease: 'sine.inOut' }, .45).to(r, { z: 0, x: 0, duration: .15, ease: 'back.out(4)' }, 1.5).to(p, { x: 0, y: 0, duration: .15 }, 1.5); buzz(7, 1.55); break;
      case 'UPSIDE_DOWN': // a cabeça gira, para de ponta-cabeça e completa a volta
        stretch(10, .12, 'power1.out'); t.to(core.rotation, { z: -Math.PI, duration: .4, ease: 'back.inOut(1.6)' }).to(core.rotation, { z: -Math.PI * 4, duration: .8, ease: 'power3.inOut' }, '+=.35'); stretch(0, .2, 'bounce.out'); break;
      case 'SMALL_IS_BIG': // incha, murcha e volta
        t.to(s, { x: 1.32, y: 1.32, z: 1.32, duration: .3, ease: 'back.out(3)' }).to(r, { z: .09, duration: .06, repeat: 5, yoyo: true }).to(s, { x: .42, y: .42, z: .42, duration: .18, ease: 'power2.in' }).to(p, { x: 5, duration: .06, repeat: 5, yoyo: true }).to(s, { x: 1, y: 1, z: 1, duration: .5, ease: 'elastic.out(1.1,.4)' }); break;
      case 'BET_LID': // esmagado por uma tampa: treme, tenta subir e salta
        t.to(s, { y: .48, x: 1.2, z: 1.2, duration: .1, ease: 'power3.in' }).to(p, { x: 3, duration: .04, repeat: 9, yoyo: true }).to(s, { y: .72, x: 1.1, z: 1.1, duration: .35, ease: 'power1.in' }).to(s, { y: .48, x: 1.2, z: 1.2, duration: .08 }).to(s, { x: 1, y: 1, z: 1, duration: .5, ease: 'elastic.out(1.2,.35)' }, '+=.2'); break;
      case 'TABLE_TAX': { // caça-níqueis: o rosto rola na tela enquanto a TV chacoalha
        const reel = this.faces.get('TABLE_TAX')!.offset; t.fromTo(reel, { y: 0 }, { y: 7, duration: 1.1, ease: 'power2.out' }, 0).fromTo(r, { z: -.05 }, { z: .05, duration: .065, repeat: 14, yoyo: true, ease: 'none' }, 0).to(r, { z: 0, duration: .05 }, 1.05).to(p, { y: -7, duration: .07, repeat: 1, yoyo: true }, 1.15); buzz(7, 1.2); break;
      }
      case 'BOUNTY': // mira em saltos secos e dá dois coices
        [-.45, 1.1, .15, 0].forEach((y, i) => t.to(r, { y, duration: .05 }, i * .25)); for (const k of [1.1, 1.4]) t.to(r, { x: -.45, duration: .05 }, k).to(p, { z: -12, duration: .05 }, k).to(r, { x: 0, duration: .2, ease: 'power2.out' }, k + .05).to(p, { z: 0, duration: .2, ease: 'power2.out' }, k + .05);
    }
    return t;
  }
  private calm() {
    this.fit?.kill(); this.fit = null; for (const c of this.twins) c.removeFromParent(); this.twins = [];
    for (const g of [this.mad, this.core, this.ant]) g.rotation.set(0, 0, 0); this.mad.position.set(0, 0, 0); this.mad.scale.setScalar(1); this.neck.scale.setScalar(1); this.faces.get('TABLE_TAX')!.offset.y = 0;
  }
  private arms() { this.free.put(this.at); const { hold: h, play: p, clock: c } = this; this.holder.put({ x: h.x + p.x + Math.sin(c * 1.3) * 2, y: h.y + p.y + Math.sin(c * 2.6) * 1.6, z: h.z + p.z }); this.held.rotation.set(-.3, 0, 0); this.chaos.rotation.set(-.3 + Math.sin(c * 1.9) * .06, -.15 + Math.sin(c * 1.3) * .28, p.turn + Math.sin(c * 1.7) * .09); }
  /** Respiração, braços e estática. */
  tick(ms: number) {
    const t = this.clock = ms / 1000; this.sway.position.y = NECK + 16 + Math.sin(t * 1.5) * .7; this.sway.rotation.set(-.14 + Math.sin(t * .8) * .025, TURN + Math.sin(t * .55) * .08, Math.sin(t * .7) * .025); this.arms();
    if (!this.chaos.visible || this.trick?.isActive() || gsap.isTweening(this.hold)) this.next = ms + TRICK_GAP; else if (!this.next || this.next > ms + TRICK_GAP) this.next = ms + 800; else if (ms > this.next) this.juggle();
    const other = this.face && this.wide.get(this.face); if (other) { const k = ms % 3100, map = k < 170 || (k > 260 && k < 480) ? other : this.faces.get(this.face!)!; if (this.glass.map !== map) { other.offset.copy(this.faces.get(this.face!)!.offset); this.glass.map = map; } } // de tempos em tempos a pupila fecha e a boca abre
    if (this.face === 'thinking' && ms - this.last > 80) { this.last = ms; this.noise(); }
  }
  private noise() { const g = this.snow.getContext('2d')!, c = ['metal', 'muted', 'screen']; for (let y = 0; y < 12; y++) for (let x = 0; x < 18; x++) { g.fillStyle = token(c[Math.random() * 3 | 0]); g.fillRect(x, y, 1, 1); } this.snowMap.needsUpdate = true; }
}
