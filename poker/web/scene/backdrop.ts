import * as THREE from 'three';
import { token } from '../ui/tokens.ts';

export type View = { x: number; y: number; w: number; h: number };
type G = CanvasRenderingContext2D;
/** Sorteio fixo: o cenário sai igual toda vez. */
const dice = (seed: number) => () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
const fade = (g: G, x0: number, y0: number, x1: number, y1: number, stops: [number, string, number][]) => {
  const f = g.createLinearGradient(x0, y0, x1, y1); for (const [at, name, a] of stops) f.addColorStop(at, token(name) + Math.round(a * 255).toString(16).padStart(2, '0')); return f;
};
const glow = (g: G, x: number, y: number, r: number, name: string, a: number) => {
  const f = g.createRadialGradient(x, y, 0, x, y, r), hex = token(name); f.addColorStop(0, hex + Math.round(a * 255).toString(16).padStart(2, '0')); f.addColorStop(1, hex + '00'); g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2);
};

/** Palco de programa noturno: cortina vinho e luz no Dealer. */
function curtain(g: G, w: number, h: number) {
  g.fillStyle = token('wine'); g.fillRect(0, 0, w, h);
  const n = 26, f = w / n;
  for (let i = 0; i < n; i++) { g.fillStyle = fade(g, i * f, 0, (i + 1) * f, 0, [[0, 'void', .75], [.45, 'void', 0], [.6, 'void', .1], [1, 'void', .75]]); g.fillRect(i * f, 0, f + 1, h); }
  g.fillStyle = token('ink') + '80'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9; i++) { // sanefa
    const s = w / 9, x = i * s; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + s, 0); g.quadraticCurveTo(x + s / 2, 116, x, 0); g.fillStyle = token('wine'); g.fill(); g.strokeStyle = token('void'); g.lineWidth = 6; g.stroke();
  }
  glow(g, w / 2, 190, 520, 'npc-vera', .38);
  g.fillStyle = fade(g, 0, h * .5, 0, h, [[0, 'void', 0], [1, 'void', .85]]); g.fillRect(0, h * .5, w, h * .5);
}
/** Janela para a cidade às três da manhã. */
function city(g: G, w: number, h: number) {
  const r = dice(77);
  g.fillStyle = fade(g, 0, 0, 0, h * .7, [[0, 'felt-out', 1], [1, 'felt-in', 1]]); g.fillRect(0, 0, w, h);
  g.fillStyle = token('muted') + 'aa'; for (let i = 0; i < 90; i++) g.fillRect(r() * w, r() * 260, 3, 3);
  glow(g, 250, 130, 200, 'paper', .22); g.fillStyle = token('paper'); g.beginPath(); g.arc(250, 130, 46, 0, 7); g.fill(); g.fillStyle = token('felt-out'); g.beginPath(); g.arc(272, 118, 42, 0, 7); g.fill();
  for (const [name, low, high, lit] of [['shell', 210, 330, .16], ['ink', 120, 250, .3]] as const) for (let x = -20; x < w;) {
    const bw = 70 + r() * 90, top = 470 - low - r() * (high - low); g.fillStyle = token(name); g.fillRect(x, top, bw, h);
    for (let wy = top + 18; wy < 560; wy += 26) for (let wx = x + 12; wx < x + bw - 16; wx += 22) if (r() < lit) { g.fillStyle = token(r() < .75 ? 'npc-vera' : 'cyan') + (name === 'ink' ? '88' : '44'); g.fillRect(wx, wy, 10, 13); }
    x += bw + 4;
  }
  g.fillStyle = token('void'); for (let i = 1; i < 4; i++) g.fillRect(w * i / 4 - 8, 0, 16, h); g.fillRect(0, 0, w, 10);
  g.fillStyle = fade(g, 0, h * .45, 0, h * .75, [[0, 'void', 0], [1, 'void', .85]]); g.fillRect(0, h * .45, w, h);
}
/** Parede de televisores velhos, quase todos apagados. */
function tvs(g: G, w: number, h: number) {
  const r = dice(41), cw = 182, ch = 137; g.fillStyle = token('void'); g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += ch) for (let x = 0; x < w; x += cw) {
    g.fillStyle = token(r() < .25 ? 'wine' : r() < .5 ? 'shell' : 'felt-out'); g.beginPath(); g.roundRect(x + 5, y + 5, cw - 10, ch - 10, 14); g.fill();
    const sx = x + 18, sy = y + 18, sw = cw - 66, sh = ch - 36, k = r(); g.save(); g.beginPath(); g.roundRect(sx, sy, sw, sh, 12); g.clip(); g.fillStyle = token('screen'); g.fillRect(sx, sy, sw, sh);
    if (k < .16) for (let i = 0; i < sw; i += 6) for (let j = 0; j < sh; j += 6) { g.fillStyle = token(['metal', 'shell', 'muted'][r() * 3 | 0]); g.fillRect(sx + i, sy + j, 6, 6); }
    else if (k < .3) ['paper', 'cyan', 'ok', 'npc-vera', 'suit-red', 'npc-iris'].forEach((c, i) => { g.fillStyle = token(c); g.fillRect(sx + i * sw / 6, sy, sw / 6 + 1, sh); });
    else if (k < .5) { g.fillStyle = token('felt-in'); g.fillRect(sx, sy, sw, sh); g.fillStyle = token('cyan'); g.fillRect(sx, sy + sh / 2, sw, 3); }
    g.restore(); g.fillStyle = token('metal'); for (const d of [0, 26]) { g.beginPath(); g.arc(x + cw - 26, y + 36 + d, 8, 0, 7); g.fill(); }
  }
  g.fillStyle = token('ink') + 'a6'; g.fillRect(0, 0, w, h); // recua para trás dos personagens
  glow(g, w / 2, 190, 460, 'felt-in', .75);
  g.fillStyle = fade(g, 0, h * .5, 0, h, [[0, 'void', 0], [1, 'void', .85]]); g.fillRect(0, h * .5, w, h * .5);
}
const SETS = { curtain, city, tvs };
export type Backdrop = keyof typeof SETS;

/** Cenário atrás da mesa, só dentro do quadro. */
export function backdrop(name: Backdrop, v: View) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = 1920; c.height = 1080;
  g.fillStyle = token('ink'); g.fillRect(0, 0, 1920, 1080); g.save(); g.beginPath(); g.rect(v.x, v.y, v.w, v.h); g.clip(); g.translate(v.x, v.y); (SETS[name] ?? curtain)(g, v.w, v.h); g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
