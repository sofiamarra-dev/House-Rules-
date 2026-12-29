import * as THREE from 'three';
import type { TableState } from '../replay/table-state.ts';
import { ART_H, ART_W, cornersUrl, glassUrl, handsUrl, paint, personUrl, roomUrl, type Look, type Pose, type Side } from '../ui/npc-art.ts';
import { token } from '../ui/tokens.ts';
import { loft, rod, Toon, type Pt } from './toon.ts';

export const isHit = (s: TableState, i: number) => s.rules.some(r => r.active && r.target_seat === i);
/** O rosto de um assento. */
export const lookOf = (s: TableState, i: number, hit = isHit(s, i)): Look => { const x = s.seats[i]; return x.result ?? (x.folded || (x.stack === 0 && !x.cards.length) ? 'out' : hit ? 'hit' : 'normal'); };

const loader = new THREE.TextureLoader(), cache = new Map<string, THREE.Texture>();
export function texture(key: string, url: () => string) {
  let t = cache.get(key); if (!t) { t = loader.load(url()); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; cache.set(key, t); } return t;
}
const UNIT = .0052; // unidade do desenho → unidade da cena
const BASE = 225, DEPTH = 150; // pé da TV: metade da largura e fundo, para ela não encostar na mesa
const HOLLOW = 58; // quanto a tela é funda
/** Contorno da caixa e da tela de cada TV, com o centro da tela em 0,0 e y para baixo. */
const cut = (l: number, t: number, r: number, b: number, k: number): Pt[] => [[l + k, t], [r - k, t], [r, t + k], [r, b - k], [r - k, b], [l + k, b], [l, b - k], [l, t + k]];
const BOX: Record<string, Pt[]> = { otto: cut(-212, -182, 282, 184, 20), iris: cut(-224, -178, 224, 226, 46), nina: cut(-218, -184, 218, 220, 74), you: cut(-214, -178, 214, 216, 30) };
const GLASS: Record<string, Pt[]> = { otto: cut(-178, -148, 178, 148, 26), iris: cut(-184, -140, 184, 146, 34), nina: cut(-180, -148, 180, 148, 50), you: cut(-180, -146, 180, 146, 40) };
// para onde olham, em radianos: o pé encara o centro da mesa; a tela fica um pouco mais aberta, para a pessoa aparecer
const YAW: Record<string, number> = { otto: 1.5, nina: .95, iris: -1.5, you: .3 }, FACE: Record<string, number> = { otto: 1.16, nina: .74, iris: -1.16, you: .3 };

const LIFT = .38, GAP = .48; // Otto e Iris: altura extra e folga até a borda
/** Um NPC: uma TV de tubo num pedestal, com uma pessoa presa dentro. Quarto, pessoa, mãos e vidro ficam em profundidades diferentes. */
export class NpcTv extends THREE.Group {
  private npc: string; protected head = new THREE.Group(); protected person = new THREE.Group(); protected hands = new THREE.Group(); protected room = new THREE.Group(); protected glass = new THREE.Group(); protected antenna = new THREE.Group(); protected body: THREE.MeshBasicMaterial; protected unit = UNIT; protected face: number; private grip: THREE.MeshBasicMaterial; private frame: THREE.Sprite;
  protected toon = new Toon(9); private look: Look = 'normal'; private lean = 0; private phase: number; private aim: number | null = null; private turn = 0; /* para onde o rosto vira: -1 esquerda, 1 direita */
  constructor(name: string) {
    super(); this.npc = name; this.face = FACE[name] - YAW[name]; this.phase = name.charCodeAt(0); const p = paint(name), v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), h = this.head, t = this.toon;
    for (const l of ['normal', 'hit', 'win', 'lose', 'out'] as Look[]) { this.pic(l); texture(`${name}-hands-${l}`, () => handsUrl(name, l)); } for (const d of [-1, 0, 1] as Side[]) { this.pic('normal', d); this.pic('blink', d); }
    // pedestal: prato e coluna
    const stand = new THREE.Group(); stand.visible = name !== 'you'; stand.scale.setScalar(UNIT); this.add(stand, h); h.scale.setScalar(UNIT); if (name !== 'you') h.rotation.order = 'YXZ'; // inclina no eixo da própria TV: no do pedestal, as dos lados ficavam tortas
    t.solid(stand, new THREE.BoxGeometry(300, 26, DEPTH + 30).translate(0, 84, -DEPTH / 2), p.mid); t.solid(stand, new THREE.CylinderGeometry(34, 46, 300, 10).translate(0, -80, -DEPTH / 2), token('metal'));
    // caixa: a moldura da frente é vazada; atrás dela, o fundo e a corcova do tubo
    const box = BOX[name], hole = GLASS[name], ring = new THREE.Shape(box.map(([x, y]) => new THREE.Vector2(x, -y))); ring.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, -y))));
    t.solid(h, new THREE.ExtrudeGeometry(ring, { depth: HOLLOW, bevelEnabled: false }).translate(0, 0, -HOLLOW), p.c); t.solid(h, loft(box, [[-HOLLOW, 1], [-150, 1], [-168, .84], [-270, .56]]), p.c);
    const lip = new THREE.Shape(hole.map(([x, y]) => new THREE.Vector2(x * 1.05, -y * 1.06))); lip.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x * .985, -y * .985)))); t.solid(h, new THREE.ExtrudeGeometry(lip, { depth: 8, bevelEnabled: false }), p.deep, false);
    const layer = (to: THREE.Object3D, map: THREE.Texture, z: number, order: number, big = 1) => { const m = t.plate(to, [[-ART_W / 2, -ART_H / 2], [ART_W / 2, -ART_H / 2], [ART_W / 2, ART_H / 2], [-ART_W / 2, ART_H / 2]], map, [-ART_W / 2, -ART_H / 2, ART_W, ART_H], z), mesh = to.children[to.children.length - 1]; m.transparent = true; m.depthWrite = false; mesh.renderOrder = order; mesh.scale.setScalar(big); return m; };
    const { room, glass } = this; h.add(room, this.person, this.hands, glass, this.antenna);
    layer(room, texture(`${name}-room`, () => roomUrl(name)), -HOLLOW + 3, 1, 1.05); this.body = layer(this.person, this.pic('normal'), -34, 2); this.grip = layer(this.hands, texture(`${name}-hands-normal`, () => ''), -8, 3); layer(glass, texture(`${name}-glass`, () => glassUrl(name)), -2, 4);
    const knob = (x: number, y: number, r: number) => t.solid(h, new THREE.CylinderGeometry(r, r * 1.1, 20, 12).rotateX(Math.PI / 2).translate(x, y, 10), p.light), ball = (x: number, y: number, z: number, r: number) => t.solid(h, new THREE.SphereGeometry(r, 10, 8).translate(x, y, z), p.light);
    if (name === 'otto') { // botões e alto-falante do lado, alça em cima
      knob(232, 116, 24); knob(232, 50, 24); for (let i = 0; i < 6; i++) t.solid(h, new THREE.BoxGeometry(60, 9, 6).translate(232, -8 - i * 24, 2), p.deep, false);
      for (const x of [-70, 130]) t.solid(h, new THREE.BoxGeometry(22, 40, 26).translate(x, 200, -80), p.mid); t.solid(h, new THREE.BoxGeometry(236, 20, 34).translate(30, 226, -80), p.light);
    } else if (name === 'you') { // a TV de onde o jogador tenta sair (escape-tv.ts): antena de argola
      this.antenna.position.set(0, 180, -90); t.solid(this.antenna, new THREE.TorusGeometry(44, 7, 8, 24).translate(0, 56, 0), p.light); t.solid(this.antenna, new THREE.CylinderGeometry(36, 46, 22, 12).translate(0, 10, 0), p.mid);
      knob(140, -181, 18); knob(92, -181, 18); t.solid(h, new THREE.BoxGeometry(130, 14, 6).translate(-90, -181, 2), p.deep, false);
    } else if (name === 'iris') { // antena torta e painel embaixo
      t.solid(h, rod(v(90, 176, -90), v(128, 236, -90), 7), p.light); t.solid(h, rod(v(128, 236, -90), v(218, 250, -90), 7), p.light); ball(224, 252, -90, 16);
      knob(150, -186, 20); knob(98, -186, 20); for (let i = 0; i < 6; i++) t.solid(h, new THREE.BoxGeometry(9, 40, 6).translate(-150 + i * 24, -186, 2), p.deep, false);
    } else { // orelhas de coelho e painel embaixo
      for (const [x, tx, ty] of [[-30, -124, 262], [30, 136, 274]]) { t.solid(h, rod(v(x, 180, -90), v(tx, ty, -90), 7), p.light); ball(tx, ty, -90, 16); } t.solid(h, new THREE.CylinderGeometry(50, 62, 26, 12).translate(0, 192, -90), p.mid);
      knob(-104, -184, 18); knob(-56, -184, 18); t.solid(h, new THREE.BoxGeometry(130, 14, 6).translate(56, -184, 2), p.deep, false);
    }
    this.frame = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture('corners', cornersUrl), depthTest: false })); this.frame.scale.set(3.36, 2.8, 1); this.frame.position.set(0, 1.4, -.55); this.frame.renderOrder = 5; this.add(this.frame);
    this.pose(0); this.set('normal', false, 1);
  }
  private pic(l: Pose, side: Side = 0) { return texture(`${this.npc}-${l}-${side}`, () => personUrl(this.npc, l, side)); }
  /** Vira o rosto para um ponto da mesa; sem ponto, fica olhando para os lados à toa. */
  watch(at: THREE.Vector3 | null) {
    if (!at) { this.aim = null; return; } const x = at.x - this.position.x, z = at.z - this.position.z; if (Math.hypot(x, z) < .5) { this.aim = 0; return; } // a vez é dele: olha para a mesa
    const a = Math.atan2(x, z) - YAW[this.npc]; this.aim = Math.abs(a) < .15 ? 0 : Math.sign(a);
  }
  /** Quem senta dos lados fica mais alto, para a TV não encostar na borda na tela. Senta do lado de fora da mesa: afasta até a TV inteira ficar além da borda, a elipse de semieixos a e b. */
  sit(x: number, z: number, a: number, b: number, front = 1) {
    const w = BASE * UNIT + .06, d = DEPTH * UNIT, sin = Math.sin(YAW[this.npc]), cos = Math.cos(YAW[this.npc]), out = new THREE.Vector2(x / a ** 2, z / b ** 2).normalize();
    const clear = () => { for (let i = -4; i <= 4; i++) for (const k of [0, -d]) { const u = i / 4 * w, px = x + u * cos + k * sin, pz = z - u * sin + k * cos; if ((px / a) ** 2 + (pz / (pz > 0 ? b * front : b)) ** 2 < 1.02) return false; } return true; };
    for (let i = 0; i < 400 && !clear(); i++) { x += out.x * .02; z += out.y * .02; }
    const side = this.npc !== 'nina'; if (side) x += Math.sign(x) * GAP; this.position.set(x, side ? LIFT : 0, z); this.upright(x, z);
  }
  private upright(x: number, z: number) {
    // a câmera olha de cima, e a perspectiva deita quem está longe do centro: gira o boneco inteiro para ficar em pé na tela
    const lean = Math.atan(x * .6 / (14.26 - .8 * z) / .8); this.quaternion.setFromAxisAngle(new THREE.Vector3(0, .6, .8), lean).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), YAW[this.npc]));
  }
  set(l: Look, target: boolean, light: number) {
    this.look = l; this.body.map = this.pic(l); this.grip.map = texture(`${this.npc}-hands-${l}`, () => handsUrl(this.npc, l)); this.frame.visible = target; this.toon.light(light);
  }
  tick(ms: number) { this.lean += ((this.look === 'out' ? 1 : 0) - this.lean) * .12; const t = ms / 1000 + this.phase, idle = [0, -1, 0, 1][Math.floor(t / 1.7) % 4]; this.turn += ((this.look === 'normal' ? this.aim ?? idle : 0) - this.turn) * .12; this.pose(ms); }
  /** A pessoa respira, pisca e procura uma saída; pega por uma regra, esmurra o vidro e a TV sacode; ganhando, pula. */
  private pose(ms: number) {
    const t = ms / 1000 + this.phase, calm = 1 - this.lean, win = this.look === 'win', hit = this.look === 'hit', hop = win ? Math.abs(Math.sin(t * 6)) : 0;
    const beat = (hit ? t * 1.6 : t * .5) % 1, knock = (hit || (this.look === 'normal' && this.npc === 'nina')) && beat < (hit ? .5 : .16) ? Math.abs(Math.sin(beat * Math.PI * (hit ? 4 : 12.5))) : 0; // Nina cutuca o vidro mesmo à toa
    this.person.scale.setScalar(1.1); this.person.position.set(Math.sin(t * .8) * 9 * calm + this.turn * 12, Math.sin(t * 1.6) * 3 * calm + hop * 16, 0); this.hands.position.set(0, hop * 22 - knock * 7, -10 + knock * 10); this.hands.scale.setScalar(1 - (hit ? .05 : .025) * (1 - knock));
    if (this.look === 'normal') this.body.map = this.pic(t % 3.7 < .13 ? 'blink' : 'normal', this.turn > .4 ? 1 : this.turn < -.4 ? -1 : 0);
    this.head.position.set(0, 1.5 - this.lean * .05 + hop * .08, .02); this.head.rotation.set(-.16 + this.lean * .16 + knock * (hit ? .03 : .008), this.face + this.turn * .16, knock * (hit ? .035 : 0) * (Math.floor(t * 3.2) % 2 ? 1 : -1));
  }
}
