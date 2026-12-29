import gsap from 'gsap';
import * as THREE from 'three';
import type { Effect } from '../replay/events.ts';
import { chestUrl, faceUrl, RULED, SCREEN_H, SCREEN_W, type Face } from '../ui/dealer-art.ts';
import { mix } from '../ui/npc-art.ts';
import { token } from '../ui/tokens.ts';
import { cardTexture, SUITS } from './cards.ts';
import { TAX_COINS, TAX_STEP, TAX_WAIT } from './chips.ts';
import { loft, rod, Toon, type Pt } from './toon.ts';

/** Do começo do gesto até a carta sair da mão, em segundos. */
export const RELEASE = .2;
const TURN = -.42; // pose do desenho da Sofia: a TV meio de lado, com a lateral à mostra
const UNIT = .024, v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
// medidas na unidade do desenho da Sofia; y = 0 é a borda da mesa
const NECK = 50, HEAD_UP = 34, UPPER = 34, FORE = 33;
const REST = { x: -3, y: 25, z: 21 }, WIND = { x: 8, y: 31, z: 25 }; // braço livre: em repouso, pose de mordomo, com o antebraço cruzado e o dorso da mão para fora, encostado no paletó
const THROW = [{ x: -66, y: 26, z: 34 }, { x: -16, y: 39, z: 48 }, { x: 24, y: 37, z: 34 }]; // esquerda, frente, direita
const PULL = [{ x: -64, y: 90, z: -6 }, { x: -78, y: 16, z: 12 }], GRAB = { x: -62, y: 64, z: -14 }; // na roleta: puxão para girar e mão que trava
const HOLD = { x: 70, y: 50, z: 12 }; // mão da carta CHAOS
const TRICK_GAP = 2600, LEAN = -.2; // pausa entre os truques com a CHAOS, em ms, e inclinação dela na mão
const VEST: Pt[] = [[-12, -54], [12, -54], [29, -46], [23, -14], [28, 8], [26, 60], [-26, 60], [-28, 8], [-23, -14], [-29, -46]];
const TV: Pt[] = [[-44, -31], [44, -31], [47, -28], [47, 28], [44, 31], [-44, 31], [-47, 28], [-47, -28]];
const GLASS: Pt[] = [[-41, -23], [-38, -26], [27, -26], [30, -23], [30, 23], [27, 26], [-38, 26], [-41, 23]];

/** O que o surto precisa saber da regra para virar dica: onde está e que cor tem quem ela atinge, e o naipe morto. */
export type Hint = { at: THREE.Vector3 | null; suit?: string };
/** Audiência a partir da qual o Dealer pira, e a pausa entre um ataque e outro, em ms. */
const MANIA = .8, MANIA_GAP = 4200;

/** Um braço de duas peças: o cotovelo sai da posição da mão. */
export class Arm {
  readonly hand = new THREE.Group(); readonly wrist = new THREE.Group(); /* gira com o antebraço */ private point = new THREE.Group(); private side = 0; private fingers: THREE.Object3D[] = []; private open = new THREE.Group(); private fist = new THREE.Group(); private parts: THREE.Group[]; private elbow: THREE.Group; private from: THREE.Vector3; private pole: THREE.Vector3;
  constructor(toon: Toon, to: THREE.Group, from: THREE.Vector3, pole: THREE.Vector3, sleeve: string, skin = token('paper'), glove = 0 /* luva do Dealer: 1 ou -1, o lado de fora da mão */) {
    this.from = from; this.pole = pole;
    this.parts = [UPPER, FORE].map((len, i) => { const g = new THREE.Group(); toon.solid(g, new THREE.CylinderGeometry(i ? 6 : 7, i ? 7 : 8, len, 8).translate(0, len / 2, 0), sleeve); to.add(g); return g; });
    this.elbow = new THREE.Group(); toon.solid(this.elbow, new THREE.IcosahedronGeometry(7.4, 1), sleeve, false); to.add(this.elbow, this.hand);
    if (!glove) { toon.solid(this.hand, new THREE.IcosahedronGeometry(9, 1).scale(1, .95, .8), skin); toon.solid(this.hand, new THREE.IcosahedronGeometry(4, 1).translate(-6, 6, 4), skin); return; }
    // luva de crupiê: punho da camisa com debrum vinho, palma, polegar e três dedos separados, como nos desenhos antigos
    const fore = this.parts[1]; toon.solid(fore, new THREE.CylinderGeometry(9.2, 9.2, 3.4, 10).translate(0, FORE - 17, 0), token('wine')); toon.solid(fore, new THREE.CylinderGeometry(8.4, 9.4, 6, 10).translate(0, FORE - 12, 0), skin); toon.solid(fore, new THREE.CylinderGeometry(6.8, 6.8, 10, 10).translate(0, FORE - 4.5, 0), skin, false); // o pulso da luva cobre a ponta da manga
    const limb = (to: THREE.Group, x: number, y: number, z: number, len: number, r: number, rx: number, rz: number) => { const g = new THREE.Group(); toon.solid(g, new THREE.CapsuleGeometry(r, len, 4, 8).translate(0, len / 2, 0), skin); g.position.set(x, y, z); g.rotation.set(rx, 0, rz); to.add(g); return g; };
    const out = this.side = glove, palm = (to: THREE.Group, x: number, y: number, z: number) => { const g = new THREE.Group(); toon.solid(g, new THREE.IcosahedronGeometry(9, 2).scale(.95, 1.05, .7), skin); g.position.set(x, y, z); to.add(g); };
    // aberta e apontando: desenhadas com os dedos para +y e o dorso para +z; `put` as gira para seguir o antebraço
    palm(this.open, 0, 0, 0); for (const x of [-5.9, 0, 5.9]) this.fingers.push(limb(this.open, x, 4, 1, x ? 11 : 13, 3, .05, x * -.012));
    for (const x of [-4.4, 0, 4.4]) toon.solid(this.open, new THREE.CapsuleGeometry(.75, 6, 2, 6).translate(x, -1, 7 - Math.abs(x) * .28), token('void'), false); // costuras do dorso
    limb(this.open, out * -6, -1, 0, 8, 2.8, 0, out * .75);
    palm(this.point, 0, 0, 0); limb(this.point, out * -5, 4, 1, 17, 3.1, 0, 0); for (const x of [.8, 6.6]) limb(this.point, out * x, 4, 3, 3.5, 3.1, .5, 0); limb(this.point, out * -7, -2, 2, 7, 2.8, 0, out * .95);
    // pegada da CHAOS, nas medidas da carta (±13 × ±19, a partir do meio dela): palma e dedos por trás, as pontas dobram na borda de fora e o polegar aperta a borda de dentro, para a frente da carta ficar livre
    const grip = new THREE.Group(), seg = (a: number[], b: number[], r: number) => { const p = v(out * a[0], a[1], a[2]), q = v(out * b[0], b[1], b[2]), way = q.clone().sub(p), g = new THREE.CapsuleGeometry(r, way.length(), 4, 8).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), way.normalize())), m = p.add(q).multiplyScalar(.5); toon.solid(grip, g.translate(m.x, m.y, m.z), skin); };
    grip.position.set(0, 21, 2); grip.rotation.z = LEAN; palm(grip, out * 5, -20, -6); palm(grip, out * 8, -12, -7);
    for (const y of [-14.5, -8.7, -2.9]) { seg([8, y - 3, -5], [16.4, y, -1.5], 2.9); seg([16.4, y, -1.5], [14.6, y + .4, 3.4], 2.7); }
    palm(grip, out * -2, -22, -6); seg([-3, -24, -3], [-13.5, -20, -1], 3.3); seg([-13.5, -20, -1], [-15.4, -11.5, 1.6], 3); this.fist.add(grip); this.wrist.add(this.open, this.point); this.hand.add(this.wrist, this.fist); this.pose('open');
  }
  /** A pegada balança com a carta, menos quando ela gira em volta da mão. */
  follow(card: THREE.Euler, turn: number) { this.fist.rotation.set(card.x, card.y, card.z - turn); }
  /** Os dedos tamborilam, um depois do outro. */
  drum(t: number) { this.fingers.forEach((f, i) => { f.rotation.x = .05 + Math.max(0, Math.sin(t * 7 - i * .9)) * (t % 5 < 1.8 ? .35 : 0); }); }
  /** Mão aberta, apontando ou fechada em volta da CHAOS. */
  pose(p: 'open' | 'point' | 'fist') { this.point.visible = p === 'point'; this.open.visible = p === 'open'; this.fist.visible = p === 'fist'; }
  /** O ponto da mão com o braço esticado na direção de `to`. */
  toward(to: THREE.Vector3) { return to.clone().sub(this.from).setLength(UPPER + FORE - 3).add(this.from); }
  put(p: { x: number; y: number; z: number }) {
    const to = v(p.x, p.y, p.z).sub(this.from), d = Math.min(UPPER + FORE - .5, to.length()), dir = to.normalize(), a = (UPPER ** 2 - FORE ** 2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, UPPER ** 2 - a * a));
    const side = this.pole.clone().addScaledVector(dir, -this.pole.dot(dir)).normalize(), elbow = this.from.clone().addScaledVector(dir, a).addScaledVector(side, h), hand = this.from.clone().addScaledVector(dir, d), up = v(0, 1, 0);
    this.parts[0].position.copy(this.from); this.parts[0].quaternion.setFromUnitVectors(up, elbow.clone().sub(this.from).normalize());
    this.parts[1].position.copy(elbow); this.parts[1].quaternion.setFromUnitVectors(up, hand.clone().sub(elbow).normalize()); this.elbow.position.copy(elbow); this.hand.position.copy(hand); const y = hand.clone().sub(elbow).normalize(), z = v(0, .25, 1); z.addScaledVector(y, -y.dot(z)).normalize(); const x = y.clone().cross(z); this.wrist.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); this.wrist.scale.x = -this.side * x.y < -.35 ? -1 : 1; // o polegar fica sempre para cima: a mão espelha quando ele cairia para baixo
  }
}

/** O Dealer da Sofia em 3D: cabeça de TV, pescoço de metal, colete e dois braços. Rosto e gestos vêm dos dados. */
export class Dealer extends THREE.Group {
  private toon = new Toon(1.7); private faces = new Map<Face, THREE.Texture>(); private wide = new Map<Face, THREE.Texture>(); /* o segundo quadro das criaturas */ private face: Face | null = null; private glass: THREE.MeshBasicMaterial;
  private snow = document.createElement('canvas'); private snowMap: THREE.CanvasTexture; private last = 0;
  // cabeça em camadas, para os movimentos se somarem: balanço → olhar → surto → giro no próprio centro
  private sway = new THREE.Group(); private gaze = new THREE.Group(); private mad = new THREE.Group(); private core = new THREE.Group(); private ant = new THREE.Group(); private neck = new THREE.Group();
  private free: Arm; private holder: Arm; private at = { ...REST }; private hold = { ...HOLD }; private held = new THREE.Group(); private chaos = new THREE.Group(); private card!: THREE.Group;
  private play = { x: 0, y: 0, z: 0, turn: 0 }; private trick: gsap.core.Timeline | null = null; private nth = 0; private pointing: Arm | null = null; private jab = false; /* braço que aponta, e se o dedo já está esticado */ private next = 0; private clock = 0; // truques com a CHAOS
  private back: gsap.core.Tween | null = null; private grip: gsap.core.Timeline | null = null; private throws: gsap.core.Timeline[] = []; private fit: gsap.core.Timeline | null = null; private twins: THREE.Object3D[] = []; private lid = new THREE.Group(); private dead = new THREE.Group(); private deadArt = document.createElement('canvas'); private deadMap: THREE.CanvasTexture; /* objetos das dicas, escondidos fora do surto */ private hype = 0; private antic = 0; private nextMania = 0; private aim: number | null = null; // para onde olha, em radianos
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
    this.free = new Arm(t, this, v(-28, 40, -10), v(-1, -.15, -.2), sleeve, paper, -1); this.holder = new Arm(t, this, v(28, 40, -10), v(.3, -1, 0), sleeve, paper, 1);
    const card = (to: THREE.Group, name: 'back' | 'chaos', angle: number, z: number) => { const g = new THREE.Group(), e: Pt[] = [[-13, -19], [13, -19], [13, 19], [-13, 19]]; t.solid(g, loft(e, [[.6, 1], [-.6, 1]]), paper); t.plate(g, e, cardTexture(name), [-13, -19, 26, 38], .9); g.position.set(0, 21, z); g.rotation.z = angle; to.add(g); return g; };
    this.card = card(this.chaos, 'chaos', LEAN, 2); const rear = new THREE.Group(), edge: Pt[] = [[-13, -19], [13, -19], [13, 19], [-13, 19]]; rear.rotation.y = Math.PI; t.plate(rear, edge, cardTexture('chaos'), [-13, -19, 26, 38], .9); this.card.add(rear); /* desenho dos dois lados, para girar */ this.holder.hand.add(this.chaos); card(this.held, 'back', .16, 3); card(this.held, 'back', -.16, 5); this.held.visible = false; this.held.position.set(0, 5, -9); this.free.wrist.add(this.held); // presas atrás dos dedos: saem na direção do braço
    // objetos das dicas: tampa, fichas e a carta do naipe morto
    t.solid(this.lid, new THREE.BoxGeometry(116, 9, 70), metal); t.solid(this.lid, new THREE.BoxGeometry(34, 12, 12).translate(0, 10, 0), token('muted')); this.gaze.add(this.lid);
    this.deadArt.width = 260; this.deadArt.height = 364; this.deadMap = new THREE.CanvasTexture(this.deadArt); this.deadMap.colorSpace = THREE.SRGBColorSpace; const de: Pt[] = [[-20, -28], [20, -28], [20, 28], [-20, 28]]; t.solid(this.dead, loft(de, [[.8, 1], [-.8, 1]]), paper); t.plate(this.dead, de, this.deadMap, [-20, -28, 40, 56], 1.2); this.dead.position.set(0, 21, 2); this.dead.rotation.set(-.25, -.15, LEAN); this.dead.visible = false; this.holder.hand.add(this.dead);
    this.calm(); this.arms(); this.setFace('idle');
  }
  light(k: number) { this.toon.light(k); }
  setFace(f: Face) { if (f === this.face) return; this.face = f; if (f === 'thinking') this.noise(); this.glass.map = f === 'thinking' ? this.snowMap : this.faces.get(f)!; }
  /** Vira a cabeça para um ponto da mesa, ou volta à pose de repouso. Durante um surto, espera ele acabar. */
  look(to: THREE.Vector3 | null) {
    // um pouco menos que o ângulo real, para o rosto não sumir de perfil
    const yaw = to && this.yawTo(to); if (yaw === this.aim) return;
    this.aim = yaw; if (!this.fit) this.turn(yaw);
  }
  private yawTo(to: THREE.Vector3) { return Math.atan2(to.x - this.position.x, to.z - this.position.z) * .8; }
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
  pull() { this.clearHand(); this.grip = gsap.timeline().to(this.at, { ...PULL[0], duration: .22, ease: 'power2.out' }).to(this.at, { ...PULL[1], duration: .2, ease: 'power2.in' }).to(this.at, { ...REST, duration: .3, ease: 'power1.inOut' }, '+=.1'); }
  /** Trava a roleta com a mão em `when` segundos, segura e solta. */
  grab(when: number) { this.clearHand(); this.grip = gsap.timeline().to(this.at, { ...PULL[0], duration: when - .12, ease: 'power1.out' }).to(this.at, { ...GRAB, duration: .12, ease: 'power3.in' }).to(this.at, { ...REST, duration: .3, ease: 'power1.inOut' }, '+=.7'); }
  private clearHand() { this.grip?.kill(); this.back?.kill(); for (const t of this.throws) t.kill(); this.throws = []; this.held.visible = false; }
  /** Onde a mão solta a carta, na cena. */
  release(side: number) { const p = THROW[side + 1]; return v(p.x, p.y, p.z).multiplyScalar(UNIT).applyEuler(this.rotation).add(this.position); }
  /** Cobra a TAX: encara quem paga, aponta com o braço daquele lado e sacode o dedo a cada ficha que sai. */
  charge(to: THREE.Vector3) {
    this.calm(); this.settle(); this.clearHand(); gsap.killTweensOf(this.hold); const right = to.x - this.position.x > 2, arm = this.pointing = right ? this.holder : this.free, spot = right ? this.hold : this.at, home = right ? HOLD : REST;
    const front = Math.abs(to.x - this.position.x) < 2, goal = front ? v(-44, 62, 46) : arm.toward(this.worldToLocal(to.clone())), /* para o jogador, o braço vem na direção da câmera, acima da frase */ pull = { x: goal.x * .6, y: goal.y + 14, z: goal.z * .4 }, point = { x: goal.x, y: goal.y, z: goal.z }; this.turn(this.yawTo(to)); this.nextMania = 0;
    const t = this.fit = gsap.timeline({ onComplete: () => { this.calm(); this.turn(this.aim); } });
    if (right) t.to(this.chaos.scale, { x: .01, y: .01, z: .01, duration: .12 }, 0); // a CHAOS some da mão que aponta
    t.to(spot, { ...pull, duration: .2, ease: 'power1.out' }, 0).call(() => { this.jab = true; }, [], .15).to(spot, { ...point, duration: .12, ease: 'power3.in' }, .25).to(this.mad.position, { z: 10, y: -3, duration: .12, ease: 'power3.in' }, .25);
    for (let i = 0; i < TAX_COINS; i++) t.to(spot, { y: point.y + 9, duration: TAX_STEP * .4, repeat: 1, yoyo: true, ease: 'power1.out' }, TAX_WAIT + i * TAX_STEP);
    t.call(() => { this.jab = false; }, [], 1.75).to(spot, { ...home, duration: .3, ease: 'power2.inOut' }, 1.75).to(this.mad.position, { z: 0, y: 0, duration: .3 }, 1.75);
    if (right) t.to(this.chaos.scale, { x: 1, y: 1, z: 1, duration: .25, ease: 'back.out(2)' }, 1.95);
  }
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
      case 0: // sobe um pouco e gira em pé, em cima da mão aberta
        t.to(play, { y: 3, duration: .25, ease: 'power2.out' }).to(card.position, { y: 46, duration: .25, ease: 'power2.out' }, 0).to(card.position, { y: 21, duration: .2, ease: 'power2.in' }, 1.2).to(card.rotation, { y: Math.PI * 4, duration: 1.1, ease: 'power2.inOut' }, .1).to(play, { y: 0, duration: .3, ease: 'power1.inOut' }, 1.1); break;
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
  /** Desenha a carta do naipe morto; `cut` risca. */
  private bury(suit: string, cut: boolean) {
    const g = this.deadArt.getContext('2d')!, red = suit === 'h' || suit === 'd'; g.fillStyle = token('paper'); g.fillRect(0, 0, 260, 364); g.save(); g.translate(35, 87); g.scale(1.9, 1.9); g.fillStyle = token(red ? 'suit-red' : 'ink'); g.fill(new Path2D(SUITS[suit])); g.restore();
    if (cut) { g.strokeStyle = token(red ? 'ink' : 'suit-red'); g.lineWidth = 30; g.lineCap = 'round'; g.beginPath(); g.moveTo(34, 304); g.lineTo(226, 60); g.stroke(); } this.deadMap.needsUpdate = true;
  }
  /** Audiência de 0 a 1. Lá em cima, ele fica biruta: treme sem parar e, de tempos em tempos, tem um ataque. */
  setHype(v: number) { if (v >= MANIA && this.hype < MANIA) this.nextMania = 0; this.hype = v; }
  private mania() {
    this.calm(); const { mad, core, neck, ant } = this, r = mad.rotation, p = mad.position, t = this.fit = gsap.timeline({ onComplete: () => { this.calm(); this.turn(this.aim); } });
    t.to(ant.rotation, { z: .35, duration: .06, repeat: 23, yoyo: true, ease: 'none' }, 0);
    switch (this.antic++ % 3) {
      case 0: // caixa-surpresa: o pescoço vira mola, a cabeça salta e balança
        t.to(p, { y: 30, duration: .18, ease: 'back.out(3)' }, 0).to(neck.scale, { y: 2.6, duration: .18, ease: 'back.out(3)' }, 0).to(r, { z: .5, duration: .13, repeat: 7, yoyo: true, ease: 'sine.inOut' }, .15).to(r, { z: 0, duration: .1 }, 1.2).to(p, { y: 0, duration: .4, ease: 'bounce.out' }, 1.2).to(neck.scale, { y: 1, duration: .4, ease: 'bounce.out' }, 1.2); break;
      case 1: // pião: a cabeça gira no pescoço, cada vez mais rápido, e para num tranco
        t.to(r, { y: Math.PI * 8, duration: 1.3, ease: 'power2.in' }, 0).to(p, { y: 9, duration: 1.2, ease: 'power1.in' }, 0).to(r, { z: .3, duration: .1, repeat: 3, yoyo: true, ease: 'sine.inOut' }, 1.32).to(p, { y: 0, duration: .25, ease: 'bounce.out' }, 1.32); break;
      case 2: // gargalhada: joga a cabeça para trás e chacoalha, depois olha de lado
        t.to(r, { x: -.5, duration: .16, ease: 'back.out(2)' }, 0).to(p, { y: 6, duration: .07, repeat: 13, yoyo: true, ease: 'sine.inOut' }, .16).to(core.rotation, { z: .16, duration: .1, repeat: 9, yoyo: true, ease: 'sine.inOut' }, .16).to(r, { x: .2, y: .5, duration: .15, ease: 'power2.out' }, 1.18).to(r, { x: 0, y: 0, duration: .2 }, 1.5);
    }
  }
  /** O surto de cada regra: um só, de até 2 s, e a cabeça volta ao lugar. Cada um encena o que a regra faz, como dica (pedido da Sofia, 29/12). */
  freak(e: Effect, hint: Hint) {
    this.calm(); const { mad, core, neck, ant } = this, r = mad.rotation, p = mad.position, s = mad.scale, t = this.fit = gsap.timeline({ onComplete: () => { this.calm(); this.turn(this.aim); } }); this.turn(null); this.nextMania = 0;
    const face = hint.at ? this.yawTo(hint.at) - TURN - this.rotation.y : .4; // giro da cabeça para encarar quem a regra atinge
    const stretch = (up: number, duration: number, ease: string) => t.to(p, { y: up, duration, ease }).to(neck.scale, { y: 1 + up / 18, duration, ease }, '<');
    const buzz = (n: number, when: gsap.Position) => t.fromTo(ant.rotation, { z: -.16 }, { z: .16, duration: .05, repeat: n, yoyo: true, ease: 'none', immediateRender: false }, when).to(ant.rotation, { z: 0, duration: .05 });
    switch (e) {
      case 'OPEN_HAND': // o pescoço espicha e ele espia por cima as cartas de quem vai jogar aberto; disfarça e olha de novo
        stretch(17, .2, 'back.out(3)'); t.to(r, { y: face, x: .32, duration: .2, ease: 'power2.out' }).to(r, { y: face - Math.sign(face || 1) * .8, x: -.05, duration: .16 }, '+=.35').to(r, { y: face, x: .42, duration: .16, ease: 'back.out(2)' }, '+=.18').to(r, { y: 0, x: 0, duration: .2 }, '+=.4'); stretch(0, .3, 'bounce.out'); buzz(15, .2); break;
      case 'THIRD_CARD': // vê triplo: duas cópias da cabeça saem dos lados e voltam
        for (const side of [-1, 1]) { const c = mad.clone(); this.twins.push(c); this.gaze.add(c); t.to(c.position, { x: side * 74, z: -26, duration: .3, ease: 'back.out(2)' }, 0).to(c.rotation, { y: side < 0 ? .1 : .6, z: side * -.2, duration: .3 }, 0).to(c.position, { y: 7, duration: .12, repeat: 5, yoyo: true }, side > 0 ? .41 : .35).to(c.position, { x: 0, y: 0, z: -4, duration: .25, ease: 'power2.in' }, 1.4).to(c.rotation, { y: 0, z: 0, duration: .25 }, 1.4); }
        t.to(s, { x: 1.15, y: 1.15, z: 1.15, duration: .08, repeat: 1, yoyo: true }, 1.65); break;
      case 'DEAD_SUIT': { // a carta da mão dele vira o naipe, que é riscado e morre; a cabeça tomba para o outro lado
        const c = this.dead, chaos = this.chaos.scale, suit = hint.suit ?? 's'; this.settle(); this.bury(suit, false);
        t.to(chaos, { x: .01, duration: .12, ease: 'power2.in' }, 0).set(c, { visible: true }, .12).fromTo(c.scale, { x: .01, y: .68, z: .68 }, { x: .68, duration: .16, ease: 'back.out(2)' }, .12)
          .call(() => this.bury(suit, true), [], .6).fromTo(c.scale, { x: .8, y: .8 }, { x: .68, y: .68, duration: .14, ease: 'power2.in', immediateRender: false }, .6)
          .to(r, { z: 1.15, x: .2, duration: .35, ease: 'bounce.out' }, .7).to(p, { x: -10, y: -6, duration: .35, ease: 'bounce.out' }, .7).to(ant.rotation, { z: .5, duration: .3 }, .75)
          .to(r, { z: 0, x: 0, duration: .2, ease: 'back.out(3)' }, 1.6).to(p, { x: 0, y: 0, duration: .2 }, 1.6).to(ant.rotation, { z: 0, duration: .2 }, 1.6)
          .to(c.scale, { x: .01, duration: .12, ease: 'power2.in' }, 1.75).set(c, { visible: false }, 1.87).to(chaos, { x: 1, duration: .15, ease: 'back.out(2)' }, 1.87); break;
      }
      case 'UPSIDE_DOWN': // a cabeça gira, para de ponta-cabeça e completa a volta
        stretch(10, .12, 'power1.out'); t.to(core.rotation, { z: -Math.PI, duration: .4, ease: 'back.inOut(1.6)' }).to(core.rotation, { z: -Math.PI * 4, duration: .8, ease: 'power3.inOut' }, '+=.35'); stretch(0, .2, 'bounce.out'); break;
      case 'SMALL_IS_BIG': { // o pequeno vale mais: uma cabecinha cresce e empurra a grande, que murcha
        const c = mad.clone(); this.twins.push(c); this.gaze.add(c); c.position.set(-60, 6, 10); c.scale.setScalar(.01);
        t.to(c.scale, { x: .36, y: .36, z: .36, duration: .2, ease: 'back.out(3)' }, 0).to(c.position, { y: 16, duration: .1, repeat: 3, yoyo: true }, .2)
          .to(c.scale, { x: 1.2, y: 1.2, z: 1.2, duration: .3, ease: 'back.out(2)' }, .65).to(c.position, { x: -26, y: 0, duration: .3, ease: 'power2.out' }, .65).to(s, { x: .34, y: .34, z: .34, duration: .25, ease: 'power2.in' }, .7).to(p, { x: 58, z: 10, duration: .25, ease: 'power2.in' }, .7)
          .to(c.rotation, { z: .12, duration: .08, repeat: 5, yoyo: true }, 1).to(p, { y: 8, duration: .08, repeat: 5, yoyo: true }, 1)
          .to(c.scale, { x: .01, y: .01, z: .01, duration: .15, ease: 'power2.in' }, 1.6).to(p, { x: 0, y: 0, z: 0, duration: .15 }, 1.62).to(s, { x: 1, y: 1, z: 1, duration: .4, ease: 'back.out(2)' }, 1.62); break;
      }
      case 'BET_LID': { // a tampa cai e não deixa subir; ele força, apanha de novo e se livra dela
        const l = this.lid; l.visible = true; l.position.set(0, 170, 0); l.rotation.set(0, 0, 0); const down = 41, half = 56;
        t.to(l.position, { y: down, duration: .18, ease: 'power3.in' }, 0).to(s, { y: .5, x: 1.16, z: 1.16, duration: .07, ease: 'power3.in' }, .14).to(ant.scale, { y: .12, duration: .06 }, .12).to(p, { x: 3, duration: .04, repeat: 9, yoyo: true }, .22)
          .to(s, { y: .73, x: 1.06, z: 1.06, duration: .4, ease: 'power1.in' }, .65).to(l.position, { y: half, duration: .4, ease: 'power1.in' }, .65).to(l.rotation, { z: .06, duration: .06, repeat: 5, yoyo: true }, .68)
          .to(s, { y: .5, x: 1.16, z: 1.16, duration: .08 }, 1.07).to(l.position, { y: down, duration: .08 }, 1.07)
          .to(l.position, { x: 150, y: 190, duration: .4, ease: 'power2.out' }, 1.5).to(l.rotation, { z: -2.4, duration: .4 }, 1.5).to(l.scale, { x: .01, y: .01, z: .01, duration: .2 }, 1.72).to(s, { x: 1, y: 1, z: 1, duration: .45, ease: 'elastic.out(1.2,.35)' }, 1.5).to(ant.scale, { y: 1, duration: .3, ease: 'back.out(3)' }, 1.5); break;
      }
      case 'TABLE_TAX': // cobra: encara quem vai pagar, se debruça e bate a cabeça três vezes, como uma caixa registradora. As fichas só saem na cobrança, da pilha para o pote
        t.to(r, { y: face, x: .2, duration: .22, ease: 'power2.out' }, 0).to(p, { z: 12, duration: .22, ease: 'power2.out' }, 0);
        for (const k of [.45, .75, 1.05]) t.to(p, { y: -7, duration: .07, ease: 'power3.in' }, k).to(s, { x: 1.1, y: .86, duration: .07 }, k).to(p, { y: 0, duration: .16, ease: 'back.out(3)' }, k + .07).to(s, { x: 1, y: 1, duration: .16, ease: 'back.out(3)' }, k + .07);
        buzz(9, 1.12); t.to(r, { y: 0, x: 0, duration: .25, ease: 'power2.inOut' }, 1.7).to(p, { z: 0, duration: .25 }, 1.7); break;
      case 'BOUNTY': // procura o alvo em saltos secos, trava nele e atira duas vezes
        [face - .7, face + .5, face - .2, face].forEach((y, i) => t.to(r, { y, duration: .05 }, i * .25)); for (const k of [1.1, 1.4]) t.to(r, { x: -.45, duration: .05 }, k).to(p, { z: -12, duration: .05 }, k).to(r, { x: 0, duration: .2, ease: 'power2.out' }, k + .05).to(p, { z: 0, duration: .2, ease: 'power2.out' }, k + .05); t.to(r, { y: 0, duration: .2 }, 1.7);
    }
    return t;
  }
  private calm() {
    if (this.pointing) { this.jab = false; if (this.pointing === this.holder) Object.assign(this.hold, HOLD); else Object.assign(this.at, REST); this.pointing = null; }
    this.fit?.kill(); this.fit = null; for (const c of this.twins) c.removeFromParent(); this.twins = [];
    for (const g of [this.mad, this.core, this.ant]) g.rotation.set(0, 0, 0); this.mad.position.set(0, 0, 0); this.mad.scale.setScalar(1); this.neck.scale.setScalar(1); this.ant.scale.setScalar(1); for (const o of [this.lid, this.dead]) o.visible = false; this.lid.scale.setScalar(1); this.chaos.scale.setScalar(1);
  }
  private arms() { this.free.put(this.at); this.free.drum(this.clock); this.free.pose(this.jab && this.pointing === this.free ? 'point' : 'open'); const { hold: h, play: p, clock: c } = this;
    const loose = !this.dead.visible && (!this.chaos.visible || this.card.position.y > 27 || Math.abs(p.turn) > .4); this.chaos.position.z = loose ? 17 : 0; // sem a carta presa, a mão abre; a carta passa na frente dela
    this.holder.pose(this.jab && this.pointing === this.holder ? 'point' : loose ? 'open' : 'fist'); this.holder.put({ x: h.x + p.x + Math.sin(c * 1.3) * 2, y: h.y + p.y + Math.sin(c * 2.6) * 1.6, z: h.z + p.z });  this.chaos.rotation.set(-.3 + Math.sin(c * 1.9) * .06, -.15 + Math.sin(c * 1.3) * .28, p.turn + Math.sin(c * 1.7) * .09); this.holder.follow(this.chaos.rotation, p.turn); }
  /** Respiração, braços e estática. */
  tick(ms: number) {
    const t = this.clock = ms / 1000; this.sway.position.y = NECK + 16 + Math.sin(t * 1.5) * .7; this.sway.rotation.set(-.14 + Math.sin(t * .8) * .025, TURN + Math.sin(t * .55) * .08, Math.sin(t * .7) * .025); this.arms();
    if (!this.chaos.visible || this.dead.visible || this.pointing || this.trick?.isActive() || gsap.isTweening(this.hold)) this.next = ms + TRICK_GAP; else if (!this.next || this.next > ms + TRICK_GAP) this.next = ms + 800; else if (ms > this.next) this.juggle();
    const k = Math.max(0, (this.hype - MANIA) / (1 - MANIA)); if (this.hype >= MANIA) { // biruta: tremor constante e ataques
      const j = .5 + k; this.sway.rotation.z += Math.sin(t * 31) * .022 * j; this.sway.rotation.y += Math.sin(t * 23) * .03 * j; this.sway.position.y += Math.abs(Math.sin(t * 9)) * 1.6 * j;
      if (!ms || this.fit || !this.chaos.visible || this.face === 'thinking') this.nextMania = 0; else if (!this.nextMania) this.nextMania = ms + MANIA_GAP * (1.2 - k * .5); else if (ms > this.nextMania) { this.nextMania = 0; this.mania(); }
    }
    const other = this.face && this.wide.get(this.face); if (other) { const k = ms % 3100, map = k < 170 || (k > 260 && k < 480) ? other : this.faces.get(this.face!)!; if (this.glass.map !== map) { other.offset.copy(this.faces.get(this.face!)!.offset); this.glass.map = map; } } // de tempos em tempos a pupila fecha e a boca abre
    if (this.face === 'thinking' && ms - this.last > 80) { this.last = ms; this.noise(); }
  }
  private noise() { const g = this.snow.getContext('2d')!, c = ['metal', 'muted', 'screen']; for (let y = 0; y < 12; y++) for (let x = 0; x < 18; x++) { g.fillStyle = token(c[Math.random() * 3 | 0]); g.fillRect(x, y, 1, 1); } this.snowMap.needsUpdate = true; }
}
