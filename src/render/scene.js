import * as THREE from '../../vendor/three.module.min.js';
import { SkiTrails } from './trails.js';
import { SkierModel } from './skier.js';
import { THEMES } from './themes.js';
import { canvasTexture } from './textures.js';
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
    sc.fog = new THREE.Fog(T.fog, T.near, T.far * 1.55);
    this.fill = new THREE.HemisphereLight(T.sky, T.ground, T.ambient);
    sc.add(this.fill);
    const sun = this.sun = new THREE.DirectionalLight(T.sun, T.sunPower);
    sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536);
    Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 26, bottom: -18, near: 1, far: 90 });
    sun.shadow.bias = -0.0012; sun.shadow.normalBias = 0.03;
    sc.add(sun, sun.target);
    this.world = new World(sc, race, T);
    this.trails = new SkiTrails(this.world.root);
    // Kontakt zum Schnee bleibt auch bei abgeschalteter Schattenkarte sichtbar.
    const soft = canvasTexture(64, 64, (ctx) => {
      const fade = ctx.createRadialGradient(32, 32, 1, 32, 32, 32);
      fade.addColorStop(0, '#11274d99'); fade.addColorStop(1, '#11274d00');
      ctx.fillStyle = fade; ctx.fillRect(0, 0, 64, 64);
    });
    this.contacts = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.55, 2.45).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false }), NEAR_SHADOWS);
    this.contacts.frustumCulled = false;
    this.shadowPose = new THREE.Object3D();
    sc.add(this.contacts);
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
    // Durchziehende Schneeschauer. Die Wetterlage des Orts bestimmt die Grundbewölkung.
    const T = this.theme;
    const wave = 0.5 + 0.5 * Math.sin(this.clock * 0.096 + this.race.wind * 4);
    const weather = this.race.weather;
    const cover = !weather ? Math.min(1, T.snowfall * 0.82 + wave * 0.8)
      : weather.snow ? 0.62 + wave * 0.38 : weather.sky === 'Klar' ? wave * 0.24 : 0.42 + wave * 0.33;
    this.sun.intensity = T.sunPower * (1 - 0.59 * cover);
    this.fill.intensity = T.ambient * (1 + 0.13 * cover);
    this.world.update(dt, this.camera, cover);
    this.#targets();
    this.#skiers(focus, dt, shot);
    this.#spray(dt);
    this.renderer.render(this.scene, this.camera);
  }

  /** Treffer auf den Scheiben aller besetzten Bahnen. */
  #targets() {
    for (const [lane, sk] of this.lanes) if (!sk.series || sk.lane !== lane) { this.lanes.delete(lane); this.world.stadium.showTargets(lane, null); }
    for (const sk of this.race.skiers) {
      if (!sk.series || sk.via.phase !== 'mat' || (this.lanes.has(sk.lane) && this.lanes.get(sk.lane) !== sk)) continue;
      const n = sk.series.shots.length;
      if (this.lanes.get(sk.lane) !== sk || sk.shown !== n) { this.lanes.set(sk.lane, sk); sk.shown = n; this.world.stadium.showTargets(sk.lane, sk.series.hits); }
    }
  }

  #place(sk, out) {
    const w = this.world;
    if (sk.state === 'range') {
      const g = sk.via;
      out.x = g.d; out.y = g.phase === 'mat' ? 0.1 : 0.05; out.z = -g.s; out.h = g.h;
      return out;
    }
    if (sk.state === 'done') {
      // Kamera und Modell folgen derselben Auslaufkurve.
      const t = this.race.time - sk.finish, rest = 9 + (sk.bib % 6) * 2.1;
      out.x = sk.d + ((sk.bib % 3) - 1) * 0.6 * Math.min(1, t / 3);
      out.z = -rest * (1 - Math.exp(-t * 0.55));
      out.y = 0.05; out.h = 0;
      return out;
    }
    w.locate(sk.track, sk.dist, sk.d, out);
    if (sk.track === w.track) out.y += 0.032; // präparierte Spur liegt über dem Gelände
    return out;
  }

  #skiers(focus, dt, shot) {
    const near = [], cam = this.camera.position, own = this.#place(focus, {}), mine = Math.hypot(own.x - cam.x, own.z - cam.z), view = this.camera.getWorldDirection(new THREE.Vector3());
    for (const sk of this.race.skiers) {
      const me = sk === focus;
      if (sk.state === 'done' ? !me && this.race.time - sk.finish > 25 : sk.state === 'waiting' && !me && !(this.race.massed && this.race.time + 5 > sk.startTime)) continue;
      const p = this.#place(sk, {});
      const far = Math.hypot(p.x - cam.x, p.z - cam.z);
      const least = shot === 'intro' ? 2.2 : shot === 'range' ? (sk.state === 'range' && sk.via.phase === 'mat' ? 3.4 : 7) : shot === 'chase' ? mine - 0.5 : 3.4;
      if (!me && far < least) continue; // steht zwischen Kamera und eigenem Athleten
      if (!me && (far > 140 || (p.x - cam.x) * view.x + (p.z - cam.z) * view.z < -3)) continue;
      near.push([me ? -1 : far, sk, p]);
    }
    near.sort((a, b) => a[0] - b[0]);
    near.length = Math.min(near.length, MAX_MODELS);
    const wanted = new Set(near.map((n) => n[1]));
    for (const m of this.models) if (!wanted.has(m.sk)) { m.sk = null; m.group.visible = false; }
    this.contacts.count = 0;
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
      if (sk.track === this.world.track && sk.state === 'ski' && (sk === focus || i < 5)) {
        this.trails.trace(m, sk, this.world.path, this.race.time);
      }
      const slope = sk.state !== 'ski' && sk.state !== 'fallen' || sk.track !== this.world.track ? 0 : Math.atan(sk.track.gradeAt(sk.dist));
      m.group.rotation.set(slope, -p.h, m.lie * 1.35 * (sk.d > 0 ? 1 : -1));
      if (m.group.visible && i < NEAR_SHADOWS) {
        const pose = this.shadowPose;
        pose.position.set(p.x, p.y + 0.062, p.z);
        pose.rotation.set(slope, -p.h, 0, 'YXZ');
        pose.updateMatrix();
        this.contacts.setMatrixAt(this.contacts.count++, pose.matrix);
      }
      if (sk.state === 'ski' && i < 8 && (sk.braking || sk.ctl?.brake > 0.2 || sk.demand > 0.75) && sk.v > 5) this.#puff(p, sk, 2);
      else if (sk.state === 'ski' && i < 4 && sk.v > 9 && Math.random() < 0.35) this.#puff(p, sk, 1);
      else if (sk.state === 'fallen' && sk.upAt - this.race.time > 2.3) this.#puff(p, sk, 5);
    });
    this.contacts.instanceMatrix.needsUpdate = true;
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
      const st = w.stand, swing = shot === 'aim' ? ((focus.series?.view ?? 2) - 2) * 0.265 : 0, z = -st.laneS(focus.lane), prone = focus.series?.position !== 'standing';
      if (shot === 'range') { eye.set(st.mat + 4.3, prone ? 1.75 : 2.3, z - 3); look.set(st.mat - 2.5, prone ? 0.5 : 1.15, z + 0.4); fov = this.wide ? 40 : 54; stiff = 5; softLook = 6; }
      else { eye.set(st.mat - 2.3, prone ? 0.85 : 1.7, z); look.set(st.targets, 1.05, z - swing); fov = this.wide ? 13 : 21; stiff = 40; softLook = 40; }
    } else {
      const at = (ds, d) => w.locate(focus.track, focus.dist + ds, d, {});
      const p = this.#place(focus, {});
      if (shot === 'intro' || shot === 'finish') {
        // Vor dem Start vom Porträt in die Verfolgung, im Ziel seitlich mitfahren.
        if (shot === 'intro') {
          this.introAt ??= this.clock;
          const t = THREE.MathUtils.smoothstep(this.clock - this.introAt, 0.4, 3.1);
          const a = p.h + 2.85 * (1 - t), r = 2.85 + t * 2.35;
          eye.set(p.x - Math.sin(a) * r, p.y + 1.32 + t * 1.3 + Math.sin(t * Math.PI) * 1.2, p.z + Math.cos(a) * r);
          look.set(p.x, p.y + 1.1, p.z);
          fov = base - 16 + 13 * t;
        } else {
          const t = THREE.MathUtils.smoothstep(this.race.time - focus.finish, 0, 4.7);
          const side = focus.d > 0 ? -1 : 1;
          eye.set(p.x + side * (3.1 - t * 2.4), p.y + 1.05 + t * 0.4, p.z - 4.6 + t * 1.4);
          look.set(p.x, p.y + 1.1, p.z);
          fov = base - 12;
        }
        stiff = 9; softLook = 10;
      } else {
        if (focus.state === 'range') { // Einfahrt und Ausfahrt am Schießstand
          const g = focus.via, q = p, h = g.phase === 'mat' ? 0 : g.h;
          eye.set(q.x - Math.sin(h) * 5.2, q.y + 2.9, q.z + Math.cos(h) * 5.2); look.set(q.x + Math.sin(h) * 6, q.y + 0.9, q.z - Math.cos(h) * 6);
          stiff = 5; softLook = 5;
        } else {
          const back = focus.track.kind === 'penalty' ? 4.6 : 5.65, down = focus.state === 'fallen', a = at(-back, down ? focus.d * 0.35 : focus.d * 0.95), b = at(down ? 1.5 : focus.track.kind === 'penalty' ? 1.6 : 8.5, focus.d * 0.8);
          eye.set(a.x, Math.max(a.y + 2.62, p.y + 2.18), a.z);
          // Den Blick durch die Kurve führen, ohne den Läufer aus der Bildmitte zu verlieren.
          const follow = this.wide || focus.track.kind === 'penalty' ? 0 : 0.39;
          look.set(b.x + (p.x - b.x) * follow, b.y + 0.35 + (p.y - b.y + 0.92) * follow, b.z + (p.z - b.z) * follow);
          this.settle = Math.min(1, (this.settle ?? 1) + dt / 1.5); // nach dem Schießstand weich zurück
          stiff = 5 + 9 * this.settle; softLook = 5 + 4 * this.settle;
        }
        if (focus.state === 'range') this.settle = 0;
      }
    }
    if (this.snap || this.shot !== shot && (shot === 'aim' || this.shot === 'aim' || shot === 'finish') || eye.distanceTo(this.eye) > 40) { this.eye.copy(eye); this.look.copy(look); this.fov = fov; this.snap = false; }
    this.shot = shot;
    this.eye.lerp(eye, 1 - Math.exp(-dt * stiff)); this.look.lerp(look, 1 - Math.exp(-dt * softLook));
    this.fov += (fov - this.fov) * (1 - Math.exp(-dt * 3));
    if (Math.abs(this.camera.fov - this.fov) > 0.01) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); }
    this.camera.position.copy(this.eye); this.camera.lookAt(this.look);
    const c = shot === 'chase' || shot === 'range' ? this.look : this.eye, [sx, sy, sz] = this.theme.sunPos;
    this.sun.position.set(c.x + sx, c.y + sy, c.z + sz); this.sun.target.position.copy(c);
  }

  dispose() { this.contacts.material.map.dispose(); this.contacts.material.dispose(); this.contacts.geometry.dispose(); this.contacts.dispose(); this.world?.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss(); }
}
const V1 = new THREE.Vector3(), V2 = new THREE.Vector3();
