import * as THREE from '../../vendor/three.module.min.js';
import { SkierModel } from './skier.js';

/**
 * Low-Poly-Darstellung. Liest nur den Rennzustand und verändert ihn nie.
 * Schnittstelle: new RaceScene(canvas), setRace(race, bibColor), draw(dt), resize(), dispose()
 */
const SKY = '#a9d3f5', FOG = '#c9e3f7';
const BACK = 12, FRONT = 135; // sichtbares Stück Strecke in Metern
const ACROSS = [-20, -11, -6.2, 0, 0, 0, 0, 6.2, 11, 20]; // 0 = Streckenrand, wird eingesetzt
const MAX_TREES = 110, MAX_NETS = 60, MAX_MODELS = 18;
const rnd = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

/** Strecke in Weltkoordinaten, über alle Runden abgerollt. So passt jede Kurve genau zur Physik. */
class Path {
  constructor(track, laps) {
    this.track = track;
    this.step = track.step;
    this.pre = 60;
    const n = track.n * laps + 200;
    this.x = new Float32Array(n); this.y = new Float32Array(n); this.z = new Float32Array(n); this.h = new Float32Array(n);
    let x = 0, y = 0, z = 0, h = 0;
    for (let i = 0; i < n; i++) {
      this.x[i] = x; this.y[i] = y; this.z[i] = z; this.h[i] = h;
      const j = (((i - this.pre) % track.n) + track.n) % track.n;
      h += track.curve[j] * this.step;
      x += Math.sin(h) * this.step; z -= Math.cos(h) * this.step;
      y += track.grade[j] * this.step;
    }
    this.last = n - 2;
  }
  index(s) { return Math.max(0, Math.min(this.last, s / this.step + this.pre)); }
  at(s, d = 0, out = {}) {
    const f = this.index(s), i = Math.floor(f), t = f - i;
    const mix = (a) => a[i] + (a[i + 1] - a[i]) * t;
    const h = mix(this.h);
    out.x = mix(this.x) + Math.cos(h) * d;
    out.y = mix(this.y);
    out.z = mix(this.z) + Math.sin(h) * d;
    out.h = h;
    return out;
  }
}

export class RaceScene {
  constructor(canvas) {
    this.canvas = canvas;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true;
    this.quality = Math.min(window.devicePixelRatio || 1, 2);
    const sc = this.scene = new THREE.Scene();
    sc.background = new THREE.Color(SKY);
    sc.fog = new THREE.Fog(FOG, 45, FRONT - 5);
    this.camera = new THREE.PerspectiveCamera(60, 0.5, 0.1, 420);
    sc.add(new THREE.HemisphereLight('#e6f2ff', '#8fa5c8', 2.1));
    const sun = this.sun = new THREE.DirectionalLight('#fff0d0', 1.7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 26, bottom: -16, near: 1, far: 80 });
    sun.shadow.bias = -0.002;
    sc.add(sun, sun.target);
    this.#buildGround();
    this.#buildProps();
    this.models = [];
    this.tmp = new THREE.Object3D();
    this.look = new THREE.Vector3();
    this.eye = null;
    this.slow = 0;
    this.resize();
  }

  #buildGround() {
    const rows = Math.ceil((BACK + FRONT) / 2) + 2, cols = ACROSS.length - 1;
    this.rows = rows;
    const n = (rows - 1) * cols * 6;
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 3);
    const g = this.ground = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    mesh.receiveShadow = true; mesh.frustumCulled = false;
    this.scene.add(mesh);
    const far = this.far = new THREE.Mesh(new THREE.CircleGeometry(400, 24), new THREE.MeshBasicMaterial({ color: '#dcebf9', fog: false }));
    far.rotation.x = -Math.PI / 2;
    this.scene.add(far);
  }

  #buildProps() {
    const lambert = (c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true });
    const inst = (geo, color, max, shadow = true) => {
      const m = new THREE.InstancedMesh(geo, lambert(color), max);
      m.castShadow = shadow; m.frustumCulled = false;
      this.scene.add(m);
      return m;
    };
    const cone = (r, h, y) => new THREE.ConeGeometry(r, h, 6).translate(0, y, 0);
    this.trees = [
      inst(new THREE.CylinderGeometry(0.2, 0.25, 1.4, 5).translate(0, 0.4, 0), '#6b4a36', MAX_TREES),
      inst(cone(1.5, 2.2, 1.6), '#1f5b4a', MAX_TREES), inst(cone(1.15, 1.9, 2.8), '#2a7059', MAX_TREES), inst(cone(0.75, 1.5, 3.9), '#e9f3fb', MAX_TREES),
    ];
    this.nets = [inst(new THREE.BoxGeometry(0.08, 0.9, 2.02).translate(0, 0.45, 0), '#d6173a', MAX_NETS, false), inst(new THREE.BoxGeometry(0.08, 0.9, 2.02).translate(0, 0.45, 0), '#ffffff', MAX_NETS, false)];
    this.mountains = [];
    for (let i = 0; i < 14; i++) {
      const h = 34 + rnd(i) * 40;
      const m = new THREE.Mesh(new THREE.ConeGeometry(38 + rnd(i + 9) * 24, h, 5), new THREE.MeshBasicMaterial({ color: ['#8fb4dc', '#a3c4e6', '#b5d2ee'][i % 3], fog: false }));
      const a = (i / 14) * Math.PI * 2;
      m.userData = { x: Math.sin(a) * 250, z: Math.cos(a) * 250, y: h / 2 - 22 };
      this.scene.add(m); this.mountains.push(m);
    }
    // Stadion: Torbogen über Start/Ziel, Scheibenreihe des Schießstands
    const box = (w, h, d, c, x, y, z, p) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lambert(c)); m.position.set(x, y, z); m.castShadow = true; p.add(m); return m; };
    const arch = this.arch = new THREE.Group();
    box(0.5, 4.6, 0.5, '#0a47c2', -4.2, 2.3, 0, arch); box(0.5, 4.6, 0.5, '#0a47c2', 4.2, 2.3, 0, arch);
    box(9, 1, 0.6, '#ffd60a', 0, 4.7, 0, arch);
    const range = this.range = new THREE.Group();
    box(0.5, 2.2, 26, '#f7fbff', -18, 1.1, 0, range);
    for (let i = 0; i < 8; i++) box(0.12, 0.5, 2.2, '#10192b', -17.6, 1.5, -11 + i * 3.1, range);
    this.scene.add(arch, range);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.74, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd60a', transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
    this.scene.add(this.ring);
  }

  setRace(race, look) {
    this.race = race;
    this.bibColor = look; // (skier) => Farbe des Leibchens
    this.paths = new Map([[race.track, new Path(race.track, race.def.laps + 1)], [race.penalty, new Path(race.penalty, 7)]]);
    this.eye = null;
  }

  resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1;
    this.renderer.setPixelRatio(this.quality);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w > h ? 48 : 62;
    this.camera.updateProjectionMatrix();
  }

  /** Auf langsamen Geräten Auflösung und Schatten senken. */
  #adapt(dt) {
    this.slow = this.slow * 0.97 + dt * 0.03;
    if (this.slow > 0.028 && this.quality > 1) { this.quality = Math.max(1, this.quality - 0.5); this.slow = 0.016; this.resize(); }
    else if (this.slow > 0.034 && this.renderer.shadowMap.enabled) { this.renderer.shadowMap.enabled = false; this.slow = 0.016; }
  }

  draw(focus, dt, realDt = dt) {
    const { race } = this;
    if (!race || !focus) return;
    this.#adapt(realDt);
    const path = this.paths.get(focus.track), hw = focus.track.halfWidth;
    this.#layGround(path, focus, hw);
    this.#placeProps(path, focus, hw);
    this.#placeSkiers(path, focus, dt);
    this.#aim(path, focus, dt);
    this.renderer.render(this.scene, this.camera);
  }

  /** Querversatz begrenzen, damit sich das Gelände in engen Kurven innen nicht überschlägt. */
  #limit(off, curve) {
    const inner = curve * off > 0;
    const max = inner ? 0.88 / Math.max(1e-4, Math.abs(curve)) : 99;
    return Math.sign(off) * Math.min(Math.abs(off), max);
  }

  #layGround(path, focus, hw) {
    const k0 = Math.floor(path.index(focus.dist - BACK));
    if (this.k0 === k0 && this.groundPath === path) return;
    this.k0 = k0; this.groundPath = path;
    const { track } = path, { pos, col, rows } = this;
    const off = [ACROSS[0], ACROSS[1], ACROSS[2], -hw - 0.12, -hw, hw, hw + 0.12, ACROSS[7], ACROSS[8], ACROSS[9]];
    const point = [];
    for (let i = 0; i < rows; i++) {
      const k = Math.min(path.last, k0 + i), j = (((k - path.pre) % track.n) + track.n) % track.n;
      const cos = Math.cos(path.h[k]), sin = Math.sin(path.h[k]);
      point.push(off.map((o, c) => {
        const d = this.#limit(o, track.curve[j]);
        const side = Math.abs(o) > hw + 0.2 ? (Math.abs(d) - hw) * 0.07 + (rnd(j * 13 + c) - 0.35) * Math.min(1.5, Math.abs(d) * 0.07) : 0;
        return [path.x[k] + cos * d, path.y[k] + side, path.z[k] + sin * d];
      }));
    }
    let p = 0;
    const put = (v, c) => { pos[p] = v[0]; pos[p + 1] = v[1]; pos[p + 2] = v[2]; col[p] = c[0]; col[p + 1] = c[1]; col[p + 2] = c[2]; p += 3; };
    const snow = [0.93, 0.955, 1], edge = [0.06, 0.18, 0.62], a = [0.6, 0.73, 0.94], b = [0.66, 0.78, 0.97];
    for (let i = 0; i < rows - 1; i++) for (let c = 0; c < off.length - 1; c++) {
      const shade = c === 4 ? ((k0 + i) >> 1 & 1 ? a : b) : c === 3 || c === 5 ? edge : snow;
      const q = point[i], r = point[i + 1];
      put(q[c], shade); put(q[c + 1], shade); put(r[c], shade); put(r[c], shade); put(q[c + 1], shade); put(r[c + 1], shade);
    }
    this.ground.attributes.position.needsUpdate = true;
    this.ground.attributes.color.needsUpdate = true;
    this.ground.computeVertexNormals();
  }

  #placeProps(path, focus, hw) {
    const { track } = path, o = this.tmp, p = {};
    let tree = 0, net = [0, 0];
    const k0 = Math.floor(path.index(focus.dist - BACK));
    for (let i = 0; i < this.rows - 1; i++) {
      const k = Math.min(path.last, k0 + i), j = (((k - path.pre) % track.n) + track.n) % track.n;
      const s = (k - path.pre) * path.step, curve = track.curve[j];
      for (const side of [-1, 1]) {
        const seed = j * 7 + (side + 1) * 131 + (track.kind === 'penalty' ? 999 : 0);
        const stadium = track.kind === 'penalty' || j * track.step < 45 || j > track.n - 14;
        if (tree < MAX_TREES && rnd(seed) < (stadium ? 0.08 : 0.52)) {
          const want = side * (hw + 2.6 + rnd(seed + 1) * 13), d = this.#limit(want, curve);
          if (Math.abs(d) > hw + 1.8) {
            path.at(s, d, p);
            o.position.set(p.x, p.y + (Math.abs(d) - hw) * 0.07 - 0.3, p.z);
            o.rotation.set(0, rnd(seed + 2) * 6, 0); o.scale.setScalar(0.8 + rnd(seed + 3) * 0.9); o.updateMatrix();
            for (const t of this.trees) t.setMatrixAt(tree, o.matrix);
            tree++;
          }
        }
      }
      if (Math.abs(curve) > 1 / 42 && track.kind !== 'penalty') { // Fangnetze außen an engen Kurven
        const which = (k >> 1) & 1;
        if (net[which] < MAX_NETS) {
          path.at(s, -Math.sign(curve) * (hw + 0.7), p);
          o.position.set(p.x, p.y, p.z); o.rotation.set(0, -p.h, 0); o.scale.set(1, 1, 1.12); o.updateMatrix();
          this.nets[which].setMatrixAt(net[which]++, o.matrix);
        }
      }
    }
    for (const t of this.trees) { t.count = tree; t.instanceMatrix.needsUpdate = true; }
    this.nets.forEach((m, i) => { m.count = net[i]; m.instanceMatrix.needsUpdate = true; });
    const main = track.kind === 'main';
    this.arch.visible = this.range.visible = main;
    if (main) {
      const gate = Math.round((focus.dist + FRONT / 2 - BACK) / track.length) * track.length;
      path.at(gate, 0, p); this.arch.position.set(p.x, p.y, p.z); this.arch.rotation.y = -p.h;
      path.at(gate + 22, 0, p); this.range.position.set(p.x, p.y, p.z); this.range.rotation.y = -p.h;
    }
  }

  #placeSkiers(path, focus, dt) {
    const { race } = this, L = path.track.length, near = [];
    for (const sk of race.skiers) {
      if (sk.track !== focus.track || (sk.state !== 'ski' && sk.state !== 'fallen' && !(sk === focus && sk.state !== 'done'))) continue;
      let rel = sk === focus ? 0 : (((sk.dist - focus.dist) % L) + L) % L;
      if (rel > L - BACK) rel -= L;
      if (sk !== focus && (rel < -BACK || rel > FRONT)) continue;
      near.push([rel, sk]);
    }
    near.sort((a, b) => Math.abs(a[0]) - Math.abs(b[0]));
    near.length = Math.min(near.length, MAX_MODELS);
    // Modelle bleiben ihrem Athleten zugeordnet, sonst springt die Laufbewegung
    const wanted = new Set(near.map((n) => n[1]));
    for (const m of this.models) if (!wanted.has(m.sk)) { m.sk = null; m.group.visible = false; }
    const p = {};
    for (const [rel, sk] of near) {
      let m = this.models.find((x) => x.sk === sk) ?? this.models.find((x) => !x.sk);
      if (!m) { m = new SkierModel(this.scene); this.models.push(m); }
      m.sk = sk;
      m.group.visible = true;
      m.dress(sk, this.bibColor(sk));
      path.at(focus.dist + rel, sk.d, p);
      m.group.position.set(p.x, p.y, p.z);
      m.pose(sk, dt);
      m.group.rotation.set(Math.atan(path.track.gradeAt(sk.dist)), -p.h, m.lie * 1.35);
      if (sk === focus) this.ring.position.set(p.x, p.y + 0.06, p.z);
    }
  }

  #aim(path, focus, dt) {
    const p = path.at(focus.dist, 0, {}), a = path.at(focus.dist - 5.4, focus.d * 0.75, {}), b = path.at(focus.dist + 9, focus.d * 0.35, {});
    const want = { x: a.x, y: Math.max(a.y + 3.1, p.y + 2.5), z: a.z };
    if (!this.eye || this.eyePath !== path || Math.hypot(want.x - this.eye.x, want.z - this.eye.z) > 25) {
      this.eye = want; this.look.set(b.x, b.y + 0.7, b.z); this.eyePath = path;
    }
    const k = 1 - Math.exp(-dt * 14), kl = 1 - Math.exp(-dt * 9);
    for (const c of 'xyz') this.eye[c] += (want[c] - this.eye[c]) * k;
    this.look.x += (b.x - this.look.x) * kl; this.look.y += (b.y + 0.7 - this.look.y) * kl; this.look.z += (b.z - this.look.z) * kl;
    this.camera.position.set(this.eye.x, this.eye.y, this.eye.z);
    this.camera.lookAt(this.look);
    this.sun.position.set(p.x - 14, p.y + 24, p.z + 8);
    this.sun.target.position.set(p.x, p.y, p.z);
    for (const m of this.mountains) m.position.set(p.x + m.userData.x, p.y * 0.6 + m.userData.y, p.z + m.userData.z);
    this.far.position.set(p.x, p.y - 9, p.z);
  }

  dispose() { this.renderer.dispose(); }
}
