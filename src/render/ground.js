import * as THREE from '../../vendor/three.module.min.js';
import { rnd } from './geo.js';

const CELL = 3, MARGIN = 95;
const smooth = THREE.MathUtils.smoothstep;

/** Mittellinie in Weltkoordinaten: Start im Ursprung, vorne ist -z. Im Stadion gilt x = seitlich, z = -Meter. */
export class Path {
  constructor(track) { this.track = track; }
  at(s, d = 0, out = {}) {
    const p = this.track.pos(s, d);
    out.x = p.x; out.y = p.y; out.z = -p.z; out.h = p.h;
    return out;
  }
}

/** Band entlang von Punkten {x, y, z, h}: Bahn mit Textur und abfallenden Kanten. */
export function ribbon(rows, half, lift, repeat) {
  const pos = [], uv = [], index = [];
  let run = 0;
  rows.forEach((p, i) => {
    if (i) run += Math.hypot(p.x - rows[i - 1].x, p.z - rows[i - 1].z);
    const c = Math.cos(p.h), s = Math.sin(p.h);
    for (const [d, y, u] of [[-half - 0.7, -0.35, 0.03], [-half, lift, 0], [half, lift, 1], [half + 0.7, -0.35, 0.97]]) { pos.push(p.x + c * d, p.y + y, p.z + s * d); uv.push(u, run / repeat); }
    if (i) for (let k = 0; k < 3; k++) { const a = (i - 1) * 4 + k, b = i * 4 + k; index.push(a, a + 1, b, b, a + 1, b + 1); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index); g.computeVertexNormals();
  return g;
}

/** Höhenfeld rund um die geschlossene Runde. Nah an der Bahn folgt es genau deren Höhe, im Stadion ist es eben. */
export class Ground {
  constructor(track, stand, theme, noise) {
    this.stand = stand; this.hw = track.halfWidth;
    const n = track.n, X = [], Y = [], Z = [];
    for (let j = 0; j < n; j++) { X.push(track.x[j]); Y.push(track.y[j]); Z.push(-track.z[j]); }
    const x0 = Math.min(...X, stand.targets - 10) - MARGIN * 0.75, z0 = Math.min(...Z) - MARGIN, x1 = Math.max(...X) + MARGIN, z1 = Math.max(...Z) + MARGIN;
    this.box = [x0, z0, x1, z1]; this.cx = (x0 + x1) / 2; this.cz = (z0 + z1) / 2; this.low = Math.min(...Y);
    const w = this.w = Math.ceil((x1 - x0) / CELL) + 1, h = this.h = Math.ceil((z1 - z0) / CELL) + 1;
    this.y = new Float32Array(w * h); this.away = new Float32Array(w * h); this.shade = new Float32Array(w * h);
    for (let k = 0; k < h; k++) for (let i = 0; i < w; i++) {
      const x = x0 + i * CELL, z = z0 + k * CELL;
      let best = 1e9, at = 0, sum = 0, weight = 0;
      for (let j = 0; j < n; j++) {
        const q = (X[j] - x) ** 2 + (Z[j] - z) ** 2;
        if (q < best) { best = q; at = j; }
        if (j % 2 === 0) { const f = 1 / (q + 4) ** 1.6; sum += Y[j] * f; weight += f; }
      }
      // Auf die Strecke projizieren, damit die Höhe am Rand genau passt
      let near = Y[at], dist = Math.sqrt(best);
      for (const o of [(at + 1) % n, (at - 1 + n) % n]) {
        const ax = X[o] - X[at], az = Z[o] - Z[at], t = Math.max(0, Math.min(1, ((x - X[at]) * ax + (z - Z[at]) * az) / (ax * ax + az * az)));
        const q = Math.hypot(x - X[at] - ax * t, z - Z[at] - az * t);
        if (q < dist) { dist = q; near = Y[at] + (Y[o] - Y[at]) * t; }
      }
      const out = dist - this.hw, arena = this.arena(x, z);
      const roll = (noise(x / 26, z / 26) - 0.42) * 5.5 + (noise(x / 9 + 50, z / 9) - 0.5) * 1.1;
      let y = sum / weight + (roll * smooth(out, 2, 22) + Math.max(0, out - 26) * 0.15) * (0.45 + 0.55 * theme.hills);
      y = near + (y - near) * smooth(out, 1.5, 12) + smooth(out, 0.8, 4) * 0.25;
      y += (0 - y) * arena;
      if (x < stand.targets - 2) y += Math.min(5, (stand.targets - 2 - x) * 0.42) * arena; // Kugelfang
      if (out < 1.6) y = Math.min(y, near - 0.16);
      const m = k * w + i;
      this.y[m] = y; this.away[m] = dist; this.shade[m] = noise(x / 13, z / 13 + 70);
    }
  }

  /** 1 im Stadion, außerhalb weich auf 0. */
  arena(x, z) {
    const s = this.stand, e = 13;
    const f = (v, lo, hi) => smooth(v, lo - e, lo) * (1 - smooth(v, hi, hi + e));
    return f(x, s.targets - 9, 19) * f(-z, -s.back + 4, Math.max(s.loop.s + s.loop.straight + s.loop.r + 3, s.exit));
  }

  #read(a, x, z) {
    const u = Math.max(0, Math.min(this.w - 1.001, (x - this.box[0]) / CELL)), v = Math.max(0, Math.min(this.h - 1.001, (z - this.box[1]) / CELL));
    const i = u | 0, k = v | 0, p = u - i, q = v - k, m = k * this.w + i;
    return (a[m] * (1 - p) + a[m + 1] * p) * (1 - q) + (a[m + this.w] * (1 - p) + a[m + this.w + 1] * p) * q;
  }
  height(x, z) { return this.#read(this.y, x, z); }
  dist(x, z) { return this.#read(this.away, x, z); }

  geometry(T) {
    const { w, h, box: [x0, z0] } = this, pos = new Float32Array(w * h * 3), uv = new Float32Array(w * h * 2), col = new Float32Array(w * h * 3), index = [];
    const c = new THREE.Color(), snow = new THREE.Color(T.snow), blue = new THREE.Color('#bcd0f0').multiply(snow);
    for (let k = 0; k < h; k++) for (let i = 0; i < w; i++) {
      const m = k * w + i, x = x0 + i * CELL, z = z0 + k * CELL;
      pos.set([x, this.y[m], z], m * 3); uv.set([x / 9, z / 9], m * 2);
      c.copy(snow).lerp(blue, this.shade[m] * 0.55 + rnd(m) * 0.05).toArray(col, m * 3);
      if (i < w - 1 && k < h - 1) index.push(m, m + w, m + 1, m + 1, m + w, m + w + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(index); g.computeVertexNormals();
    return g;
  }
}
