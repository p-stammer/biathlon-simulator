import * as THREE from '../../vendor/three.module.min.js';
import { looksOf } from './looks.js';

// Low-Poly-Athlet aus wenigen zusammengefassten Teilen mit Eckenfarben, damit auch große Gruppen flüssig bleiben.
const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const tube = (top, bottom, h, n = 7) => new THREE.CylinderGeometry(top, bottom, h, n);
const ball = (r) => new THREE.IcosahedronGeometry(r, 1);
const part = (geo, color, at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) => ({ geo, color, at, rot, scale });

function merge(parts) {
  const pos = [], nor = [], col = [];
  const c = new THREE.Color(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (const p of parts) {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo;
    m.compose(new THREE.Vector3(...p.at), q.setFromEuler(e.set(...p.rot)), new THREE.Vector3(...p.scale));
    g.applyMatrix4(m);
    c.set(p.color);
    for (const v of g.attributes.position.array) pos.push(v);
    for (const v of g.attributes.normal.array) nor.push(v);
    for (let i = 0; i < g.attributes.position.count; i++) col.push(c.r, c.g, c.b);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}

/** Oberkörper mit Kopf. Drehpunkt an der Hüfte, vorne ist -z. */
function torso(l) {
  const hy = 0.86, hz = -0.07;
  const parts = [
    part(tube(0.25, 0.185, 0.56), l.suit, [0, 0.31, 0], [0, 0.45, 0], [1, 1, 0.68]),
    part(tube(0.187, 0.187, 0.1), l.trim, [0, 0.09, 0], [0, 0.45, 0], [1.04, 1, 0.74]),
    part(ball(0.105), l.trim, [-0.27, 0.55, 0]), part(ball(0.105), l.trim, [0.27, 0.55, 0]),
    part(tube(0.07, 0.085, 0.12, 6), l.skin, [0, 0.66, -0.02]),
    part(ball(0.135), l.skin, [0, hy, hz], [0, 0, 0], [0.92, 1.12, 1]),
    part(box(0.035, 0.045, 0.05), l.skin, [0, hy - 0.02, hz - 0.14]),
    // Gewehr auf dem Rücken
    part(tube(0.016, 0.016, 0.62, 5), '#20242e', [0.13, 0.72, 0.21], [0, 0, 0.3]),
    part(box(0.07, 0.36, 0.05), '#7a4a2a', [0.265, 0.28, 0.21], [0, 0, 0.3]),
    part(box(0.13, 0.1, 0.045), '#7a4a2a', [0.33, 0.09, 0.21], [0, 0, 0.3]),
  ];
  const back = part(ball(0.142), l.hair, [0, hy + 0.012, hz + 0.022], [0, 0, 0], [0.96, 1.08, 0.98]);
  if (l.headwear === 'muetze') {
    parts.push(part(tube(0.1, 0.152, 0.15, 8), l.suit, [0, hy + 0.115, hz + 0.01]), part(tube(0.156, 0.156, 0.05, 8), l.trim, [0, hy + 0.055, hz + 0.01]), part(ball(0.045), l.trim, [0, hy + 0.215, hz + 0.01]));
    parts.push(part(ball(0.135), l.hair, [0, hy - 0.02, hz + 0.03], [0, 0, 0], [0.98, 0.9, 0.95]));
  } else if (l.headwear === 'stirnband') {
    parts.push(back, part(tube(0.154, 0.154, 0.07, 9), l.trim === '#ffffff' ? l.suit : l.trim, [0, hy + 0.05, hz]));
  } else {
    parts.push(back, part(ball(0.15), l.suit, [0, hy + 0.055, hz], [0, 0, 0], [1, 0.75, 1]), part(box(0.2, 0.02, 0.13), l.trim, [0, hy + 0.05, hz - 0.18]));
  }
  if (l.long) parts.push(part(tube(0.05, 0.02, 0.32, 5), l.hair, [0, hy - 0.1, hz + 0.19], [-0.35, 0, 0]));
  if (l.beard) parts.push(part(ball(0.1), l.hair, [0, hy - 0.085, hz - 0.045], [0, 0, 0], [1, 0.62, 0.95]));
  if (l.lens) parts.push(part(box(0.22, 0.065, 0.06), l.lens, [0, hy + 0.012, hz - 0.115]));
  return merge(parts);
}

const leg = (l) => merge([
  part(tube(0.108, 0.078, 0.42, 6), l.legs, [0, -0.19, -0.03], [0.14, 0, 0]),
  part(tube(0.08, 0.055, 0.42, 6), l.legs, [0, -0.57, -0.02], [-0.16, 0, 0]),
  part(box(0.025, 0.7, 0.03), l.trim, [0.085, -0.4, -0.02]),
  part(box(0.1, 0.11, 0.26), '#20242e', [0, -0.78, -0.04]),
  part(box(0.075, 0.03, 1.75), l.skis, [0, -0.845, -0.1]),
  part(box(0.07, 0.03, 0.16), l.skis, [0, -0.82, -1.03], [0.35, 0, 0]),
]);
const arm = (l) => merge([
  part(tube(0.066, 0.055, 0.3, 6), l.suit, [0, -0.13, 0]),
  part(tube(0.055, 0.045, 0.28, 6), l.trim, [0, -0.36, -0.06], [0.45, 0, 0]),
  part(ball(0.06), '#20242e', [0, -0.5, -0.12]),
  part(tube(0.013, 0.01, 1.25, 5), l.poles, [0, -0.93, 0.13], [-0.42, 0, 0]),
]);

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

const figures = new Map(); // je Athlet einmal bauen
function figure(athlete) {
  if (!figures.has(athlete.id)) {
    const l = looksOf(athlete);
    figures.set(athlete.id, { l, hips: merge([part(tube(0.18, 0.17, 0.24), l.legs, [0, 0, 0], [0, 0.45, 0], [1, 1, 0.8])]), torso: torso(l), leg: leg(l), arm: arm(l) });
  }
  return figures.get(athlete.id);
}

export class SkierModel {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.rotation.order = 'YXZ';
    this.pivot = new THREE.Group();
    this.group.add(this.pivot);
    const mesh = (parent) => { const m = new THREE.Mesh(undefined, material); m.castShadow = true; parent.add(m); return m; };
    this.hips = mesh(this.pivot);
    this.torso = mesh(this.pivot);
    this.legs = [mesh(this.pivot), mesh(this.pivot)];
    this.arms = [mesh(this.torso), mesh(this.torso)];
    this.bib = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3));
    this.bib.position.set(-0.03, 0.36, 0.185);
    this.torso.add(this.bib);
    this.crouch = 0; this.stride = 0; this.lie = 0;
    scene.add(this.group);
  }

  dress(sk, bibColor) {
    const key = sk.athlete.id + bibColor + sk.bib;
    if (this.look === key) return;
    this.look = key;
    const f = figure(sk.athlete), { broad, tall } = f.l;
    this.hips.geometry = f.hips; this.torso.geometry = f.torso;
    this.legs.forEach((x) => { x.geometry = f.leg; });
    this.arms.forEach((x) => { x.geometry = f.arm; });
    this.legs.forEach((x, i) => x.position.set((i ? 0.12 : -0.12) * broad, 0.86, 0));
    this.arms.forEach((x, i) => x.position.set((i ? 0.3 : -0.3), 0.54, 0));
    this.bib.material = numberMaterial(sk.bib, bibColor);
    this.pivot.scale.set(broad * tall, tall, broad * tall);
  }

  /** Haltung aus dem Rennzustand: Skating-Schritt, Hocke, Bremsen, Anschieben, Sturz. */
  pose(sk, dt) {
    const ease = (from, to, rate) => from + (to - from) * Math.min(1, rate * dt);
    this.crouch = ease(this.crouch, sk.tuck || sk.ratio < 0.05 ? 1 : 0, 6);
    this.lie = ease(this.lie, sk.state === 'fallen' ? 1 : 0, 9);
    this.stride += dt * (sk.ratio > 0.05 ? 3.2 + sk.ratio * 2.2 : 0);
    const k = this.crouch, go = 1 - k, t = this.stride + sk.phase, s = Math.sin(t), beat = Math.cos(t * 2);
    this.pivot.position.set(s * 0.14 * go, 0.02 - 0.2 * k, 0);
    this.pivot.rotation.z = -s * 0.1 * go - sk.vd * 0.05;
    this.hips.position.y = 0.9;
    this.torso.position.y = 0.98;
    this.torso.rotation.x = -0.32 - 0.85 * k - Math.max(0, beat) * 0.18 * go;
    const wedge = sk.braking || sk.ctl?.brake > 0 ? 0.3 : 0;
    this.legs[0].rotation.set(0, 0.3 * go - wedge, (-0.12 - Math.max(0, -s) * 0.45) * go);
    this.legs[1].rotation.set(0, -0.3 * go + wedge, (0.12 + Math.max(0, s) * 0.45) * go);
    for (const l of this.legs) l.scale.y = 1 - 0.23 * k;
    this.arms.forEach((a, i) => {
      a.rotation.x = (0.75 + beat * 0.65) * go + (sk.pushing ? 2.5 : 1.35) * k;
      a.rotation.z = (i ? 1 : -1) * (0.16 * go + 0.05);
    });
  }
}
