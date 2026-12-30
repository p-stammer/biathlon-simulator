import { lerp } from './rng.js';

const STEP = 2; // Meter zwischen zwei Stützpunkten

/**
 * Strecke aus Abschnitten [Länge m, Steigung %, Richtungsänderung in Grad (+ = rechts)].
 * Physik (Steigung, Krümmung) und Geometrie (x, y, z) liegen in gleich weit entfernten Stützpunkten.
 */
export class Track {
  constructor({ name, segments, scale = 1, halfWidth = 3.4, kind = 'main' }) {
    this.name = name;
    this.kind = kind;
    this.halfWidth = halfWidth;
    const segs = segments.map(([len, grade, turn = 0]) => ({ len: len * scale, grade: grade / 100, turn: (turn * Math.PI) / 180 }));
    this.length = segs.reduce((a, s) => a + s.len, 0);
    const n = Math.round(this.length / STEP);
    this.n = n;
    this.step = this.length / n;
    let grade = new Float32Array(n);
    let curve = new Float32Array(n);
    let i = 0, end = segs[0].len;
    for (let j = 0; j < n; j++) {
      const s = j * this.step;
      while (s >= end && i < segs.length - 1) end += segs[++i].len;
      grade[j] = segs[i].grade;
      curve[j] = segs[i].turn / segs[i].len;
    }
    grade = smooth(grade, 5);
    curve = smooth(curve, 3);
    const mean = grade.reduce((a, b) => a + b, 0) / n; // Runde muss auf gleicher Höhe enden
    for (let j = 0; j < n; j++) grade[j] -= mean;
    this.grade = grade;
    this.curve = curve;
    this.#layout();
  }

  #layout() {
    const { n, step } = this;
    const total = this.curve.reduce((a, b) => a + b, 0) * step;
    const fix = (Math.sign(total || 1) * 2 * Math.PI - total) / this.length;
    this.x = new Float32Array(n); this.y = new Float32Array(n); this.z = new Float32Array(n);
    let heading = 0, x = 0, y = 0, z = 0;
    for (let j = 0; j < n; j++) {
      this.x[j] = x; this.y[j] = y; this.z[j] = z;
      heading += (this.curve[j] + fix) * step;
      x += Math.sin(heading) * step;
      z += Math.cos(heading) * step;
      y += this.grade[j] * step;
    }
    this.heading = new Float32Array(n);
    for (let j = 0; j < n; j++) { // Restfehler gleichmäßig verteilen, damit die Runde schließt
      this.x[j] -= (x * j) / n;
      this.z[j] -= (z * j) / n;
    }
    for (let j = 0; j < n; j++) {
      const a = (j + 1) % n, b = (j - 1 + n) % n;
      this.heading[j] = Math.atan2(this.x[a] - this.x[b], this.z[a] - this.z[b]);
    }
  }

  wrap(s) { const L = this.length; return ((s % L) + L) % L; }
  #sample(arr, s) {
    const L = this.length;
    if (s < 0 || s >= L) s = this.wrap(s);
    const f = s / this.step;
    let i = f | 0;
    if (i >= this.n) i = this.n - 1;
    const a = arr[i], b = arr[i + 1 === this.n ? 0 : i + 1];
    return a + (b - a) * (f - i);
  }
  gradeAt(s) { return this.#sample(this.grade, s); }
  curveAt(s) { return this.#sample(this.curve, s); }
  heightAt(s) { return this.#sample(this.y, s); }

  /** Weltposition inkl. Querversatz d (rechts positiv). */
  pos(s, d = 0) {
    const f = this.wrap(s) / this.step;
    const i = Math.floor(f) % this.n, j = (i + 1) % this.n, t = f - Math.floor(f);
    let dh = this.heading[j] - this.heading[i];
    if (dh > Math.PI) dh -= 2 * Math.PI; else if (dh < -Math.PI) dh += 2 * Math.PI;
    const h = this.heading[i] + dh * t;
    return {
      x: lerp(this.x[i], this.x[j], t) + Math.cos(h) * d,
      y: lerp(this.y[i], this.y[j], t),
      z: lerp(this.z[i], this.z[j], t) - Math.sin(h) * d,
      h,
    };
  }
}

function smooth(arr, radius) {
  const n = arr.length, out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let k = -radius; k <= radius; k++) sum += arr[(i + k + n) % n];
    out[i] = sum / (2 * radius + 1);
  }
  return out;
}

/** Hauptstrecke eines Ortes. Am Ende liegt immer eine gerade Zielgerade ins Stadion. */
export function courseTrack(venue, scale = 1) {
  const all = [...venue.segments, [45, 0, 0]], last = all.length - 1;
  // Kurze Runden sparen an Geraden und Anstiegen, nicht an den Kurvenradien und am Stadion
  const least = (turn, i) => (scale >= 1 ? 0 : i === 0 ? 55 : i === last ? 24 : Math.abs(turn) * 0.34);
  return new Track({ name: venue.name, segments: all.map(([len, grade, turn], i) => [Math.max(len * scale, least(turn, i)), grade, turn]) });
}

/** Lage von Schießstand und Strafrunde neben der Stadiongeraden. s = Meter nach der Ziellinie, d = seitlich (links negativ). */
export function standLayout(track, penalty) {
  const straight = (dir) => { let s = 0; while (s < 200 && Math.abs(track.curveAt(dir * s)) < 1 / 260) s++; return s; };
  const ahead = Math.max(40, straight(1)), back = Math.max(20, straight(-1)), hw = track.halfWidth;
  const L = penalty.length, r = (0.3 * L) / Math.PI, gap = 1.7, first = 8;
  const lanes = Math.max(12, Math.min(26, Math.floor((ahead * 0.72 - first) / gap)));
  const mat = -(hw + 6.5), loop = { s: first + lanes * gap + r + 1, d: -(hw + 6.5 + 2 * r), straight: 0.2 * L, r };
  return { ahead, back, aisle: mat + 2.8, lastS: first + lanes * gap, lanes, gap, first, laneS: (i) => first + (i + 0.5) * gap, mat, targets: mat - 34, loop, exit: loop.s + loop.straight + r };
}

/** Weiche Fahrlinie durch Punkte [s, d], an jedem Punkt in Laufrichtung. */
export function glidePath(...stops) {
  const pts = [stops[0]], len = [0];
  for (let k = 1; k < stops.length; k++) {
    const a = stops[k - 1], b = stops[k], pull = Math.max(1.5, Math.min(14, (b[0] - a[0]) * 0.55));
    for (let i = 1; i <= 12; i++) {
      const t = i / 12, q = 1 - t, w = [q ** 3, 3 * q * q * t, 3 * q * t * t, t ** 3], n = pts.length;
      pts.push([w[0] * a[0] + w[1] * (a[0] + pull) + w[2] * (b[0] - pull) + w[3] * b[0], (w[0] + w[1]) * a[1] + (w[2] + w[3]) * b[1]]);
      len.push(len[n - 1] + Math.hypot(pts[n][0] - pts[n - 1][0], pts[n][1] - pts[n - 1][1]));
    }
  }
  const last = pts.length - 1;
  return { length: len[last], at(x) {
    let i = 1; while (i < last && len[i] < x) i++;
    const f = Math.max(0, Math.min(1, (x - len[i - 1]) / (len[i] - len[i - 1] || 1))), p = pts[i - 1], q = pts[i];
    return { s: p[0] + (q[0] - p[0]) * f, d: p[1] + (q[1] - p[1]) * f, h: Math.atan2(q[1] - p[1], q[0] - p[0]) };
  } };
}

export function penaltyTrack(length) {
  return new Track({ name: 'Strafrunde', kind: 'penalty', halfWidth: 2.6, segments: [[length * 0.2, 0, 0], [length * 0.3, 0, 180], [length * 0.2, 0, 0], [length * 0.3, 0, 180]] });
}
