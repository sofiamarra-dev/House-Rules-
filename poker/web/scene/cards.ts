import * as THREE from 'three';
import { token } from '../ui/tokens.ts';

export const CARD_W = 1, CARD_H = 1.4;
const T = 0.035, PX = 256;
export const SUITS: Record<string, string> = { // naipes desenhados por nós, numa caixa 100×100
  h: 'M50 92C10 60 4 42 4 29C4 14 15 6 27 6C38 6 46 13 50 22C54 13 62 6 73 6C85 6 96 14 96 29C96 42 90 60 50 92Z',
  d: 'M50 3L88 50L50 97L12 50Z',
  s: 'M50 4C88 34 97 48 97 61C97 74 88 81 77 81C68 81 60 77 56 70L62 96H38L44 70C40 77 32 81 23 81C12 81 3 74 3 61C3 48 12 34 50 4Z',
  c: 'M50 4C63 4 73 14 73 27C73 32 71 37 68 41C71 40 73 40 75 40C88 40 97 50 97 62C97 74 88 83 76 83C67 83 60 79 56 72L62 96H38L44 72C40 79 33 83 24 83C12 83 3 74 3 62C3 50 12 40 25 40C27 40 29 40 32 41C29 37 27 32 27 27C27 14 37 4 50 4Z',
};
const cache = new Map<string, THREE.Texture>();

function draw(key: string) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = PX; c.height = PX * CARD_H;
  const W = c.width, H = c.height;
  if (key === 'back') {
    g.fillStyle = token('shell'); g.fillRect(0, 0, W, H);
    g.strokeStyle = token('metal'); g.lineWidth = 10;
    for (let i = 0; i < 4; i++) g.strokeRect(26 + i * 24, 26 + i * 24, W - 52 - i * 48, H - 52 - i * 48); // antena de TV em anéis
    g.strokeStyle = token('muted'); g.lineWidth = 16; g.beginPath(); g.roundRect(8, 8, W - 16, H - 16, PX * .08); g.stroke();
  } else if (key === 'chaos') { // barras de cor da TV; sem âmbar nem magenta, que têm uso reservado
    const bars = ['paper', 'cyan', 'ok', 'npc-vera', 'suit-red', 'npc-iris'];
    bars.forEach((b, i) => { g.fillStyle = token(b); g.fillRect(i * W / bars.length, 0, W / bars.length + 1, H); });
    g.fillStyle = token('ink'); g.fillRect(0, H * .58, W, 84); g.strokeStyle = token('ink'); g.lineWidth = 16; g.beginPath(); g.roundRect(8, 8, W - 16, H - 16, PX * .08); g.stroke();
    g.beginPath(); g.moveTo(146, 44); g.lineTo(98, 122); g.lineTo(158, 122); g.lineTo(110, 196); g.stroke();
    g.fillStyle = token('paper'); g.font = `46px ${token('font-title')}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('CHAOS', W / 2, H * .58 + 44, W - 40);
  } else {
    const color = token(key[1] === 'h' || key[1] === 'd' ? 'suit-red' : 'ink');
    g.fillStyle = token('paper'); g.fillRect(0, 0, W, H); g.fillStyle = color;
    g.font = `150px ${token('font-title')}`; g.textBaseline = 'top'; g.textAlign = 'left';
    const r = key[0] === 'T' ? '10' : key[0]; g.fillText(r, 18, 20, W - 40);
    g.save(); g.translate(W - 176, H - 182); g.scale(1.55, 1.55); g.fill(new Path2D(SUITS[key[1]])); g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export const cardTexture = (key: string) => { let t = cache.get(key); if (!t) cache.set(key, t = draw(key)); return t; };

const shape = new THREE.Shape(), r = CARD_W * .1, w = CARD_W / 2, h = CARD_H / 2; // canto = 10% da largura
shape.moveTo(-w + r, -h); shape.lineTo(w - r, -h); shape.quadraticCurveTo(w, -h, w, -h + r); shape.lineTo(w, h - r); shape.quadraticCurveTo(w, h, w - r, h);
shape.lineTo(-w + r, h); shape.quadraticCurveTo(-w, h, -w, h - r); shape.lineTo(-w, -h + r); shape.quadraticCurveTo(-w, -h, -w + r, -h);
const face = new THREE.ShapeGeometry(shape), body = new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: false }).translate(0, 0, -T / 2);
{ const p = face.attributes.position, uv = face.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / CARD_W + .5, p.getY(i) / CARD_H + .5); }

/** Carta com espessura, deitada na mesa. rotation.z = 0 mostra a frente; π mostra o verso. */
export class Card extends THREE.Group {
  over = false /* mouse em cima */; private lift = 0; private speed = 0; private flat = new THREE.Group();
  value: string | null = null; open = false; goal = '' /* lugar para onde foi mandada */;
  private front = new THREE.MeshLambertMaterial();
  private back = new THREE.MeshLambertMaterial({ map: cardTexture('back') });
  constructor() {
    super();
    const flat = this.flat, a = new THREE.Mesh(face, this.front), b = new THREE.Mesh(face, this.back);
    const side = new THREE.Mesh(body, new THREE.MeshLambertMaterial({ color: token('muted') }));
    a.position.z = T / 2 + .002; b.position.z = -T / 2 - .002; b.rotation.y = Math.PI; side.castShadow = true;
    flat.add(side, a, b); flat.rotation.x = -Math.PI / 2; this.add(flat); this.rotation.z = Math.PI;
  }
  /** Com o mouse em cima, levanta da mesa com um balanço de mola, inclina para quem olha e fica flutuando. */
  tick(ms: number, dt: number) {
    if (!this.over && !this.lift && !this.speed) return; const d = Math.min(.033, dt); this.speed += ((this.over ? 1 : 0) - this.lift) * 260 * d - this.speed * 17 * d; this.lift += this.speed * d;
    if (!this.over && Math.abs(this.lift) < .002 && Math.abs(this.speed) < .02) this.lift = this.speed = 0;
    const u = this.lift, t = ms / 1000; this.flat.position.set(0, Math.max(0, u * (.3 + Math.sin(t * 3) * .03)), u * .58 /* para a frente, longe do texto do pote */); this.flat.rotation.set(-Math.PI / 2 + u * .28, Math.sin(t * 2.2) * .05 * u, 0);
  }
  setValue(v: string) { this.value = v; this.front.map = cardTexture(v); this.front.needsUpdate = true; }
  setDim(on: boolean) { this.front.color.setScalar(on ? .3 : 1); }
  dispose() { this.front.dispose(); this.back.dispose(); this.removeFromParent(); }
}
