import * as THREE from 'three';
import { mix } from '../ui/npc-art.ts';
import { token } from '../ui/tokens.ts';

export type Pt = [number, number];
/** Fatias de um sólido, da frente para trás: [z, tamanho do contorno]. */
export type Slices = Pt[];

/** Sólido facetado que liga o mesmo contorno em vários tamanhos. `y` do desenho cresce para baixo. */
export function loft(edge: Pt[], slices: Slices) {
  const v: number[] = [], at = ([x, y]: Pt, [z, k]: Pt) => [x * k, -y * k, z], tri = (...p: number[][]) => { for (const q of p) v.push(...q); };
  const n = edge.length, first = slices[0], last = slices[slices.length - 1];
  for (let i = 0; i < n; i++) {
    const a = edge[i], b = edge[(i + 1) % n];
    for (let s = 0; s + 1 < slices.length; s++) { const f = slices[s], k = slices[s + 1]; tri(at(a, f), at(b, f), at(b, k)); tri(at(a, f), at(b, k), at(a, k)); }
    tri(at(b, first), at(a, first), [0, 0, first[0]]); tri(at(a, last), at(b, last), [0, 0, last[0]]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g;
}
/** Haste entre dois pontos. */
export function rod(a: THREE.Vector3, b: THREE.Vector3, r: number) {
  const g = new THREE.CylinderGeometry(r, r, a.distanceTo(b), 8); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())); const m = a.clone().add(b).multiplyScalar(.5); return g.translate(m.x, m.y, m.z);
}

/** Peças dos personagens: cor chapada, um tom por face, e contorno de tinta. `line` é a espessura do contorno. */
export class Toon {
  private paints: THREE.MeshBasicMaterial[] = []; private line: number;
  constructor(line: number) { this.line = line; }
  /** Escurece ou acende tudo de uma vez. */
  light(v: number) { for (const m of this.paints) m.color.setScalar(v); }
  solid(to: THREE.Object3D, geo: THREE.BufferGeometry, color: string, outline = true) {
    const g = geo.index ? geo.toNonIndexed() : geo; g.computeVertexNormals();
    const n = g.attributes.normal, ink = token('void'), tones = [mix(color, token('paper'), .22), color, mix(color, ink, .36), mix(color, ink, .62)].map(c => new THREE.Color(c)), rgb: number[] = [];
    for (let i = 0; i < n.count; i++) { const y = n.getY(i), t = tones[y > .6 ? 0 : n.getZ(i) > .7 ? 1 : y > -.5 ? 2 : 3]; rgb.push(t.r, t.g, t.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
    const m = new THREE.MeshBasicMaterial({ vertexColors: true }), mesh = new THREE.Mesh(g, m); mesh.castShadow = true; this.paints.push(m); to.add(mesh);
    if (outline) {
      g.computeBoundingBox(); const size = g.boundingBox!.getSize(new THREE.Vector3()), mid = g.boundingBox!.getCenter(new THREE.Vector3()), hull = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: ink, side: THREE.BackSide })), w = this.line * 2;
      hull.scale.set(1 + w / size.x, 1 + w / size.y, 1 + w / size.z); hull.position.copy(mid).multiply(new THREE.Vector3(1, 1, 1).sub(hull.scale)); to.add(hull);
    }
    return mesh;
  }
  /** Desenho colado na frente de um sólido, em z. `box` é a área do desenho: esquerda, alto, largura, altura, com y para baixo. */
  plate(to: THREE.Object3D, edge: Pt[], map: THREE.Texture, box: [number, number, number, number], z: number) {
    const g = new THREE.ShapeGeometry(new THREE.Shape(edge.map(([x, y]) => new THREE.Vector2(x, -y)))), q = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < q.count; i++) uv.setXY(i, (q.getX(i) - box[0]) / box[2], 1 - (-q.getY(i) - box[1]) / box[3]);
    const m = new THREE.MeshBasicMaterial({ map }), mesh = new THREE.Mesh(g, m); mesh.position.z = z; this.paints.push(m); to.add(mesh); return m;
  }
}
