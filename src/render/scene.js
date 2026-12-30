import * as THREE from '../../vendor/three.module.min.js';
import { SkierModel } from './skier.js';
import { THEMES } from './themes.js';
import { World } from './world.js';

/**
 * Darstellung eines Rennens. Liest nur den Rennzustand und verändert ihn nie.
 * draw(focus, dt, { shot }): shot = 'chase' | 'intro' | 'range' | 'aim' | 'finish'
 */
const MAX_MODELS = 18, NEAR_SHADOWS = 7, SPRAY = 220;

export class RaceScene {
  constructor(canvas) {
    this.canvas = canvas;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.02;
    this.quality = Math.min(window.devicePixelRatio || 1, 2);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 0.5, 0.1, 480);
    this.models = []; this.lanes = new Map(); this.eye = new THREE.Vector3(); this.look = new THREE.Vector3();
    this.slow = 0.016; this.fov = 60; this.clock = 0;
    this.resize();
  }

  setRace(race, bibColor) {
    this.race = race; this.bibColor = bibColor;
    const T = this.theme = THEMES[race.venueKey] ?? THEMES.hochfilzen, sc = this.scene;
    sc.background = new THREE.Color(T.horizon);
    sc.fog = new THREE.Fog(T.fog, T.near, T.far);
    sc.add(new THREE.HemisphereLight(T.sky, T.ground, T.ambient));
    const sun = this.sun = new THREE.DirectionalLight(T.sun, T.sunPower);
    sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536);
    Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 26, bottom: -18, near: 1, far: 90 });
    sun.shadow.bias = -0.0012; sun.shadow.normalBias = 0.03;
    sc.add(sun, sun.target);
    this.world = new World(sc, race, T);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.66, 0.76, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd60a', transparent: true, opacity: 0.85 }));
    sc.add(this.ring);
    const pos = new Float32Array(SPRAY * 3).fill(-999);
    this.spray = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)), new THREE.PointsMaterial({ color: '#ffffff', size: 0.11, transparent: true, opacity: 0.85 }));
    this.spray.frustumCulled = false; this.puffs = Array.from({ length: SPRAY }, () => ({ life: 0, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0 })); this.nextPuff = 0;
    sc.add(this.spray);
    this.snap = true;
  }

  resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1;
    this.renderer.setPixelRatio(this.quality);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.wide = w > h;
    this.camera.updateProjectionMatrix();
  }

  /** Auf langsamen Geräten Auflösung und Schatten senken. */
  #adapt(dt) {
    this.slow = this.slow * 0.97 + dt * 0.03;
    if (this.slow > 0.027 && this.quality > 1) { this.quality = Math.max(1, this.quality - 0.5); this.slow = 0.016; this.resize(); }
    else if (this.slow > 0.034 && this.renderer.shadowMap.enabled) { this.renderer.shadowMap.enabled = false; this.sun.castShadow = false; this.slow = 0.016; }
  }

  draw(focus, dt, { shot = 'chase', lane = null } = {}) {
    if (!this.race || !focus) return;
    this.#adapt(dt);
    this.clock += dt;
    this.#camera(focus, dt, shot);
    this.world.update(this.world.anchor(focus), dt, this.camera);
    this.#targets();
    this.#skiers(focus, dt, shot);
    this.#spray(dt);
    this.renderer.render(this.scene, this.camera);
  }

  /** Treffer auf den Scheiben aller besetzten Bahnen. */
  #targets() {
    for (const [lane, sk] of this.lanes) if (!sk.series || sk.lane !== lane) { this.lanes.delete(lane); this.world.showTargets(lane, null); }
    for (const sk of this.race.skiers) {
      if (!sk.series || sk.via.phase !== 'mat' || (this.lanes.has(sk.lane) && this.lanes.get(sk.lane) !== sk)) continue;
      const n = sk.series.shots.length;
      if (this.lanes.get(sk.lane) !== sk || sk.shown !== n) { this.lanes.set(sk.lane, sk); sk.shown = n; this.world.showTargets(sk.lane, sk.series.hits); }
    }
  }

  #place(sk, focus, out) {
    const w = this.world;
    if (sk.state === 'range') {
      const g = sk.via;
      w.path.at(w.gate + g.s, g.d, out);
      out.h += g.h; if (g.phase === 'mat') out.y += 0.1;
      return out;
    }
    if (sk.track === w.track) {
      const L = w.track.length, a = w.anchor(focus);
      let rel = (((sk.dist - a) % L) + L) % L;
      if (rel > L - 30) rel -= L;
      out.rel = rel;
      return w.path.at(a + rel, sk.d, out);
    }
    out.rel = w.gate + w.loop.s - w.anchor(focus);
    return w.locate(sk.track, Math.round(w.gate / w.track.length), sk.dist, sk.d, out);
  }

  #skiers(focus, dt, shot) {
    const near = [], cam = this.camera.position, own = this.#place(focus, focus, {}), mine = Math.hypot(own.x - cam.x, own.z - cam.z);
    for (const sk of this.race.skiers) {
      const me = sk === focus;
      if (sk.state === 'done' ? !me && this.race.time - sk.finish > 4 : sk.state === 'waiting' && !me && !(this.race.massed && this.race.time + 5 > sk.startTime)) continue;
      const p = this.#place(sk, focus, {});
      if (sk.state === 'done') this.world.path.at(this.world.anchor(focus) - focus.dist + sk.dist + Math.min(9, (this.race.time - sk.finish) * 3), sk.d, p);
      const far = Math.hypot(p.x - cam.x, p.z - cam.z);
      const least = shot === 'intro' ? 2.2 : shot === 'range' ? (sk.state === 'range' && sk.via.phase === 'mat' ? 3.4 : 7) : shot === 'chase' ? mine - 0.5 : 3.4;
      if (!me && far < least) continue; // steht zwischen Kamera und eigenem Athleten
      if (!me && (far > 135 || (p.rel !== undefined && (p.rel < -30 || p.rel > 135)))) continue;
      near.push([me ? -1 : far, sk, p]);
    }
    near.sort((a, b) => a[0] - b[0]);
    near.length = Math.min(near.length, MAX_MODELS);
    const wanted = new Set(near.map((n) => n[1]));
    for (const m of this.models) if (!wanted.has(m.sk)) { m.sk = null; m.group.visible = false; }
    this.ring.visible = false;
    near.forEach(([, sk, p], i) => {
      let m = this.models.find((x) => x.sk === sk) ?? this.models.find((x) => !x.sk);
      if (!m) { m = new SkierModel(this.scene); this.models.push(m); }
      const fresh = m.sk !== sk;
      m.sk = sk;
      m.group.visible = !(sk === focus && shot === 'aim');
      m.dress(sk, this.bibColor(sk));
      m.shadows(i < NEAR_SHADOWS);
      m.group.position.set(p.x, p.y, p.z);
      const onMat = sk.state === 'range' && sk.via.phase === 'mat', s = sk.series;
      if (onMat && sk !== focus && this.lanes.get(sk.lane) !== sk) { m.group.visible = false; return; } // Bahn ist doppelt belegt
      const pose = sk.state === 'done' ? 'cheer' : sk.state !== 'range' ? undefined
        : onMat ? (this.race.time - sk.via.since < 0.7 || s.leaveAt != null ? 'stand' : s.position === 'prone' ? 'prone' : 'standing')
        : sk.via.phase === 'in' && sk.via.path.length - sk.via.x < 5 ? 'stand' : 'skate';
      m.pose(sk, fresh ? 0 : dt, pose);
      const slope = sk.state === 'range' || sk.track !== this.world.track ? 0 : Math.atan(sk.track.gradeAt(sk.dist));
      m.group.rotation.set(slope, -p.h, m.lie * 1.35 * (sk.d > 0 ? 1 : -1));
      if (sk === focus && shot === 'chase') { this.ring.visible = true; this.ring.position.set(p.x, p.y + 0.05, p.z); }
      if (sk.state === 'ski' && i < 8 && (sk.braking || sk.ctl?.brake > 0.2 || sk.demand > 0.75) && sk.v > 5) this.#puff(p, sk, 2);
      else if (sk.state === 'ski' && i < 4 && sk.v > 9 && Math.random() < 0.35) this.#puff(p, sk, 1);
      else if (sk.state === 'fallen' && sk.upAt - this.race.time > 2.3) this.#puff(p, sk, 5);
    });
  }

  #puff(p, sk, n) {
    for (let i = 0; i < n; i++) {
      const q = this.puffs[this.nextPuff = (this.nextPuff + 1) % SPRAY], a = Math.random() * 6.28;
      Object.assign(q, { life: 0.5 + Math.random() * 0.4, x: p.x + Math.cos(a) * 0.3, y: p.y + 0.08, z: p.z + Math.sin(a) * 0.3, vx: Math.cos(a) * 1.2 + Math.sin(p.h) * sk.v * 0.45, vy: 1 + Math.random() * 1.6, vz: Math.sin(a) * 1.2 - Math.cos(p.h) * sk.v * 0.45 });
    }
  }
  #spray(dt) {
    const a = this.spray.geometry.attributes.position;
    this.puffs.forEach((q, i) => {
      if (q.life > 0) { q.life -= dt; q.vy -= 5 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.life <= 0) q.y = -999; }
      a.setXYZ(i, q.x, q.y, q.z);
    });
    a.needsUpdate = true;
  }

  #camera(focus, dt, shot) {
    const w = this.world, eye = V1, look = V2, base = this.wide ? 46 : 60;
    let fov = base + Math.min(9, Math.max(0, focus.v - 6) * 1.1), stiff = 14, softLook = 9;
    if (shot === 'range' || shot === 'aim') {
      const gate = Math.round(w.anchor(focus) / w.track.length) * w.track.length, s = w.laneS(focus.lane), prone = focus.series?.position !== 'standing';
      if (shot === 'range') {
        const a = w.path.at(gate + s + 3.2, w.mat + 4.2, {}), b = w.path.at(gate + s - 0.4, w.mat - 2.5, {});
        eye.set(a.x, a.y + (prone ? 1.7 : 2.3), a.z); look.set(b.x, b.y + (prone ? 0.5 : 1.15), b.z); fov = this.wide ? 40 : 54; stiff = 5; softLook = 6;
      } else {
        const a = w.path.at(gate + s, w.mat + 0.4, {}), b = w.path.at(gate + s, w.targets, {});
        eye.set(a.x, a.y + (prone ? 0.62 : 1.6), a.z); look.set(b.x, b.y + 0.35, b.z); fov = this.wide ? 13 : 21; stiff = 40; softLook = 40;
      }
    } else {
      const at = (ds, d) => w.locate(focus.track, focus.lap, focus.dist + ds, d, {});
      const p = at(0, focus.d);
      if (shot === 'intro' || shot === 'finish') {
        // Fahrt von schräg vorne nach hinten, über Köpfe und Banden hinweg
        this.introAt = shot === 'intro' ? (this.introAt ?? this.clock) : this.introAt;
        const t = Math.min(1, (this.clock - (this.introAt ?? 0)) / 3.2), a = p.h + 2.75 * (1 - t), r = 4.6;
        eye.set(p.x - Math.sin(a) * r, p.y + 1.9 + Math.sin(t * Math.PI) * 1.5, p.z + Math.cos(a) * r); look.set(p.x, p.y + 1.1, p.z);
        if (shot === 'finish') { eye.set(p.x + Math.sin(p.h + 0.4) * 8.5, p.y + 1.5, p.z - Math.cos(p.h + 0.4) * 8.5); }
        fov = base - 8; stiff = 4; softLook = 6;
      } else {
        if (focus.state === 'range') { // Einfahrt und Ausfahrt am Schießstand
          const g = focus.via, q = w.path.at(w.anchor(focus), g.d, {}), h = q.h + (g.phase === 'mat' ? 0 : g.h);
          eye.set(q.x - Math.sin(h) * 5.2, q.y + 2.9, q.z + Math.cos(h) * 5.2); look.set(q.x + Math.sin(h) * 6, q.y + 0.9, q.z - Math.cos(h) * 6);
          stiff = 5; softLook = 5;
        } else {
          const back = focus.track.kind === 'penalty' ? 4.4 : 5.1, down = focus.state === 'fallen', a = at(-back, down ? focus.d * 0.35 : focus.d * 0.95), b = at(down ? 1.5 : focus.track.kind === 'penalty' ? 3 : 8.5, focus.d * 0.8);
          eye.set(a.x, Math.max(a.y + 2.75, p.y + 2.3), a.z); look.set(b.x, b.y + 0.95, b.z);
          this.settle = Math.min(1, (this.settle ?? 1) + dt / 1.5); // nach dem Schießstand weich zurück
          stiff = 5 + 9 * this.settle; softLook = 5 + 4 * this.settle;
        }
        if (focus.state === 'range') this.settle = 0;
      }
    }
    if (this.snap || this.shot !== shot && (shot === 'aim' || this.shot === 'aim') || eye.distanceTo(this.eye) > 40) { this.eye.copy(eye); this.look.copy(look); this.fov = fov; this.snap = false; }
    this.shot = shot;
    this.eye.lerp(eye, 1 - Math.exp(-dt * stiff)); this.look.lerp(look, 1 - Math.exp(-dt * softLook));
    this.fov += (fov - this.fov) * (1 - Math.exp(-dt * 3));
    if (Math.abs(this.camera.fov - this.fov) > 0.01) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); }
    this.camera.position.copy(this.eye); this.camera.lookAt(this.look);
    const c = shot === 'chase' || shot === 'range' ? this.look : this.eye, [sx, sy, sz] = this.theme.sunPos;
    this.sun.position.set(c.x + sx, c.y + sy, c.z + sz); this.sun.target.position.copy(c);
  }

  dispose() { this.world?.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss(); }
}
const V1 = new THREE.Vector3(), V2 = new THREE.Vector3();
