import * as THREE from 'three';
import { ART_H, ART_W, captiveUrl, mienUrl, paint, palmUrl, punchUrl, type Captive } from '../ui/npc-art.ts';
import { token } from '../ui/tokens.ts';
import { Arm } from './dealer.ts';
import { NpcTv, texture } from './npc-tv.ts';
import { loft, rod, Toon, type Pt } from './toon.ts';

type Bit = { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; v: THREE.Vector3; spin: THREE.Vector3; age: number; life: number; fall: number; grow: number; alpha: number };
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), any = (a: number, b: number) => a + Math.random() * (b - a), clamp = (x: number) => Math.max(0, Math.min(1, x));
const SHARD = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-10, -8, 0, 12, -4, 0, -2, 14, 0], 3)), CHUNK = new THREE.BoxGeometry(34, 22, 14), PUFF = new THREE.IcosahedronGeometry(16, 1), SPARK = new THREE.BoxGeometry(5, 16, 5);
/** Roteiro da cena, em s: a TV cai, dois socos, ele sai, ela incha, estoura e despenca. */
const LAND = .5, PUNCHES = [1, 2.3], CLIMB = 3.6, SWELL_AT = 5.1, SWELL = .45, LEAVE = 8.3;
const DOWN = .55, OUT = 2.2; // s depois do estouro: ele pousa e, mais tarde, salta para fora
export const BOOM = SWELL_AT + SWELL, END = 8.8;
/** O soco, em s: arma, segura, bate e recolhe. */
const PULL = .4, HIT = .6, HOLD = .95, DONE = 1.4, SPOTS = [[-118, 74], [118, 66]]; // SPOTS: onde o punho acerta o vidro
const FEET = -292; // altura do chão, na unidade do desenho
const HIP = v3(0, -150, 0), SILL = -140, LIMB = 3; // de onde o tronco sai, a beirada de baixo da tela e a escala dos braços

/** A TV de onde o jogador escapa (pedido da Sofia, 29/12). Só existe durante a cena; quem dá o tempo é `at` (ui/escape-show.ts). */
export class EscapeTv extends NpcTv {
  private broken = false; private now = 0; private jolt = 0; private punch = 9; private side = 0; private struck = 0; private landed = true; private down = false; private cracked = 0; private burst = false; private puff = 0;
  private screen = new THREE.Group(); private palms = [new THREE.Group(), new THREE.Group()]; private fist = new THREE.Group(); private star: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private climber = new THREE.Group(); private skull = new THREE.Group(); private mien: THREE.MeshBasicMaterial; private solo = new Toon(5); private limbs = new THREE.Group(); private flesh = new Toon(3); private shoulders = [v3(0, 0, 0), v3(0, 0, 0)]; private arms: Arm[]; private sill = new THREE.Plane(); private torso = 0; private pace = 0; private broke = 0; private flyer = new THREE.Group(); private flash: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private bits: Bit[] = []; private pane = document.createElement('canvas'); private paneMap: THREE.CanvasTexture; private drawn = ''; private pick: Captive = 'angry';
  constructor() {
    super('you'); const p = paint('you'), t = this.toon, h = this.head, full: Pt[] = [[-ART_W / 2, -ART_H / 2], [ART_W / 2, -ART_H / 2], [ART_W / 2, ART_H / 2], [-ART_W / 2, ART_H / 2]];
    const plate = (to: THREE.Group, map: THREE.Texture, z: number, order: number) => { const m = t.plate(to, full, map, [-ART_W / 2, -ART_H / 2, ART_W, ART_H], z); m.transparent = true; m.depthWrite = false; to.children[to.children.length - 1].renderOrder = order; return m; };
    for (const c of ['angry', 'roar'] as Captive[]) this.art(c);
    const black = new THREE.Mesh(new THREE.PlaneGeometry(ART_W, ART_H), new THREE.MeshBasicMaterial({ color: token('void') })); black.position.z = -57; h.add(black, this.screen); this.screen.add(this.room, this.person); this.hands.visible = false;
    this.palms.forEach((g, i) => { plate(g, texture(`you-palm-${i}`, () => palmUrl(i ? 1 : -1)), -10, 3); this.screen.add(g); });
    plate(this.fist, texture('you-punch', punchUrl), 0, 4); this.screen.add(this.fist); (this.fist.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.side = THREE.DoubleSide; // o da esquerda é o mesmo, espelhado
    const rays = new THREE.Shape(Array.from({ length: 24 }, (_, i) => { const a = i / 24 * Math.PI * 2, r = i % 2 ? 50 : 104 - i % 3 * 16; return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r); })); this.star = new THREE.Mesh(new THREE.ShapeGeometry(rays), new THREE.MeshBasicMaterial({ color: token('paper'), transparent: true, depthWrite: false })); this.star.position.z = 3; this.star.renderOrder = 3; this.star.visible = false; h.add(this.star);
    this.pane.width = ART_W; this.pane.height = ART_H; this.paneMap = new THREE.CanvasTexture(this.pane); this.paneMap.colorSpace = THREE.SRGBColorSpace; const cracks = new THREE.Group(); h.add(cracks); plate(cracks, this.paneMap, -1, 5);
    // pernas de TV antiga e a sombra no chão
    for (const s of [-1, 1]) for (const z of [-20, -190]) { t.solid(h, rod(v3(s * 128, -206, z), v3(s * 158, FEET + 8, z), 11), token('wood')); t.solid(h, new THREE.SphereGeometry(12, 8, 6).translate(s * 158, FEET + 6, z), token('metal')); }
    this.shade = new THREE.Mesh(new THREE.CircleGeometry(230, 32), new THREE.MeshBasicMaterial({ color: token('void'), transparent: true, opacity: .75, depthWrite: false })); this.shade.renderOrder = -.5; this.shade.scale.set(1, .16, 1);
    // o corpo que sai, em 3D: cortado na beirada de baixo da tela, com dois braços articulados
    const body = (to: THREE.Group, k: Toon, skull: THREE.Group, long: number) => {
      const round: Pt[] = [[-62, -58], [-46, -92], [0, -104], [46, -92], [62, -58], [62, -10], [42, 34], [10, 64], [-10, 64], [-42, 34], [-62, -10]];
      k.solid(skull, loft(round, [[50, .86], [36, 1], [-30, 1], [-58, .7]]), p.light); for (const x of [-1, 1]) k.solid(skull, new THREE.SphereGeometry(13, 8, 6).translate(x * 64, 16, 0), p.light); k.solid(skull, new THREE.ConeGeometry(8, 20, 4).rotateX(-.5).translate(0, 2, 54), p.shade);
      k.solid(skull, new THREE.SphereGeometry(74, 10, 6, 0, Math.PI * 2, 0, Math.PI * .42).scale(1, .95, .95).translate(0, 42, -8), p.mid); k.solid(skull, new THREE.BoxGeometry(126, 80, 34).translate(0, 36, -50), p.mid);
      for (const [x, y, z, tilt, pitch, size] of [[-62, 78, 6, .95, .2, 1], [-36, 104, 14, .45, .3, 1.15], [2, 114, 8, -.05, .2, 1.25], [38, 104, 12, -.5, .3, 1.15], [64, 76, 4, -1, .2, 1], [-44, 72, 46, 2.7, .5, .8], [-12, 78, 52, 3.3, .5, .9], [22, 78, 52, 2.9, .5, .85], [50, 70, 44, 3.6, .5, .8], [-30, 92, -44, .5, -.7, 1.1], [30, 92, -44, -.5, -.7, 1.1]]) k.solid(skull, new THREE.ConeGeometry(20 * size, 54 * size, 5).rotateX(pitch).rotateZ(tilt).translate(x, y, z), p.mid);
      const face = k.plate(skull, [[-80, -90], [80, -90], [80, 90], [-80, 90]], this.look3d('win'), [-80, -90, 160, 180], 53); face.transparent = true; face.depthWrite = false; skull.children[skull.children.length - 1].renderOrder = 6; skull.position.y = 0; to.add(skull);
      k.solid(to, new THREE.CylinderGeometry(24, 28, 50, 8).translate(0, -76, 0), p.shade); k.solid(to, new THREE.TorusGeometry(56, 21, 8, 14).rotateX(Math.PI / 2 + .25).scale(1.1, 1, .8).translate(0, -112, -4), p.deep); // pescoço e capuz
      k.solid(to, new THREE.CylinderGeometry(92, 80, long, 12).scale(1, 1, .56).translate(0, -104 - long / 2, 0), p.mid); for (const x of [-1, 1]) { k.solid(to, new THREE.SphereGeometry(34, 10, 8).translate(x * 84, -124, 0), p.mid); k.solid(to, rod(v3(x * 22, -104, 54), v3(x * 25, -166, 56), 4), p.light, false); }
      k.solid(to, new THREE.BoxGeometry(104, 58, 12).translate(0, -100 - Math.min(long, 190), 46), p.deep); return face;
    };
    this.mien = body(this.climber, this.flesh, this.skull, 460); this.look3d('roar'); h.add(this.climber);
    this.climber.traverse(o => { if (o instanceof THREE.Mesh) (o.material as THREE.Material).clippingPlanes = [this.sill]; });
    this.arms = this.shoulders.map((from, i) => { const a = new Arm(this.flesh, this.limbs, from, i ? v3(.2, -1, .5) : v3(-1, -.3, .4), p.mid, p.light); [-7, -2.4, 2.4, 7].forEach((x, k) => this.flesh.solid(a.hand, rod(v3(x, 2, 0), v3(x * 1.7, k % 3 ? 19 : 16, 0), 2.9), p.light)); return a; });
    this.limbs.scale.setScalar(LIMB); h.add(this.limbs);
    // o boneco inteiro, para o salto
    { const k = this.solo, f = this.flyer, stick = (a: THREE.Vector3, b: THREE.Vector3, r: number, color: string) => { k.solid(f, rod(a, b, r), color); k.solid(f, new THREE.SphereGeometry(r * 1.02, 8, 6).translate(b.x, b.y, b.z), color, false); }; body(f, k, new THREE.Group(), 150);
      for (const x of [-1, 1]) { stick(v3(x * 84, -124, 0), v3(x * 150, -70, 20), 22, p.mid); stick(v3(x * 150, -70, 20), v3(x * 168, 26, 34), 20, p.mid); k.solid(f, new THREE.IcosahedronGeometry(28, 1).translate(x * 170, 52, 38), p.light); }
      stick(v3(-38, -246, 0), v3(-84, -330, 60), 28, p.deep); stick(v3(-84, -330, 60), v3(-60, -430, 10), 25, p.deep); stick(v3(38, -246, 0), v3(100, -300, -20), 28, p.deep); stick(v3(100, -300, -20), v3(150, -390, -70), 25, p.deep); for (const [x, y, z] of [[-60, -446, 26], [156, -404, -56]]) k.solid(f, new THREE.BoxGeometry(50, 32, 84).translate(x, y, z), p.c); }
    this.flyer.visible = false; this.flash = new THREE.Mesh(new THREE.IcosahedronGeometry(150, 1), new THREE.MeshBasicMaterial({ color: token('paper'), transparent: true, depthWrite: false })); this.flash.visible = false; this.flash.renderOrder = 6; this.flash.position.y = 290; const outside = new THREE.Group(); outside.scale.copy(h.scale); outside.add(this.flyer, this.flash, this.shade); this.shade.position.set(0, 288 + FEET, -200); this.add(outside); this.outside = outside;
  }
  private outside: THREE.Group; private shade: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  /** Fica de pé, paralela à tela, com o meio dela em `at`. `facing` é a direção da câmera parada. */
  stand(at: THREE.Vector3, facing: THREE.Quaternion, size: number) { this.quaternion.copy(facing); this.scale.setScalar(size); this.position.copy(at).sub(v3(0, 1.5 * size, 0).applyQuaternion(facing)); }
  private look3d(l: 'roar' | 'win') { return texture(`you-mien-${l}`, () => mienUrl(l)); }
  private art(c: Captive) { return texture(`you-captive-${c}`, () => captiveUrl(c)); }
  /** Volta ao começo da cena. */
  start() { this.broken = this.burst = this.down = false; this.now = this.jolt = this.struck = this.cracked = this.torso = this.pace = this.broke = this.puff = 0; this.punch = 9; this.side = 0; this.landed = true; this.sweep(); this.at(0); }
  private sweep() { for (const b of this.bits) { b.mesh.removeFromParent(); b.mesh.material.dispose(); } this.bits = []; this.flyer.visible = this.flash.visible = false; }
  private bit(geo: THREE.BufferGeometry, color: string, at: THREE.Vector3, v: THREE.Vector3, o: { life: number; fall?: number; grow?: number; alpha?: number; size?: number }) {
    if (this.bits.length > 90) return; const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: token(color), transparent: true, side: THREE.DoubleSide, depthWrite: false })); mesh.position.copy(at); mesh.scale.setScalar(o.size ?? 1); mesh.rotation.set(any(0, 6), any(0, 6), any(0, 6)); mesh.renderOrder = 6; this.outside.add(mesh);
    this.bits.push({ mesh, v, spin: v3(any(-8, 8), any(-8, 8), any(-8, 8)), age: 0, life: o.life, fall: o.fall ?? 900, grow: o.grow ?? 0, alpha: o.alpha ?? 1 });
  }
  private shatter(n: number, power = 1) { for (let i = 0; i < n; i++) this.bit(SHARD, i % 3 ? 'paper' : 'npc-vera', v3(any(-140, 140), 290 + any(-110, 110), 20), v3(any(-330, 330), any(60, 460), any(80, 420)).multiplyScalar(power), { life: any(.7, 1.2), size: any(.7, 1.9) }); }
  private sparks(n: number, x: number, y: number) { for (let i = 0; i < n; i++) this.bit(SPARK, i % 2 ? 'paper' : 'cyan', v3(x, y, 0), v3(any(-260, 260), any(60, 380), any(0, 240)), { life: any(.25, .55), size: any(.6, 1.2) }); }
  private smoke(n: number, x: number, y: number, fast = 1) { for (let i = 0; i < n; i++) this.bit(PUFF, i % 2 ? 'metal' : 'muted', v3(x + any(-40, 40), y, any(-90, -20)), v3(any(-50, 50) * fast, any(60, 130) * fast, any(-20, 40) * fast), { life: any(.9, 1.6), fall: -20, grow: 1.6, alpha: .55, size: any(.7, 1.3) }); }
  private explode() { this.burst = true; this.sweep(); this.shatter(26, 1.5); this.sparks(14, 0, 290); this.smoke(10, 0, 300, 3); for (let i = 0; i < 16; i++) this.bit(CHUNK, ['npc-vera', 'npc-vera', 'metal'][i % 3], v3(any(-190, 190), 290 + any(-160, 160), 0), v3(any(-520, 520), any(150, 640), any(0, 420)), { life: any(.9, 1.5), size: any(.6, 1.5) }); }
  /** O vidro: trincas que crescem dos dois pontos onde ele bate e, depois, só a beirada em cacos. */
  private glassAt(k: number, broken: boolean) {
    const key = broken ? 'broken' : String(Math.round(clamp(k) * 10)); if (key === this.drawn) return; this.drawn = key; this.paneMap.needsUpdate = true;
    const g = this.pane.getContext('2d')!; let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, ART_W, ART_H); g.translate(ART_W / 2, ART_H / 2); g.lineJoin = g.lineCap = 'round';
    if (broken) {
      g.beginPath(); g.rect(-200, -170, 400, 340); for (let i = 0; i < 30; i++) { const a = i / 30 * Math.PI * 2, r = i % 2 ? any2(rnd, .96, 1.12) : any2(rnd, .7, .86); g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 186 * r, Math.sin(a) * 152 * r); } g.closePath();
      g.globalAlpha = .4; g.fillStyle = token('paper'); g.fill('evenodd'); g.globalAlpha = 1; g.strokeStyle = token('paper'); g.lineWidth = 4; g.stroke(); return;
    }
    const amount = Number(key) / 10; if (!amount) return;
    for (const [cx, cy, late] of [[-118, -74, 0], [118, -66, .3]]) { const q = clamp((amount - late) / (1 - late)); if (!q) continue;
      const lines = new Path2D(); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + rnd() * .5, len = (45 + rnd() * 85) * (.35 + .65 * q); let x = cx, y = cy; lines.moveTo(x, y); for (let j = 1; j <= 4; j++) { const b = a + (rnd() - .5) * .7; x += Math.cos(b) * len / 4; y += Math.sin(b) * len / 4; lines.lineTo(x, y); } }
      for (let ring = 1; ring <= 2; ring++) for (let i = 0; i <= 9; i++) { const a = i / 9 * Math.PI * 2 + .2, r = ring * 15 * (.5 + .5 * q); lines[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
      g.strokeStyle = token('void'); g.lineWidth = 8; g.stroke(lines); g.strokeStyle = token('paper'); g.lineWidth = 3.5; g.stroke(lines);
    }
  }
  private show(c: Captive) { if (this.pick !== c || this.body.map !== this.art(c)) { this.pick = c; this.body.map = this.art(c); } }
  /** Desenha a cena no instante `now`, em segundos. */
  at(now: number) { while (now - this.now > .05) this.step(this.now + .05); this.step(now); } // passos curtos: em máquina lenta, nenhuma etapa é pulada
  private step(now: number) {
    const dt = Math.min(.1, Math.max(0, now - this.now)), t = now, { head: h, person, unit: u } = this; this.now = now;
    const gone = now >= SWELL_AT, since = now - SWELL_AT, wild = clamp((now - CLIMB) / 1.3), swell = gone && !this.burst ? clamp(since / SWELL) : 0; let lean = 0, hop = 0, light = 1;
    this.punch += dt; this.jolt *= Math.exp(-dt * 5); let shake = this.jolt * .12;
    if (!this.down && now >= LAND) { this.down = true; this.jolt = 2; for (const x of [-170, 0, 170]) this.smoke(4, x, 10, 1.6); }
    if (this.struck < PUNCHES.length && now >= PUNCHES[this.struck]) { this.struck++; this.punch = 0; this.landed = false; this.side = 1 - this.side; }
    if (gone && !this.burst && since >= SWELL) this.explode();
    const wreck = gone && this.burst;
    // fases da pessoa
    let hit = 0; person.visible = !this.broken; this.palms.forEach(f => { f.visible = !this.broken; }); this.fist.visible = this.star.visible = false;
    if (!this.broken) { // encara com raiva, mãos no vidro; dois socos, com tudo: o primeiro trinca, o segundo quebra
      const k = this.punch, on = k < DONE, dir = this.side ? 1 : -1, [px, py] = SPOTS[this.side], soft = (x: number) => x * x * (3 - 2 * x);
      const pull = soft(clamp(k / PULL)) * (k < HIT ? 1 : 0), go = k < HIT - .07 ? 0 : clamp((k - HIT + .07) / .07), back = soft(clamp((k - HOLD) / (DONE - HOLD))), blow = on ? go * (1 - back) : 0, wind = on ? pull * (1 - go) : 0;
      this.palms.forEach((f, i) => { const mine = on && i === this.side; f.visible = !mine; f.position.set(0, Math.sin(t * 1.5 + i) * 2 - (on ? 10 * blow : 0), 0); });
      if (on) { // punho: recolhe para baixo, treme e vem crescendo até o vidro
        const tremble = k > PULL && k < HIT - .07 ? Math.sin(t * 90) * 4 : 0, size = .62 - .1 * wind + 1.0 * blow; this.fist.visible = true; this.fist.scale.set(dir * size, size, 1); this.fist.position.set(dir * (118 + 26 * wind) * (1 - blow) + px * blow + tremble, (-96 - 34 * wind) * (1 - blow) + py * blow - back * 60, -10 + 4 * blow); this.fist.rotation.z = dir * (.35 * wind - .12 * blow);
      }
      if (!this.landed && k >= HIT) { // a pancada
        this.landed = true; this.jolt = 1.5; hit = 1; this.cracked = .7; this.shards(px, 290 + py); this.sparks(6, px, 290 + py);
        if (this.struck === PUNCHES.length) { this.broken = true; this.broke = 0; this.shatter(30, 1.3); }
      }
      const burst = k - HIT; if (burst >= 0 && burst < .16) { this.star.visible = true; this.star.position.set(px, py, 3); this.star.scale.setScalar(.8 + burst * 7); this.star.rotation.z = this.side; this.star.material.opacity = 1 - burst / .16; }
      this.show(on && k > PULL * .6 && k < HOLD + .15 ? 'roar' : 'angry'); person.scale.setScalar(1.1 - .1 * wind + .16 * blow); person.position.set(-dir * (16 * wind + 34 * blow), Math.sin(t * 2.2) * 3 - 8 * wind, 0); person.rotation.z = dir * (.1 * wind - .1 * blow);
      hit = blow; lean = -dir * (.05 * wind) + dir * .12 * blow * Math.exp(-Math.max(0, burst) * 5); hop = Math.max(0, burst < .3 && burst >= 0 ? Math.sin(burst / .3 * Math.PI) * .1 : 0);
    } else { // vidro quebrado: metade para fora, puxa, sacode e solta faísca e fumaça
      const heave = Math.max(0, Math.sin(t * 4.2)) ** 2 * (.4 + .4 * wild); hit = heave; hop = heave * (.03 + .05 * wild); lean = -.05 - .07 * this.torso + Math.sin(t * 2) * .03; this.mien.map = this.look3d(this.broke < 1 || heave > .55 || swell ? 'roar' : 'win');
      if (!gone && (this.puff -= dt) < 0) { this.puff = any(.12, .5) / (.6 + wild); if (wild > .3) this.smoke(1, any(-90, 90), 470); if (Math.random() < .4 + .5 * wild) this.sparks(3, any(-1, 1) > 0 ? 190 : -190, any(200, 420)); }
    }
    // o corpo saindo: primeiro o braço, depois o tronco, que passa do ponto e volta, como mola
    this.broke += dt; this.pace += (((swell ? 1.1 : !this.broken || wreck ? 0 : (this.broke > .55 ? .8 + .25 * wild : .06) + hit * .1) - this.torso) * 55 - this.pace * 8) * dt; this.torso += this.pace * dt;
    const k = Math.max(0, this.torso), there = this.broken && !wreck; this.climber.visible = this.limbs.visible = there;
    if (there) {
      // sai para cima, para a frente e para o lado; o corpo torce no esforço e a cabeça olha em volta
      const twist = Math.sin(t * 1.3) * .22 * k, reach = 118 + 270 * k, body = this.climber; body.scale.setScalar(.92 + .2 * k); body.rotation.set(.62 * k + hit * .12, .3 * k + twist, -.86 * k + Math.sin(t * 2.3) * .035, 'ZXY');
      body.position.set(0, reach * body.scale.x, 0).applyEuler(body.rotation).add(HIP); body.updateMatrix();
      this.skull.rotation.set(-.6 * k + Math.sin(t * 1.7) * .08, -.25 * k - twist * .6 + Math.sin(t * .9) * .4 * k, .5 * k + Math.sin(t * 1.1) * .08);
      const joint = v3(0, 0, 0), place = (i: number, x: number, y: number, z: number) => { const from = this.shoulders[i].copy(joint).divideScalar(LIMB), arm = this.arms[i]; arm.put({ x: x / LIMB, y: y / LIMB, z: z / LIMB }); arm.hand.quaternion.setFromUnitVectors(v3(0, 1, 0), v3(x, y, z).sub(joint).divideScalar(LIMB).normalize()); return from; };
      // esquerda: segura a moldura do lado e, com o corpo mais para fora, passa para cima da TV e empurra
      const up = clamp((k - .3) / .25), over = up * up * (3 - 2 * up); joint.set(-84, -124, 0).applyMatrix4(body.matrix); place(0, -200 + 150 * over, 6 + 188 * over + Math.sin(over * Math.PI) * 50 - hit * 6, 16);
      // direita: sai primeiro, tateia o ar e estica na direção de quem assiste
      const grope = t * 3.2, first = clamp(this.broke / .3); joint.set(84, -124, 0).applyMatrix4(body.matrix); place(1, joint.x + (60 + 62 * k + Math.sin(grope) * 34 + hit * 20) * first, joint.y + (140 - 100 * k + Math.sin(grope * 1.7) * 40) * first, joint.z + 60 + 70 * k + 34 * Math.sin(grope * .8));
    }
    // vidro
    this.glassAt(this.cracked, this.broken); this.glass.visible = !this.broken;
    // corpo da TV
    if (wreck) { light = .42; lean = .2; } const big = 1 + swell * .22 + (this.broken ? 0 : hit * .015); if (swell) shake = .05 + swell * .12;
    const fall = now < LAND ? 1 - (now / LAND) ** 2 : -((Math.max(0, now - LEAVE) / (END - LEAVE)) ** 2); // cai do alto e, no fim, despenca
    h.scale.set(u * (big - hop * .25), u * (big + hop * .35), u); h.position.set(Math.sin(t * 61) * shake * .5, 1.5 + hop * 1.4 - (wreck ? .12 : 0) + fall * 5, .02); this.shade.scale.x = 1.1 * (1 - Math.min(1, Math.abs(fall))) + .01 - hop; h.rotation.set(0, 0, lean + Math.sin(t * 47) * shake * .5);
    this.antenna.rotation.set(0, this.broken && !wreck ? t * (2 + 6 * wild) : 0, wreck ? -.5 : Math.sin(t * 40) * this.jolt * .3); this.toon.light(light);
    h.updateWorldMatrix(true, false); this.sill.setFromNormalAndCoplanarPoint(v3(0, 1, 0).transformDirection(h.matrixWorld), h.localToWorld(v3(0, SILL, 0)));
    // o salto para fora e o clarão
    const f = now - BOOM; this.flash.visible = f >= 0 && f < .22; if (this.flash.visible) { this.flash.scale.setScalar(.6 + f * 7); this.flash.material.opacity = 1 - f / .22; }
    // ele cai de pé ao lado da TV, comemora aos pulos e salta para fora da tela
    this.flyer.visible = f >= 0 && f < OUT + .6; if (this.flyer.visible) {
      const size = .8, floor = 335 * size, a = clamp(f / DOWN), b = Math.max(0, f - DOWN), c = clamp((f - OUT) / .6), party = f > DOWN && f < OUT, bob = party ? Math.abs(Math.sin(b * 6.5)) : 0, squash = party ? Math.exp(-b * 9) * .25 : 0;
      this.flyer.position.set(60 + 350 * a + 420 * c, 300 * (1 - a) + floor * a + 170 * Math.sin(a * Math.PI) + bob * 70 + 900 * c * (1.25 - c * .4), 110 + 40 * a + 260 * c);
      this.flyer.rotation.set(0, party ? Math.sin(b * 3.2) * .45 : 0, -Math.PI * 2 * a + (party ? Math.sin(b * 6.5) * .1 : 0) - c * 2.5); this.flyer.scale.set(size * (1 + squash), size * (1 - squash), size);
    }
    if (wreck && fall === 0 && (this.puff -= dt) < 0) { this.puff = .22; this.smoke(1, any(-60, 60), 330); }
    for (let i = this.bits.length; i--;) { const b = this.bits[i], m = b.mesh; b.age += dt; if (b.age > b.life) { m.removeFromParent(); m.material.dispose(); this.bits.splice(i, 1); continue; } b.v.y -= b.fall * dt; m.position.addScaledVector(b.v, dt); m.rotation.x += b.spin.x * dt; m.rotation.z += b.spin.z * dt; if (b.grow) m.scale.addScalar(b.grow * dt); m.material.opacity = b.alpha * Math.min(1, (b.life - b.age) / b.life * 2); }
  }
  private shards(x: number, y: number) { for (let i = 0; i < 9; i++) this.bit(SHARD, 'paper', v3(x, y, 16), v3(any(-240, 240), any(40, 320), any(80, 320)), { life: any(.5, .8), size: any(.4, .8) }); }
}
const any2 = (r: () => number, a: number, b: number) => a + r() * (b - a);
