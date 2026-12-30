import * as THREE from '../../vendor/three.module.min.js';
import { ball, box, lathe, merge, paint, part, tube } from './geo.js';
import { looksOf } from './looks.js';

/**
 * Low-Poly-Athlet mit echten Gelenken. Jede Haltung beschreibt nur, wo Becken, Hände und Füße sind,
 * Knie und Ellbogen ergeben sich daraus (Zwei-Knochen-IK). So lassen sich Haltungen weich überblenden.
 * Koordinaten: vorne ist -z, rechts +x, Füße bei y = 0.
 */
const material = paint();
const THIGH = 0.44, SHIN = 0.43, UPPER = 0.29, FORE = 0.27, SPINE = 0.5, DARK = '#1b1f2a';

function torsoGeo(l) {
  const suit = (x, y, z) => {
    if (y > 0.43) return l.trim; // Schulterpasse
    if (Math.abs(x) > 0.13 && y < 0.36) return l.trim; // Seitenstreifen
    if (y < 0.07) return l.legs;
    return Math.abs(y - 0.2 - Math.abs(x) * 0.9) < 0.035 && z < 0 ? l.trim : l.suit; // Winkel auf der Brust
  };
  return merge([
    part(lathe([[0.001, -0.03], [0.15, -0.02], [0.148, 0.06], [0.14, 0.13], [0.16, 0.24], [0.188, 0.35], [0.19, 0.43], [0.15, 0.5], [0.066, 0.54], [0.056, 0.6]], 14), suit, [0, 0, 0], [0, 0, 0], [1.12, 1, 0.72]),
    part(box(0.035, 0.44, 0.02), DARK, [-0.1, 0.27, 0.125], [0.06, 0, 0.1]), part(box(0.035, 0.44, 0.02), DARK, [0.1, 0.27, 0.125], [0.06, 0, -0.1]),
    part(box(0.32, 0.035, 0.235), DARK, [0, 0.075, 0]),
  ]);
}
const pelvisGeo = (l) => merge([part(ball(0.142, 2), l.legs, [0, -0.01, 0], [0, 0, 0], [1.1, 0.8, 0.82])]);
const thighGeo = (l) => merge([part(lathe([[0.001, 0.05], [0.082, 0.04], [0.094, -0.06], [0.082, -0.22], [0.06, -0.38], [0.056, -THIGH], [0.001, -THIGH - 0.04]], 10), (x, y) => (x > 0.035 && y < 0 ? l.trim : l.legs))]);
const shinGeo = (l) => merge([part(lathe([[0.001, 0.05], [0.056, 0.03], [0.062, -0.1], [0.052, -0.24], [0.037, -0.38], [0.001, -0.4]], 10), (x) => (x > 0.03 ? l.trim : l.legs))]);
const skiGeo = (l) => merge([
  part(box(0.092, 0.09, 0.25), l.skis === '#ffffff' ? DARK : '#eef2f8', [0, 0.075, -0.02]), part(box(0.085, 0.14, 0.13), DARK, [0, 0.15, 0.035]),
  part(box(0.094, 0.018, 0.27), l.trim, [0, 0.03, -0.02]),
  part(box(0.048, 0.016, 1.62), (x, y, z) => (z < -0.45 || z > 0.55 ? '#ffffff' : l.skis), [0, 0.012, -0.08]),
  part(box(0.044, 0.014, 0.15), l.skis, [0, 0.032, -0.96], [0.33, 0, 0]),
]);
const upperGeo = (l) => merge([part(ball(0.068, 1), l.trim), part(lathe([[0.001, 0.02], [0.058, 0], [0.056, -0.12], [0.045, -UPPER], [0.001, -UPPER - 0.02]], 8), l.suit)]);
const foreGeo = (l) => merge([
  part(lathe([[0.001, 0.03], [0.046, 0.01], [0.045, -0.1], [0.032, -FORE + 0.04], [0.001, -FORE + 0.03]], 8), (x, y) => (y < -0.13 ? l.trim : l.suit)),
  part(ball(0.046, 1), DARK, [0, -FORE + 0.005, 0], [0, 0, 0], [0.9, 1.15, 1]),
]);
const poleGeo = (l) => merge([
  part(tube(0.018, 0.018, 0.13, 6), DARK, [0, 0, 0]), part(tube(0.0095, 0.008, 1.34, 5), l.poles, [0, -0.7, 0]), part(tube(0.012, 0.035, 0.03, 6), DARK, [0, -1.33, 0]),
]);
/** Kleinkaliber, Lauf nach -z. */
const rifleGeo = () => merge([
  part(tube(0.011, 0.012, 0.52, 6), '#2a2e38', [0, 0.02, -0.42], [Math.PI / 2, 0, 0]), part(box(0.045, 0.055, 0.44), '#8a5630', [0, -0.012, -0.12]),
  part(box(0.04, 0.12, 0.05), '#8a5630', [0, -0.07, 0.07], [0.35, 0, 0]), part(box(0.042, 0.1, 0.2), '#8a5630', [0, -0.03, 0.22]), part(box(0.046, 0.125, 0.025), DARK, [0, -0.035, 0.33]),
  part(tube(0.016, 0.016, 0.05, 6), DARK, [0, 0.055, 0.0], [Math.PI / 2, 0, 0]), part(tube(0.017, 0.017, 0.04, 6), DARK, [0, 0.045, -0.66], [Math.PI / 2, 0, 0]),
  part(box(0.03, 0.07, 0.16), '#d8dce4', [0, -0.055, -0.13]),
]);

function headGeo(l) {
  const hy = 0.155, hz = -0.025, parts = [
    part(lathe([[0.001, -0.15], [0.05, -0.142], [0.086, -0.1], [0.112, -0.035], [0.122, 0.03], [0.112, 0.095], [0.075, 0.14], [0.001, 0.155]], 12), l.skin, [0, hy, hz], [0, 0, 0], [0.96, 1, 1.06]),
    part(box(0.03, 0.05, 0.045), l.skin, [0, hy - 0.022, hz - 0.132], [0.25, 0, 0]),
    part(ball(0.026), l.skin, [-0.118, hy, hz + 0.01]), part(ball(0.026), l.skin, [0.118, hy, hz + 0.01]),
  ];
  const hair = (geo, at, rot, scale) => parts.push(part(geo, l.hair, [at[0], hy + at[1], hz + at[2]], rot, scale));
  const bald = l.style === 'glatze', hat = l.headwear === 'muetze' || l.headwear === 'kappe';
  // Augen, Brauen
  for (const x of [-0.05, 0.05]) {
    parts.push(part(box(0.026, 0.026, 0.02), '#20242e', [x, hy + 0.01, hz - 0.128]));
    if (!hat) parts.push(part(box(0.045, 0.012, 0.02), l.hair, [x, hy + 0.045, hz - 0.126]));
  }
  if (!bald) {
    if (hat) hair(ball(0.135), [0, -0.02, 0.03], [0, 0, 0], [0.98, 0.9, 0.95]);
    else hair(ball(0.146), [0, 0.03, 0.026], [0, 0, 0], [0.98, 1.06, 0.98]);
  }
  if (l.style === 'locken') {
    const spots = [[-0.12, 0.02, 0.03], [0.12, 0.02, 0.03], [-0.08, -0.03, 0.11], [0.08, -0.03, 0.11], [0, 0, 0.14]];
    if (!hat) spots.push([-0.07, 0.13, -0.05], [0.07, 0.13, -0.05], [0, 0.16, 0.03], [-0.1, 0.1, 0.06], [0.1, 0.1, 0.06], [0, 0.1, 0.12]);
    for (const at of spots) hair(ball(0.06), at);
  } else if (l.style === 'lang') {
    hair(tube(0.135, 0.115, 0.34, 8), [0, -0.14, 0.075], [-0.1, 0, 0], [1, 1, 0.55]);
  } else if (l.style === 'zopf') {
    hair(ball(0.05), [0, 0.03, 0.17]); hair(tube(0.05, 0.02, 0.34, 5), [0, -0.12, 0.21], [-0.25, 0, 0]);
  } else if (l.style === 'dutt') {
    hair(ball(0.072), [0, hat ? -0.05 : 0.11, 0.16]);
  } else if (l.style === 'zoepfe') {
    for (const x of [-1, 1]) { hair(tube(0.036, 0.03, 0.32, 5), [x * 0.125, -0.19, 0.03], [0, 0, x * 0.12]); hair(ball(0.034), [x * 0.145, -0.36, 0.03]); }
  }
  if (l.headwear === 'muetze') {
    parts.push(part(tube(0.1, 0.156, 0.15, 8), l.suit, [0, hy + 0.115, hz + 0.01]), part(tube(0.16, 0.16, 0.05, 8), l.trim, [0, hy + 0.062, hz + 0.01]), part(ball(0.045), l.trim, [0, hy + 0.215, hz + 0.01]));
  } else if (l.headwear === 'stirnband') {
    parts.push(part(tube(0.157, 0.157, 0.06, 9), l.trim === '#ffffff' ? l.suit : l.trim, [0, hy + 0.068, hz + 0.004]));
  } else if (l.headwear === 'kappe') {
    parts.push(part(ball(0.153), l.suit, [0, hy + 0.07, hz + 0.01], [0, 0, 0], [1, 0.72, 1]), part(box(0.2, 0.02, 0.13), l.trim, [0, hy + 0.06, hz - 0.18]));
  }
  if (l.beard === 'kurz' || l.beard === 'lang') hair(ball(0.102), [0, -0.085, -0.045], [0, 0, 0], [1, 0.62, 0.98]);
  if (l.beard === 'lang') hair(tube(0.085, 0.03, 0.2, 6), [0, -0.19, -0.075], [0.12, 0, 0], [1, 1, 0.6]);
  if (l.beard === 'schnauzer') { hair(box(0.065, 0.028, 0.04), [-0.03, -0.062, -0.125], [0, 0, 0.25]); hair(box(0.065, 0.028, 0.04), [0.03, -0.062, -0.125], [0, 0, -0.25]); }
  if (l.beard === 'kinn') hair(ball(0.045), [0, -0.135, -0.085], [0, 0, 0], [0.9, 1.1, 0.9]);
  if (l.beard === 'ohne' || l.beard === 'kinn') parts.push(part(box(0.05, 0.01, 0.02), '#a8584c', [0, hy - 0.075, hz - 0.12]));
  if (l.lens) parts.push(part(box(0.23, 0.065, 0.06), l.lens, [0, hy + 0.012, hz - 0.118]));
  return merge(parts);
}

const numberCache = new Map();
/** Startnummer als kleine Textur, hinten und vorne auf dem Leibchen. */
function numberMaterial(n, color) {
  const key = `${n}${color}`;
  if (!numberCache.has(key)) {
    const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), g = c.getContext('2d');
    g.fillStyle = color; g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#10192b'; g.font = '700 42px "Barlow Semi Condensed",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(n, 32, 35);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    numberCache.set(key, new THREE.MeshLambertMaterial({ map: t }));
  }
  return numberCache.get(key);
}

const figures = new Map();
const figureKey = (a) => `${a.id}|${a.nation}|${a.gender}|${a.height}|${a.weight}|${JSON.stringify(a.looks ?? '')}`;
/** Jedes Aussehen nur einmal bauen. */
function figure(athlete) {
  const key = figureKey(athlete);
  if (!figures.has(key)) {
    const l = looksOf(athlete);
    figures.set(key, { l, geo: { torso: torsoGeo(l), pelvis: pelvisGeo(l), head: headGeo(l), thigh: thighGeo(l), shin: shinGeo(l), ski: skiGeo(l), upper: upperGeo(l), fore: foreGeo(l), pole: poleGeo(l) } });
  }
  return figures.get(key);
}
/** Grafikspeicher freigeben, wenn die Vorschau ein Aussehen verwirft. */
export function forgetFigure(athlete) {
  const f = figures.get(figureKey(athlete));
  if (f) { Object.values(f.geo).forEach((g) => g.dispose()); figures.delete(figureKey(athlete)); }
}
let rifle = null;

// ---------- Haltungen ----------
// [Becken x, y, z, Vorlage, Hand x, y, z, Fuß x, y, z, Skiwinkel, Stock x, y, z] je Seite k (-1 links, 1 rechts)
const POSES = {
  stand: () => [0, 0.9, 0, 0.12, 0.33, 0.98, -0.24, 0.13, 0, 0, -0.06, 0.05, -1, 0.12],
  skate(k, t) {
    const s = Math.sin(t), load = (1 + k * s) / 2, free = 1 - load, lift = free * free;
    // Ein Stockeinsatz je Zyklus: Die Arme pendeln auf einem Bogen um die Schulter, vorne gebeugt, hinten gestreckt
    const c = Math.cos(t + 0.35 + 0.3 * Math.sin(t + 0.35)), up = (1 + c) / 2;
    const lean = 0.42 + 0.2 * (1 - up), swing = 0.1 + 0.95 * c, reach = 0.43 + 0.09 * (1 - up);
    const sy = 0.88 + 0.445 * Math.cos(lean), sz = 0.04 - 0.445 * Math.sin(lean);
    return [
      s * 0.12, 0.84 + 0.025 * Math.cos(t * 2), 0.04, lean,
      0.25 + 0.05 * (1 - up), sy - Math.cos(swing) * reach, sz - Math.sin(swing) * reach,
      0.13 + 0.17 * free, 0.13 * lift, 0.26 * free - 0.12 * load, -0.3,
      0.1, -1 + 0.4 * (1 - up), 0.28 + 0.7 * (1 - up),
    ];
  },
  tuck: () => [0, 0.55, 0.2, 1.2, 0.085, 0.7, -0.6, 0.12, 0, 0, 0, 0.1, 0.1, 1],
  push: (k) => (k > 0 ? [0, 0.6, 0.16, 1.05, 0.12, 0.86, -0.78, 0.12, 0, 0, 0, 0.1, 0.1, 1] : [0, 0.6, 0.16, 1.05, 0.16, 0.68, -0.5, 0.12, 0, 0, 0, 0.1, 0.1, 1]),
  plow: () => [0, 0.7, 0.12, 0.62, 0.45, 0.86, -0.28, 0.32, 0, 0, 0.3, 0.5, -0.45, 0.7],
  standing: (k) => [0, 0.92, 0.03, -0.06, k > 0 ? 0.1 : 0.02, k > 0 ? 1.34 : 1.31, k > 0 ? -0.15 : -0.4, 0.16, 0, 0, -0.12, 0, -1, 0.1],
  prone: (k) => [0, 0.17, 0.42, 1.27, k > 0 ? 0.1 : 0.02, k > 0 ? 0.36 : 0.33, k > 0 ? -0.33 : -0.56, 0.26, 0.05, 1.18, -1.0, 0, -1, 0.1],
  cheer: () => [0, 0.92, 0, -0.08, 0.42, 1.86, -0.1, 0.15, 0, 0, -0.08, 0.2, 0.9, 0.3],
};
const V = () => new THREE.Vector3();
const a = V(), b = V(), dir = V(), side = V(), front = V(), knee = V(), hint = V(), shoulder = V();
const basis = new THREE.Matrix4(), turn = new THREE.Quaternion();

/** Richtet ein Teil, das nach -y zeigt, von `from` in Richtung `to` aus. */
function along(mesh, from, to, forward) {
  mesh.position.copy(from);
  dir.subVectors(from, to).normalize();
  side.crossVectors(dir, forward).normalize();
  front.crossVectors(side, dir);
  mesh.quaternion.setFromRotationMatrix(basis.makeBasis(side, dir, front));
}
/** Zwei-Knochen-Kette: setzt beide Teile und liefert das wirklich erreichte Ende. */
function limb(m1, m2, from, to, l1, l2, bend, forward) {
  dir.subVectors(to, from);
  const len = Math.min(dir.length(), (l1 + l2) * 0.999);
  dir.normalize();
  b.copy(from).addScaledVector(dir, len);
  const x = (l1 * l1 - l2 * l2 + len * len) / (2 * len), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  hint.copy(bend).addScaledVector(dir, -bend.dot(dir)).normalize();
  knee.copy(from).addScaledVector(dir, x).addScaledVector(hint, h);
  along(m1, from, knee, forward);
  along(m2, knee, b, forward);
  return b;
}

export class SkierModel {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.rotation.order = 'YXZ';
    this.pivot = new THREE.Group();
    this.group.add(this.pivot);
    const mesh = (parent = this.pivot) => { const m = new THREE.Mesh(undefined, material); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; parent.add(m); return m; };
    this.pelvis = mesh(); this.torso = mesh(); this.head = mesh(); this.rifle = mesh();
    this.rifle.geometry = rifle ??= rifleGeo();
    this.sides = [-1, 1].map((k) => ({ k, thigh: mesh(), shin: mesh(), ski: mesh(), upper: mesh(), fore: mesh(), pole: mesh() }));
    this.bib = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.25));
    this.bib.position.set(0, 0.29, 0.147); this.bib.rotation.x = 0.05;
    this.chest = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2));
    this.chest.position.set(0, 0.3, -0.142); this.chest.rotation.set(0.03, Math.PI, 0);
    this.torso.add(this.bib, this.chest);
    this.w = { stand: 1 }; this.stride = 0; this.lie = 0; this.effort = 0.8; this.vd = 0;
    scene.add(this.group);
  }

  dress(sk, bibColor) {
    const key = figureKey(sk.athlete) + bibColor + sk.bib;
    if (this.look === key) return;
    this.look = key;
    const { l, geo } = figure(sk.athlete);
    for (const n of ['pelvis', 'torso', 'head']) this[n].geometry = geo[n];
    for (const s of this.sides) for (const n of ['thigh', 'shin', 'ski', 'upper', 'fore', 'pole']) s[n].geometry = geo[n];
    this.bib.material = this.chest.material = numberMaterial(sk.bib, bibColor);
    this.broad = l.broad * (sk.athlete.gender === 'f' ? 0.93 : 1);
    this.pivot.scale.setScalar(l.tall * 1.02);
  }

  shadows(on) {
    if (this.shadowed === on) return;
    this.shadowed = on;
    for (const m of [this.pelvis, this.torso, this.head, this.rifle, ...this.sides.flatMap((s) => [s.thigh, s.shin, s.ski, s.upper, s.fore])]) m.castShadow = on;
  }

  /** Haltung aus dem Rennzustand. `force` erzwingt eine Haltung, z. B. am Schießstand oder im Ziel. */
  pose(sk, dt, force) {
    let want = force ?? (sk.state === 'fallen' || sk.state === 'waiting' ? 'stand' : sk.braking || sk.ctl?.brake > 0.2 ? 'plow' : sk.pushing ? 'push' : sk.tuck || sk.ratio < 0.05 ? 'tuck' : 'skate');
    // Kurze Wechsel der Haltung ignorieren, sonst zucken Arme und Beine
    if (dt > 0 && !force && want !== this.want && sk.state === 'ski') { this.since = (this.since ?? 0) + dt; if (this.since < 0.22) want = this.want ?? want; else this.since = 0; } else this.since = 0;
    this.want = want;
    const rate = dt > 0 ? 1 - Math.exp(-dt * 6) : 1;
    this.w[want] ??= 0;
    for (const n in this.w) {
      this.w[n] += ((n === want ? 1 : 0) - this.w[n]) * rate;
      if (this.w[n] < 0.004 && n !== want) delete this.w[n];
    }
    this.lie += ((sk.state === 'fallen' ? 1 : 0) - this.lie) * Math.min(1, dt * 9);
    this.effort = dt > 0 ? this.effort + (Math.min(sk.ratio, 2) - this.effort) * Math.min(1, dt * 2.5) : sk.ratio;
    this.stride += dt * (3.1 + this.effort * 1.9);
    const t = this.stride + sk.phase, broad = this.broad ?? 1;
    const sum = Object.values(this.w).reduce((x, y) => x + y, 0);
    const mix = this.sides.map(({ k }) => {
      const out = new Array(14).fill(0);
      for (const n in this.w) { const p = POSES[n](k, t); for (let i = 0; i < 14; i++) out[i] += (p[i] * this.w[n]) / sum; }
      return out;
    });
    const [px, py, pz, lean] = mix[0];
    this.vd += (sk.vd - this.vd) * (dt > 0 ? Math.min(1, dt * 5) : 1);
    const skating = (this.w.skate ?? 0) / sum, lying = (this.w.prone ?? 0) / sum;
    const sway = -px * 0.55 - this.vd * 0.05, twist = px * 0.7;
    this.pelvis.position.set(px, py, pz); this.pelvis.rotation.set(-lean * 0.35, 0, sway * 0.4);
    this.torso.position.set(px, py + 0.03, pz); this.torso.rotation.set(-lean, twist, sway, 'YXZ');
    this.torso.scale.set(broad, 1, broad);
    this.torso.updateMatrix();
    this.head.position.set(0, SPINE + 0.045, 0).applyMatrix4(this.torso.matrix);
    this.head.rotation.set(-lean * 0.16, twist * 0.3, sway * 0.3);
    const shooting = (this.w.standing ?? 0) + (this.w.prone ?? 0) > sum * 0.5;
    for (const [i, s] of this.sides.entries()) {
      const { k } = s, p = mix[i];
      // Bein
      a.set(px + k * 0.092 * broad, py - 0.04, pz);
      const foot = shoulder.set(p[7] * k + skating * px * 0.55, p[8] + 0.17, p[9] + 0.03);
      const end = limb(s.thigh, s.shin, a, foot, THIGH, SHIN, V0.set(k * 0.18, 0, -1), FORWARD);
      s.thigh.scale.set(broad, 1, broad); s.shin.scale.set(broad, 1, broad);
      s.ski.position.set(end.x, end.y - 0.17, end.z - 0.03);
      s.ski.rotation.set(p[8] * 0.7, k * p[10], lying * k * 1.2);
      // Arm und Stock
      a.set(k * 0.195, SPINE - 0.055, 0).applyMatrix4(this.torso.matrix);
      shoulder.set(p[4] * k, p[5], p[6]);
      // Der Ellbogen zeigt immer senkrecht zum Arm nach hinten unten, so springt er nie um
      dir.subVectors(shoulder, a).normalize();
      const hand = limb(s.upper, s.fore, a, shoulder, UPPER, FORE, V0.set(k * 0.4, dir.z, -dir.y), FORWARD);
      s.pole.visible = !shooting;
      if (!shooting) along(s.pole, V1.copy(hand), V2.set(hand.x + p[11] * k, hand.y + p[12], hand.z + p[13]), FORWARD);
    }
    // Gewehr: auf dem Rücken oder im Anschlag
    if (shooting) {
      const lying = (this.w.prone ?? 0) > (this.w.standing ?? 0);
      this.rifle.position.set(0.06, lying ? 0.39 : 1.37, lying ? -0.3 : -0.13); this.rifle.quaternion.identity();
    } else {
      this.rifle.position.set(0.03, 0.3, 0.2).applyMatrix4(this.torso.matrix);
      this.rifle.quaternion.copy(this.torso.quaternion).multiply(turn.setFromEuler(BACK));
    }
  }
}
const FORWARD = new THREE.Vector3(0, 0, 1), V0 = V(), V1 = V(), V2 = V(), BACK = new THREE.Euler(Math.PI / 2 - 0.05, 0.42, 0, 'ZXY');
