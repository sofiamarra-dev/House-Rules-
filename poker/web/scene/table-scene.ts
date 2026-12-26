import gsap from 'gsap';
import * as THREE from 'three';
import { Vhs } from '../fx/vhs.ts';
import { PLAYER, type TableState } from '../replay/table-state.ts';
import { DealerArt, type Face } from '../ui/dealer-art.ts';
import { SEAT_NAMES, token } from '../ui/tokens.ts';
import { backdrop, type Backdrop } from './backdrop.ts';
import { Card } from './cards.ts';
import { isHit, lookOf, NpcTv } from './npc-tv.ts';

// sentido horário a partir do jogador, que fica embaixo e não tem TV: YOU, Otto, Nina, Iris. O Dealer fica na cabeceira
const SEATS = [[0, 3.3], [-7.5, .2], [-4.8, -3.3], [7.5, .2]].map(([x, z]) => new THREE.Vector3(x, 1.12, z));
const HOLES = [[0, 2.35], [-3.95, -.2], [-4.55, -1.9], [3.95, -.2]];
const CHIPS = [[1.9, 2.3], [-6.1, .85], [-3.15, -2.25], [5.1, .85]];
const HEAD = new THREE.Vector3(0, .2, -3.7); // borda da mesa onde o Dealer se apoia
const HOME = new THREE.Vector3(0, 8.6, 11.6), LOOK = new THREE.Vector3(0, 0, .15), DECK = new THREE.Vector3(0, .5, -2.4);
/** Janela da mesa no quadro 1920×1080: o miolo do painel central (style.css, .frame). */
const VIEW = { x: 50, y: 170, w: 1820, h: 820 }, DROP = 56; // DROP desce a mesa para o Dealer caber na cabeceira
const lambert = (name: string) => new THREE.MeshLambertMaterial({ color: token(name) });

export class TableScene {
  readonly vhs: Vhs;
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(39.6, VIEW.w / VIEW.h, .1, 80); private aim = LOOK.clone(); private shake = { x: 0 };
  private set: THREE.Texture; private plain = new THREE.Color(token('ink'));
  private tvs = SEAT_NAMES.map((n, i) => i === PLAYER ? null : new NpcTv(n)); readonly dealer = new DealerArt(); peeking = false;
  private holes: Card[][] = SEATS.map(() => []); private board: Card[] = []; private stacks: THREE.InstancedMesh[] = []; private pot: THREE.InstancedMesh;
  private lights: { l: THREE.Light; full: number }[] = []; private dim = { v: 1 }; private focus: number[] | null = null; private state: TableState | null = null;

  constructor(canvas: HTMLCanvasElement, set: Backdrop) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1); this.renderer.setSize(1920, 1080, false); this.renderer.shadowMap.enabled = true;
    this.scene.background = this.set = backdrop(set, VIEW);
    // a mesa ocupa VIEW; o resto do quadro fica atrás dos painéis
    this.camera.setViewOffset(VIEW.w, VIEW.h, -VIEW.x, -VIEW.y - DROP, 1920, 1080);
    // a luz principal vem de trás e do alto: as sombras dos personagens caem no tampo, na direção da câmera
    const sky = new THREE.HemisphereLight(0xffffff, token('felt-in'), 1.2), sun = new THREE.DirectionalLight(0xffffff, 2.6), fill = new THREE.DirectionalLight(0xffffff, 1.3);
    sun.position.set(-3, 11, -6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 9, bottom: -9 }); sun.shadow.radius = 1; sun.shadow.normalBias = .03;
    fill.position.set(2, 5, 10);
    this.lights = [{ l: sky, full: 1.2 }, { l: sun, full: 2.6 }, { l: fill, full: 1.3 }]; this.scene.add(sky, sun, fill);
    this.buildTable();
    this.tvs.forEach((tv, i) => { if (!tv) return; tv.position.copy(SEATS[i]); tv.rotation.x = -.45; this.scene.add(tv); });
    const chip = new THREE.CylinderGeometry(.24, .24, .09, 20), make = (color: string) => { const m = new THREE.InstancedMesh(chip, lambert(color), 60); m.count = 0; m.castShadow = true; m.frustumCulled = false; this.scene.add(m); return m; };
    this.stacks = SEAT_NAMES.map(n => make(`npc-${n}`)); this.pot = make('muted');
    this.vhs = new Vhs(this.renderer, this.scene, this.camera);
  }
  private buildTable() {
    const g = document.createElement('canvas'); g.width = g.height = 512; const c = g.getContext('2d')!, grad = c.createRadialGradient(256, 256, 20, 256, 256, 256);
    grad.addColorStop(0, token('felt-in')); grad.addColorStop(1, token('felt-out')); c.fillStyle = grad; c.fillRect(0, 0, 512, 512);
    const felt = new THREE.CanvasTexture(g); felt.colorSpace = THREE.SRGBColorSpace;
    const oval = (r: number, h: number, y: number, m: THREE.Material | THREE.Material[]) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 96), m); o.scale.set(2.05, 1, 1); o.position.y = y; o.receiveShadow = true; this.scene.add(o); };
    oval(3.62, .8, -.5, lambert('void')); oval(3.44, .12, -.04, [lambert('void'), new THREE.MeshLambertMaterial({ map: felt }), lambert('void')]);
    // borda acolchoada: um tubo que segue a elipse, com o friso ciano por dentro e por fora
    const ring = (grow: number, y: number, r: number, m: THREE.Material) => {
      const pts = Array.from({ length: 96 }, (_, i) => { const a = i / 96 * Math.PI * 2; return new THREE.Vector3(Math.cos(a) * (3.52 * 2.05 + grow), y, Math.sin(a) * (3.52 + grow)); });
      const o = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 192, r, 16, true), m); o.castShadow = o.receiveShadow = true; this.scene.add(o);
    };
    ring(.12, .04, .24, new THREE.MeshPhongMaterial({ color: token('felt-in'), specular: token('metal'), shininess: 10 }));
    const glow = new THREE.MeshBasicMaterial({ color: token('cyan') }); ring(-.13, .06, .045, glow); ring(.34, -.1, .06, glow);
    // o Dealer é HTML; esta silhueta invisível só projeta a sombra dele
    const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    for (const [w, h, y] of [[2.1, 1.5, 2.7], [1.5, 1.9, 1]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, .2), ghost); m.position.set(0, y, -4.2); m.castShadow = true; this.scene.add(m); }
  }

  /** Leva a cena até o estado novo; o que mudou é animado. */
  sync(s: TableState, snap = false) {
    const old = this.state; this.state = s; const cardTime = snap ? 0 : .3;
    if (!old || old.hand !== s.hand) { this.peeking = false; gsap.killTweensOf(this.hidePeek); [...this.holes.flat(), ...this.board].forEach(c => { gsap.killTweensOf([c.position, c.rotation]); c.dispose(); }); this.holes = SEATS.map(() => []); this.board = []; }
    const dead = s.rules.find(r => r.active && r.effect === 'DEAD_SUIT')?.suit;
    s.seats.forEach((x, i) => {
      const peek = i === PLAYER && this.peeking && !x.folded && x.cards.every(c => !c), cards = peek ? s.mine : x.cards;
      this.fan(this.holes[i], cards, k => { const n = cards.length; return new THREE.Vector3(HOLES[i][0] + (k - (n - 1) / 2) * (n > 2 ? .72 : .92) * (i === PLAYER ? 1.3 : 1), (peek ? .9 : .1) + k * .03, HOLES[i][1]); }, i === PLAYER ? 1.1 : .84, cardTime, dead, peek ? .5 : 0);
      this.holes[i].forEach(c => { c.visible = !x.folded; });
      this.pile(this.stacks[i], x.stack, CHIPS[i][0], CHIPS[i][1]);
    });
    this.fan(this.board, s.board, k => new THREE.Vector3((k - 2) * 1.16, .08, .42), 1.06, cardTime, dead);
    this.pile(this.pot, s.pot, 1.9, -2.2); this.faces();
    const d = s.dealer, f: Face = d.status === 'thinking' ? 'thinking' : d.status === 'timeout' || d.status === 'invalid' ? 'bars' : s.rules.at(-1)?.effect ?? 'idle' /* a regra mais recente manda no rosto */;
    this.dealer.setFace(f); if (old?.dealer !== d) this.dealer.look(d.focus == null ? 0 : Math.sign(SEATS[d.focus].x));
  }
  /** O jogador olha as próprias cartas: elas levantam, abrem e voltam viradas para a mesa em 3 s, ou num segundo clique. */
  peek(on = !this.peeking) {
    gsap.killTweensOf(this.hidePeek); this.peeking = on && !!this.state?.mine.length; if (this.state) this.sync(this.state);
    if (this.peeking) gsap.delayedCall(3, this.hidePeek);
  }
  private hidePeek = () => this.peek(false);
  private fan(cards: Card[], want: (string | null)[], at: (k: number) => THREE.Vector3, scale: number, time: number, dead?: string, tilt = 0) {
    while (cards.length > want.length) cards.pop()!.dispose();
    want.forEach((v, k) => {
      let c = cards[k]; const to = at(k), fresh = !c, delay = fresh ? (k % 3) * .12 : 0;
      if (!c) { c = cards[k] = new Card(); c.scale.setScalar(scale); c.position.copy(DECK); this.scene.add(c); }
      if (time) gsap.to(c.position, { x: to.x, z: to.z, duration: time, delay, ease: 'power1.out' }); else c.position.copy(to);
      if (v && c.value !== v) c.setValue(v);
      if (!!v !== c.open) { // carta vira, para cima ou para baixo: 300 ms, power2.inOut
        c.open = !!v; const side = v ? 0 : Math.PI, wait = delay + (fresh ? time : 0);
        if (time) { gsap.to(c.rotation, { z: side, x: tilt, duration: .3, delay: wait, ease: 'power2.inOut' }); gsap.timeline({ delay: fresh ? delay : 0 }).to(c.position, { y: to.y, duration: fresh ? time : 0 }).to(c.position, { y: to.y + .6, duration: .15 }).to(c.position, { y: to.y, duration: .15 }); } else c.rotation.set(tilt, 0, side);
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
    s.seats.forEach((_, i) => {
      const hit = this.focus ? this.focus.includes(i) : isHit(s, i);
      this.tvs[i]?.set(lookOf(s, i, hit), hit, lit(i) ? 1 : this.dim.v);
    });
    for (const { l, full } of this.lights) l.intensity = full * this.dim.v;
  }
  /** Destaca os alvos e escurece o resto; a câmera só anda quando o alvo é um jogador. */
  spotlight(target: number | null) {
    this.scene.background = this.plain; // os painéis somem, o cenário também
    this.focus = target == null ? SEATS.map((_, i) => i) : [target]; gsap.to(this.dim, { v: .3, duration: .3, onUpdate: () => this.faces() });
    if (target == null) return; const p = SEATS[target], to = p.clone().add(new THREE.Vector3(3, -.2, 0)), eye = to.clone().add(HOME.clone().sub(LOOK).multiplyScalar(.6));
    this.move(eye, to, .6);
  }
  release(time = .6) { this.focus = this.focus && []; gsap.to(this.dim, { v: 1, duration: .3, onUpdate: () => this.faces(), onComplete: () => { this.focus = null; this.scene.background = this.set; this.faces(); } }); this.move(HOME, LOOK, time); }
  private move(eye: THREE.Vector3, to: THREE.Vector3, duration: number) { const o = { duration, ease: 'power2.inOut', overwrite: true }; gsap.to(this.camera.position, { x: eye.x, y: eye.y, z: eye.z, ...o }); gsap.to(this.aim, { x: to.x, y: to.y, z: to.z, ...o }); }
  holdChaos(on: boolean) { this.dealer.holdChaos(on); }
  slam(delay: number) { this.dealer.slam(delay); gsap.fromTo(this.shake, { x: 12 }, { x: 0, duration: .2, delay, ease: 'power1.out', immediateRender: false }); }
  noSignal(on: boolean) { if (on) this.dealer.setFace('no_signal'); else if (this.state) this.sync(this.state, true); }
  /** Volta tudo ao começo, sem animação pendente. */
  reset() { gsap.killTweensOf([this.dim, this.camera.position, this.aim, this.shake]); this.focus = null; this.scene.background = this.set; this.dim.v = 1; this.shake.x = 0; this.camera.position.copy(HOME); this.aim.copy(LOOK); this.state = null;
    for (const m of [...this.stacks, this.pot]) m.count = 0;
    for (const tv of this.tvs) tv?.set('out', false, 1);
  }

  /** Onde fica, em px do quadro 1920×1080, o texto de um assento (ou do pote). */
  project(what: number | 'pot' | 'hand' | 'chips', seat = 0) {
    // Nina tem o texto à esquerda da TV; Otto e Iris abaixo; o jogador embaixo das cartas
    const p = what === 'chips' ? new THREE.Vector3(CHIPS[seat][0] + .4, 0, CHIPS[seat][1] + .5) : what === 'hand' ? new THREE.Vector3(HOLES[PLAYER][0], .1, HOLES[PLAYER][1]) : what === 'pot' ? new THREE.Vector3(0, 0, -.42) : SEATS[what].clone().add(what === PLAYER ? new THREE.Vector3(0, -1.02, 0) : what === 2 ? new THREE.Vector3(-1.6, .6, 0) : new THREE.Vector3(Math.sign(SEATS[what].x) * .5, -1.35, .75));
    p.project(this.camera); return { x: (p.x + 1) * 960, y: (1 - p.y) * 540 };
  }
  /** Onde o Dealer se apoia e o tamanho dele: 1 com a câmera parada, maior quando ela se aproxima. */
  head() {
    const at = (x: number) => { const p = HEAD.clone().setX(x).project(this.camera); return { x: (p.x + 1) * 960, y: (1 - p.y) * 540 }; }, c = at(0);
    return { ...c, k: (at(1).x - c.x) / 66 };
  }
  /** Posiciona a câmera do quadro. Roda antes dos textos, que usam project(). */
  update(ms: number) {
    this.camera.lookAt(this.aim); this.camera.updateMatrixWorld(); this.dealer.tick(ms);
    const k = Math.sin(ms * .09) * this.shake.x; this.camera.setViewOffset(VIEW.w, VIEW.h, -VIEW.x - k, -VIEW.y - DROP, 1920, 1080);
  }
  render(dt: number) { this.vhs.render(dt); }
}
