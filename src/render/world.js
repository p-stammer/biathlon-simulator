import * as THREE from '../../vendor/three.module.min.js';
import { ball, box, cone, merge, paint, part, rnd, tube } from './geo.js';
import { SITES } from './themes.js';
import { NATIONS } from '../data/roster.js';
import { Ground, Path, ribbon } from './ground.js';
import { JACKETS, Stadium } from './stadium.js';
import { pisteTexture, snowTexture, textTexture } from './textures.js';

const CHUNK = 80; // Bewuchs in Kacheln, damit nur Sichtbares gezeichnet wird
const shadeOf = (hex) => new THREE.Color(hex).multiplyScalar(0.72);
const noise = (x, z) => { // weiches Rauschen 0..1
  const i = Math.floor(x), k = Math.floor(z), u = x - i, v = z - k, s = (t) => t * t * (3 - 2 * t), r = (a, b) => rnd(a * 57 + b * 131);
  const a = r(i, k) + (r(i + 1, k) - r(i, k)) * s(u), b = r(i, k + 1) + (r(i + 1, k + 1) - r(i, k + 1)) * s(u);
  return a + (b - a) * s(v);
};

/** Die ganze Runde als feste Landschaft: Gelände, Bahn, Bewuchs, Zuschauer, Stadion und Himmel. */
export class World {
  constructor(scene, race, theme) {
    Object.assign(this, { scene, race, theme, track: race.track, stand: race.stand, hw: race.track.halfWidth, time: 0 });
    this.site = SITES[race.venueKey];
    this.root = new THREE.Group();
    scene.add(this.root);
    this.path = new Path(race.track);
    this.ground = new Ground(race.track, race.stand, theme, noise);
    this.hillMarkers = race.track.terrain.climbs.map(({ start, max }) => {
      // Markierung vorziehen, wenn an gleicher Stelle ein Zeitnahmetor steht.
      const gate = race.checkpoints.slice(0, 2).find((cp) => Math.abs(cp.dist - start) < 5);
      return { distance: gate ? gate.dist - 6 : start, max };
    });
    this.#surface();
    this.#sky();
    this.#scatter();
    this.#bridge();
    this.#timingGates();
    this.#hillSigns();
    this.stadium = new Stadium(this.root, race, theme, this.ground);
  }

  #surface() {
    const { theme: T, path, hw, track } = this;
    const snow = snowTexture();
    const land = new THREE.Mesh(this.ground.geometry(T), new THREE.MeshLambertMaterial({ vertexColors: true, map: snow }));
    land.receiveShadow = true;
    const map = pisteTexture(T.snow);
    const rows = [];
    for (let i = 0; i <= track.n; i++) rows.push(path.at(i * track.step, 0, {}));
    const piste = new THREE.Mesh(ribbon(rows, hw + 0.3, 0.03, 8), new THREE.MeshLambertMaterial({ map }));
    piste.receiveShadow = true;
    const far = new THREE.Mesh(new THREE.CircleGeometry(520, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: T.fog, fog: false }));
    far.position.set(this.ground.cx, this.ground.low - 9, this.ground.cz);
    this.root.add(land, piste, far);
  }

  /** Bewaldete Hügelkette am Horizont, damit die Landschaft nicht abrupt endet. */
  #treeline(group) {
    const T = this.theme, g = [], col = [], n = 480, tint = new THREE.Color(T.trees.larch ? '#5d6b52' : '#214065'), haze = new THREE.Color(T.fog), c = new THREE.Color();
    for (let ring = 0; ring < 2; ring++) {
      const R = 250 - ring * 28, h = (i) => { const k = i % n; return 9 + ring * -3 + noise(k * 0.11 + ring * 40, 3) * 26 + rnd(k + ring * 300) * 3.2; };
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, p = (q, y) => [Math.sin(q) * R, y, Math.cos(q) * R];
        const A = p(a, -30), B = p(b, -30), C = p(a, h(i)), D = p(b, h(i + 1));
        g.push(...A, ...C, ...B, ...B, ...C, ...D);
        for (const y of [0, 1, 0, 0, 1, 1]) { c.copy(tint).lerp(haze, y ? 0.56 - ring * 0.17 : 0.95); col.push(c.r, c.g, c.b); }
      }
    }
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(g, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    group.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide })));
  }

  #sky() {
    const T = this.theme, group = this.backdrop = new THREE.Group();
    this.#treeline(group);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(390, 24, 14), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(T.top) }, low: { value: new THREE.Color(T.horizon) }, glow: { value: new THREE.Color(T.sun) }, sun: { value: new THREE.Vector3(...T.sunPos).setZ(-Math.abs(T.sunPos[2]) * 3).normalize() }, power: { value: T.stars ? 0.12 : 0.65 } },
      vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform vec3 top, low, glow, sun;
        uniform float power;
        varying vec3 v;
        void main(){
          vec3 n = normalize(v);
          float h = clamp(n.y * 2.6, 0.0, 1.0);
          vec3 c = mix(low, top, smoothstep(0.0, 1.0, h));
          float s = max(dot(n, sun), 0.0);
          c += glow * (pow(s, 12.0) * 0.45 + pow(s, 170.0) * 0.8 + smoothstep(0.9994, 0.9996, s) * 3.0) * power;
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    dome.renderOrder = -10;
    this.sky = dome.material.uniforms;
    this.clearSky = this.sky.top.value.clone();
    this.overcast = new THREE.Color(T.fog);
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
    // Ein Puffer für alle Schauer, die sichtbare Flockenzahl wechselt stufenlos.
    {
      const n = 1100, p = new Float32Array(n * 3).map((_, i) => rnd(i * 3.3) * 40 - 20);
      this.flakes = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(p, 3)), new THREE.PointsMaterial({ color: '#ffffff', size: 0.075, transparent: true, opacity: 0.90, depthWrite: false }));
      this.flakes.frustumCulled = false;
      this.root.add(this.flakes);
    }
  }

  /** Alles in der Landschaft: Wälder, offene Wiesen, Fanhügel am Anstieg, Netze in Kurven. */
  #scatter() {
    const { track, hw, theme: T, path, ground, stand } = this, items = {}, o = new THREE.Object3D(), tint = new THREE.Color();
    const put = (type, x, y, z, rot, scale, color) => { const key = `${type}|${Math.floor(x / CHUNK)}|${Math.floor(z / CHUNK)}`; (items[key] ??= []).push([x, y, z, rot, scale, color]); };
    const p = {};
    const add = (type, s, d, scale = 1, rot = 0, color = null) => {
      path.at(s, d, p);
      if (Math.abs(d) > hw + 0.1 && ground.dist(p.x, p.z) < Math.min(Math.abs(d) - 0.7, hw + 1.1)) return; // läge auf einem anderen Teil der Strecke
      put(type, p.x, Math.abs(d) < hw + 1 ? p.y : ground.height(p.x, p.z), p.z, rot - p.h, scale, color);
    };
    const mixTree = (r) => { let sum = 0; for (const k in T.trees) { sum += T.trees[k]; if (r < sum) return k; } return 'spruce'; };
    const step = track.step, zoneLen = 58 / step, quiet = (s) => (s < stand.ahead + 6 || s > track.length - stand.back - 4);
    const zones = [];
    for (let j = 0; j < track.n; j++) {
      const s = j * step, g = track.grade[j], curve = track.curve[j];
      const timing = Math.abs(s - track.length / 3) < 3 || Math.abs(s - track.length * 2 / 3) < 3;
      const hillSign = this.hillMarkers.some((hill) => Math.abs(hill.distance - s) < 3);
      const zone = quiet(s) || timing || hillSign ? 'stadium' : g > 0.055 ? 'climb' : rnd(Math.floor(j / zoneLen) * 17 + 5) < 0.62 ? 'forest' : 'meadow';
      zones.push(zone);
      const fan = (d, n) => { for (let k = 0; k < n; k++) add('fan', s + rnd(j + k * 9) * step, d + (rnd(j * 31 + k * 7 + d) - 0.5) * 1.6, 0.92 + rnd(j + k * 3) * 0.16, (d > 0 ? 1.57 : -1.57) + (rnd(j * 5 + k) - 0.5), JACKETS[Math.floor(rnd(j * 3 + k * 11 + d) * JACKETS.length)]); };
      if (zone !== 'stadium') for (const sd of [-1, 1]) {
        const seed = j * 7 + (sd + 1) * 131, r = rnd(seed);
        const feature = this.site.feature;
        if (j % 23 === (sd < 0 ? 6 : 17) && zone !== 'climb') {
          const offset = feature === 'hut' ? 10 : feature === 'flag' ? 2 : 4;
          add(feature, s, sd * (hw + offset), 1, sd * -1.57, feature === 'flag' ? this.site.accent : null);
        }
        if (zone === 'forest' && j % 4 === 1) add('drift', s, sd * (hw + 1.7), 0.6 + rnd(seed + 47) * 0.7);

        if (zone === 'forest' && r < T.density * 0.75) add(mixTree(rnd(seed + 9)), s, sd * (hw + 2.4 + rnd(seed + 1) ** 1.3 * 10), 0.85 + rnd(seed + 3) * 0.95, rnd(seed + 2) * 6);
        if (zone === 'meadow') {
          if (r > 0.97 || (T.village && r > 0.9)) add('hut', s, sd * (hw + 11 + rnd(seed + 1) * 16), 0.9 + rnd(seed + 2) * 0.5, sd * -1.57 + (rnd(seed + 6) - 0.5));
          if (j % 2 === 0) add('fence', s, sd * (hw + 4.6));
        }
        if (zone === 'climb') {
          if (rnd(seed + 21) < T.crowd) fan(sd * (hw + 2), 2);
          if (rnd(seed + 22) < T.crowd * 0.6) fan(sd * (hw + 3.6), 2);
          if (rnd(seed + 5) < 0.16) add('flag', s, sd * (hw + 1.6), 1, rnd(seed) * 0.6, Object.values(NATIONS)[Math.floor(rnd(seed + 8) * 22)].color);
        }
        if (T.lamps && j % 11 === (sd > 0 ? 0 : 5)) add('lamp', s, sd * (hw + 1.3), 1, sd > 0 ? Math.PI : 0);
        if (j % 9 === 0) add('pole', s, sd * (hw + 0.55));
        if (rnd(seed + 44) > 0.985) add('gun', s, sd * (hw + 3.4), 1, -sd);
      }
      if (zone !== 'stadium' && Math.abs(curve) > 1 / 42) {
        const d = -Math.sign(curve) * (hw + 0.95);
        add(j >> 1 & 1 ? 'netA' : 'netB', s, d);
        if (j % 3 === 0) add('arrow', s, d + Math.sign(d) * 0.7, 1, curve > 0 ? 0 : Math.PI);
      }
    }
    // Wälder in der Fläche
    const [x0, z0, x1, z1] = ground.box, cell = Math.max(5.2, Math.sqrt(((x1 - x0) * (z1 - z0)) / 5200));
    for (let x = x0 + 4, a = 0; x < x1 - 4; x += cell, a++) for (let z = z0 + 4, b = 0; z < z1 - 4; z += cell, b++) {
      const seed = a * 911 + b * 37, qx = x + rnd(seed) * cell, qz = z + rnd(seed + 1) * cell, out = ground.dist(qx, qz) - hw;
      const wood = noise(qx / 38, qz / 38) + (out > 34 ? 0.16 : 0) + T.density * 0.3;
      if (out < 7 || ground.arena(qx, qz) > 0.02 || wood < 0.62 || rnd(seed + 2) > 0.35 + T.density * 0.6) continue;
      put(mixTree(rnd(seed + 3)), qx, ground.height(qx, qz), qz, rnd(seed + 4) * 6, 0.9 + rnd(seed + 5) * 1.15);
    }
    const S = (r, h, y, c) => part(cone(r, h), (x, py) => (py < -h * 0.3 ? shadeOf(c) : c), [0, y, 0]);
    const trunk = (h = 1.5, r = 0.2, c = '#6b4a36') => part(tube(r * 0.8, r, h, 6), c, [0, h / 2 - 0.4, 0]);
    // Unregelmäßige Astkränze mit kalten Schatten und kurzen Schneekanten.
    const fir = (height, radius, bare, white) => {
      const parts = [trunk(height * 0.87, 0.13, '#493e44')];
      const rings = 6, rise = (height - bare) / rings;
      for (let i = 0; i < rings; i++) {
        const r = radius * (1 - 0.136 * i), h = rise * (i === rings - 1 ? 1.7 : 2.3);
        const y = bare + rise * i, angle = i * 2.4;
        const crown = (offset, scale, color) => {
          const g = cone(r * scale, h * scale, 10), a = g.attributes.position;
          for (let j = 0; j < a.count; j++) {
            if (a.getY(j) > 0) continue;
            const key = Math.round(a.getX(j) * 40) + i * 71;
            const k = 0.76 + rnd(key) * 0.34;
            a.setXYZ(j, a.getX(j) * k, -h * scale / 2 + rnd(key + 3) * rise * 0.36, a.getZ(j) * k);
          }
          parts.push(part(g, color, [0, y + h * scale / 2 + offset, 0], [0, angle, 0]));
        };
        crown(0, 1, ['#102e40', '#103c49', '#154955', '#18505b', '#1d5861', '#256167'][i]);
        if (white) crown(h * 0.23, 0.88, i < 2 ? '#abc5df' : '#e1efff');
      }
      return parts;
    };
    const G = {
      drift: [part(ball(1), (x, y) => y < 0.23 ? '#abc3dc' : '#f6faff', [0,-0.1,0], [0,0,0], [0.95,0.54,1.9])],
      rock: [0,1,2].flatMap((i) => [
        part(ball(1,0), '#5f6b76', [i-1,0,-0.2*i], [0,i,0], [1.4,1+i*0.45,1.25]),
        part(ball(1,0), '#eaf3ff', [i-1,0.7+i*0.33,-0.2*i], [0,i,0], [1.22,0.52+i*0.11,1.12]),
      ]),
      logs: [0,1,2,3,4,5].flatMap((i) => {
        const x = [-0.57,0,0.57,-0.285,0.285,0][i], y = [0.2,0.2,0.2,0.67,0.67,1.14][i];
        return [part(tube(0.28,0.28,2.9), '#573629', [x,y,0], [1.57,0,0]),
          part(tube(0.23,0.23,2.92), '#dfa876', [x,y,0], [1.57,0,0]),
          part(ball(1,0), '#f4faff', [x,y+0.21,0], [0,0,0], [0.35,0.22,1.7])];
      }),
      spruce: fir(6.6, 1.6, 0.65, false),
      snowy: fir(5.8, 1.55, 0.7, true),
      pine: fir(7, 1.45, 2.1, false),
      birch: [part(tube(0.07, 0.12, 4.8, 6), (x, y) => (rnd(Math.round(y * 3)) > 0.75 ? '#3a3a40' : '#f1efe9'), [0, 2, 0]), ...[0, 1, 2, 3, 4].map((i) => part(tube(0.02, 0.04, 1.6, 4), '#7d6a63', [Math.sin(i * 2.5) * 0.45, 2.9 + i * 0.42, Math.cos(i * 2.5) * 0.45], [Math.cos(i * 2.5) * 0.7, 0, -Math.sin(i * 2.5) * 0.7])), part(ball(0.95), '#c9b7ab', [0, 4.3, 0], [0, 0, 0], [0.8, 1, 0.8])],
      larch: [trunk(2), S(1.15, 2.1, 1.9, '#b9853f'), S(0.85, 1.8, 3.2, '#c79549'), S(0.5, 1.5, 4.4, '#d6a85a')],
      hut: [part(box(4.4, 2.3, 3.6), T.huts, [0, 1, 0]), part(box(4.6, 0.7, 3.8), '#d9d2c5', [0, 0.1, 0]), part(tube(0.01, 3.1, 1.7, 4), '#f6faff', [0, 3, 0], [0, Math.PI / 4, 0], [1.15, 1, 0.98]), part(box(0.8, 0.7, 0.06), T.stars ? '#ffd98a' : '#33425e', [-1, 1.4, 1.83]), part(box(0.8, 0.7, 0.06), T.stars ? '#ffd98a' : '#33425e', [1, 1.4, 1.83]), part(box(0.4, 1.1, 0.4), '#8b8f9a', [1.2, 3.3, -0.4])],
      fan: [part(tube(0.17, 0.2, 0.72, 7), '#ffffff', [0, 1.05, 0], [0, 0, 0], [1.15, 1, 0.8]), ...[-1, 1].map((sd) => part(tube(0.095, 0.075, 0.8, 6), '#343c56', [sd * 0.096, 0.37, 0], [0, 0, sd * 0.09])), part(tube(0.05, 0.05, 0.55, 5), '#ffffff', [-0.27, 1.45, 0], [0, 0, 0.5]), part(tube(0.05, 0.05, 0.5, 5), '#ffffff', [0.26, 1.1, -0.08], [0.5, 0, 0.3])],
      flag: [part(tube(0.025, 0.03, 3, 5), '#e9eef7', [0, 1.5, 0]), part(box(1.25, 0.72, 0.03), '#ffffff', [0.64, 2.6, 0])],
      lamp: [part(tube(0.06, 0.09, 6, 6), '#5a6480', [0, 3, 0]), part(box(0.9, 0.08, 0.1), '#5a6480', [0.4, 6, 0]), part(box(0.5, 0.12, 0.26), '#fff3c9', [0.8, 5.92, 0])],
      pole: [part(tube(0.03, 0.03, 1.1, 5), (x, y) => (y > 0.2 ? '#ff5a1f' : '#0a47c2'), [0, 0.5, 0])],
      gun: [part(tube(0.4, 0.34, 0.9, 10), '#ffd60a', [0, 1.5, 0], [Math.PI / 2 - 0.4, 0, 0]), part(tube(0.05, 0.05, 1.2, 5), '#5a6480', [0, 0.7, 0]), part(box(0.9, 0.12, 0.9), '#5a6480', [0, 0.1, 0])],
      fence: [part(box(0.07, 0.07, 4.05), '#8a6244', [0, 0.75, 0]), part(box(0.07, 0.07, 4.05), '#8a6244', [0, 0.42, 0]), part(tube(0.06, 0.06, 1, 5), '#6f4d35', [0, 0.45, 0])],
      netA: [part(box(0.06, 1.05, 2.12), (x, y) => (y > 0.36 ? '#ffffff' : '#d6173a'), [0, 0.52, 0])],
      netB: [part(box(0.06, 1.05, 2.12), (x, y) => (y > 0.36 ? '#ffffff' : '#0a47c2'), [0, 0.52, 0])],
      arrow: [part(box(0.08, 0.08, 1.5), '#5a6480', [0, 0.7, 0], [Math.PI / 2, 0, 0]), part(box(1.5, 0.72, 0.06), '#ffd60a', [0, 1.75, 0]), part(cone(0.27, 0.55, 3), '#10192b', [0.22, 1.75, 0.02], [0, 0, -Math.PI / 2], [1, 1, 0.25]), part(box(0.6, 0.16, 0.1), '#10192b', [-0.28, 1.75, 0])],
    };
    const mat = paint(), glow = paint({ emissive: '#554a20' }), geo = {};
    for (const k in G) geo[k] = merge(G[k]);
    geo.fanHead = merge([part(ball(0.13), '#eec09b', [0, 1.56, 0]), part(ball(0.135), '#33415f', [0, 1.62, 0.02], [0, 0, 0], [1, 0.75, 1])]);
    const noShadow = new Set(['netA', 'netB', 'pole', 'fence', 'fanHead']);
    for (const key in items) {
      const type = key.split('|')[0], list = items[key];
      for (const kind of type === 'fan' ? ['fan', 'fanHead'] : [type]) {
        const m = new THREE.InstancedMesh(geo[kind], kind === 'lamp' ? glow : mat, list.length);
        list.forEach(([x, y, z, rot, scale, color], i) => {
          o.position.set(x, y - (kind === 'hut' ? 0.35 : 0), z); o.rotation.set(0, rot, 0); o.scale.setScalar(scale); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
          if (color && kind !== 'fanHead') m.setColorAt(i, tint.set(color));
        });
        m.castShadow = !noShadow.has(kind);
        m.computeBoundingSphere();
        this.root.add(m);
      }
    }
  }

  /** Bergnummer und maximale Steigung auf derselben Seite wie die Außenkurve. */
  #hillSigns() {
    this.hillMarkers.forEach(({ distance, max }, i) => {
      const side = this.track.curveAt(distance) > 0 ? -1 : 1;
      const p = this.path.at(distance, side * (this.hw + 1.95));
      const sign = new THREE.Group();
      const mesh = new THREE.Mesh(merge([
        part(box(0.13, 2.56, 0.13), '#42526a', [0, 0.72, 0]),
        part(box(2.55, 1.08, 0.17), '#091f37', [0, 1.94, 0]),
        part(box(2.55, 0.1, 0.19), '#ff6578', [0, 2.52, 0]),
        part(box(0.28, 0.78, 0.28), '#ff6578', [0, 0.36, 0]),
      ]), paint());
      const map = textTexture(`BERG ${i + 1}   ${Math.round(max * 100)} %`, 3.45, '#091f37', '#ffffff');
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 0.73), new THREE.MeshBasicMaterial({ map }));
      panel.position.set(0, 1.94, 0.09);
      sign.add(mesh, panel);
      sign.position.set(p.x, this.ground.height(p.x, p.z), p.z);
      sign.rotation.y = -p.h - side * 0.36;
      this.root.add(sign);
    });
  }

  /** Die Zeitnahme steht an den tatsächlichen Messpunkten der Rennlogik. */
  #timingGates() {
    this.race.checkpoints.slice(0, 2).forEach(({ dist }, i) => {
      const group = new THREE.Group(), parts = [];
      const width = this.hw + 0.96, { ink, accent } = this.site;
      for (const x of [-width, width]) {
        parts.push(part(box(0.66, 5.5, 0.63), ink, [x, 1.95, 0]));
        parts.push(part(box(0.85, 1.8, 0.86), '#175699', [x, 0.46, 0]));
        for (let k = 0; k < 3; k++) parts.push(part(box(0.68, 0.13, 0.66), accent, [x, 1.56 + k * 0.26, 0]));
        parts.push(part(box(0.18, 2.45, 0.08), '#eafcff', [x, 3.47, 0.32]));
      }
      parts.push(part(box(width * 2 + 0.72, 1, 0.68), ink, [0, 4.65, 0]));
      parts.push(part(box(width * 2 + 0.8, 0.085, 0.7), accent, [0, 4.12, 0]));
      for (const side of [-1, 1]) for (let k = 0; k < 3; k++) {
        parts.push(part(box(0.17, 0.62, 0.06), accent, [side * (2.9 + k * 0.34), 4.65, 0.35], [0, 0, side * 0.38]));
      }
      const gate = new THREE.Mesh(merge(parts), paint());
      gate.castShadow = true;
      const map = textTexture(`ZWISCHENZEIT 0${i + 1}`, 6, ink, '#ffffff');
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 0.88), new THREE.MeshBasicMaterial({ map }));
      sign.position.set(0, 4.65, 0.35);
      group.add(gate, sign);
      const p = this.path.at(dist);
      group.position.set(p.x, p.y, p.z);
      group.rotation.y = -p.h;
      this.root.add(group);
    });
  }

  /** Fußgängerbrücke etwa in der Mitte der Runde. */
  #bridge() {
    const { hw, track, path } = this, b = new THREE.Group(), B = [], w = hw + 2;
    for (const x of [-w, w]) { B.push(part(box(1.1, 5.4, 3), '#8a6244', [x, 2, 0]), part(box(1.4, 0.4, 3.3), '#f6faff', [x, 4.7, 0])); }
    B.push(part(box(w * 2 + 3, 0.5, 3), '#7a4a2a', [0, 4.6, 0]));
    for (const z of [-1.4, 1.4]) { B.push(part(box(w * 2 + 3, 0.12, 0.12), '#a9764a', [0, 5.8, z])); for (let x = -w; x <= w; x += 1.6) B.push(part(box(0.12, 1.2, 0.12), '#a9764a', [x, 5.3, z])); }
    for (let i = 0; i < 9; i++) B.push(part(tube(0.17, 0.2, 0.7, 6), JACKETS[i], [-w + 1 + i * ((w * 2 - 2) / 8), 5.4, 0.5]), part(ball(0.13), '#eec09b', [-w + 1 + i * ((w * 2 - 2) / 8), 5.9, 0.5]));
    const { ink, accent, bridge } = this.site;
    for (const sd of [-1, 1]) {
      const x = sd * w;
      B.push(part(box(1.13, 3.9, 0.18), ink, [x,2.2,1.55]));
      for (let i=0; i<3; i++) B.push(part(box(1.13,0.14,0.2),accent,[x,1+i*0.32,1.55]));
      if (bridge === 'roof') {
        B.push(part(box(0.32,2.5,0.32), ink, [x,6,1.3]));
        B.push(part(box(2*w+3,0.27,2.4), ink, [0,7.3,sd], [sd*0.36,0,0]));
        B.push(part(box(2*w+3.1,0.22,2.5), '#f5fbff', [0,7.51,sd], [sd*0.36,0,0]));
      } else {
        const truss = bridge === 'truss';
        B.push(part(tube(0.05,0.07,3.8), '#e6ecf1', [x,6.31,1.4]));
        for (let i = 0; i < 3; i++) B.push(part(box(1.55,0.34,0.05), i === 1 ? accent : ink, [x+sd*0.78,7.85-i*0.34,1.4]));
        if (truss) B.push(part(box(0.23,4.4,0.27), accent,[x*0.77,6.17,1.58],[0,0,-sd*0.63]));
        else for (const z of [-1.22,1.22]) B.push(part(box(0.3,2.3,0.27), '#794629',[x*0.86,3.67,z],[0,0,sd*0.77]));
      }
    }
    B.push(part(box(w*2+3,0.15,3.3),accent,[0,4.1,0]));
    const mesh = new THREE.Mesh(merge(B), paint()); mesh.castShadow = true; b.add(mesh);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(w*2+3, 1.18), new THREE.MeshBasicMaterial({ map: textTexture(this.race.venue.name.toLocaleUpperCase('de'), 9, ink, '#ffffff') })); sign.position.set(0, 4.74, 1.7); b.add(sign);
    const half = Math.round(track.n * 0.5); let best = half, cost = 9;
    for (let j = half - Math.round(track.n * 0.1); j < half + track.n * 0.1; j++) { const q = Math.abs(track.curve[j]) * 30 + Math.abs(track.grade[j]) * 4 + Math.abs(j - half) * 0.002; if (q < cost) { cost = q; best = j; } }
    const p = path.at(best * track.step, 0, {});
    b.position.set(p.x, p.y, p.z); b.rotation.y = -p.h;
    this.root.add(b);
  }

  /** Weltposition eines Punktes auf der Strecke, in der Strafrunde oder (track = null) im Stadion. */
  locate(track, dist, d, out = {}) {
    if (track === this.track) return this.path.at(dist, d, out);
    const q = this.stadium.loopLocal(dist, d);
    out.x = q.d; out.y = 0.05; out.z = -q.s; out.h = q.h;
    return out;
  }

  update(dt, camera, cover) {
    this.time += dt;
    const gust = Math.sin(this.time * 0.41) + this.race.wind * 2;
    this.stadium.update(this.time, gust);
    const T = this.theme;
    this.sky.top.value.copy(this.clearSky).lerp(this.overcast, cover * 0.72);
    this.sky.power.value = (T.stars ? 0.12 : 0.65) * (1 - 0.85 * cover);
    this.scene.fog.far = T.far * (1.55 - cover * 0.67);
    this.backdrop.position.set(camera.position.x, this.ground.low * 0.5, camera.position.z);
    if (this.clouds) this.clouds.rotation.y = this.time * 0.002;
    this.aurora?.forEach((m, i) => { m.material.uniforms.t.value = this.time * 0.35 + i * 3; });
    if (this.flakes) {
      const count = this.race.weather?.snow === false ? 0 : Math.floor(1100 * THREE.MathUtils.smoothstep(cover, 0.34, 1));
      this.flakes.geometry.setDrawRange(0, count);
      if (!count) return;
      const a = this.flakes.geometry.attributes.position;
      for (let i = 0; i < count; i++) {
        const wrap = (v, c) => { let q = (v - c + 20) % 40; if (q < 0) q += 40; return q + c - 20; };
        a.setXYZ(i, wrap(a.getX(i) + dt * gust, camera.position.x), wrap(a.getY(i) - dt * (2 + (i % 5) * 0.3), camera.position.y), wrap(a.getZ(i) + dt * Math.sin(i), camera.position.z));
      }
      a.needsUpdate = true;
    }
  }

  dispose() {
    this.scene.remove(this.root);
    this.root.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } o.dispose?.(); });
  }
}
