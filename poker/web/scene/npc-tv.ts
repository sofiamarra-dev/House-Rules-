import * as THREE from 'three';
import type { TableState } from '../replay/table-state.ts';
import { npcUrl, type Look } from '../ui/npc-art.ts';

export const isHit = (s: TableState, i: number) => s.rules.some(r => r.active && r.target_seat === i);
/** O rosto de um assento, igual na mesa e no painel. */
export const lookOf = (s: TableState, i: number, hit = isHit(s, i)): Look => { const x = s.seats[i]; return x.result ?? (x.folded || (x.stack === 0 && !x.cards.length) ? 'out' : hit ? 'hit' : 'normal'); };

const loader = new THREE.TextureLoader(), cache = new Map<string, THREE.Texture>();
function texture(name: string, l: Look, target: boolean) {
  const key = `${name}-${l}-${target}`; let t = cache.get(key);
  if (!t) { t = loader.load(npcUrl(name, l, target)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; cache.set(key, t); }
  return t;
}
const geo = new THREE.PlaneGeometry(2.88, 2.4);

/** Cada NPC é um recorte ilustrado, de pé na mesa e inclinado para a câmera. */
export class NpcTv extends THREE.Group {
  private screen = new THREE.MeshBasicMaterial({ alphaTest: .4, alphaToCoverage: true }); private npc: string;
  private shadow = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: .4, side: THREE.DoubleSide }); // sombra com o contorno do desenho
  constructor(name: string) {
    super(); this.npc = name; for (const l of ['normal', 'hit', 'win', 'lose', 'out'] as Look[]) for (const t of [false, true]) texture(name, l, t);
    const m = new THREE.Mesh(geo, this.screen); m.castShadow = true; m.customDepthMaterial = this.shadow; this.add(m); this.set('normal', false, 1);
  }
  set(l: Look, target: boolean, light: number) { this.screen.map = texture(this.npc, l, target); this.shadow.map = texture(this.npc, l, false); this.screen.color.setScalar(light); }
}
