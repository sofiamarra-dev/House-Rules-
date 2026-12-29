import * as THREE from 'three';
import { token } from '../ui/tokens.ts';
import { SUITS } from './cards.ts';

export type View = { x: number; y: number; w: number; h: number };
type G = CanvasRenderingContext2D;
const alpha = (name: string, a: number) => token(name) + Math.round(a * 255).toString(16).padStart(2, '0');
const glow = (g: G, x: number, y: number, r: number, name: string, a: number) => {
  const f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, alpha(name, a)); f.addColorStop(1, alpha(name, 0)); g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2);
};
const down = (g: G, y0: number, y1: number, a: string, b: string) => { const f = g.createLinearGradient(0, y0, 0, y1); f.addColorStop(0, a); f.addColorStop(1, b); return f; };
const bulb = (g: G, x: number, y: number, on: boolean, r = 6) => { if (on) glow(g, x, y, r * 4, 'paper', .5); g.fillStyle = token(on ? 'paper' : 'wood'); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
/** Naipe em neon: contorno claro com brilho em volta. */
function neon(g: G, suit: string, x: number, y: number, size: number, name: string, on: boolean) {
  if (on) glow(g, x, y, size * 1.3, name, .45); g.save(); g.translate(x - size / 2, y - size / 2); g.scale(size / 100, size / 100); g.lineJoin = 'round'; const p = new Path2D(SUITS[suit]);
  g.strokeStyle = alpha(name, on ? 1 : .35); g.lineWidth = 11; g.stroke(p); if (on) { g.strokeStyle = token('paper'); g.lineWidth = 3.5; g.stroke(p); } g.restore();
}
/** Caça-níqueis de frente; `k` é o tamanho. */
function slot(g: G, x: number, y: number, k: number, color: string, n: number, frame: number) {
  g.save(); g.translate(x, y); g.scale(k, k); g.lineWidth = 6; g.strokeStyle = token('void');
  const box = (bx: number, by: number, w: number, h: number, r: number, fill: string) => { g.beginPath(); g.roundRect(bx, by, w, h, r); g.fillStyle = fill; g.fill(); g.stroke(); };
  box(-70, -40, 140, 330, 10, token(color)); g.beginPath(); g.arc(0, -40, 70, Math.PI, 0); g.closePath(); g.fillStyle = token('shell'); g.fill(); g.stroke();
  neon(g, 'hsdc'[n % 4], 0, -66, 40, n % 2 ? 'cyan' : 'suit-red', (n + frame) % 2 === 0);
  box(-56, -22, 112, 74, 6, token('screen')); for (let i = 0; i < 3; i++) { g.fillStyle = token('metal'); g.fillRect(-49 + i * 34, -14, 30, 58); g.save(); g.translate(-45 + i * 34, 4); g.scale(.22, .22); const s = 'hdsc'[(n + i * (n % 3)) % 4]; g.fillStyle = token(s === 'h' || s === 'd' ? 'suit-red' : 'ink'); g.fill(new Path2D(SUITS[s])); g.restore(); }
  box(-62, 66, 124, 26, 4, token('metal')); for (let i = 0; i < 4; i++) bulb(g, -42 + i * 28, 79, (i + n + frame) % 2 === 0, 6); box(-44, 112, 88, 110, 6, token('felt-out'));
  g.lineWidth = 9; g.strokeStyle = token('muted'); g.beginPath(); g.moveTo(74, 60); g.lineTo(90, 50); g.lineTo(90, 4); g.stroke(); g.fillStyle = token('suit-red'); g.beginPath(); g.arc(90, 0, 11, 0, 7); g.fill();
  g.restore();
}
/** Salão de cassino de madrugada. As luzes trocam entre os quadros 0 e 1. */
function casino(g: G, w: number, h: number, frame: number) {
  const mid = w / 2, floor = 500;
  g.fillStyle = down(g, 0, floor, token('felt-out'), token('wine')); g.fillRect(0, 0, w, floor);
  for (let x = mid % 130; x < w; x += 130) { g.fillStyle = alpha('void', .35); g.fillRect(x - 3, 0, 6, floor); } // painéis da parede
  // carpete de losangos, em fuga para o fundo
  g.fillStyle = token('wine'); g.fillRect(0, floor, w, h - floor); g.fillStyle = alpha('felt-in', .9);
  for (let i = 0, y = floor; y < h; i++) { const d = 14 + i * 9, s = d * 3.4; for (let x = mid + (i % 2 ? s / 2 : 0) - Math.ceil(mid / s + 1) * s; x < w + s; x += s) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + s / 2, y + d); g.lineTo(x, y + d * 2); g.lineTo(x - s / 2, y + d); g.fill(); } y += d; }
  glow(g, mid, 220, 330, 'npc-vera', .4); // a roleta fica aqui na frente (wheel.ts)
  // dos dois lados: letreiros em cima, máquinas embaixo, maiores perto da câmera
  for (const s of [-1, 1]) {
    ['s', 'h', 'c', 'd'].forEach((n, i) => { const x = mid + s * (400 + i * 150) - (s < 0 ? 64 : 0); if (x > 20 && x < w - 20 && (s > 0 || i) /* o nome da Nina fica ali */) neon(g, n, x, 96 + (i % 2) * 30, 84, i % 2 ? 'suit-red' : 'cyan', (i + frame) % 3 !== 0); });
    for (let i = 0, x = 385; x < mid + 90; i++) { const k = .74 + i * .13; slot(g, mid + s * x, 262 - i * 8, k, ['felt-in', 'wine', 'metal', 'npc-vera'][i % 4], i + (s > 0 ? 1 : 0), frame); x += 185 * (k + .06); }
  }
}
/** A imagem de uma TV de tubo: vidro abaulado, cores desalinhadas, linhas de varredura e cantos escuros. */
function tube(src: HTMLCanvasElement) {
  const w = src.width, h = src.height, from = src.getContext('2d')!.getImageData(0, 0, w, h).data, c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = w; c.height = h;
  const out = g.createImageData(w, h), to = out.data, edge = token('void'), black = [1, 3, 5].map(i => parseInt(edge.slice(i, i + 2), 16));
  for (let y = 0, o = 0; y < h; y++) {
    const v = y / h * 2 - 1, line = y % 4 < 2 ? 1 : .62;
    for (let x = 0; x < w; x++, o += 4) {
      const u = x / w * 2 - 1, sx = (u * (1 + .035 * v * v) + 1) / 2 * w | 0, sy = (v * (1 + .07 * u * u) + 1) / 2 * h | 0;
      to[o + 3] = 255; if (sx < 4 || sy < 0 || sx >= w - 4 || sy >= h) { to[o] = black[0]; to[o + 1] = black[1]; to[o + 2] = black[2]; continue; }
      const i = (sy * w + sx) * 4, k = line * (1 - .5 * (u * u * u * u + v * v * v * v) / 1.4) * .6; // escurece para a mesa e os textos ficarem na frente
      to[o] = from[i - 12] * k; to[o + 1] = from[i + 1] * k; to[o + 2] = from[i + 14] * k;
    }
  }
  g.putImageData(out, 0, 0);
  g.save(); g.beginPath(); g.moveTo(w * .02, h * .5); g.quadraticCurveTo(w * .02, h * .04, w * .3, h * .03); g.quadraticCurveTo(w * .06, h * .12, w * .02, h * .5); g.fillStyle = alpha('paper', .07); g.fill(); g.restore(); // reflexo no vidro
  g.fillStyle = down(g, h * .55, h, alpha('void', 0), alpha('void', .8)); g.fillRect(0, h * .55, w, h * .45);
  return c;
}

/** Cenário atrás da mesa, só dentro do quadro. Dois desenhos, que se alternam para as luzes piscarem. */
export function backdrop(v: View, width: number) {
  return [0, 1].map(frame => {
    const room = document.createElement('canvas'); room.width = v.w; room.height = v.h; const r = room.getContext('2d', { willReadFrequently: true })!, k = v.h / 876; r.scale(k, k); casino(r, v.w / k, 876, frame); // o desenho foi feito para 876 de altura
    const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = width; c.height = 1080; g.fillStyle = token('ink'); g.fillRect(0, 0, width, 1080); g.drawImage(tube(room), v.x, v.y);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  });
}
