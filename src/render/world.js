import * as THREE from '../../vendor/three.module.min.js';
import { ball, box, cone, merge, paint, part, rnd, tube } from './geo.js';
import { NATIONS } from '../data/roster.js';

const SIDES = [0, 2.6, 7, 14, 25, 42, 72]; // Abstände vom Streckenrand
const BACK = 14, FRONT = 140;
const JACKETS = ['#d6173a', '#0a47c2', '#ffd60a', '#17a35b', '#ff7a1a', '#ffffff', '#7a3fc4', '#19a7b8', '#e85a9b', '#2b2f3f'];

/** Strecke in Weltkoordinaten, über alle Runden abgerollt. So passt jede Kurve genau zur Physik. */
export class Path {
  constructor(track, laps) {
    this.track = track; this.step = track.step; this.pre = 90;
    const n = track.n * laps + 220;
    for (const k of ['x', 'y', 'z', 'h']) this[k] = new Float32Array(n);
    let x = 0, y = 0, z = 0, h = 0;
    for (let i = 0; i < n; i++) {
      this.x[i] = x; this.y[i] = y; this.z[i] = z; this.h[i] = h;
      const j = this.row(i);
      h += track.curve[j] * this.step;
      x += Math.sin(h) * this.step; z -= Math.cos(h) * this.step; y += track.grade[j] * this.step;
    }
    this.last = n - 2;
  }
  row(i) { const n = this.track.n; return (((i - this.pre) % n) + n) % n; }
  index(s) { return Math.max(0, Math.min(this.last, s / this.step + this.pre)); }
  at(s, d = 0, out = {}) {
    const f = this.index(s), i = Math.floor(f), t = f - i, mix = (a) => a[i] + (a[i + 1] - a[i]) * t, h = mix(this.h);
    out.x = mix(this.x) + Math.cos(h) * d; out.y = mix(this.y); out.z = mix(this.z) + Math.sin(h) * d; out.h = h;
    return out;
  }
}

/** Gelände, Bewuchs, Zuschauer, Stadion und Himmel. */
export class World {
  constructor(scene, race, theme) {
    this.scene = scene; this.race = race; this.theme = theme;
    this.track = race.track; this.hw = race.track.halfWidth;
    this.path = new Path(race.track, race.def.laps + 1);
    this.root = new THREE.Group();
    scene.add(this.root);
    this.time = 0;
    this.#measure();
    this.#limits();
    this.#terrain();
    this.#sky();
    this.#scatter();
    this.#stadium();
  }

  /** Gerade Strecke vor und hinter der Ziellinie: dort steht das Stadion. */
  #measure() {
    const t = this.track, straight = (dir) => { let s = 0; while (s < 200 && Math.abs(t.curveAt(dir * s)) < 1 / 260) s += 1; return s; };
    const ahead = this.ahead = Math.max(40, straight(1)), back = this.back = Math.max(22, straight(-1));
    const L = this.race.penalty.length, r = this.loopR = (0.3 * L) / Math.PI, hw = this.hw;
    this.lanes = Math.max(10, Math.min(26, Math.floor((ahead * 0.6 - 3) / 2)));
    this.laneS = (i) => 3 + i * 2 + 1;
    this.mat = -(hw + 6.5); this.targets = this.mat - 34;
    this.loop = { s: 5 + this.lanes * 2 + r + 2, d: -(hw + 4.5 + 2 * r + 2), straight: 0.2 * L, r };
    this.inStadium = (s) => { const q = s > t.length / 2 ? s - t.length : s; return THREE.MathUtils.smoothstep(q, -back - 14, -back) * (1 - THREE.MathUtils.smoothstep(q, ahead + 2, ahead + 18)); };
  }

  /** Gelände endet dort, wo ein anderes Streckenstück näher liegt. So überdeckt nichts die Bahn. */
  #limits() {
    const { path, track: { n } } = this;
    this.max = [new Float32Array(n), new Float32Array(n)];
    const base = path.pre + (path.last > path.pre + 2 * n ? n : 0);
    for (let j = 0; j < n; j++) for (const side of [0, 1]) {
      const i = base + j, sg = side ? 1 : -1, cos = Math.cos(path.h[i]) * sg, sin = Math.sin(path.h[i]) * sg;
      let max = 80;
      for (let k = Math.max(0, i - 82); k <= Math.min(path.last, i + 82); k++) {
        // Mittelsenkrechte zwischen beiden Streckenpunkten
        const dx = path.x[k] - path.x[i], dz = path.z[k] - path.z[i], along = dx * cos + dz * sin;
        if (along > 0.5) max = Math.min(max, ((dx * dx + dz * dz) / (2 * along)) * 0.97);
      }
      this.max[side][j] = Math.max(this.hw + 0.4, max);
    }
  }
  clip(j, d) { return Math.sign(d) * Math.min(Math.abs(d), this.max[d > 0 ? 1 : 0][j]); }

  /** Höhe des Geländes neben der Strecke, relativ zur Bahn. */
  rise(j, d) {
    const out = Math.abs(d) - this.hw;
    if (out <= 0) return 0;
    const flat = this.inStadium(j * this.track.step), w = Math.min(1, out / 9);
    const wave = Math.sin(j * 0.07 + (d > 0 ? 2 : 0)) * 0.5 + Math.sin(j * 0.031 + d * 0.05) * 0.7;
    const hills = (out * 0.075 + wave * w * 1.7 + (rnd(j * 13 + Math.round(d)) - 0.4) * Math.min(0.9, out * 0.07)) * this.theme.hills;
    const berm = d < this.targets - 2 ? (this.targets - 2 - d) * 0.16 : 0;
    return hills * (1 - flat) + berm * flat;
  }

  #terrain() {
    const rows = this.rows = Math.ceil((BACK + FRONT) / this.track.step), cols = SIDES.length - 1;
    const strip = (n, uv) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      if (uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
      else g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      return g;
    };
    this.snow = strip((rows - 1) * cols * 2 * 6);
    this.piste = strip((rows - 1) * 6, true);
    const a = new THREE.Mesh(this.snow, paint());
    this.pisteMap = pisteTexture(this.theme.snow);
    const b = new THREE.Mesh(this.piste, new THREE.MeshLambertMaterial({ map: this.pisteMap }));
    for (const m of [a, b]) { m.receiveShadow = true; m.frustumCulled = false; this.root.add(m); }
    this.far = new THREE.Mesh(new THREE.CircleGeometry(500, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: this.theme.fog, fog: false }));
    this.root.add(this.far);
  }

  #layTerrain(k0) {
    const { path, hw, rows } = this, col = this.snow.attributes.color.array, pos = this.snow.attributes.position.array;
    const pp = this.piste.attributes.position.array, uv = this.piste.attributes.uv.array;
    const c = new THREE.Color(this.theme.snow), shade = new THREE.Color('#c9d8f2').multiply(c);
    const line = [];
    for (let i = 0; i < rows; i++) {
      const k = Math.min(path.last, k0 + i), j = path.row(k), cos = Math.cos(path.h[k]), sin = Math.sin(path.h[k]), y = path.y[k];
      const point = (d) => [path.x[k] + cos * d, y + this.rise(j, d), path.z[k] + sin * d];
      line.push({ l: SIDES.map((o) => point(this.clip(j, -(hw + o)))), r: SIDES.map((o) => point(this.clip(j, hw + o))), j, k });
    }
    let p = 0, q = 0;
    const put = (v, f) => { pos[p] = v[0]; pos[p + 1] = v[1]; pos[p + 2] = v[2]; col[p] = c.r + (shade.r - c.r) * f; col[p + 1] = c.g + (shade.g - c.g) * f; col[p + 2] = c.b + (shade.b - c.b) * f; p += 3; };
    const lay = (v, u, w) => { pp[q * 3] = v[0]; pp[q * 3 + 1] = v[1]; pp[q * 3 + 2] = v[2]; uv[q * 2] = u; uv[q * 2 + 1] = w; q++; };
    for (let i = 0; i < rows - 1; i++) {
      const A = line[i], B = line[i + 1];
      for (let s = 0; s < SIDES.length - 1; s++) {
        const f = rnd(A.j * 7 + s) * 0.8;
        put(A.l[s + 1], f); put(A.l[s], f); put(B.l[s + 1], f); put(B.l[s + 1], f); put(A.l[s], f); put(B.l[s], f);
        const g = rnd(A.j * 11 + s + 40) * 0.8;
        put(A.r[s], g); put(A.r[s + 1], g); put(B.r[s], g); put(B.r[s], g); put(A.r[s + 1], g); put(B.r[s + 1], g);
      }
      const v0 = (A.k % 4) / 4, v1 = v0 + 0.25;
      lay(A.l[0], 0, v0); lay(A.r[0], 1, v0); lay(B.l[0], 0, v1); lay(B.l[0], 0, v1); lay(A.r[0], 1, v0); lay(B.r[0], 1, v1);
    }
    for (const g of [this.snow, this.piste]) { for (const a of Object.values(g.attributes)) a.needsUpdate = true; g.computeVertexNormals(); }
  }

  #sky() {
    const T = this.theme, group = this.backdrop = new THREE.Group();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(390, 24, 14), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(T.top) }, low: { value: new THREE.Color(T.horizon) }, glow: { value: new THREE.Color(T.sun) }, sun: { value: new THREE.Vector3(...T.sunPos).setZ(-Math.abs(T.sunPos[2]) * 3).normalize() }, power: { value: T.stars ? 0.12 : 0.65 } },
      vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 top, low, glow, sun; uniform float power; varying vec3 v; void main(){ vec3 n = normalize(v); float h = clamp(n.y * 1.9, 0.0, 1.0); vec3 c = mix(low, top, pow(h, 0.62)); float s = max(dot(n, sun), 0.0); c += glow * (pow(s, 14.0) * 0.35 + pow(s, 420.0) * 1.6) * power; gl_FragColor = vec4(c, 1.0); \n#include <colorspace_fragment>\n }',
    }));
    dome.renderOrder = -10;
    group.add(dome);
    const M = T.mountains;
    if (M.count) {
      const peaks = [];
      for (let ring = 0; ring < 2; ring++) for (let i = 0; i < M.count; i++) {
        const a = ((i + ring * 0.5) / M.count) * Math.PI * 2 + rnd(i + ring * 50) * 0.2, dist = 330 - ring * 70, h = M.height * (0.55 + rnd(i * 3 + ring * 91) * 0.75) * (ring ? 0.5 : 1), r = h * 0.75 + 34;
        const g = new THREE.ConeGeometry(r, h, 9, 4).toNonIndexed(), at = g.attributes.position, tint = ring ? -0.12 : 0;
        for (let v = 0; v < at.count; v++) { // gleiche Punkte gleich verschieben
          const x = at.getX(v), y = at.getY(v), z = at.getZ(v), key = Math.round(x * 3) * 7 + Math.round(y * 3) * 13 + Math.round(z * 3) * 29 + i * 101;
          const f = 0.8 + rnd(key) * 0.45;
          at.setXYZ(v, x * f, y + (y < h * 0.45 ? (rnd(key + 5) - 0.5) * h * 0.16 : 0), z * f);
        }
        const rock = new THREE.Color(M.rock).offsetHSL(0, 0, tint), snow = new THREE.Color(M.snow).offsetHSL(0, 0, tint);
        peaks.push(part(g, (x, y, z) => { const lit = x < 0 ? 0 : -0.09, cover = y / h + 0.5 > M.line + (rnd(Math.round(x + z * 3)) - 0.5) * 0.22; return (cover ? snow : rock).clone().offsetHSL(0, 0, lit); }, [Math.sin(a) * dist, h * 0.42 - 16, Math.cos(a) * dist]));
      }
      group.add(new THREE.Mesh(merge(peaks), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));
    }
    if (T.clouds) {
      const puffs = [];
      for (let i = 0; i < T.clouds; i++) {
        const a = rnd(i * 5) * 6.28, x = Math.sin(a) * 280, z = Math.cos(a) * 280, y = 95 + rnd(i + 3) * 60;
        for (let k = 0; k < 4; k++) puffs.push(part(ball(11 + rnd(i * 9 + k) * 11), (px, py) => (py < -2 ? '#d5e2f2' : '#ffffff'), [x + (k - 1.5) * 15 * Math.cos(a), y + rnd(k + i) * 5, z - (k - 1.5) * 15 * Math.sin(a)], [0, 0, 0], [1.5, 0.5, 1]));
      }
      this.clouds = new THREE.Mesh(merge(puffs), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true, opacity: 0.9 }));
      group.add(this.clouds);
    }
    if (T.stars) {
      const p = [];
      for (let i = 0; i < 420; i++) { const a = rnd(i) * 6.28, e = 0.12 + rnd(i + 900) * 1.3; p.push(Math.sin(a) * Math.cos(e) * 370, Math.sin(e) * 370, Math.cos(a) * Math.cos(e) * 370); }
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      group.add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 2.1, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85 })));
    }
    if (T.aurora) {
      this.aurora = [];
      for (let b = 0; b < 3; b++) {
        const g = new THREE.PlaneGeometry(520, 95, 60, 1), m = new THREE.Mesh(g, new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, uniforms: { t: { value: b * 3 } },
          vertexShader: 'uniform float t; varying vec2 u; void main(){ u = uv; vec3 p = position; p.z += sin(p.x * 0.017 + t) * 34.0 + sin(p.x * 0.041 - t * 0.7) * 12.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
          fragmentShader: 'uniform float t; varying vec2 u; void main(){ float r = 0.55 + 0.45 * sin(u.x * 70.0 + sin(u.x * 23.0 + t) * 3.0); float a = pow(1.0 - u.y, 1.6) * smoothstep(0.0, 0.1, u.y) * smoothstep(0.0, 0.2, u.x) * smoothstep(1.0, 0.8, u.x) * r; gl_FragColor = vec4(mix(vec3(0.15, 1.0, 0.55), vec3(0.55, 0.25, 0.95), u.y), a * 0.55); }',
        }));
        const a = b * 2.1; m.position.set(Math.sin(a) * 250, 120 + b * 16, Math.cos(a) * 250); m.rotation.y = a;
        this.aurora.push(m); group.add(m);
      }
    }
    this.root.add(group);
    if (T.snowfall) {
      const n = Math.round(900 * T.snowfall), p = new Float32Array(n * 3).map((_, i) => rnd(i * 3.3) * 40 - 20);
      this.flakes = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(p, 3)), new THREE.PointsMaterial({ color: '#ffffff', size: 0.085, transparent: true, opacity: 0.9 }));
      this.flakes.frustumCulled = false;
      this.root.add(this.flakes);
    }
  }

  /** Alles entlang der Runde, abschnittsweise verschieden: Wald, offene Wiese, Fanhügel am Anstieg, Netze in Kurven. */
  #scatter() {
    const { track, hw, theme: T } = this, items = {}, add = (type, j, d, scale = 1, rot = 0, color = null) => {
      if (Math.abs(d) > this.max[d > 0 ? 1 : 0][j] - 0.8) return;
      (items[type] ??= []).push({ j, d, scale, rot, color, y: this.rise(j, d) });
    };
    const mixTree = (r) => { let sum = 0; for (const k in T.trees) { sum += T.trees[k]; if (r < sum) return k; } return 'spruce'; };
    const step = track.step, zoneLen = 58 / step;
    this.zones = [];
    for (let j = 0; j < track.n; j++) {
      const s = j * step, g = track.grade[j], curve = track.curve[j], st = this.inStadium(s);
      const zone = st > 0.02 ? 'stadium' : g > 0.055 ? 'climb' : rnd(Math.floor(j / zoneLen) * 17 + 5) < 0.62 ? 'forest' : 'meadow';
      this.zones.push(zone);
      const fan = (d, n) => { for (let k = 0; k < n; k++) add('fan', j, d + (rnd(j * 31 + k * 7 + d) - 0.5) * 1.6, 0.92 + rnd(j + k * 3) * 0.16, rnd(j * 5 + k), JACKETS[Math.floor(rnd(j * 3 + k * 11 + d) * JACKETS.length)]); };
      for (const sd of [-1, 1]) {
        const seed = j * 7 + (sd + 1) * 131, r = rnd(seed);
        if (zone === 'forest' && r < T.density * 1.25) add(mixTree(rnd(seed + 9)), j, sd * (hw + 2.3 + rnd(seed + 1) ** 1.4 * 17), 0.85 + rnd(seed + 3) * 0.95, rnd(seed + 2) * 6);
        if (zone === 'forest' && r > 1 - T.density * 0.6) add(mixTree(rnd(seed + 19)), j, sd * (hw + 14 + rnd(seed + 4) * 26), 1.2 + rnd(seed + 3), rnd(seed + 2) * 6);
        if (zone === 'meadow') {
          if (r < 0.17) add(mixTree(rnd(seed + 9)), j, sd * (hw + 6 + rnd(seed + 1) * 26), 0.9 + rnd(seed + 3), rnd(seed) * 6);
          if (r > 0.965 || (T.village && r > 0.9)) add('hut', j, sd * (hw + 11 + rnd(seed + 1) * 22), 0.9 + rnd(seed + 2) * 0.5, sd * -1.57 + (rnd(seed + 6) - 0.5));
          if (j % 2 === 0) add('fence', j, sd * (hw + 4.6), 1, 0);
        }
        if (zone === 'climb') {
          if (rnd(seed + 21) < T.crowd) fan(sd * (hw + 1.9), 2);
          if (rnd(seed + 22) < T.crowd * 0.55) fan(sd * (hw + 3.6), 2);
          if (rnd(seed + 5) < 0.16) add('flag', j, sd * (hw + 1.6), 1, rnd(seed) * 0.6, Object.values(NATIONS)[Math.floor(rnd(seed + 8) * 22)].color);
          if (r < T.density * 0.5) add(mixTree(rnd(seed + 9)), j, sd * (hw + 8 + rnd(seed + 1) * 18), 1 + rnd(seed + 3) * 0.9, rnd(seed) * 6);
        }
        if (T.lamps && j % 11 === (sd > 0 ? 0 : 5) && zone !== 'stadium') add('lamp', j, sd * (hw + 1.3), 1, sd > 0 ? Math.PI : 0);
        if (zone !== 'stadium' && j % 9 === 0) add('pole', j, sd * (hw + 0.35));
        if (zone !== 'stadium' && rnd(seed + 44) > 0.988) add('gun', j, sd * (hw + 3.4), 1, sd * -1);
      }
      if (Math.abs(curve) > 1 / 42) {
        const d = -Math.sign(curve) * (hw + 0.6);
        add(j >> 1 & 1 ? 'netA' : 'netB', j, d);
        if (j % 3 === 0) add('arrow', j, d + Math.sign(d) * 0.7, 1, curve > 0 ? 0 : Math.PI);
      }
    }
    const S = (r, h, y, c) => part(cone(r, h), (x, py) => (py < -h * 0.3 ? shadeOf(c) : c), [0, y, 0]);
    const trunk = (h = 1.5, r = 0.2, c = '#6b4a36') => part(tube(r * 0.8, r, h, 6), c, [0, h / 2 - 0.4, 0]);
    const cap = (r, h, y, c) => [S(r, h, y, c), part(cone(r * 0.72, h * 0.62), '#f4f9ff', [0.03, y + h * 0.25, 0])];
    const G = {
      spruce: [trunk(), S(1.55, 1.9, 1.5, '#1c5244'), S(1.25, 1.7, 2.6, '#226150'), S(0.95, 1.5, 3.6, '#2a7059'), S(0.6, 1.3, 4.5, '#33806a')],
      snowy: [trunk(), ...cap(1.6, 1.9, 1.5, '#235a4b'), ...cap(1.28, 1.7, 2.6, '#2a6858'), ...cap(0.95, 1.5, 3.6, '#327563'), ...cap(0.6, 1.2, 4.45, '#dfeaf5')],
      pine: [trunk(4.6, 0.17, '#9a5f3c'), part(ball(1.05), (x, y) => (y > 0.3 ? '#4b8a5e' : '#2f6a4c'), [0, 4.6, 0], [0, 0, 0], [1.1, 0.7, 1.1]), part(ball(0.75), '#3f7d57', [0.6, 3.8, 0.2], [0, 0, 0], [1, 0.6, 1]), part(ball(0.6), '#356f50', [-0.6, 3.5, -0.2], [0, 0, 0], [1, 0.6, 1])],
      birch: [part(tube(0.07, 0.12, 4.8, 6), (x, y) => (rnd(Math.round(y * 3)) > 0.75 ? '#3a3a40' : '#f1efe9'), [0, 2, 0]), ...[0, 1, 2, 3, 4].map((i) => part(tube(0.02, 0.04, 1.6, 4), '#7d6a63', [Math.sin(i * 2.5) * 0.45, 2.9 + i * 0.42, Math.cos(i * 2.5) * 0.45], [Math.cos(i * 2.5) * 0.7, 0, -Math.sin(i * 2.5) * 0.7])), part(ball(0.95), '#c9b7ab', [0, 4.3, 0], [0, 0, 0], [0.8, 1, 0.8])],
      larch: [trunk(2), S(1.15, 2.1, 1.9, '#b9853f'), S(0.85, 1.8, 3.2, '#c79549'), S(0.5, 1.5, 4.4, '#d6a85a')],
      hut: [part(box(4.4, 2.3, 3.6), T.huts, [0, 1, 0]), part(box(4.6, 0.7, 3.8), '#d9d2c5', [0, 0.1, 0]), part(tube(0.01, 3.1, 1.7, 4), '#f6faff', [0, 3, 0], [0, Math.PI / 4, 0], [1.15, 1, 0.98]), part(box(0.8, 0.7, 0.06), T.stars ? '#ffd98a' : '#33425e', [-1, 1.4, 1.83]), part(box(0.8, 0.7, 0.06), T.stars ? '#ffd98a' : '#33425e', [1, 1.4, 1.83]), part(box(0.4, 1.1, 0.4), '#8b8f9a', [1.2, 3.3, -0.4])],
      fan: [part(tube(0.17, 0.2, 0.72, 7), '#ffffff', [0, 1.05, 0], [0, 0, 0], [1.15, 1, 0.8]), part(box(0.3, 0.72, 0.2), '#3a4256', [0, 0.36, 0]), part(tube(0.05, 0.05, 0.55, 5), '#ffffff', [-0.27, 1.45, 0], [0, 0, 0.5]), part(tube(0.05, 0.05, 0.5, 5), '#ffffff', [0.26, 1.1, -0.08], [0.5, 0, 0.3])],
      flag: [part(tube(0.025, 0.03, 3, 5), '#e9eef7', [0, 1.5, 0]), part(box(1.25, 0.72, 0.03), '#ffffff', [0.64, 2.6, 0])],
      lamp: [part(tube(0.06, 0.09, 6, 6), '#5a6480', [0, 3, 0]), part(box(0.9, 0.08, 0.1), '#5a6480', [0.4, 6, 0]), part(box(0.5, 0.12, 0.26), '#fff3c9', [0.8, 5.92, 0])],
      pole: [part(tube(0.03, 0.03, 1.1, 5), (x, y) => (y > 0.2 ? '#ff5a1f' : '#0a47c2'), [0, 0.5, 0])],
      gun: [part(tube(0.4, 0.34, 0.9, 10), '#ffd60a', [0, 1.5, 0], [Math.PI / 2 - 0.4, 0, 0]), part(tube(0.05, 0.05, 1.2, 5), '#5a6480', [0, 0.7, 0]), part(box(0.9, 0.12, 0.9), '#5a6480', [0, 0.1, 0])],
      fence: [part(box(0.07, 0.07, 4.05), '#8a6244', [0, 0.75, 0]), part(box(0.07, 0.07, 4.05), '#8a6244', [0, 0.42, 0]), part(tube(0.06, 0.06, 1, 5), '#6f4d35', [0, 0.45, 0])],
      netA: [part(box(0.06, 1.05, 2.12), (x, y) => (y > 0.36 ? '#ffffff' : '#d6173a'), [0, 0.52, 0])],
      netB: [part(box(0.06, 1.05, 2.12), (x, y) => (y > 0.36 ? '#ffffff' : '#0a47c2'), [0, 0.52, 0])],
      arrow: [part(box(0.08, 0.08, 1.5), '#5a6480', [0, 0.7, 0], [Math.PI / 2, 0, 0]), part(box(1.5, 0.72, 0.06), '#ffd60a', [0, 1.75, 0]), part(cone(0.27, 0.55, 3), '#10192b', [0.22, 1.75, 0.02], [0, 0, -Math.PI / 2], [1, 1, 0.25]), part(box(0.6, 0.16, 0.1), '#10192b', [-0.28, 1.75, 0])],
    };
    this.layers = [];
    const layer = (type, geo, material, opt = {}) => {
      const list = items[type]; if (!list) return null;
      let most = 1;
      const win = this.rows + 2;
      for (let a = 0, b = 0, hi = list.concat(list.map((x) => ({ j: x.j + track.n }))); a < list.length; a++) { while (b < hi.length && hi[b].j - list[a].j < win) b++; most = Math.max(most, b - a); }
      const m = new THREE.InstancedMesh(geo, material, most);
      m.castShadow = opt.shadow ?? true; m.receiveShadow = false; m.frustumCulled = false;
      if (list[0].color && opt.tint !== false) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(most * 3), 3);
      this.root.add(m);
      const l = { type, m, list, start: list.reduce((acc, it, i) => { (acc[it.j] ??= []).push(i); return acc; }, {}) };
      this.layers.push(l);
      return l;
    };
    const mat = paint();
    for (const type in G) layer(type, merge(G[type]), type === 'lamp' ? paint({ emissive: '#554a20' }) : mat, { shadow: !['netA', 'netB', 'pole', 'fence'].includes(type) });
    if (items.fan) layer('fan', merge([part(ball(0.13), '#eec09b', [0, 1.56, 0]), part(ball(0.135), '#33415f', [0, 1.62, 0.02], [0, 0, 0], [1, 0.75, 1])]), mat, { tint: false, shadow: false });
  }

  #layProps(k0) {
    const o = this.dummy ??= new THREE.Object3D(), c = this.tint ??= new THREE.Color(), { path } = this;
    for (const { m, list, start, type } of this.layers) {
      let n = 0;
      for (let i = 0; i < this.rows; i++) {
        const k = Math.min(path.last, k0 + i), at = start[path.row(k)];
        if (!at) continue;
        const h = path.h[k], cos = Math.cos(h), sin = Math.sin(h);
        for (const idx of at) {
          const it = list[idx];
          if (n >= m.instanceMatrix.count) break;
          o.position.set(path.x[k] + cos * it.d, path.y[k] + it.y - (type === 'hut' ? 0.3 : 0), path.z[k] + sin * it.d);
          o.rotation.set(0, -h + it.rot + (type === 'fan' ? (it.d > 0 ? 1.57 : -1.57) : 0), 0); o.scale.setScalar(it.scale); o.updateMatrix();
          m.setMatrixAt(n, o.matrix);
          if (m.instanceColor && it.color) m.setColorAt(n, c.set(it.color));
          n++;
        }
      }
      m.count = n; m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  // ---------- Stadion ----------
  /** Lokale Koordinaten: x = Abstand von der Streckenmitte (rechts +), z = -Meter nach der Ziellinie. */
  #stadium() {
    const { hw, ahead, back, lanes, mat, targets, theme: T, loop } = this;
    const g = this.arena = new THREE.Group(), solid = [], light = [];
    const P = (geo, c, x, y, s, rot, sc) => solid.push(part(geo, c, [x, y, -s], rot, sc));
    // Zielbogen und Startbogen
    const arch = (s, main, trim, w, h) => {
      for (const x of [-w, w]) { P(box(0.7, h, 0.7), main, x, h / 2, s); P(box(0.9, 0.4, 0.9), trim, x, 0.2, s); }
      P(box(w * 2 + 1.6, 1.35, 0.8), main, 0, h + 0.4, s); P(box(w * 2 + 1.7, 0.16, 0.9), trim, 0, h + 1.12, s); P(box(w * 2 + 1.7, 0.16, 0.9), trim, 0, h - 0.32, s);
    };
    arch(0, '#0a47c2', '#ffd60a', hw + 0.9, 4.7);
    arch(11, '#d6173a', '#ffffff', hw + 0.9, 3.9);
    const label = (text, s, y, w, h, bg, fg, x = 0, ry = 0) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: textTexture(text, w / h, bg, fg), emissive: T.stars ? '#444444' : '#000000' }));
      m.position.set(x, y, -s); m.rotation.y = ry; g.add(m);
    };
    const name = this.race.venue.name.toUpperCase();
    label('ZIEL', 0 - 0.42, 5.1, 5, 1.05, '#0a47c2', '#ffffff'); label(name, 0.42, 5.1, 6.4, 1.05, '#0a47c2', '#ffd60a', 0, Math.PI);
    label('START', 11 - 0.42, 4.3, 4.4, 1, '#d6173a', '#ffffff');
    // Ziellinie im Schachbrett, Startlinie
    for (let i = 0; i < 14; i++) for (let k = 0; k < 2; k++) if ((i + k) % 2) P(box((hw * 2) / 14, 0.012, 0.42), '#10192b', -hw + (i + 0.5) * ((hw * 2) / 14), 0.012, k * 0.42);
    P(box(hw * 2, 0.012, 0.14), '#d6173a', 0, 0.012, 11);
    // Banden
    for (let s = -back; s < ahead - 2; s += 3) for (const sd of [-1, 1]) {
      if (sd < 0 && s > 2 && s < ahead) continue; // Einfahrt zum Schießstand
      const c = ['#0a47c2', '#ffd60a', '#ffffff', '#d6173a'][Math.floor((s + back) / 9) % 4];
      P(box(0.1, 0.85, 2.96), c, sd * (hw + 0.55), 0.43, s + 1.5); P(box(0.12, 0.1, 2.96), '#10192b', sd * (hw + 0.55), 0.9, s + 1.5);
    }
    // Schießstand
    const len = lanes * 2, mid = 3 + len / 2;
    P(box(4.2, 0.06, len + 2), '#d7e1f0', mat + 0.4, 0.03, mid);
    for (let i = 0; i < lanes; i++) {
      const s = this.laneS(i);
      P(box(2, 0.05, 1.15), i % 2 ? '#1c7a4c' : '#23905a', mat, 0.075, s); // Matte
      P(box(0.05, 0.9, 0.05), '#d6173a', mat - 1.6, 0.45, s - 1);
      P(box(0.16, 0.62, 1.74), '#f7faff', targets, 1.05, s); P(box(0.1, 0.8, 0.08), '#5a6480', targets, 0.4, s - 0.7); P(box(0.1, 0.8, 0.08), '#5a6480', targets, 0.4, s + 0.7);
    }
    P(box(0.4, 2.6, len + 6), T.stars ? '#39406f' : '#dfe8f5', targets - 2.4, 1.3, mid); P(box(1.6, 0.18, len + 6), '#7a4a2a', targets - 1.9, 2.65, mid);
    const nums = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.75), new THREE.MeshLambertMaterial({ map: laneTexture(lanes) }));
    nums.position.set(targets + 0.12, 1.9, -mid); nums.rotation.y = Math.PI / 2; g.add(nums);
    const discs = this.discs = new THREE.InstancedMesh(new THREE.CircleGeometry(0.115, 14).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial(), lanes * 5);
    const o = new THREE.Object3D();
    for (let i = 0; i < lanes; i++) for (let k = 0; k < 5; k++) { o.position.set(targets + 0.1, 1.05, -(this.laneS(i) + (k - 2) * 0.31)); o.updateMatrix(); discs.setMatrixAt(i * 5 + k, o.matrix); discs.setColorAt(i * 5 + k, new THREE.Color('#10192b')); }
    discs.frustumCulled = false; g.add(discs);
    // Tribüne rechts mit Publikum, dahinter Dach und Fahnen
    const s0 = -back + 2, s1 = ahead * 0.72, rows = 7, x0 = hw + 4.5, L = s1 - s0, c = (s0 + s1) / 2;
    for (let r = 0; r < rows; r++) P(box(1.15, 0.5 + r * 0.52, L), r % 2 ? '#9fb1cf' : '#b3c2db', x0 + r * 1.15, (0.5 + r * 0.52) / 2, c);
    const top = x0 + rows * 1.15;
    P(box(0.3, 7.4, L), '#0a47c2', top + 0.5, 3.7, c); P(box(6.4, 0.22, L + 1.5), '#f4f8ff', top - 2.4, 7.6, c, [0, 0, 0.09]); P(box(0.24, 0.5, L + 1.5), '#ffd60a', top - 5.6, 7.35, c);
    for (let s = s0 + 1; s < s1; s += 11) P(tube(0.11, 0.11, 7.4, 6), '#5a6480', top - 0.4, 3.7, s);
    const seats = [];
    for (let r = 0; r < rows; r++) for (let s = s0 + 0.5; s < s1; s += 0.72) if (rnd(r * 97 + Math.round(s * 10)) < 0.35 + 0.6 * T.crowd) seats.push([x0 + r * 1.15, 0.5 + r * 0.52, s + rnd(s * 3 + r) * 0.25]);
    this.fans = [0, 1].map((half) => {
      const list = seats.filter((_, i) => i % 2 === half);
      const body = new THREE.InstancedMesh(merge([part(tube(0.17, 0.2, 0.62, 6), '#ffffff', [0, 0.62, 0]), part(tube(0.05, 0.05, 0.5, 4), '#ffffff', [-0.25, 1.05, 0], [0, 0, half ? 0.35 : 1.1]), part(tube(0.05, 0.05, 0.5, 4), '#ffffff', [0.25, 1.05, 0], [0, 0, half ? -1.1 : -0.35])]), paint(), list.length);
      const head = new THREE.InstancedMesh(merge([part(ball(0.125, 0), '#eec09b', [0, 1.1, 0]), part(ball(0.13, 0), '#33415f', [0, 1.17, 0], [0, 0, 0], [1, 0.7, 1])]), paint(), list.length);
      list.forEach(([x, y, s], i) => { o.position.set(x, y, -s); o.rotation.set(0, -Math.PI / 2, 0); o.updateMatrix(); body.setMatrixAt(i, o.matrix); head.setMatrixAt(i, o.matrix); body.setColorAt(i, new THREE.Color(JACKETS[Math.floor(rnd(i * 7 + half) * JACKETS.length)])); });
      const grp = new THREE.Group(); grp.add(body, head); for (const m of [body, head]) m.frustumCulled = false; g.add(grp);
      return grp;
    });
    // Fahnen der Nationen hinter dem Schießstand und auf dem Tribünendach
    Object.values(NATIONS).forEach((n, i) => {
      const s = 1 + (i / 21) * (len + 3);
      P(tube(0.04, 0.05, 6.4, 5), '#e9eef7', targets - 4, 3.2, s); P(box(0.05, 1, 1.5), n.color, targets - 4, 5.8, s + 0.8); P(box(0.06, 0.34, 1.5), '#ffffff', targets - 4, 5.8, s + 0.8);
      const t = s0 + (i / 21) * L; P(tube(0.03, 0.03, 1.8, 4), '#e9eef7', top - 5.4, 8.4, t); P(box(0.04, 0.6, 1), n.color, top - 5.4, 9, t + 0.5);
    });
    // Flutlicht, Videowand, Wachshütten, Trainerplatz
    for (const [x, s] of [[top + 2, s0], [top + 2, s1], [targets - 6, -2], [targets - 6, len + 8]]) {
      P(tube(0.16, 0.26, 15, 7), '#6b7690', x, 7.5, s); light.push(part(box(0.3, 1.7, 3), '#fff6d8', [x + (x > 0 ? -0.3 : 0.3), 15, -s])); P(box(0.24, 2, 3.4), '#3f4860', x, 15, s);
    }
    P(box(0.4, 4.4, 7.6), '#1b1f2a', targets + 6, 6.4, -6, [0, -0.5, 0]); P(tube(0.2, 0.2, 5, 6), '#5a6480', targets + 6, 2.2, -8); P(tube(0.2, 0.2, 5, 6), '#5a6480', targets + 6, 2.2, -4);
    label(name, -6, 6.4, 7, 3.9, '#10318a', '#ffffff', targets + 6.35, Math.PI / 2 - 0.5);
    for (let i = 0; i < 5; i++) { const s = -back + 3 + i * 5.4; if (s > -7) break; P(box(4, 2.4, 4.4), ['#c23a3a', '#2a5fc4', '#2a8a5a', '#c98a2e', '#6a4aa8'][i], mat - 13, 1.2, s); P(box(4.5, 0.3, 4.9), '#f6faff', mat - 13, 2.55, s); P(box(0.05, 1.7, 1), '#2b3346', mat - 10.98, 0.85, s); }
    for (let i = 0; i < 10; i++) { const s = 5 + i * (len / 10); P(tube(0.17, 0.2, 0.95, 6), JACKETS[i], mat + 4.1, 1, s); P(ball(0.13), '#eec09b', mat + 4.1, 1.62, s); P(box(0.3, 0.6, 0.2), '#3a4256', mat + 4.1, 0.3, s); }
    // Strafrunde
    const ring = [], n = 72, pt = (i, off) => { const p = this.loopLocal((i / n) * this.race.penalty.length, off); return [p.d, 0.035, -p.s]; };
    for (let i = 0; i < n; i++) { const a = pt(i, -2.2), b = pt(i, 2.2), c2 = pt(i + 1, -2.2), d = pt(i + 1, 2.2); ring.push(...a, ...b, ...c2, ...c2, ...b, ...d); if (i % 4 === 0) for (const off of [-2.4, 2.4]) { const q = pt(i, off); P(tube(0.09, 0.12, 0.42, 6), i % 8 ? '#ffffff' : '#d6173a', q[0], 0.2, -q[2]); } }
    const rg = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(ring, 3)); rg.computeVertexNormals();
    const rm = new THREE.Mesh(rg, new THREE.MeshLambertMaterial({ color: '#b5cdf0' })); rm.receiveShadow = true; g.add(rm);
    for (const x of [-2.2, 2.2]) P(tube(0.06, 0.06, 2.4, 5), '#5a6480', loop.d + loop.r + x, 1.2, loop.s + loop.straight + loop.r + 3.5);
    label('STRAFRUNDE', loop.s + loop.straight + loop.r + 3.4, 2.1, 5, 0.9, '#d6173a', '#ffffff', loop.d + loop.r);
    if (T.special === 'jump') { // Schanzenturm
      for (let i = 0; i < 14; i++) P(box(7, 0.8, 9), '#f4f8ff', targets - 34, 34 - i * 2.35 + (i * i) * 0.03, 34 - i * 7, [-0.33, 0, 0]);
      P(box(3, 34, 4), '#aebbd2', targets - 34, 17, 36); P(box(8, 6, 8), '#e7eefa', targets - 34, 37, 37); P(box(8.2, 1.4, 8.2), '#33507f', targets - 34, 37.4, 37);
    }
    const body = new THREE.Mesh(merge(solid), paint()); body.castShadow = true; body.receiveShadow = true;
    g.add(body, new THREE.Mesh(merge(light), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));
    // Brücke über die Strecke in der Mitte der Runde
    const b = this.bridge = new THREE.Group(), B = [], w = hw + 2;
    for (const x of [-w, w]) { B.push(part(box(1.1, 4.6, 3), '#8a6244', [x, 2.3, 0]), part(box(1.4, 0.4, 3.3), '#f6faff', [x, 4.7, 0])); }
    B.push(part(box(w * 2 + 3, 0.5, 3), '#7a4a2a', [0, 4.6, 0]));
    for (const z of [-1.4, 1.4]) { B.push(part(box(w * 2 + 3, 0.12, 0.12), '#a9764a', [0, 5.8, z])); for (let x = -w; x <= w; x += 1.6) B.push(part(box(0.12, 1.2, 0.12), '#a9764a', [x, 5.3, z])); }
    for (let i = 0; i < 9; i++) B.push(part(tube(0.17, 0.2, 0.7, 6), JACKETS[i], [-w + 1 + i * ((w * 2 - 2) / 8), 5.4, 0.5]), part(ball(0.13), '#eec09b', [-w + 1 + i * ((w * 2 - 2) / 8), 5.9, 0.5]));
    const bm = new THREE.Mesh(merge(B), paint()); bm.castShadow = true; b.add(bm);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(6, 1), new THREE.MeshLambertMaterial({ map: textTexture('BIATHLON WELTCUP', 6, '#0a47c2', '#ffffff') })); sign.position.set(0, 4.65, 1.56); b.add(sign);
    const half = Math.round(this.track.n * 0.5); let best = half, cost = 9;
    for (let j = half - 60; j < half + 60; j++) { const q = Math.abs(this.track.curve[j]) * 30 + Math.abs(this.track.grade[j]) * 4 + Math.abs(j - half) * 0.002; if (q < cost) { cost = q; best = j; } }
    this.bridgeS = best * this.track.step;
    this.root.add(g, b);
  }

  /** Punkt auf der Strafrunde in Stadion-Koordinaten. */
  loopLocal(dist, off = 0) {
    const { s, d, straight, r } = this.loop, arc = Math.PI * r, total = 2 * (straight + arc);
    let q = ((dist % total) + total) % total;
    if (q < straight) return { s: s + q, d: d + off, h: 0 };
    q -= straight;
    if (q < arc) { const a = q / r, R = r - off; return { s: s + straight + Math.sin(a) * R, d: d + r - Math.cos(a) * R, h: a }; }
    q -= arc;
    if (q < straight) return { s: s + straight - q, d: d + 2 * r - off, h: Math.PI };
    q -= straight;
    const a = q / r, R = r - off;
    return { s: s - Math.sin(a) * R, d: d + r + Math.cos(a) * R, h: Math.PI + a };
  }

  /** Weltposition eines Athleten, egal ob auf der Strecke oder in der Strafrunde. */
  locate(track, lap, dist, d, out = {}) {
    if (track === this.track) return this.path.at(dist, d, out);
    const q = this.loopLocal(dist, d);
    this.path.at(lap * this.track.length + q.s, q.d, out);
    out.h += q.h;
    return out;
  }

  /** Bezugspunkt auf der Hauptstrecke, um den herum die Welt aufgebaut wird. */
  anchor(sk) {
    if (sk.track === this.track && sk.state !== 'range') return sk.dist;
    return sk.lap * this.track.length + (sk.state === 'range' ? 8 : this.loop.s - 6);
  }

  update(anchor, dt, camera) {
    this.time += dt;
    const { path } = this, k0 = Math.floor(path.index(anchor - BACK));
    if (k0 !== this.k0) { this.k0 = k0; this.#layTerrain(k0); this.#layProps(k0); }
    const L = this.track.length, p = {}, put = (o, s) => { path.at(s, 0, p); o.position.set(p.x, p.y, p.z); o.rotation.set(Math.atan(this.track.gradeAt(s)), -p.h, 0, 'YXZ'); o.visible = Math.abs(s - anchor) < 210; };
    this.gate = Math.round((anchor + 30) / L) * L;
    put(this.arena, this.gate);
    put(this.bridge, Math.round((anchor + 40 - this.bridgeS) / L) * L + this.bridgeS);
    this.fans.forEach((f, i) => { f.position.y = Math.max(0, Math.sin(this.time * 7 + i * 2.4)) * 0.13; });
    this.backdrop.position.set(camera.position.x, path.y[k0] * 0.5, camera.position.z);
    if (this.clouds) this.clouds.rotation.y = this.time * 0.002;
    this.aurora?.forEach((m, i) => { m.material.uniforms.t.value = this.time * 0.35 + i * 3; });
    this.far.position.set(camera.position.x, path.y[k0] - 11, camera.position.z);
    if (this.flakes) {
      const a = this.flakes.geometry.attributes.position;
      for (let i = 0; i < a.count; i++) {
        const wrap = (v, c) => { let q = (v - c + 20) % 40; if (q < 0) q += 40; return q + c - 20; };
        a.setXYZ(i, wrap(a.getX(i) + dt * 1.3, camera.position.x), wrap(a.getY(i) - dt * (2 + (i % 5) * 0.3), camera.position.y), wrap(a.getZ(i) + dt * Math.sin(i), camera.position.z));
      }
      a.needsUpdate = true;
    }
  }

  /** Scheiben der Bahn zeigen Treffer in Weiß. */
  showTargets(lane, hits) {
    const c = this.tint ??= new THREE.Color();
    for (let k = 0; k < 5; k++) this.discs.setColorAt(lane * 5 + k, c.set(hits?.[k] ? '#ffffff' : '#10192b'));
    this.discs.instanceColor.needsUpdate = true;
  }

  dispose() {
    this.scene.remove(this.root);
    this.root.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } o.dispose?.(); });
  }
}

function shadeOf(hex) { return new THREE.Color(hex).multiplyScalar(0.72); }

function canvasTexture(w, h, draw) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function textTexture(text, ratio, bg, fg) {
  return canvasTexture(Math.round(128 * Math.min(ratio, 8)), 128, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = 96; do { g.font = `700 ${size}px "Barlow Semi Condensed",sans-serif`; size -= 4; } while (g.measureText(text).width > w * 0.9 && size > 12);
    g.fillText(text, w / 2, h * 0.54);
  });
}
function laneTexture(lanes) {
  return canvasTexture(2048, 48, (g, w, h) => {
    g.fillStyle = '#ffd60a'; g.fillRect(0, 0, w, h); g.fillStyle = '#10192b'; g.font = '700 42px "Barlow Semi Condensed",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < lanes; i++) g.fillText(lanes - i, ((lanes - 1 - i + 0.5) / lanes) * w * -1 + w, h * 0.55);
  });
}
/** Präparierte Bahn: feine Rillen, links klassische Spur, Skating-Kratzer in der Mitte, blaue Randlinien. */
function pisteTexture(snow) {
  const t = canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#cfe0f7'; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = snow; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
    for (let x = 0; x < w; x += 7) { g.fillStyle = 'rgba(120,155,210,.28)'; g.fillRect(x, 0, 2, h); g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(x + 3, 0, 2, h); }
    g.lineWidth = 3;
    for (let i = 0; i < 26; i++) { const y = (i / 26) * h, sd = i % 2 ? 1 : -1, x = w / 2 + sd * (20 + rnd(i) * 90); g.strokeStyle = i % 3 ? 'rgba(255,255,255,.55)' : 'rgba(130,160,210,.4)'; for (const o of [0, -h, h]) { g.beginPath(); g.moveTo(x, y + o); g.lineTo(x + sd * 34, y + o - 74); g.stroke(); } }
    g.fillStyle = '#1f5fd6'; g.fillRect(0, 0, 8, h); g.fillRect(w - 8, 0, 8, h);
  });
  t.wrapT = THREE.RepeatWrapping;
  return t;
}
