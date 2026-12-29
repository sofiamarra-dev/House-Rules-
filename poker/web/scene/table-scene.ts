import gsap from 'gsap';
import * as THREE from 'three';
import { Vhs } from '../fx/vhs.ts';
import { PLAYER, toAct, type TableState } from '../replay/table-state.ts';
import type { Effect } from '../replay/events.ts';
import type { Face } from '../ui/dealer-art.ts';
import { SEAT_NAMES, token } from '../ui/tokens.ts';
import { backdrop } from './backdrop.ts';
import { Card } from './cards.ts';
import { Chips, type Amounts } from './chips.ts';
import { Dealer, RELEASE } from './dealer.ts';
import { BRAKE, Wheel } from './wheel.ts';
import { isHit, lookOf, NpcTv } from './npc-tv.ts';

// sentido horário a partir do jogador, que fica embaixo e não tem TV: YOU, Otto, Nina, Iris. O Dealer fica na cabeceira
const SEATS_AT = [[0, 3.3], [-7.6, -.1], [-4.6, -3.3], [7.6, -.1]];
const HOLES_AT = [[0, 2.35], [-4, .1], [-4.5, -1.55], [4, .1]];
const CHIPS_AT = [[1.9, 2.3], [-6.1, .1], [-3.35, -2.2], [6.1, .1]];
const HEAD = new THREE.Vector3(0, .2, -3.7); // borda da mesa na frente do Dealer, onde fica a frase
const HOME = new THREE.Vector3(0, 8.6, 11.6), LOOK = new THREE.Vector3(0, 0, .15);
const DEAL_STEP = .34; // s entre um lançamento do Dealer e o próximo
/** Janela da mesa no quadro de 1080 de altura: o miolo do painel central (style.css, .frame). A largura acompanha a tela. */
const VIEW = { x: 18, y: 146, w: 1884, h: 876 }, DROP = 71; // DROP desce a mesa para o Dealer caber na cabeceira
const lambert = (name: string) => new THREE.MeshLambertMaterial({ color: token(name) });

/** Painel de ajuda: até onde ele vai, em px, e a altura do quadro que não sai do lugar quando a mesa encolhe. */
const ASIDE = { panel: 488, y: 620 };
/** Quanto a mesa se alarga além da forma base, em 16:9. Em telas mais largas, cresce na mesma proporção. */
const SPREAD = 1.12;

export class TableScene {
  /** Largura do quadro em px; a altura é sempre 1080. */
  width = 0;
  private spread = SPREAD; private seats: THREE.Vector3[] = []; private holesAt = HOLES_AT; private chipsAt = CHIPS_AT; private table = new THREE.Group(); private sun: THREE.DirectionalLight; private dealAt = 0;
  readonly vhs: Vhs;
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(39.6, VIEW.w / VIEW.h, .1, 80); private aim = LOOK.clone(); private shake = { x: 0 };
  private sets: THREE.Texture[] = []; private plain = new THREE.Color(token('ink'));
  private tvs = SEAT_NAMES.map((n, i) => i === PLAYER ? null : new NpcTv(n)); readonly dealer = new Dealer(); private wheel = new Wheel(HOME, LOOK); peeking = false;
  private holes: Card[][] = SEATS_AT.map(() => []); private board: Card[] = []; private chips = new Chips(SEAT_NAMES.map(n => `npc-${n}`)); private chipsOf: Amounts | null = null;
  private masks: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[] = []; private side = { v: 0 }; // 0 = mesa inteira; 1 = mesa encolhida, com o painel de ajuda à esquerda
  private lights: { l: THREE.Light; full: number }[] = []; private dim = { v: 1 }; private focus: number[] | null = null; private state: TableState | null = null;

  constructor(canvas: HTMLCanvasElement, width: number) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1); this.renderer.shadowMap.enabled = true;
    // a luz principal vem de trás e do alto: as sombras dos personagens caem no tampo, na direção da câmera
    const sky = new THREE.HemisphereLight(0xffffff, token('felt-in'), 1.2), sun = new THREE.DirectionalLight(0xffffff, 2.6), fill = new THREE.DirectionalLight(0xffffff, 1.3);
    sun.position.set(-3, 11, -6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); this.sun = sun; sun.shadow.radius = 1; sun.shadow.normalBias = .03;
    fill.position.set(2, 5, 10);
    this.lights = [{ l: sky, full: 1.2 }, { l: sun, full: 2.6 }, { l: fill, full: 1.3 }]; this.scene.add(sky, sun, fill);
    this.scene.add(this.table);
    for (const tv of this.tvs) if (tv) this.scene.add(tv);
    this.scene.add(this.chips.group, this.dealer, this.wheel);
    // duas faixas na cor do fundo, atrás de tudo: recortam o cassino quando ele desliza
    const g = new THREE.PlaneGeometry(1, 1).translate(.5, 0, 0); this.masks = [0, 1].map(() => {
      const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { from: { value: 0 }, to: { value: 0 }, color: { value: this.plain } }, depthTest: false, depthWrite: false,
        vertexShader: 'uniform float from,to;void main(){gl_Position=vec4(mix(from,to,position.x)*2.-1.,position.y*2.,0.,1.);}', fragmentShader: 'uniform vec3 color;void main(){gl_FragColor=vec4(color,1.);\n#include <colorspace_fragment>\n}' }));
      o.renderOrder = -1; o.frustumCulled = false; o.visible = false; this.scene.add(o); return o;
    });
    this.vhs = new Vhs(this.renderer, this.scene, this.camera);
    this.resize(width);
  }
  /** Ajusta a mesa à largura do quadro. Cartas, TVs e fichas não mudam de tamanho: só se afastam. */
  resize(width: number) {
    if (width === this.width) return; this.width = width; VIEW.w = width - 2 * VIEW.x;
    const k = this.spread = SPREAD * (VIEW.w - 64) / 1820, apart = (at: number[][]) => at.map(([x, z], i) => [i === PLAYER ? x : x * k, z]);
    const rim = [3.52 * 2.05 * k + .46, 3.98];
    this.seats = apart(SEATS_AT).map(([x, z], i) => { const tv = this.tvs[i]; if (!tv) return new THREE.Vector3(x, 1.12, z); tv.sit(x, z, rim[0], rim[1]); return tv.position.clone().setY(1.12); }); this.holesAt = apart(HOLES_AT); this.chipsAt = apart(CHIPS_AT); this.chips.place(this.chipsAt, [2.45, -.8]);
    this.camera.aspect = VIEW.w / VIEW.h; this.vhs.setSize(width, 1080);
    Object.assign(this.sun.shadow.camera, { left: -10 * k, right: 10 * k, top: 9, bottom: -9 }); this.sun.shadow.camera.updateProjectionMatrix();
    const plain = this.scene.background === this.plain; for (const t of this.sets) t.dispose(); this.sets = backdrop(VIEW, width); if (!plain) this.scene.background = this.sets[0];
    this.buildTable();
    if (this.state) { // termina o que estava em movimento e põe tudo no lugar novo
      for (const c of [...this.holes.flat(), ...this.board]) for (const t of gsap.getTweensOf([c.position, c.rotation, c.scale])) { t.progress(1); t.kill(); }
      this.place(this.state, 0);
    }
  }
  private buildTable() {
    for (const o of this.table.children as THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>[]) { o.geometry.dispose(); for (const m of [o.material].flat()) { (m as THREE.MeshLambertMaterial).map?.dispose(); m.dispose(); } }
    this.table.clear(); const wide = 2.05 * this.spread;
    const g = document.createElement('canvas'); g.width = g.height = 512; const c = g.getContext('2d')!, grad = c.createRadialGradient(256, 256, 20, 256, 256, 256);
    grad.addColorStop(0, token('felt-in')); grad.addColorStop(1, token('felt-out')); c.fillStyle = grad; c.fillRect(0, 0, 512, 512);
    const felt = new THREE.CanvasTexture(g); felt.colorSpace = THREE.SRGBColorSpace;
    const oval = (r: number, h: number, y: number, m: THREE.Material | THREE.Material[]) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 96), m); o.scale.set(wide, 1, 1); o.position.y = y; o.receiveShadow = true; this.table.add(o); };
    oval(3.62, .8, -.5, lambert('void')); oval(3.44, .12, -.04, [lambert('void'), new THREE.MeshLambertMaterial({ map: felt }), lambert('void')]);
    // borda acolchoada: um tubo que segue a elipse, com o friso ciano por dentro e por fora
    const ring = (grow: number, y: number, r: number, m: THREE.Material) => {
      const pts = Array.from({ length: 96 }, (_, i) => { const a = i / 96 * Math.PI * 2; return new THREE.Vector3(Math.cos(a) * (3.52 * wide + grow), y, Math.sin(a) * (3.52 + grow)); });
      const o = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 192, r, 16, true), m); o.castShadow = o.receiveShadow = true; this.table.add(o);
    };
    ring(.12, .04, .24, new THREE.MeshPhongMaterial({ color: token('felt-in'), specular: token('metal'), shininess: 10 }));
    const glow = new THREE.MeshBasicMaterial({ color: token('cyan') }); ring(-.13, .06, .045, glow); ring(.34, -.1, .06, glow);
  }

  /** Leva a cena até o estado novo; o que mudou é animado. */
  sync(s: TableState, snap = false) {
    const old = this.state; this.state = s; const cardTime = snap ? 0 : .3;
    if (!old || old.hand !== s.hand) { this.peeking = false; gsap.killTweensOf(this.hidePeek); [...this.holes.flat(), ...this.board].forEach(c => { gsap.killTweensOf([c.position, c.rotation, c.scale]); c.dispose(); }); this.holes = SEATS_AT.map(() => []); this.board = []; }
    this.place(s, cardTime); this.faces();
    const d = s.dealer, f: Face = d.status === 'thinking' ? 'thinking' : d.status === 'timeout' || d.status === 'invalid' ? 'bars' : s.rules.at(-1)?.effect ?? 'idle' /* a regra mais recente manda no rosto */;
    const rule = s.rules.at(-1); if (!snap && rule?.active && old?.hand === s.hand && s.board.length > old.board.length) this.dealer.freak(rule.effect); // lembra a regra a cada rua
    // a roleta gira enquanto a IA pensa; quem a faz parar numa regra é lock(), na apresentação
    if (d.status === 'thinking') { if (this.wheel.spin() && !snap) this.dealer.pull(); } else if (!s.notice) this.wheel.rest(); else if (d.status !== 'ok' || d.intent === 'PASS') { if (d.status !== 'idle' && old?.dealer !== d) this.wheel.off(); }
    this.dealer.setFace(f); const eye = s.notice ? d.focus : toAct(s); this.dealer.look(eye == null ? null : this.seats[eye]); // na mão, quem tem a vez; no fim dela, o jogador citado
  }
  /** Cartas e fichas nos seus lugares. */
  private place(s: TableState, cardTime: number) {
    const dead = s.rules.find(r => r.active && r.effect === 'DEAD_SUIT')?.suit;
    s.seats.forEach((x, i) => {
      const peek = i === PLAYER && this.peeking && !x.folded && x.cards.every(c => !c), cards = peek ? s.mine : x.cards;
      this.fan(this.holes[i], cards, k => { const n = cards.length; return new THREE.Vector3(this.holesAt[i][0] + (k - (n - 1) / 2) * (n > 2 ? .72 : .92) * (i === PLAYER ? 1.3 : 1), (peek ? .9 : .1) + k * .03, this.holesAt[i][1]); }, i === PLAYER ? 1.1 : .84, cardTime, dead, peek ? .5 : 0, i === PLAYER ? 0 : Math.sign(this.holesAt[i][0]));
      this.holes[i].forEach(c => { c.visible = !x.folded; });
    });
    this.fan(this.board, s.board, k => new THREE.Vector3((k - 2) * 1.16, .08, .42), 1.06, cardTime, dead);
    const now = { stacks: s.seats.map(x => x.stack), paid: s.seats.map(x => x.paid) }; this.chips.set(now, this.chipsOf, cardTime > 0); this.chipsOf = now;
  }
  /** O jogador olha as próprias cartas: elas levantam, abrem e voltam viradas para a mesa em 3 s, ou num segundo clique. */
  peek(on = !this.peeking) {
    gsap.killTweensOf(this.hidePeek); this.peeking = on && !!this.state?.mine.length; if (this.state) this.sync(this.state);
    if (this.peeking) gsap.delayedCall(3, this.hidePeek);
  }
  private hidePeek = () => this.peek(false);
  /** Pede ao Dealer um lançamento. Eles entram em fila, um por vez; devolve a espera até a carta sair e de onde ela sai. */
  private deal(side: number) {
    const now = gsap.globalTimeline.time(), start = Math.max(now, this.dealAt), from = this.dealer.release(side); this.dealAt = start + DEAL_STEP; this.dealer.deal(side, start - now);
    return { wait: start - now + RELEASE, from };
  }
  private fan(cards: Card[], want: (string | null)[], at: (k: number) => THREE.Vector3, scale: number, time: number, dead?: string, tilt = 0, side = 0) {
    while (cards.length > want.length) cards.pop()!.dispose();
    const had = cards.length, out = time && want.length > had ? this.deal(side) : null;
    want.forEach((v, k) => {
      let c = cards[k]; const to = at(k), fresh = !c, delay = fresh && out ? out.wait + (k - had) * .12 : 0, goal = `${to.x} ${to.z}`;
      if (!c) { c = cards[k] = new Card(); c.scale.setScalar(scale); this.scene.add(c);
        if (out) { // invisível até sair da mão; depois voa girando
          c.position.copy(out.from); c.scale.setScalar(.001); gsap.to(c.scale, { x: scale, y: scale, z: scale, duration: .05, delay });
          gsap.fromTo(c.rotation, { y: side ? side * -2.4 : 1.2 }, { y: 0, duration: time, delay, ease: 'power1.out' });
        }
      }
      if (!time) c.position.copy(to); else if (c.goal !== goal) gsap.to(c.position, { x: to.x, z: to.z, duration: time, delay, ease: 'power1.out' });
      c.goal = goal;
      if (v && c.value !== v) c.setValue(v);
      if (!!v !== c.open) { // carta vira, para cima ou para baixo: 300 ms, power2.inOut
        c.open = !!v; const side = v ? 0 : Math.PI, wait = delay + (fresh ? time : 0);
        if (time) { gsap.to(c.rotation, { z: side, x: tilt, duration: .3, delay: wait, ease: 'power2.inOut' }); gsap.timeline({ delay: fresh ? delay : 0 }).to(c.position, { y: to.y, duration: fresh ? time : 0 }).to(c.position, { y: to.y + .6, duration: .15 }).to(c.position, { y: to.y, duration: .15 }); } else c.rotation.set(tilt, 0, side);
      } else if (fresh && time) gsap.to(c.position, { y: to.y, duration: time, delay });
      c.setDim(!!dead && v?.[1] === dead);
    });
  }
  /** Rosto, moldura e luz de cada TV. Alvo de regra fica magenta. */
  private faces() {
    const s = this.state; if (!s) return; const lit = (i: number) => !this.focus || this.focus.includes(i);
    s.seats.forEach((_, i) => {
      const hit = this.focus ? this.focus.includes(i) : isHit(s, i);
      this.tvs[i]?.set(lookOf(s, i, hit), hit, lit(i) ? 1 : this.dim.v);
    });
    this.dealer.light(this.dim.v);
    for (const { l, full } of this.lights) l.intensity = full * this.dim.v;
  }
  /** Destaca os alvos e escurece o resto; a câmera só anda quando o alvo é um jogador. */
  spotlight(target: number | null) {
    this.scene.background = this.plain; this.wheel.visible = false; // os painéis somem, o cenário também
    this.focus = target == null ? this.seats.map((_, i) => i) : [target]; gsap.to(this.dim, { v: .3, duration: .3, onUpdate: () => this.faces() });
    if (target == null) return; const p = this.seats[target], to = p.clone().add(new THREE.Vector3(3, -.2, 0)), eye = to.clone().add(HOME.clone().sub(LOOK).multiplyScalar(.6));
    this.move(eye, to, .6);
  }
  release(time = .6) { this.focus = this.focus && []; gsap.to(this.dim, { v: 1, duration: .3, onUpdate: () => this.faces(), onComplete: () => { this.focus = null; this.scene.background = this.sets[0]; this.wheel.visible = true; this.faces(); } }); this.move(HOME, LOOK, time); }
  private move(eye: THREE.Vector3, to: THREE.Vector3, duration: number) { const o = { duration, ease: 'power2.inOut', overwrite: true }; gsap.to(this.camera.position, { x: eye.x, y: eye.y, z: eye.z, ...o }); gsap.to(this.aim, { x: to.x, y: to.y, z: to.z, ...o }); }
  /** Encolhe a mesa e a leva para a direita, para o painel de ajuda caber sem cobrir nada. */
  aside(on: boolean, snap: boolean) { gsap.killTweensOf(this.side); if (snap) this.side.v = Number(on); else gsap.to(this.side, { v: Number(on), duration: .4, ease: 'power2.inOut' }); }
  get scale() { return 1 - this.side.v * (1 - (this.width - ASIDE.panel - 42) / (this.width - 148)); }
  /** O Dealer trava a roleta na regra que a IA escolheu. Leva BRAKE segundos. */
  lock(e: Effect) { this.wheel.stop(e); this.dealer.grab(BRAKE); }
  holdChaos(on: boolean) { this.dealer.holdChaos(on); }
  slam(delay: number) { this.dealer.slam(delay); gsap.fromTo(this.shake, { x: 12 }, { x: 0, duration: .2, delay, ease: 'power1.out', immediateRender: false }); }
  noSignal(on: boolean) { if (on) this.dealer.setFace('no_signal'); else if (this.state) this.sync(this.state, true); }
  /** Volta tudo ao começo, sem animação pendente. */
  reset() { gsap.killTweensOf([this.dim, this.camera.position, this.aim, this.shake]); this.dealer.rest(); this.wheel.reset(); this.dealAt = 0; this.focus = null; this.scene.background = this.sets[0]; this.dim.v = 1; this.shake.x = 0; this.camera.position.copy(HOME); this.aim.copy(LOOK); this.state = null;
    this.chips.clear(); this.chipsOf = null;
    for (const tv of this.tvs) tv?.set('out', false, 1);
  }

  /** Onde fica, em px do quadro, o texto de um assento (ou do pote). */
  project(what: number | 'pot' | 'hand' | 'chips', seat = 0) {
    // Nina tem o texto acima da cabeça; Otto e Iris embaixo do corpo; o jogador embaixo das cartas
    const p = what === 'chips' ? new THREE.Vector3(this.chipsAt[seat][0] + (.4 + (seat === 2 ? .3 * this.side.v : 0)) * (seat === 3 ? -1 : 1), 0, this.chipsAt[seat][1] + .5) : what === 'hand' ? new THREE.Vector3(this.holesAt[PLAYER][0], .1, this.holesAt[PLAYER][1]) : what === 'pot' ? new THREE.Vector3(0, 0, -.42) : this.seats[what].clone().add(what === PLAYER ? new THREE.Vector3(0, -1.02, 0) : what === 2 ? new THREE.Vector3(0, 2.05, 0) : new THREE.Vector3(Math.sign(this.seats[what].x) * .9, -1.9, .3));
    p.project(this.camera); return { x: (p.x + 1) * this.width / 2, y: (1 - p.y) * 540 };
  }
  /** Mouse sobre a mesa, em px do quadro: mexe com a pilha de fichas embaixo dele. Diz se há uma. */
  touch(x: number, y: number, press = false) {
    let best = -1, near = 1; this.chips.centers().forEach((c, i) => { if (!c) return; const p = c.project(this.camera), d = Math.hypot(((p.x + 1) * this.width / 2 - x) / 80, ((1 - p.y) * 540 - y) / 64); if (d < near) { near = d; best = i; } });
    this.chips.hover(best); if (press && best >= 0) this.chips.toss(best); return best >= 0;
  }
  /** Onde fica a frase do Dealer e o tamanho dela: 1 com a câmera parada, maior quando ela se aproxima. */
  head() {
    const at = (x: number) => { const p = HEAD.clone().setX(x).project(this.camera); return { x: (p.x + 1) * this.width / 2, y: (1 - p.y) * 540 }; }, c = at(0);
    return { ...c, k: (at(1).x - c.x) / 66 };
  }
  /** Posiciona a câmera do quadro. Roda antes dos textos, que usam project(). */
  update(ms: number) {
    this.camera.lookAt(this.aim); this.camera.updateMatrixWorld(); this.dealer.tick(ms); if (ms) { this.wheel.tick(ms); this.chips.tick(ms); for (const tv of this.tvs) tv?.tick(ms); }
    if (this.scene.background !== this.plain) this.scene.background = this.sets[Math.floor(ms / 800) % 2]; // as luzes do cassino trocam a cada 0,8 s
    const k = Math.sin(ms * .09) * this.shake.x; const s = this.scale, move = this.side.v * (ASIDE.panel - VIEW.x) / 2;
    const x = move + this.width / 2 * (1 - s), y = ASIDE.y * (1 - s); // o quadro inteiro, encolhido em `s` e deslocado
    this.camera.setViewOffset(VIEW.w, VIEW.h, -VIEW.x - k - x / s, -VIEW.y - DROP - y / s, this.width / s, 1080 / s);
    for (const t of this.sets) t.offset.x = -move / this.width; // o cassino só desliza, sem encolher
    this.masks.forEach((o, i) => { const u = o.material.uniforms; o.visible = this.side.v > 0; u.from.value = i ? 1 - VIEW.x / this.width : 0; u.to.value = i ? 1 : (VIEW.x + this.side.v * (ASIDE.panel - 8 - VIEW.x)) / this.width; });
  }
  render(dt: number) { this.vhs.render(dt); }
}
