import gsap from 'gsap';
import * as THREE from 'three';
import { Vhs } from '../fx/vhs.ts';
import type { TableState } from '../replay/table-state.ts';
import { token } from '../ui/tokens.ts';
import { Card } from './cards.ts';
import { Dealer, type Face } from './dealer.ts';
import { NpcTv, type Look } from './npc-tv.ts';

// assentos em sentido horário, com o Dealer na cabeceira. Vera, Otto, Nina, Bruno, Iris
const SEATS = [[-5.3, 1.9], [-4.8, -2.4], [4.8, -2.4], [5.3, 1.9], [0, 4.3]].map(([x, z]) => new THREE.Vector3(x, .55, z));
const HOLES = [[-3.3, 1.4], [-3.75, -.75], [3.75, -.75], [3.3, 1.4], [0, 2.3]];
const CHIPS = [[-1.95, 1.95], [-1.95, -2.2], [1.95, -2.2], [1.75, 1.6], [1.35, 2.75]];
const HOME = new THREE.Vector3(0, 11.9, 12.1), LOOK = new THREE.Vector3(0, 0, .15), DECK = new THREE.Vector3(0, .5, -2.4);
const lambert = (name: string) => new THREE.MeshLambertMaterial({ color: token(name) });

export class TableScene {
  readonly vhs: Vhs;
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(36, 1200 / 880, .1, 80); private aim = LOOK.clone(); private shake = { x: 0 };
  private tvs = SEATS.map((_, i) => new NpcTv(i)); private dealer = new Dealer();
  private holes: Card[][] = SEATS.map(() => []); private board: Card[] = []; private stacks: THREE.InstancedMesh[] = []; private pot: THREE.InstancedMesh;
  private lights: { l: THREE.Light; full: number }[] = []; private dim = { v: 1 }; private focus: number[] | null = null; private state: TableState | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1); this.renderer.setSize(1920, 1080, false); this.renderer.shadowMap.enabled = true;
    this.scene.background = new THREE.Color(token('ink'));
    // a mesa ocupa a zona 48,112 (1200×880); o resto do quadro mostra o fundo em volta
    this.camera.setViewOffset(1200, 880, -48, -112, 1920, 1080);
    const sky = new THREE.HemisphereLight(0xffffff, token('felt-in'), 2.1), sun = new THREE.DirectionalLight(0xffffff, 2);
    sun.position.set(-3, 12, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9 }); sun.shadow.radius = 1;
    this.lights = [{ l: sky, full: 2.1 }, { l: sun, full: 2 }]; this.scene.add(sky, sun);
    this.buildTable();
    this.tvs.forEach((tv, i) => { tv.position.copy(SEATS[i]); tv.rotation.set(-.42, -SEATS[i].x * .045, 0); if (i === 4) tv.scale.setScalar(.92); this.scene.add(tv); });
    this.dealer.position.set(0, .1, -4.5); this.scene.add(this.dealer);
    const chip = new THREE.CylinderGeometry(.24, .24, .09, 20), make = (color: string) => { const m = new THREE.InstancedMesh(chip, lambert(color), 60); m.count = 0; m.castShadow = true; m.frustumCulled = false; this.scene.add(m); return m; };
    this.stacks = ['npc-vera', 'npc-otto', 'npc-nina', 'npc-bruno', 'npc-iris'].map(make); this.pot = make('muted');
    this.vhs = new Vhs(this.renderer, this.scene, this.camera);
  }
  private buildTable() {
    const g = document.createElement('canvas'); g.width = g.height = 512; const c = g.getContext('2d')!, grad = c.createRadialGradient(256, 256, 20, 256, 256, 256);
    grad.addColorStop(0, token('felt-in')); grad.addColorStop(1, token('felt-out')); c.fillStyle = grad; c.fillRect(0, 0, 512, 512);
    const felt = new THREE.CanvasTexture(g); felt.colorSpace = THREE.SRGBColorSpace;
    const oval = (r: number, h: number, y: number, m: THREE.Material | THREE.Material[]) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 96), m); o.scale.set(1.52, 1, 1); o.position.y = y; o.receiveShadow = true; this.scene.add(o); };
    oval(3.62, .5, -.32, lambert('void')); oval(3.52, .1, -.05, new THREE.MeshBasicMaterial({ color: token('cyan') }));
    oval(3.44, .12, -.04, [lambert('void'), new THREE.MeshLambertMaterial({ map: felt }), lambert('void')]);
  }

  /** Leva a cena até o estado novo; o que mudou é animado. */
  sync(s: TableState, snap = false) {
    const old = this.state; this.state = s; const cardTime = snap ? 0 : .3;
    if (!old || old.hand !== s.hand) { [...this.holes.flat(), ...this.board].forEach(c => { gsap.killTweensOf([c.position, c.rotation]); c.dispose(); }); this.holes = SEATS.map(() => []); this.board = []; }
    const dead = s.rules.find(r => r.active && r.effect === 'DEAD_SUIT')?.suit;
    s.seats.forEach((x, i) => {
      this.fan(this.holes[i], x.cards, k => { const n = x.cards.length; return new THREE.Vector3(HOLES[i][0] + (k - (n - 1) / 2) * (n > 2 ? .72 : .92), .1 + k * .03, HOLES[i][1]); }, .84, cardTime, dead);
      this.holes[i].forEach(c => { c.visible = !x.folded; });
      this.pile(this.stacks[i], x.stack, CHIPS[i][0], CHIPS[i][1]);
    });
    this.fan(this.board, s.board, k => new THREE.Vector3((k - 2) * 1.16, .08, .28), 1.06, cardTime, dead);
    this.pile(this.pot, s.pot, 0, -2.2); this.faces();
    const d = s.dealer, f: Face = d.status === 'thinking' ? 'thinking' : d.status === 'timeout' || d.status === 'invalid' ? 'bars' : d.status === 'ok' && d.intent && d.intent !== 'PASS' ? d.intent : 'idle';
    this.dealer.setFace(f); if (old?.dealer !== d) this.dealer.look(d.focus == null ? null : SEATS[d.focus]);
  }
  private fan(cards: Card[], want: (string | null)[], at: (k: number) => THREE.Vector3, scale: number, time: number, dead?: string) {
    while (cards.length > want.length) cards.pop()!.dispose();
    want.forEach((v, k) => {
      let c = cards[k]; const to = at(k), fresh = !c, delay = fresh ? (k % 3) * .12 : 0;
      if (!c) { c = cards[k] = new Card(); c.scale.setScalar(scale); c.position.copy(DECK); c.rotation.x = .12; this.scene.add(c); }
      if (time) gsap.to(c.position, { x: to.x, z: to.z, duration: time, delay, ease: 'power1.out' }); else c.position.copy(to);
      if (v && c.value !== v) { // carta vira: 300 ms, power2.inOut
        c.setValue(v); const wait = delay + (fresh ? time : 0);
        if (time) { gsap.to(c.rotation, { z: 0, duration: .3, delay: wait, ease: 'power2.inOut' }); gsap.timeline({ delay: fresh ? delay : 0 }).to(c.position, { y: to.y, duration: fresh ? time : 0 }).to(c.position, { y: to.y + .6, duration: .15 }).to(c.position, { y: to.y, duration: .15 }); } else c.rotation.z = 0;
      } else if (fresh && time) gsap.to(c.position, { y: to.y, duration: time, delay });
      c.setDim(!!dead && v?.[1] === dead);
    });
  }
  private pile(m: THREE.InstancedMesh, amount: number, x: number, z: number) {
    const n = Math.min(m.instanceMatrix.count, amount > 0 ? Math.max(1, Math.round(amount / 150)) : 0), o = new THREE.Object3D();
    for (let i = 0; i < n; i++) { const col = Math.floor(i / 8); o.position.set(x + (col % 3 - (n > 8 ? .5 : 0)) * .52, .06 + (i % 8) * .1, z + Math.floor(col / 3) * .5); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }
    m.count = n; m.instanceMatrix.needsUpdate = true;
  }
  /** Rosto, moldura e luz de cada TV. Alvo de regra fica magenta. */
  private faces() {
    const s = this.state; if (!s) return; const lit = (i: number) => !this.focus || this.focus.includes(i);
    s.seats.forEach((x, i) => {
      const hit = this.focus ? this.focus.includes(i) : s.rules.some(r => r.active && r.target_seat === i);
      const l: Look = x.result ?? (x.folded || (x.stack === 0 && !x.cards.length) ? 'out' : hit ? 'hit' : 'normal');
      this.tvs[i].set(l, hit, lit(i) ? 1 : this.dim.v);
    });
    for (const { l, full } of this.lights) l.intensity = full * this.dim.v;
  }
  /** Destaca os alvos e escurece o resto; a câmera só anda quando o alvo é um jogador. */
  spotlight(target: number | null) {
    this.focus = target == null ? SEATS.map((_, i) => i) : [target]; gsap.to(this.dim, { v: .3, duration: .3, onUpdate: () => this.faces() });
    if (target == null) return; const p = SEATS[target], to = p.clone().add(new THREE.Vector3(1.4, -.2, 0)), eye = to.clone().add(HOME.clone().sub(LOOK).multiplyScalar(.6));
    this.move(eye, to, .6);
  }
  release(time = .6) { this.focus = this.focus && []; gsap.to(this.dim, { v: 1, duration: .3, onUpdate: () => this.faces(), onComplete: () => { this.focus = null; this.faces(); } }); this.move(HOME, LOOK, time); }
  private move(eye: THREE.Vector3, to: THREE.Vector3, duration: number) { const o = { duration, ease: 'power2.inOut', overwrite: true }; gsap.to(this.camera.position, { x: eye.x, y: eye.y, z: eye.z, ...o }); gsap.to(this.aim, { x: to.x, y: to.y, z: to.z, ...o }); }
  slam(delay: number) { this.dealer.slam(delay); gsap.fromTo(this.shake, { x: 12 }, { x: 0, duration: .2, delay, ease: 'power1.out', immediateRender: false }); }
  noSignal(on: boolean) { if (on) this.dealer.setFace('no_signal'); else if (this.state) this.sync(this.state, true); }
  /** Volta tudo ao começo, sem animação pendente. */
  reset() { gsap.killTweensOf([this.dim, this.camera.position, this.aim, this.shake]); this.focus = null; this.dim.v = 1; this.shake.x = 0; this.camera.position.copy(HOME); this.aim.copy(LOOK); this.state = null;
    for (const m of [...this.stacks, this.pot]) m.count = 0;
    for (const tv of this.tvs) tv.set('out', false, 1);
  }

  /** Onde fica, em px do quadro 1920×1080, o texto de um assento (ou do pote). */
  project(what: number | 'pot') {
    // Otto e Nina têm o texto acima da TV, Vera e Bruno abaixo, Iris ao lado
    const p = what === 'pot' ? new THREE.Vector3(0, 0, -.62) : SEATS[what].clone().add(what === 4 ? new THREE.Vector3(1.15, .1, .5) : what === 1 || what === 2 ? new THREE.Vector3(0, .85, -.3) : new THREE.Vector3(0, -.75, .5));
    p.project(this.camera); return { x: (p.x + 1) * 960, y: (1 - p.y) * 540 };
  }
  /** Posiciona a câmera do quadro. Roda antes dos textos, que usam project(). */
  update(ms: number) {
    this.camera.lookAt(this.aim); this.camera.updateMatrixWorld(); this.dealer.tick(ms);
    const k = Math.sin(ms * .09) * this.shake.x; this.camera.setViewOffset(1200, 880, -48 - k, -112, 1920, 1080);
  }
  render(dt: number) { this.vhs.render(dt); }
}
