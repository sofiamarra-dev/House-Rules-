import gsap from 'gsap';
import { BlendFunction, ChromaticAberrationEffect, Effect, EffectComposer, EffectPass, NoiseEffect, RenderPass, ScanlineEffect, VignetteEffect } from 'postprocessing';
import * as THREE from 'three';

// falha de tracking (faixa que atravessa a tela) e curvatura do nível 3
const shader = /* glsl */`
uniform float amount; uniform float at; uniform float curve;
float rnd(float y) { return fract(sin(floor(y) * 91.7 + floor(at * 60.0)) * 43758.5); }
void mainUv(inout vec2 uv) {
  vec2 c = uv - 0.5; uv += c * dot(c, c) * curve;
  float band = smoothstep(0.16, 0.0, abs(uv.y - at));
  uv.x += amount * (band * 0.09 * (rnd(uv.y * 90.0) - 0.3) + 0.004 * (rnd(uv.y * 240.0) - 0.5));
}
void mainImage(const in vec4 color, const in vec2 uv, out vec4 result) {
  float band = smoothstep(0.05, 0.0, abs(uv.y - at)) * amount;
  float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
  result = vec4((color.rgb + band * 0.35 * rnd(uv.y * 300.0)) * inside, color.a);
}`;
class Tracking extends Effect {
  constructor() { super('Tracking', shader, { blendFunction: BlendFunction.NORMAL, uniforms: new Map([['amount', new THREE.Uniform(0)], ['at', new THREE.Uniform(1.2)], ['curve', new THREE.Uniform(0)]]) }); }
  u(n: string) { return this.uniforms.get(n)!; }
}
//                varredura ruído separação(px) curva
const DEFAULT = 2, KEY = 'house-rules:vhs';
/** O nível guardado no navegador, ou o padrão se não houver um válido. */
const saved = () => { try { const v = localStorage.getItem(KEY); return v && /^[0-3]$/.test(v) ? Number(v) : DEFAULT; } catch { return DEFAULT; } };
const LEVELS = [[0, 0, 0, 0], [.10, .03, 1, 0], [.18, .06, 2, 0], [.22, .08, 2.8, .08]];

/** Só recebe a cena 3D. Os textos são HTML por cima e nunca passam por aqui. */
export class Vhs {
  level = DEFAULT; private width = 1920;
  private composer: EffectComposer; private tracking = new Tracking();
  private scan = new ScanlineEffect({ blendFunction: BlendFunction.MULTIPLY, density: 1.1 });
  private noise = new NoiseEffect({ blendFunction: BlendFunction.SCREEN, premultiply: true }) /* só sobre o que tem luz: o fundo continua --ink */;
  private split = new ChromaticAberrationEffect({ offset: new THREE.Vector2(), radialModulation: false, modulationOffset: 0 });
  private edge = new VignetteEffect({ offset: .3, darkness: .55 });
  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    this.composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: 4 });
    this.composer.addPass(new RenderPass(scene, camera));
    this.composer.addPass(new EffectPass(camera, this.tracking));
    this.composer.addPass(new EffectPass(camera, this.split));
    this.composer.addPass(new EffectPass(camera, this.scan, this.noise, this.edge));
    this.setLevel(saved());
  }
  setSize(w: number, h: number) { this.width = w; this.composer.setSize(w, h, false); this.setLevel(this.level); }
  /** Tecla V: passa para o próximo nível e o guarda para a próxima vez que a página abrir. */
  next() { this.setLevel((this.level + 1) % LEVELS.length); try { localStorage.setItem(KEY, String(this.level)); } catch { /* sem armazenamento, vale só até recarregar */ } }
  private setLevel(n: number) {
    this.level = n; const [scan, noise, px, curve] = LEVELS[n];
    this.scan.blendMode.opacity.value = scan; this.noise.blendMode.opacity.value = noise;
    this.split.offset.set(px / this.width, 0); this.edge.blendMode.opacity.value = n >= 2 ? 1 : 0; this.tracking.u('curve').value = curve;
  }
  /** Uma falha: a faixa desce a tela. Funciona também no nível 0, porque é evento e não filtro. */
  glitch(seconds = .25, sweeps = 1) {
    const at = this.tracking.u('at'), amount = this.tracking.u('amount'); gsap.killTweensOf(at); amount.value = 1;
    gsap.fromTo(at, { value: 1.1 }, { value: -.1, duration: seconds / sweeps, repeat: sweeps - 1, ease: 'none', onComplete: () => { amount.value = 0; } });
  }
  render(dt: number) { this.composer.render(dt); }
}
