import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { NPCS, token } from '../ui/tokens.ts';

// rostos em pixel art do protótipo: normal, hit, win, lose, out
const files = import.meta.glob<string>('../assets/npc/*.png', { query: '?url', import: 'default', eager: true });
export type Look = 'normal' | 'hit' | 'win' | 'lose' | 'out';
const loader = new THREE.TextureLoader(), cache = new Map<string, THREE.Texture>();
function look(name: string, l: Look) {
  const url = files[`../assets/npc/${name}-${l}.png`]; let t = cache.get(url);
  if (!t) { t = loader.load(url); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.repeat.set(.9, .86); t.offset.set(.05, .07); cache.set(url, t); }
  return t;
}
const shellGeo = new RoundedBoxGeometry(2.1, 1.5, 1.1, 4, .14), frameGeo = new RoundedBoxGeometry(1.94, 1.36, .12, 3, .06);

/** Cada NPC é uma caixa com tela. A moldura tem a cor do NPC e fica magenta quando a regra o atinge. */
export class NpcTv extends THREE.Group {
  private screen = new THREE.MeshBasicMaterial();
  private frame: THREE.MeshLambertMaterial;
  private base: THREE.Color; private name3: string;
  constructor(seat: number) {
    super(); this.name3 = NPCS[seat]; this.base = new THREE.Color(token(`npc-${this.name3}`));
    for (const l of ['normal', 'hit', 'win', 'lose', 'out'] as Look[]) look(this.name3, l);
    this.frame = new THREE.MeshLambertMaterial({ color: this.base, emissive: this.base, emissiveIntensity: .25 });
    const shell = new THREE.Mesh(shellGeo, new THREE.MeshLambertMaterial({ color: token('metal') })); shell.castShadow = true;
    const frame = new THREE.Mesh(frameGeo, this.frame); frame.position.z = .53;
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 1.14), this.screen); glass.position.z = .6;
    this.add(shell, frame, glass); this.set('normal', false, 1);
  }
  set(l: Look, target: boolean, light: number) {
    this.screen.map = look(this.name3, l); this.screen.color.setScalar(light); this.screen.needsUpdate = true;
    const c = target ? new THREE.Color(token('magenta')) : this.base;
    this.frame.color.copy(c).multiplyScalar(light); this.frame.emissive.copy(c); this.frame.emissiveIntensity = target ? .9 : .25 * light;
  }
}
