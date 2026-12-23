import gsap from 'gsap';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Intent } from '../replay/events.ts';
import { token } from '../ui/tokens.ts';

export type Face = 'idle' | 'thinking' | 'bars' | 'no_signal' | Exclude<Intent, 'PASS'>;
const W = 32, H = 24, CELL = 8;
// cada rosto é uma lista de retângulos [x, y, largura, altura] numa grade 32×24
const FACES: Partial<Record<Face, number[][]>> = {
  idle: [[8, 8, 4, 5], [20, 8, 4, 5], [12, 17, 8, 1]],
  PUNISH_LEADER: [[6, 6, 3, 2], [9, 7, 3, 2], [23, 6, 3, 2], [20, 7, 3, 2], [8, 10, 4, 3], [20, 10, 4, 3], [11, 17, 10, 2], [10, 18, 1, 2], [21, 18, 1, 2]],
  RESCUE_SHORT: [[7, 9, 1, 2], [8, 8, 3, 1], [11, 9, 1, 2], [20, 9, 1, 2], [21, 8, 3, 1], [24, 9, 1, 2], [10, 15, 1, 2], [11, 17, 10, 2], [21, 15, 1, 2]],
  EXPOSE: [[10, 5, 12, 1], [8, 6, 2, 2], [22, 6, 2, 2], [6, 8, 2, 6], [24, 8, 2, 6], [8, 14, 2, 2], [22, 14, 2, 2], [10, 16, 12, 1], [13, 8, 6, 6]],
  RAISE_STAKES: [[9, 6, 2, 1], [8, 7, 4, 1], [7, 8, 6, 1], [9, 9, 2, 4], [21, 6, 2, 1], [20, 7, 4, 1], [19, 8, 6, 1], [21, 9, 2, 4], [9, 16, 14, 3]],
  COOL_DOWN: [[7, 10, 6, 1], [19, 10, 6, 1], [13, 16, 6, 1]],
  no_signal: [[10, 12, 12, 1]],
};
const mat = (name: string) => new THREE.MeshLambertMaterial({ color: token(name) });

/** The Dealer: busto com cabeça de TV de madeira, colete vinho e luvas soltas. O rosto vem dos dados. */
export class Dealer extends THREE.Group {
  private g: CanvasRenderingContext2D; private tex: THREE.CanvasTexture; private head = new THREE.Group(); private gloves: THREE.Group[] = [];
  private face: Face = 'idle'; private last = 0;
  constructor() {
    super();
    const c = document.createElement('canvas'); c.width = W * CELL; c.height = H * CELL; this.g = c.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.magFilter = THREE.NearestFilter;
    const box = new THREE.Mesh(new RoundedBoxGeometry(2.7, 1.95, 1.3, 4, .16), mat('wood')), rim = new THREE.Mesh(new RoundedBoxGeometry(2.1, 1.6, .1, 3, .05), mat('void'));
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 1.44), new THREE.MeshBasicMaterial({ map: this.tex }));
    rim.position.set(-.18, 0, .63); glass.position.set(-.18, 0, .69); this.head.add(box, rim, glass);
    for (const y of [.45, 0]) { const k = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, .12, 16), mat('metal')); k.rotation.x = Math.PI / 2; k.position.set(1.1, y, .68); this.head.add(k); }
    for (const s of [-1, 1]) { const a = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .8, 8), mat('metal')); a.position.set(s * .3, 1.28, 0); a.rotation.z = -s * .6; this.head.add(a); }
    this.head.position.y = 2.5;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(.24, .28, .5, 16), mat('metal')); neck.position.y = 1.35;
    const vest = new THREE.Mesh(new THREE.CylinderGeometry(.85, 1.15, 1.5, 24), mat('wine')); vest.scale.z = .6; vest.position.y = .45;
    const shirt = new THREE.Mesh(new THREE.ConeGeometry(.34, .9, 3), mat('paper')); shirt.rotation.set(Math.PI - .12, 0, 0); shirt.scale.z = .25; shirt.position.set(0, .8, .56);
    this.add(this.head, neck, vest, shirt);
    for (const s of [-1, 1]) {
      const glove = new THREE.Group(), palm = new THREE.Mesh(new RoundedBoxGeometry(.6, .26, .5, 4, .12), mat('paper')), thumb = new THREE.Mesh(new THREE.CapsuleGeometry(.09, .2, 4, 8), mat('paper'));
      thumb.position.set(-s * .33, 0, .1); thumb.rotation.z = s * .9; glove.add(palm, thumb);
      for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.CapsuleGeometry(.09, .24, 4, 8), mat('paper')); f.rotation.x = Math.PI / 2; f.position.set(-.19 + i * .19, -.02, .36); glove.add(f); }
      glove.position.set(s * 1.75, .5, 1.5); glove.traverse(o => { o.castShadow = true; }); this.add(glove); this.gloves.push(glove);
    }
    this.paint();
  }
  setFace(f: Face) { if (f !== this.face) { this.face = f; this.paint(); } }
  /** Vira a cabeça para um ponto da mesa (ou volta ao centro). */
  look(at: THREE.Vector3 | null) { gsap.to(this.head.rotation, { y: at ? Math.max(-.45, Math.min(.45, Math.atan2(at.x, 6))) : 0, duration: .4, ease: 'power2.inOut' }); }
  /** As duas luvas sobem e batem na mesa em `delay` segundos. */
  slam(delay: number) {
    for (const g of this.gloves) gsap.timeline({ delay: Math.max(0, delay - .3) }).to(g.position, { y: 1.5, duration: .2, ease: 'power1.out' }).to(g.position, { y: .42, duration: .1, ease: 'power2.in' }).to(g.position, { y: .5, duration: .2 });
  }
  tick(ms: number) { if (this.face === 'thinking' && ms - this.last > 80) { this.last = ms; this.paint(); } }
  private paint() {
    const g = this.g, rect = (x: number, y: number, w: number, h: number) => g.fillRect(x * CELL, y * CELL, w * CELL, h * CELL);
    g.fillStyle = token('screen'); rect(0, 0, W, H);
    if (this.face === 'thinking') { const c = [token('metal'), token('muted'), token('shell')]; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (Math.random() < .55) { g.fillStyle = c[Math.random() * 3 | 0]; rect(x, y, 1, 1); } }
    else if (this.face === 'bars') ['paper', 'muted', 'cyan', 'ok', 'npc-vera', 'suit-red', 'npc-iris', 'metal'].forEach((c, i) => { g.fillStyle = token(c); rect(i * 4, 0, 4, H); });
    else { g.fillStyle = token(this.face === 'RESCUE_SHORT' ? 'ok' : this.face === 'no_signal' ? 'muted' : 'cyan'); for (const [x, y, w, h] of FACES[this.face]!) rect(x, y, w, h); }
    this.tex.needsUpdate = true;
  }
}
