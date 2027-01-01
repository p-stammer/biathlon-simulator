import * as THREE from '../../vendor/three.module.min.js';

// Fester Ringpuffer für alle Läufer im Vordergrund. Pro Abdruck ein dunkler
// Schnitt und eine helle Schneekante, gemeinsam in einem Zeichenaufruf.
export class SkiTrails {
  constructor(root) {
    this.capacity = 720;
    this.next = 0;
    this.last = new WeakMap();
    const geometry = new THREE.BufferGeometry();
    this.vertices = new THREE.BufferAttribute(new Float32Array(this.capacity * 18), 3).setUsage(THREE.DynamicDrawUsage);
    const colors = [], indices = [];
    for (let i = 0; i < this.capacity; i++) {
      const o = 6 * i;
      for (let j = 0; j < 2; j++) colors.push(0.23, 0.38, 0.58, 0.42, 0.62, 0.8, 1, 1, 1);
      indices.push(o, o+1, o+3, o+3, o+1, o+4, o+1, o+2, o+4, o+4, o+2, o+5);
    }
    geometry.setAttribute('position', this.vertices);
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, opacity: 0.47, side: THREE.DoubleSide,
    }));
    mesh.frustumCulled = false;
    root.add(mesh);
  }

  trace(model, skier, path, time) {
    for (const { ski } of model.sides) {
      const foot = ski.position, scale = model.pivot.scale.y;
      if (foot.y > 0.025 || Math.abs(skier.d) > skier.track.halfWidth) { this.last.delete(ski); continue; }
      const s = skier.dist - foot.z * scale, d = skier.d + foot.x * scale;
      const prev = this.last.get(ski);
      const joined = prev?.skier === skier && time - prev.time < 0.22 && s >= prev.s && s - prev.s < 1.8;
      if (joined && s - prev.s < 0.15) continue;
      const p = path.at(s, d);
      if (joined) {
        const offset = this.next * 6;
        this.next = (this.next + 1) % this.capacity;
        this.#edge(offset, prev.p);
        this.#edge(offset + 3, p);
        this.vertices.needsUpdate = true;
      }
      this.last.set(ski, { skier, p, s, time });
    }
  }

  #edge(index, p) {
    const x = 0.048 * Math.cos(p.h), z = 0.048 * Math.sin(p.h);
    this.vertices.setXYZ(index, p.x - x, p.y + 0.044, p.z - z);
    this.vertices.setXYZ(index + 1, p.x, p.y + 0.044, p.z);
    this.vertices.setXYZ(index + 2, p.x + x, p.y + 0.044, p.z + z);
  }
}
