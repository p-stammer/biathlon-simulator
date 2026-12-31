import { lerp } from './rng.js';

const FIRST = 7, LANES = 30, GAP = 1.5;
const RANGE_END = FIRST + LANES * GAP;
const STADIUM_EXIT = RANGE_END + 17;
const STEP = 2; // Meter zwischen zwei Stützpunkten

/**
 * Strecke aus Abschnitten [Länge m, Steigung %, Richtungsänderung in Grad (+ = rechts)].
 * Physik (Steigung, Krümmung) und Geometrie (x, y, z) liegen in gleich weit entfernten Stützpunkten.
 */
export class Track {
  constructor({ name, segments, scale = 1, halfWidth = 3.4, kind = 'main', flat = 0, flatAfter = flat, profile = null, soft = 5, plunge = 1.2 }) {
    this.name = name;
    this.plunge = plunge;
    this.shortProfile = !!profile;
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
    if (profile) {
      // Erst nach dem Schließen des Grundrisses auf die tatsächliche Länge legen.
      // Der Abstand zum Stadion hält die gesamte Glättung außerhalb der Ausfahrt.
      grade.fill(0);
      const start = Math.ceil(flatAfter / this.step) + soft;
      const end = Math.floor((this.length - flat) / this.step) - soft;
      let from = start, height = 0;
      for (const [percent, next] of [...profile, [100, 0]]) {
        const to = start + Math.round((end - start) * percent / 100);
        grade.fill((next - height) / ((to - from) * this.step), from, to);
        from = to;
        height = next;
      }
    }
    grade = smooth(grade, soft);
    curve = smooth(curve, 3);
    // Runde muss auf gleicher Höhe enden; die gesamte Ein- und Ausfahrt bleibt eben
    const level = (j) => { const s = j * this.step; return s < flatAfter || s > this.length - flat; };
    let sum = 0, hilly = 0;
    for (let j = 0; j < n; j++) if (level(j)) grade[j] = 0; else { sum += grade[j]; hilly++; }
    for (let j = 0; j < n; j++) if (!level(j)) grade[j] -= sum / hilly;
    this.grade = grade;
    this.curve = curve;
    if (flat) this.#closeExactly((j) => j * this.step < segs[0].len + 6 || j * this.step > this.length - segs.at(-1).len - 6);
    this.#layout();
    this.terrain = terrainStats(this);
  }

  /** Restfehler der geglätteten Runde als hauchdünne Zusatzkrümmung außerhalb des Stadions verteilen. */
  #closeExactly(level) {
    const { n, step, curve } = this;
    for (let round = 0; round < 6; round++) {
      let h = 0, x = 0, z = 0;
      const X = [], Z = [];
      for (let j = 0; j < n; j++) { X.push(x); Z.push(z); h += curve[j] * step; x += Math.sin(h) * step; z += Math.cos(h) * step; }
      const err = [x, z, (h - 2 * Math.PI) * 40], free = [];
      if (Math.hypot(...err) < 1e-3) return;
      // Eine kleine Drehung bei j schwenkt den ganzen Rest der Runde um diesen Punkt
      for (let j = 0; j < n; j++) if (!level(j)) free.push([j, (z - Z[j]) * step, -(x - X[j]) * step, 40 * step]);
      const l = solve3([0, 1, 2].map((r) => [0, 1, 2].map((c) => free.reduce((s, f) => s + f[r + 1] * f[c + 1], r === c ? 1e-9 : 0)).concat(-err[r])));
      for (const f of free) curve[f[0]] += f[1] * l[0] + f[2] * l[1] + f[3] * l[2];
    }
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

/** Gauß-Verfahren für drei Gleichungen, A mit rechter Seite als vierter Spalte. */
function solve3(A) {
  for (let i = 0; i < 3; i++) {
    let p = i;
    for (let r = i; r < 3; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]];
    for (let r = 0; r < 3; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let c = i; c < 4; c++) A[r][c] -= f * A[i][c]; }
  }
  return A.map((row, i) => row[3] / row[i]);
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

/** Positive Höhenmeter der gesamten Runde und zusammenhängende Anstiege.
 * Sehr kleine Wellen zählen zur Höhenbilanz, bekommen aber keine eigene Zeitnahme. */
function terrainStats(t) {
  const climbs = [];
  let gain = 0, steepest = 0;
  for (let i = 0; i < t.n;) {
    if (t.grade[i] < 0.0001) { i++; continue; }
    const start = i * t.step;
    let rise = 0, max = 0;
    while (i < t.n && t.grade[i] >= 0.0001) {
      rise += t.grade[i] * t.step;
      max = Math.max(max, t.grade[i++]);
    }
    gain += rise;
    steepest = Math.max(steepest, max);
    if (rise >= 1 && max > 0.045) climbs.push({ start, end: i * t.step, rise, max });
  }
  return { gain, steepest, climbs };
}

/** Hauptstrecke eines Ortes. Die Runde schließt sich exakt, Start und Ziel liegen auf einer langen Geraden im Stadion. */
const courses = new Map();
export function courseTrack(venue, scale = 1) {
  const key = venue.name + scale;
  if (!courses.has(key)) {
    const all = [...venue.segments, [45, 0, 0]], last = all.length - 1, tight = scale < 0.3;
    // Kurze Runden sparen an Geraden und Anstiegen, nicht an den Kurvenradien und am Stadion
    const segs = all.map(([len, grade, turn], i) => {
      const min = i === 0 ? (tight ? 77 : 80) : i === last ? (tight ? 38 : 52) : Math.max(6, Math.abs(turn) * 0.34, tight ? (grade <= -8 ? 26 : grade >= 8 ? 14 : 0) : 0);
      return { len: Math.max(len * scale, min), min, grade: grade * (tight ? 1.25 : 1.15), turn: (turn * Math.PI) / 180 };
    });
    closeLoop(segs);
    courses.set(key, new Track({ name: venue.name, segments: segs.map((s) => [s.len, s.grade, (s.turn * 180) / Math.PI]), flat: tight ? 34 : 50,
      // Auch das Ende der präparierten Rückspur (+5 m) liegt auf Stadionhöhe.
      flatAfter: STADIUM_EXIT + 5 + STEP, profile: tight ? venue.shortProfile : null, soft: tight ? 3 : 5, plunge: tight ? 1.7 : 1.25 }));
  }
  return courses.get(key);
}

/** Ändert Längen und Winkel so wenig wie möglich, bis die Runde genau am Anfang endet. */
function closeLoop(segs) {
  const n = segs.length;
  const end = () => {
    let h = 0, x = 0, z = 0;
    for (const { len, turn } of segs) {
      const m = Math.max(1, Math.round(len));
      for (let k = 0; k < m; k++) { h += turn / m / 2; x += (Math.sin(h) * len) / m; z += (Math.cos(h) * len) / m; h += turn / m / 2; }
    }
    return [x, z, (h - 2 * Math.PI) * 40];
  };
  for (let round = 0; round < 60; round++) {
    const err = end();
    if (Math.hypot(...err) < 1e-3) return;
    const knobs = [];
    for (let i = 1; i < n - 1; i++) for (const key of ['len', 'turn']) { // Stadiongeraden bleiben unangetastet
      const s = segs[i], w = key === 'len' ? s.len * 0.05 + 0.5 : Math.abs(s.turn) > 0.02 ? 0.02 + Math.abs(s.turn) * 0.05 : 0;
      if (!w) continue;
      const old = s[key], d = key === 'len' ? 0.01 : 0.001;
      s[key] += d;
      const now = end();
      s[key] = old;
      knobs.push({ s, key, w: w * w, j: now.map((v, k) => (v - err[k]) / d) });
    }
    const A = [0, 1, 2].map((r) => [0, 1, 2].map((c) => knobs.reduce((sum, k) => sum + k.j[r] * k.j[c] * k.w, r === c ? 1e-9 : 0)).concat(-err[r]));
    const l = solve3(A);
    for (const { s, key, w, j } of knobs) {
      s[key] += 0.7 * w * (j[0] * l[0] + j[1] * l[1] + j[2] * l[2]);
      if (key === 'len') s.len = Math.max(s.len, s.min);
    }
  }
}

/**
 * Stadion neben der Geraden, s = Meter nach der Ziellinie, d = seitlich (links negativ).
 * Wie im echten Weltcup teilt sich die Strecke vor dem Ziel: rechts die Zielgerade, links die Spur zum Schießstand.
 * Dahinter liegt die Strafrunde, und beide Wege münden bei `exit` wieder in die Strecke.
 */
export function standLayout(track, penalty) {
  const straight = (dir) => { let s = 0; while (s < 200 && Math.abs(track.curveAt(dir * s)) < 1 / 400) s++; return s; };
  const ahead = straight(1), back = straight(-1), hw = track.halfWidth, gap = GAP, first = FIRST;
  const lanes = LANES;
  const lastS = RANGE_END, mat = -(hw + 7.5), aisle = mat + 3;
  return {
    ahead, back, lanes, gap, first, lastS, laneS: (i) => first + (i + 0.5) * gap, mat, aisle, targets: mat - 36,
    fork: Math.min(31, back - 3), gore: -(hw + 2.5), start: 32, exit: STADIUM_EXIT,
    loop: { s: lastS + 7, d: aisle - 1.2, straight: penalty.straight, r: penalty.radius },
  };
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

/** Strafrunde: Oval, links herum. Die Gerade neben der Strecke ist Ein- und Ausfahrt. */
export function penaltyTrack(length) {
  const straight = length * 0.17, arc = length * 0.33;
  const t = new Track({ name: 'Strafrunde', kind: 'penalty', halfWidth: 2, segments: [[straight, 0, 0], [arc, 0, -180], [straight, 0, 0], [arc, 0, -180]] });
  return Object.assign(t, { straight, radius: arc / Math.PI });
}
