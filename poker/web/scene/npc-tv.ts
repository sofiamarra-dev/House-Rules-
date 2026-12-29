import * as THREE from 'three';
import type { TableState } from '../replay/table-state.ts';
import { ART_H, ART_W, chestUrl, cornersUrl, faceUrl, FRONT, paint, type Look } from '../ui/npc-art.ts';
import { token } from '../ui/tokens.ts';
import { loft, rod, Toon, type Pt, type Slices } from './toon.ts';

export const isHit = (s: TableState, i: number) => s.rules.some(r => r.active && r.target_seat === i);
/** O rosto de um assento. */
export const lookOf = (s: TableState, i: number, hit = isHit(s, i)): Look => { const x = s.seats[i]; return x.result ?? (x.folded || (x.stack === 0 && !x.cards.length) ? 'out' : hit ? 'hit' : 'normal'); };

const loader = new THREE.TextureLoader(), cache = new Map<string, THREE.Texture>();
function texture(key: string, url: () => string) {
  let t = cache.get(key); if (!t) { t = loader.load(url()); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; cache.set(key, t); } return t;
}
const UNIT = .0046; // unidade do desenho → unidade da cena
const SHAPE: Record<string, Slices> = {
  otto: [[0, 1], [-12, 1.03], [-190, 1.03], [-204, .8], [-290, .62]],
  iris: [[0, 1], [-14, 1.04], [-90, 1], [-230, .72], [-270, .5]],
  nina: [[0, 1], [-26, 1.13], [-90, 1.2], [-170, 1.12], [-240, .84], [-275, .45]],
};
const TORSO: Pt[] = [[-120, 0], [120, 0], [188, 50], [215, 300], [-215, 300], [-188, 50]], TORSO_D = 150;
// para onde olham, em radianos: o tronco encara o centro da mesa; a cabeça fica um pouco mais aberta, para o rosto aparecer
const YAW: Record<string, number> = { otto: 1.5, nina: .95, iris: -1.5 }, FACE: Record<string, number> = { otto: 1.32, nina: .85, iris: -1.32 };

/** Um NPC em 3D: tronco, pescoço e cabeça de TV, com a cor chapada em tons por face e contorno de tinta. */
export class NpcTv extends THREE.Group {
  private npc: string; private head = new THREE.Group(); private face: THREE.MeshBasicMaterial; private frame: THREE.Sprite;
  private toon = new Toon(9); private look: Look = 'normal'; private lean = 0; private phase: number;
  constructor(name: string) {
    super(); this.npc = name; this.phase = name.charCodeAt(0); const p = paint(name), { at, edge } = FRONT[name], v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    for (const l of ['normal', 'hit', 'win', 'lose', 'out'] as Look[]) texture(`${name}-${l}`, () => faceUrl(name, l));
    const body = new THREE.Group(); body.scale.setScalar(UNIT); this.head.scale.setScalar(UNIT); body.position.y = .62; this.add(body, this.head);
    this.toon.solid(body, loft(TORSO, [[0, 1], [-TORSO_D, 1]]), name === 'iris' ? p.deep : p.mid); this.toon.plate(body, TORSO, texture(`${name}-chest`, () => chestUrl(name)), [-ART_W / 2, 0, ART_W, ART_H], 2);
    this.toon.solid(body, new THREE.CylinderGeometry(44, 52, 70, 8).translate(0, 26, -TORSO_D / 2), token('metal'));
    const front = edge.map(([x, y]) => [x - at[0], y - at[1]] as Pt), h = this.head;
    this.toon.solid(h, loft(front, SHAPE[name]), p.c); this.face = this.toon.plate(h, front, texture(`${name}-normal`, () => ''), [-ART_W / 2, -ART_H / 2, ART_W, ART_H], 2);
    const ball = (x: number, y: number, z: number, r: number) => this.toon.solid(h, new THREE.SphereGeometry(r, 10, 8).translate(x, y, z), p.light);
    if (name === 'otto') { // dois botões no topo e a grade do lado
      this.toon.solid(h, new THREE.BoxGeometry(76, 46, 70).translate(-34, 170, -80), p.light); this.toon.solid(h, new THREE.BoxGeometry(66, 66, 66).translate(122, 180, -80), p.light);
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) this.toon.solid(h, new THREE.BoxGeometry(8, 10, 90).translate(s * 250, 62 - i * 31, -100), p.light, false);
    } else if (name === 'iris') { // antena quebrada e aletas
      this.toon.solid(h, rod(v(120, 140, -90), v(150, 182, -90), 8), p.light); this.toon.solid(h, rod(v(150, 182, -90), v(238, 204, -90), 8), p.light); ball(244, 206, -90, 19);
      for (let i = 0; i < 4; i++) this.toon.solid(h, new THREE.BoxGeometry(8, 10, 74).rotateX(-.35).translate(246 - i * 4, 60 - i * 34, -72), p.light, false);
    } else { // antenas, fones e microfone
      for (const [x, tx, ty] of [[-90, -150, 232], [100, 168, 250]]) { this.toon.solid(h, rod(v(x, 150, -90), v(tx, ty, -90), 8), p.light); ball(tx, ty, -90, 20); }
      for (const s of [-1, 1]) this.toon.solid(h, new THREE.CylinderGeometry(72, 80, 44, 10).rotateZ(Math.PI / 2 * -s).translate(s * 276, 0, -90), p.mid);
      this.toon.solid(h, rod(v(290, -40, -70), v(238, -140, 10), 8), p.light); this.toon.solid(h, rod(v(238, -140, 10), v(150, -160, 34), 8), p.light); ball(146, -160, 34, 18);
    }
    this.frame = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture('corners', cornersUrl), depthTest: false })); this.frame.scale.set(3.36, 2.8, 1); this.frame.position.set(0, 1.4, -.55); this.add(this.frame);
    this.pose(0); this.set('normal', false, 1);
  }
  /** Senta do lado de fora da mesa: afasta até o tronco inteiro ficar além da borda, a elipse de semieixos a e b. */
  sit(x: number, z: number, a: number, b: number) {
    const w = 215 * UNIT + .06, d = TORSO_D * UNIT, sin = Math.sin(YAW[this.npc]), cos = Math.cos(YAW[this.npc]), out = new THREE.Vector2(x / a ** 2, z / b ** 2).normalize();
    const clear = () => { for (let i = -4; i <= 4; i++) for (const k of [0, -d]) { const u = i / 4 * w, px = x + u * cos + k * sin, pz = z - u * sin + k * cos; if ((px / a) ** 2 + (pz / b) ** 2 < 1.02) return false; } return true; };
    for (let i = 0; i < 400 && !clear(); i++) { x += out.x * .02; z += out.y * .02; }
    this.position.set(x, 0, z);
    // a câmera olha de cima, e a perspectiva deita quem está longe do centro: gira o boneco inteiro para ficar em pé na tela
    const lean = Math.atan(x * .6 / (14.26 - .8 * z) / .8); this.quaternion.setFromAxisAngle(new THREE.Vector3(0, .6, .8), lean).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), YAW[this.npc]));
  }
  set(l: Look, target: boolean, light: number) {
    this.look = l; this.face.map = texture(`${this.npc}-${l}`, () => faceUrl(this.npc, l)); this.frame.visible = target; this.toon.light(light);
  }
  /** Vida mínima: a cabeça balança de leve, cai quando sai da mão e pula quando ganha. */
  tick(ms: number) { this.lean += ((this.look === 'out' ? 1 : 0) - this.lean) * .12; this.pose(ms); }
  private pose(ms: number) {
    const t = ms / 1000 + this.phase, calm = 1 - this.lean, hop = this.look === 'win' ? Math.abs(Math.sin(t * 6)) * .14 : 0;
    this.head.position.set(0, 1.5 + Math.sin(t * 1.6) * .02 * calm - this.lean * .06 + hop, .08); this.head.rotation.set(-.1 + this.lean * .22, FACE[this.npc] - YAW[this.npc] + Math.sin(t * .7) * .1 * calm, Math.sin(t * .9) * .02 * calm);
  }
}
