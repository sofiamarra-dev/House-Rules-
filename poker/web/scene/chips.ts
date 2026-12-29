import * as THREE from 'three';
import { mix } from '../ui/npc-art.ts';
import { token } from '../ui/tokens.ts';
import { SUITS } from './cards.ts';

const MAX = 60, FLY = 40, HIGH = 8, POT_MAX = 16; // fichas numa pilha, fichas em voo da mesma cor, altura de cada coluna, fichas de cada jogador no pote
const geo = new THREE.CylinderGeometry(.24, .24, .09, 28);
const clamp = (x: number) => Math.min(1, Math.max(0, x)), arch = (p: number) => Math.sin(Math.PI * p);
type Flight = { from: THREE.Vector3; to: Pile; slot: number; start: number; gain: number; turn: number; tax: boolean };
const FLIGHT = .5, TAXED = .8; // s no ar; a TAX voa mais devagar, mais alto e maior
/** Espera até a primeira ficha da TAX sair: o Dealer aponta antes. Cada uma sai `TAX_STEP` depois da outra. */
export const TAX_WAIT = .5, TAX_COINS = 4, TAX_STEP = .16;
const span = (f: Flight) => f.tax ? TAXED : FLIGHT;

/** Ficha de cassino: listras na lateral, coroa e naipe em cima. */
function skins(name: string) {
  const c = token(name), you = name === 'npc-you', mark = token('npc-vera'); // a ficha do jogador é creme: listras claras sumiriam, então levam o violeta dele
  const light = you ? mark : mix(c, token('paper'), .7), dark = mix(you ? mark : c, token('void'), .45);
  const draw = (w: number, h: number, paint: (g: CanvasRenderingContext2D) => void) => { const e = document.createElement('canvas'); e.width = w; e.height = h; paint(e.getContext('2d')!); const t = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.MeshLambertMaterial({ map: t }); };
  const side = draw(384, 32, g => { g.fillStyle = c; g.fillRect(0, 0, 384, 32); g.fillStyle = light; for (let i = 0; i < 6; i++) g.fillRect(i * 64, 0, 24, 32); g.fillStyle = dark; g.fillRect(0, 26, 384, 6); });
  const top = draw(128, 128, g => {
    g.fillStyle = c; g.fillRect(0, 0, 128, 128); g.translate(64, 64); g.fillStyle = light; for (let i = 0; i < 6; i++) { g.save(); g.rotate(i * Math.PI / 3); g.fillRect(-11, -64, 22, 20); g.restore(); }
    g.strokeStyle = dark; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 40, 0, 7); g.stroke(); g.scale(.42, .42); g.translate(-50, -50); g.fillStyle = light; g.fill(new Path2D(SUITS.s));
  });
  return [side, top, top];
}
/** O montinho do pote: colunas retas e encostadas, em duas fileiras, na ordem em que são ocupadas. */
const CELLS = [[0, 0], [.5, 0], [1, 0], [.25, -.43], [.75, -.43], [1.25, -.43], [-.25, -.43], [.5, -.86]];
class Pile {
  mesh: THREE.InstancedMesh; x = 0; z = 0; dir = 1 /* lado para onde as colunas crescem */; row = 4 /* colunas lado a lado; as outras vão para trás */; count = 0; hidden = 0 /* a caminho, ainda no ar */; hover = 0; over = false; kick = -9; land = -9; flights: Flight[] = [];
  readonly slots: number[] | null; // no pote: coluna × HIGH + altura de cada ficha
  constructor(name: string, heap = false) { this.slots = heap ? [] : null; this.mesh = new THREE.InstancedMesh(geo, skins(name), MAX + FLY); this.mesh.count = 0; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; }
  get shown() { return Math.max(0, this.count - this.hidden); }
  at(i: number, out = new THREE.Vector3()) { if (this.slots) { const s = this.slots[Math.min(i, this.slots.length - 1)] ?? 0, [x, z] = CELLS[Math.floor(s / HIGH)]; return out.set(this.x + x, .06 + (s % HIGH) * .1, this.z + z); } const col = Math.floor(i / HIGH), a = (col % this.row - (this.count > HIGH ? .5 : 0)) * .52 * this.dir, b = -Math.floor(col / this.row) * .5; return out.set(this.x + a, .06 + (i % HIGH) * .1, this.z + b); }
}
const chips = (amount: number) => Math.min(MAX, amount > 0 ? Math.max(1, Math.round(amount / 150)) : 0);

const potChips = (amount: number) => amount > 0 ? Math.min(POT_MAX, Math.max(1, Math.round(amount / 75))) : 0; // o pote é menor que as pilhas: a ficha dele vale metade
export type Amounts = { stacks: number[]; paid: number[] };

/** Todas as fichas da mesa: uma pilha por assento e, no pote, um montinho de colunas, cada uma na cor de quem apostou. Voam nas apostas e reagem ao mouse. */
export class Chips {
  readonly group = new THREE.Group(); private seats: Pile[]; private pots: Pile[]; private piles: Pile[]; private now = 0; private last = 0;
  constructor(names: string[]) { this.seats = names.map(n => new Pile(n)); this.pots = names.map(n => new Pile(n, true)); this.piles = [...this.seats, ...this.pots]; for (const p of this.piles) this.group.add(p.mesh); }
  place(at: number[][], [px, pz]: number[]) { this.seats.forEach((p, i) => { [p.x, p.z] = at[i]; p.dir = p.x > 4 ? -1 : 1; p.row = [2, 4, 2, 4][i]; }); this.pots.forEach(p => { p.x = px; p.z = pz; }); }
  clear() { for (const p of this.piles) { p.count = p.hidden = 0; p.flights = []; p.kick = p.land = -9; if (p.slots) p.slots.length = 0; } }
  /** Lugares para as fichas novas: cada jogador enche a própria coluna e, quando ela chega ao topo, abre outra ao lado. */
  private settle() {
    let free = new Set(this.pots.flatMap(p => p.slots!.map(s => Math.floor(s / HIGH)))).size;
    for (const p of this.pots) while (p.slots!.length < p.count) p.slots!.push(p.slots!.length % HIGH ? p.slots!.at(-1)! + 1 : free++ * HIGH);
  }
  /** Novos valores. Com `fly`, quem apostou joga no monte, e o monte paga quem ganhou. */
  set(to: Amounts, before: Amounts | null, fly: boolean, tax = -1) {
    const was = this.piles.map(p => p.count), n = this.seats.length; this.seats.forEach((p, i) => { p.count = chips(to.stacks[i] ?? 0); }); this.pots.forEach((p, i) => { p.count = potChips(to.paid[i] ?? 0); }); this.settle(); const trim = () => { for (const p of this.pots) p.slots!.length = p.count; };
    if (!fly || !before) { for (const p of this.piles) { p.hidden = 0; p.flights = []; } trim(); return; }
    this.seats.forEach((p, i) => { const more = to.paid[i] - (before.paid[i] ?? 0); if (more > 0) this.send(p, this.pots[i], was[i], was[n + i], i === tax ? TAX_COINS : Math.min(10, Math.max(2, Math.ceil(more / 100))), Math.max(0, this.pots[i].count - was[n + i]), 0, i === tax); });
    if (!before.paid.some(x => x) || to.paid.some(x => x)) return; // só no fim da mão o pote paga
    this.seats.forEach((p, i) => {
      const won = to.stacks[i] - (before.stacks[i] ?? 0); if (won <= 0) return; const from = this.pots.filter((_, k) => was[n + k]), total = Math.max(0, p.count - was[i]); let gone = 0, sent = 0;
      from.forEach((q, k) => { const gain = Math.floor((k + 1) * total / from.length) - gone, m = Math.min(6, Math.max(2, was[n + this.pots.indexOf(q)])); this.send(q, p, was[n + this.pots.indexOf(q)], was[i] + gone, m, gain, sent); gone += gain; sent += m; });
    });
    trim();
  }
  private send(from: Pile, to: Pile, top: number, base: number, n: number, gain: number, wait = 0, tax = false) {
    to.hidden += gain;
    for (let i = 0; i < n; i++) from.flights.push({ from: from.at(Math.max(0, top - 1 - i)), to, slot: base + Math.floor(i * Math.max(gain, 1) / n), start: this.now + (tax ? TAX_WAIT + i * TAX_STEP : (wait + i) * .055), tax, gain: Math.floor((i + 1) * gain / n) - Math.floor(i * gain / n), turn: i % 2 ? 1 : -1 });
  }
  /** Mouse sobre a pilha `i` (ou nenhuma, -1): as fichas se abrem e ondulam. O pote reage inteiro. */
  hover(i: number) { const pot = i >= this.seats.length; this.piles.forEach((p, k) => { p.over = pot ? k >= this.seats.length : k === i; }); }
  /** Clique: as fichas saltam, giram e caem de volta na pilha. */
  toss(i: number) { for (const p of i >= this.seats.length ? this.pots : [this.piles[i]]) if (p && this.now - p.kick > 1.2) p.kick = this.now; }
  /** Meio de cada pilha visível, para achar a que está sob o mouse. */
  centers() { return this.piles.map(p => p.shown && p.slots ? new THREE.Vector3(p.x + .3, .2, p.z - .2) : p.shown ? new THREE.Vector3(p.x + (p.count > HIGH ? .26 * p.dir : 0), Math.min(HIGH, p.shown) * .05, p.z) : null); }
  /** Lugar do número de fichas de quem senta dos lados: embaixo da pilha, um pouco para o meio da mesa, longe da borda. */
  beside(i: number) { const p = this.seats[i]; return new THREE.Vector3(p.x + .8 * p.dir, 0, p.z + .42); }
  tick(ms: number) {
    const t = this.now = ms / 1000, dt = Math.min(.1, t - this.last), o = new THREE.Object3D(), end = new THREE.Vector3(); this.last = t; o.rotation.order = 'YXZ';
    for (const p of this.piles) for (const f of p.flights) if (t >= f.start + span(f) && f.gain >= 0) { f.to.hidden = Math.max(0, f.to.hidden - f.gain); f.to.land = t; f.gain = -1; }
    for (const p of this.piles) {
      p.flights = p.flights.filter(f => f.gain >= 0); p.hover += ((p.over ? 1 : 0) - p.hover) * Math.min(1, dt * 10); let n = 0;
      for (let i = 0; i < p.shown; i++) {
        const j = i % HIGH, h = p.hover, k = clamp((t - p.kick - j * .035 - Math.floor(i / HIGH) * .06) / .75), up = arch(k), thump = Math.max(0, 1 - (t - p.land) / .25);
        p.at(i, o.position); o.position.y += h * j * (.07 + Math.sin(t * 5 + j * .7) * .02) + up * (.7 + j * .16) + arch(thump) * j * .012;
        o.position.x += h * Math.sin(t * 3 + j * .7) * j * .012 + up * Math.cos(i * 2.4) * .4; o.position.z += up * Math.sin(i * 2.4) * .3;
        o.rotation.set(k * Math.PI * 2, i * .9 + h * Math.sin(t * 2.5 + j * .8) * .7, 0); o.updateMatrix(); p.mesh.setMatrixAt(n++, o.matrix);
      }
      for (const f of p.flights) { // em voo: arco com giro; antes da largada, parada na pilha de origem
        if (n >= MAX + FLY) break; const q = clamp((t - f.start) / span(f)), e = q * q * (3 - 2 * q); f.to.at(Math.min(MAX - 1, f.slot), end);
        o.position.lerpVectors(f.from, end, e); o.position.y += arch(q) * (f.tax ? 1.7 : 1.1); o.rotation.set(q * Math.PI * 2 * f.turn, f.slot * .9 + q * 3, 0); o.scale.setScalar(f.tax ? 1 + arch(q) * .9 : 1); o.updateMatrix(); p.mesh.setMatrixAt(n++, o.matrix); o.scale.setScalar(1);
      }
      p.mesh.count = n; p.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
