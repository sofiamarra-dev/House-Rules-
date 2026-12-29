import gsap from 'gsap';
import * as THREE from 'three';
import type { Effect } from '../replay/events.ts';
import { icon } from '../ui/icons.ts';
import { token } from '../ui/tokens.ts';

const EFFECTS: Effect[] = ['OPEN_HAND', 'TABLE_TAX', 'DEAD_SUIT', 'BET_LID', 'UPSIDE_DOWN', 'BOUNTY', 'SMALL_IS_BIG', 'THIRD_CARD'];
const SLICE = Math.PI / 4, MARK = Math.PI * 3 / 4; // o marcador fica no alto à esquerda: o topo está atrás da cabeça do Dealer
const SIZE = 1024, R = 440, FAR = 24, PX = .01973, RADIUS = 300; // desenho em SIZE; na tela, raio de RADIUS px à distância FAR
const REST = .5, OFF = .12, SPEED = 7; // brilho parada e apagada; rad/s
/** Do começo da freada até a roleta travar, em segundos. */
export const BRAKE = .75;

/** A roleta das regras. Não sorteia nada: gira enquanto a IA pensa e para onde ela mandar. */
export class Wheel extends THREE.Group {
  private disc: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; private rim: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private canvas = document.createElement('canvas'); private face: THREE.CanvasTexture; private rims: THREE.CanvasTexture[]; private images = new Map<string, HTMLImageElement>();
  private mode: 'rest' | 'spin' | 'stop' | 'off' = 'rest'; private spinning = { v: 0 }; private glow = { v: REST }; private win: Effect | null = null; private last = 0;
  constructor(eye: THREE.Vector3, look: THREE.Vector3) {
    super(); const view = new THREE.PerspectiveCamera(); view.position.copy(eye); view.lookAt(look); this.quaternion.copy(view.quaternion); // sempre de frente para a câmera parada
    this.position.copy(eye).add(new THREE.Vector3(0, 179 * PX, -FAR).applyQuaternion(this.quaternion));
    this.canvas.width = this.canvas.height = SIZE; this.face = this.map(this.canvas); this.rims = [0, 1].map(f => this.map(this.drawRim(f)));
    const plane = (map: THREE.Texture, z: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false })); m.scale.setScalar(RADIUS * PX * SIZE / R); m.position.z = z; this.add(m); return m; };
    this.disc = plane(this.face, 0); this.rim = plane(this.rims[0], .05); this.rim.renderOrder = 1;
    for (const e of EFFECTS) for (const c of ['paper', 'ink']) { const i = new Image(); i.onload = () => { this.images.set(e + c, i); this.draw(); }; i.src = 'data:image/svg+xml,' + encodeURIComponent(icon(e).replace('<svg ', '<svg width="200" height="200" ').replaceAll('currentColor', token(c))); }
    this.draw(); this.shine();
  }
  private map(c: HTMLCanvasElement) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
  private draw() {
    const g = this.canvas.getContext('2d')!; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, SIZE, SIZE); g.translate(SIZE / 2, SIZE / 2); g.lineWidth = 8; g.strokeStyle = token('void');
    EFFECTS.forEach((e, i) => { // no canvas o y desce: o ângulo entra com sinal trocado
      const a = -i * SLICE, on = e === this.win; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, a - SLICE / 2, a + SLICE / 2); g.closePath(); g.fillStyle = token(on ? 'amber' : i % 2 ? 'wine' : 'felt-in'); g.fill(); g.stroke();
      const im = this.images.get(e + (on ? 'ink' : 'paper')); if (!im) return; g.save(); g.translate(Math.cos(a) * R * .74, Math.sin(a) * R * .74); g.rotate(a + MARK); g.drawImage(im, -72, -72, 144, 144); g.restore(); // em pé quando a fatia chega ao marcador
    });
    this.face.needsUpdate = true;
  }
  private drawRim(frame: number) {
    const c = document.createElement('canvas'); c.width = c.height = SIZE; const g = c.getContext('2d')!; g.translate(SIZE / 2, SIZE / 2);
    for (const [name, w] of [['void', 62], ['suit-red', 46]] as const) { g.strokeStyle = token(name); g.lineWidth = w; g.beginPath(); g.arc(0, 0, R, 0, 7); g.stroke(); }
    for (let i = 0; i < 32; i++) { const a = (i + .5) / 32 * Math.PI * 2; g.fillStyle = token((i + frame) % 2 ? 'wood' : 'paper'); g.beginPath(); g.arc(Math.cos(a) * R, Math.sin(a) * R, 11, 0, 7); g.fill(); }
    g.rotate(-MARK); g.beginPath(); g.moveTo(R - 62, 0); g.lineTo(R + 34, -36); g.lineTo(R + 34, 36); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 14; g.strokeStyle = token('void'); g.stroke(); g.fillStyle = token('paper'); g.fill(); return c;
  }
  private shine = () => { this.disc.material.color.setScalar(this.glow.v); this.rim.material.color.setScalar(this.glow.v); };
  private light(v: number, duration: number) { gsap.to(this.glow, { v, duration, overwrite: true, onUpdate: this.shine }); }
  private mark(e: Effect | null) { if (e === this.win) return; this.win = e; this.draw(); }
  private halt() { gsap.killTweensOf([this.spinning, this.disc.rotation]); }
  /** Começa a girar. Devolve false se já estava girando. */
  spin() { if (this.mode === 'spin') return false; this.mode = 'spin'; this.halt(); this.mark(null); this.light(1, .3); gsap.to(this.spinning, { v: SPEED, duration: .4, delay: .15, ease: 'power1.in' }); return true; }
  /** Freia e trava na regra que a IA escolheu; a fatia acende. */
  stop(e: Effect) {
    this.mode = 'stop'; this.halt(); this.spinning.v = 0; this.mark(null); this.light(1, .2);
    const now = this.disc.rotation.z, turn = Math.PI * 2, goal = MARK - EFFECTS.indexOf(e) * SLICE, left = ((goal - now) % turn - turn) % turn; // gira no sentido horário, até uma volta
    gsap.to(this.disc.rotation, { z: now + left - (left > -Math.PI / 2 ? turn : 0), duration: BRAKE, ease: 'power2.out', onComplete: () => this.mark(e) });
  }
  /** Sem regra nova: perde força e apaga. */
  off() { if (this.mode === 'off') return; this.mode = 'off'; this.halt(); this.mark(null); gsap.to(this.spinning, { v: 0, duration: .9, ease: 'power2.out' }); this.light(OFF, .9); }
  rest() { if (this.mode === 'rest') return; this.mode = 'rest'; this.halt(); this.spinning.v = 0; this.mark(null); this.light(REST, .5); }
  reset() { this.halt(); gsap.killTweensOf(this.glow); this.mode = 'rest'; this.spinning.v = 0; this.glow.v = REST; this.disc.rotation.z = 0; this.mark(null); this.shine(); this.visible = true; }
  tick(ms: number) {
    this.disc.rotation.z -= this.spinning.v * Math.min(.1, (ms - this.last) / 1000); this.last = ms;
    this.rim.material.map = this.rims[this.mode === 'off' ? 0 : Math.floor(ms / (this.mode === 'spin' || this.mode === 'stop' ? 160 : 800)) % 2];
  }
}
