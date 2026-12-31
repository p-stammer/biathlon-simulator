import * as THREE from '../../vendor/three.module.min.js';

export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const tube = (top, bottom, h, n = 8) => new THREE.CylinderGeometry(top, bottom, h, n);
export const cone = (r, h, n = 7) => new THREE.ConeGeometry(r, h, n);
export const ball = (r, detail = 1) => new THREE.IcosahedronGeometry(r, detail);
export const lathe = (profile, n = 12) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), n);
export const part = (geo, color, at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) => ({ geo, color, at, rot, scale });

/** Viele Einzelteile zu einer Geometrie mit Eckenfarben. color darf eine Funktion (x, y, z) der Dreiecksmitte sein. */
export function merge(parts) {
  const pos = [], nor = [], col = [];
  const c = new THREE.Color(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (const p of parts) {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo;
    const local = typeof p.color === 'function' ? Float32Array.from(g.attributes.position.array) : null;
    m.compose(new THREE.Vector3(...p.at), q.setFromEuler(e.set(...p.rot)), new THREE.Vector3(...p.scale));
    g.applyMatrix4(m);
    for (const v of g.attributes.position.array) pos.push(v);
    for (const v of g.attributes.normal.array) nor.push(v);
    if (g.attributes.color) {
      for (const v of g.attributes.color.array) col.push(v);
      continue;
    }
    const n = g.attributes.position.count, span = p.geo.type === 'LatheGeometry' ? 6 : 3; // gedrehte Körper vierecksweise färben, sonst zackt die Kante
    if (!local) c.set(p.color);
    for (let i = 0; i < n; i++) {
      if (local && i % span === 0) {
        const mid = (k) => { let v = 0; for (let q = 0; q < span; q++) v += local[(i + q) * 3 + k]; return v / span; };
        c.set(p.color(mid(0), mid(1), mid(2)));
      }
      col.push(c.r, c.g, c.b);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}

export const paint = (options = {}) => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, ...options });
export const rnd = (n) => { const x = Math.sin(n * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };
