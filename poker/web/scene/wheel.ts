import gsap from 'gsap';
import * as THREE from 'three';
import type { Effect } from '../replay/events.ts';
import { ART, SHAPES } from '../ui/icons.ts';
import { mix } from '../ui/npc-art.ts';
import { token } from '../ui/tokens.ts';

const EFFECTS: Effect[] = ['OPEN_HAND', 'TABLE_TAX', 'DEAD_SUIT', 'BET_LID', 'UPSIDE_DOWN', 'BOUNTY', 'SMALL_IS_BIG', 'THIRD_CARD'];
const SLICE = Math.PI / 4, MARK = Math.PI * 3 / 4; // o marcador fica no alto à esquerda: o topo está atrás da cabeça do Dealer
const SIZE = 1024, R = 440, FAR = 24, PX = .01973, RADIUS = 300; // desenho em SIZE; na tela, raio de RADIUS px à distância FAR
const HUB = 310; // raio onde ficam os medalhões
const REST = .5, OFF = .12, SPEED = 7; // brilho parada e apagada; rad/s
/** Do começo da freada até a roleta travar, em segundos. */
export const BRAKE = .75;

/** A roleta das regras. Não sorteia nada: gira enquanto a IA pensa e para onde ela mandar. */
export class Wheel extends THREE.Group {
  private disc: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; private rim: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private canvas = document.createElement('canvas'); private face: THREE.CanvasTexture; private rims: THREE.CanvasTexture[];
  private mode: 'rest' | 'spin' | 'stop' | 'off' = 'rest'; private spinning = { v: 0 }; private glow = { v: REST }; private win: Effect | null = null; private last = 0;
  constructor(eye: THREE.Vector3, look: THREE.Vector3) {
    super(); const view = new THREE.PerspectiveCamera(); view.position.copy(eye); view.lookAt(look); this.quaternion.copy(view.quaternion); // sempre de frente para a câmera parada
    this.position.copy(eye).add(new THREE.Vector3(0, 179 * PX, -FAR).applyQuaternion(this.quaternion));
    this.canvas.width = this.canvas.height = SIZE; this.face = this.map(this.canvas); this.rims = [0, 1].map(f => this.map(this.drawRim(f)));
    const plane = (map: THREE.Texture, z: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false })); m.scale.setScalar(RADIUS * PX * SIZE / R); m.position.z = z; this.add(m); return m; };
    this.disc = plane(this.face, 0); this.rim = plane(this.rims[0], .05); this.rim.renderOrder = 1;
    this.draw(); this.shine();
  }
  private map(c: HTMLCanvasElement) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
  /** O símbolo da regra como imagem de fita: cor separada para os lados e uma faixa fora do lugar. Centrado na origem. */
  private symbol(g: CanvasRenderingContext2D, e: Effect, size: number, color: string, ghosts: [string, string] | null) {
    const a = ART[e], k = size / 100, ink = (c: string, dx: number, ghost = false) => { g.save(); g.translate(dx - size / 2, -size / 2); g.scale(k, k); g.fillStyle = g.strokeStyle = c; g.lineWidth = 7; g.lineCap = g.lineJoin = 'round'; const base = g.globalAlpha; if (a.soft && !ghost) { g.globalAlpha = base * .55; g.fill(new Path2D(a.soft), 'evenodd'); g.globalAlpha = base; } g.fill(new Path2D(a.solid), 'evenodd'); if (a.line) g.stroke(new Path2D(a.line)); g.restore(); };
    const band = (y: number, h: number, dx: number) => { g.save(); g.beginPath(); g.rect(-size, y, size * 2, h); g.clip(); if (ghosts) { ink(ghosts[0], dx - 3, true); ink(ghosts[1], dx + 3, true); } ink(color, dx); g.restore(); };
    if (!ghosts) return ink(color, 0); band(-size, size * 1.1, 0); band(size * .1, size * .08, 4); band(size * .18, size, 0);
  }
  /** O painel: em cada fatia, uma TV de tubo passa a fita de uma regra; naipes em neon por dentro e nas divisas. */
  private draw() {
    const g = this.canvas.getContext('2d')!, ink = token('void'), paper = token('paper'), red = token('suit-red'), cyan = token('cyan'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, SIZE, SIZE); g.translate(SIZE / 2, SIZE / 2);
    const place = (a: number, r: number, f: () => void) => { g.save(); g.translate(Math.cos(a) * r, Math.sin(a) * r); g.rotate(a + MARK); f(); g.restore(); }; // em pé quando a fatia chega ao marcador
    const neon = (name: keyof typeof SHAPES, k: number, color: string) => { const p = new Path2D(SHAPES[name]); g.save(); g.scale(k, k); g.lineJoin = 'round'; g.strokeStyle = color; g.globalAlpha = .25; g.lineWidth = 7; g.stroke(p); g.globalAlpha = 1; g.lineWidth = 2.4; g.stroke(p); g.restore(); };
    EFFECTS.forEach((e, i) => { // no canvas o y desce: o ângulo entra com sinal trocado
      const a = -i * SLICE, on = e === this.win, base = token(on ? 'amber' : i % 2 ? 'wine' : 'felt-in'), deep = on ? token('wood') : ink, lo = a - SLICE / 2, hi = a + SLICE / 2;
      const glow = g.createRadialGradient(0, 0, 90, 0, 0, R); glow.addColorStop(0, mix(base, deep, .7)); glow.addColorStop(.65, mix(base, deep, .3)); glow.addColorStop(1, mix(base, deep, on ? 0 : .15));
      g.save(); g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, lo, hi); g.closePath(); g.fillStyle = glow; g.fill(); g.clip();
      g.strokeStyle = deep; g.globalAlpha = .28; g.lineWidth = 3; for (let r = 100; r < R; r += 9) { g.beginPath(); g.arc(0, 0, r, lo, hi); g.stroke(); } g.restore(); // as voltas da fita no carretel
      g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = on ? token('wood') : mix(red, ink, .4); g.beginPath(); g.arc(0, 0, 399, lo + .04, hi - .04); g.arc(0, 0, 216, hi - .075, lo + .075, true); g.closePath(); g.stroke();
      place(a, HUB, () => {
        const tube = (w: number, h: number, r: number) => { g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, r); };
        g.save(); g.translate(6, 8); g.fillStyle = ink; tube(166, 154, 30); g.fill(); g.restore();
        g.fillStyle = on ? token('ink') : mix(token('metal'), ink, .35); tube(166, 154, 30); g.fill(); g.lineWidth = 3; g.strokeStyle = on ? token('wood') : mix(token('metal'), paper, .2); g.stroke();
        tube(146, 134, 26); g.fillStyle = on ? token('amber') : token('screen'); g.fill(); g.save(); g.clip();
        if (!on) { const lit = g.createRadialGradient(0, 0, 10, 0, 0, 95); lit.addColorStop(0, mix(cyan, ink, .72)); lit.addColorStop(1, token('screen')); g.fillStyle = lit; g.fillRect(-80, -80, 160, 160); }
        this.symbol(g, e, 116, on ? token('ink') : paper, on ? null : [red, cyan]);
        g.fillStyle = on ? token('wood') : ink; g.globalAlpha = on ? .15 : .2; for (let y = -70; y < 70; y += 7) g.fillRect(-80, y, 160, 2.5); // varredura
        g.globalAlpha = .1; g.fillStyle = paper; g.beginPath(); g.moveTo(-80, -10); g.lineTo(-80, -80); g.lineTo(10, -80); g.closePath(); g.fill(); g.restore();
      });
      place(a, 172, () => neon((['spade', 'heart', 'club', 'diamond'] as const)[i % 4], 1.7, on ? token('ink') : i % 2 ? red : mix(cyan, ink, .25)));
    });
    EFFECTS.forEach((_, i) => {
      const a = (-i + .5) * SLICE; g.strokeStyle = ink; g.lineWidth = 14; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * R, Math.sin(a) * R); g.stroke(); g.strokeStyle = mix(red, ink, .15); g.lineWidth = 4; g.stroke();
      place(a, 372, () => { g.rotate(SLICE / 2); g.beginPath(); g.arc(0, 0, 27, 0, 7); g.fillStyle = ink; g.fill(); g.lineWidth = 4; g.strokeStyle = mix(red, ink, .15); g.stroke(); const p = new Path2D(SHAPES[i % 2 ? 'crown' : 'diamond']); g.scale(i % 2 ? .85 : 1.15, i % 2 ? .85 : 1.15); g.fillStyle = mix(paper, token('shell'), .3); g.fill(p); });
    });
    for (const [r, name] of [[106, 'void'], [98, 'suit-red'], [86, 'void'], [80, 'shell']] as const) { g.fillStyle = token(name); g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); } // o cubo, atrás do Dealer
    this.face.needsUpdate = true;
  }
  /** O aro: frisos, lâmpadas de letreiro e o marcador. */
  private drawRim(frame: number) {
    const c = document.createElement('canvas'); c.width = c.height = SIZE; const g = c.getContext('2d')!, ink = token('void'), red = token('suit-red'), paper = token('paper'); g.translate(SIZE / 2, SIZE / 2);
    const hoop = (r: number, w: number, color: string) => { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }, dot = (x: number, y: number, r: number, color: string) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    hoop(R + 3, 72, ink); hoop(R + 3, 56, mix(red, ink, .45)); hoop(R + 3, 40, red); hoop(R + 27, 4, mix(red, paper, .35)); hoop(R - 26, 4, mix(token('cyan'), ink, .3));
    for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2, x = Math.cos(a) * (R + 3), y = Math.sin(a) * (R + 3), lit = (i + frame) % 2 === 0; if (lit) dot(x, y, 17, mix(red, paper, .3)); dot(x, y, 13, ink); dot(x, y, 10, lit ? paper : token('wood')); }
    g.rotate(-MARK); g.beginPath(); g.moveTo(R - 62, 0); g.lineTo(R + 34, -36); g.lineTo(R + 34, 36); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 14; g.strokeStyle = ink; g.stroke(); g.fillStyle = paper; g.fill(); g.fillStyle = mix(paper, ink, .35); g.beginPath(); g.moveTo(R - 50, 0); g.lineTo(R + 34, 0); g.lineTo(R + 34, 36); g.closePath(); g.fill(); return c;
  }
  private shine = () => { this.disc.material.color.setScalar(this.glow.v); this.rim.material.color.setScalar(this.glow.v); };
  private light(v: number, duration: number) { gsap.to(this.glow, { v, duration, overwrite: true, onUpdate: this.shine }); }
  private mark(e: Effect | null) { if (e === this.win) return; this.win = e; this.draw(); }
  private halt() { gsap.killTweensOf([this.spinning, this.disc.rotation]); }
  /** Começa a girar. Devolve false se já estava girando. */
  spin() { if (this.mode === 'spin') return false; this.mode = 'spin'; this.halt(); this.mark(null); this.light(1, .3); gsap.to(this.spinning, { v: SPEED, duration: .4, delay: .24 /* quando a mão do Dealer puxa */, ease: 'power1.in' }); return true; }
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
