import * as THREE from '../../vendor/three.module.min.js';
import { ball, box, merge, paint, part, rnd, tube } from './geo.js';
import { NATIONS } from '../data/roster.js';
import { glidePath } from '../core/track.js';
import { ribbon } from './ground.js';
import { laneTexture, pisteTexture, textTexture } from './textures.js';

export const JACKETS = ['#d6173a', '#0a47c2', '#ffd60a', '#17a35b', '#ff7a1a', '#ffffff', '#7a3fc4', '#19a7b8', '#e85a9b', '#2b2f3f'];
const STEEL = '#5a6480', INK = '#10192b', WHITE = '#f4f8ff';

/**
 * Biathlonstadion wie im Weltcup. Koordinaten: x = seitlich zur Zielgeraden, z = -Meter nach der Ziellinie, y = 0 ist der Boden.
 * Rechts Zielgerade mit Auslauf und Tribüne, links der abgetrennte Schießstand, dahinter die Strafrunde.
 */
export class Stadium {
  constructor(root, race, theme, ground) {
    Object.assign(this, { race, theme, ground, stand: race.stand, hw: race.track.halfWidth });
    this.group = new THREE.Group();
    this.solid = []; this.light = [];
    this.main = NATIONS[race.venue.nation]?.color ?? '#0a47c2';
    if (['#ffffff', '#f4f8ff'].includes(this.main.toLowerCase())) this.main = '#0a47c2';
    this.name = race.venue.name.toUpperCase();
    this.#lanes(); this.#finish(); this.#start(); this.#range(); this.#loop(); this.#tribune(); this.#around();
    const body = new THREE.Mesh(merge(this.solid), paint()); body.castShadow = body.receiveShadow = true;
    this.group.add(body, new THREE.Mesh(merge(this.light), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));
    root.add(this.group);
  }
  /** Bauteil an Position (seitlich x, Höhe y, s Meter nach der Linie). */
  put(geo, color, x, y, s, rot, scale) { this.solid.push(part(geo, color, [x, y, -s], rot, scale)); }
  label(text, x, y, s, w, h, turn = 0, bg = this.main, fg = '#ffffff') {
    const key = text + bg + fg + Math.round((w / h) * 10);
    const map = (this.signs ??= new Map()).get(key) ?? textTexture(text, w / h, bg, fg);
    this.signs.set(key, map);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: this.theme.stars ? 0.45 : 0.08 }));
    m.position.set(x, y, -s); m.rotation.y = turn;
    this.group.add(m);
  }
  person(x, y, s, i, bent = 0) {
    this.put(tube(0.17, 0.2, 0.72, 7), JACKETS[i % 10], x, y + 1.05, s, [bent, 0, 0], [1.1, 1, 0.8]); this.put(box(0.28, 0.72, 0.2), '#3a4256', x, y + 0.36, s);
    this.put(ball(0.13), '#eec09b', x, y + 1.57, s); this.put(ball(0.137), ['#33415f', '#d6173a', '#ffffff'][i % 3], x, y + 1.63, s, [0, 0, 0], [1, 0.75, 1]);
  }
  /** Bandenreihe mit wechselnder Werbung; face = Blickrichtung der Schrift. */
  boards(x, from, to, side) {
    const texts = [this.race.competition ?? 'BIATHLON WELTCUP', this.name, `SAISON ${this.race.season ?? '2026/27'}`, this.name];
    const n = Math.max(1, Math.round((to - from) / 5)), len = (to - from) / n;
    for (let i = 0; i < n; i++) {
      const s = from + (i + 0.5) * len, dark = i % 2;
      this.put(box(0.1, 0.9, len - 0.04), dark ? this.main : WHITE, x, 0.47, s); this.put(box(0.14, 0.07, len), INK, x, 0.95, s);
      this.label(texts[i % 4], x + side * 0.06, 0.5, s, len - 0.3, 0.72, side * Math.PI / 2, dark ? this.main : WHITE, dark ? '#ffffff' : this.main);
    }
  }
  band(points, half, lift, edges = false) {
    const path = glidePath(...points), rows = [], n = Math.ceil(path.length / 1.2);
    for (let i = 0; i <= n; i++) { const p = path.at((i / n) * path.length); rows.push({ x: p.d, y: 0, z: -p.s, h: p.h }); }
    const m = new THREE.Mesh(ribbon(rows, half, lift, 6), new THREE.MeshLambertMaterial({ map: (this.track ??= pisteTexture(this.theme.snow, false)) }));
    m.receiveShadow = true; this.group.add(m);
  }

  /** Abzweig zum Schießstand, Gasse hinter den Matten und Rückweg auf die Strecke. */
  #lanes() {
    const { fork, first, aisle, lastS, exit, start, gore } = this.stand, { hw } = this;
    this.band([[-fork - 6, -1.2], [-11, gore], [first - 5, aisle], [lastS + 1, aisle], [exit + 5, -1.4]], 1.5, 0.05);
    // Absperrung zwischen Zielgasse und Schießstand
    this.boards(-(hw + 0.6), -5, start + 2, 1);
    for (let i = 0; i < 6; i++) this.put(tube(0.1, 0.14, 0.7, 8), i % 2 ? WHITE : '#ff5a1f', -(hw + 0.1 + i * 0.09), 0.35, -11.5 + i * 1.1); // Kegel an der Gabelung, zwischen beiden Spuren
    for (const [x, text, bg] of [[-(hw + 3.4), '← SCHIESSSTAND', INK], [hw + 1.9, 'ZIEL ↑', '#d6173a']]) {
      for (const k of [-1.3, 1.3]) this.put(tube(0.05, 0.05, 2.7, 6), STEEL, x + k, 1.35, -fork + 2);
      this.label(text, x, 2.35, -fork + 1.9, 3, 0.75, 0, bg, '#ffffff'); this.put(box(3.1, 0.85, 0.08), INK, x, 2.35, -fork + 2);
    }
  }

  /** Zielgasse: farbige Spuren, Zielbogen mit Anzeige, Auslauf mit Fotografen. */
  #finish() {
    const { hw, main } = this, { back, fork, start } = this.stand;
    for (const x of [-1.15, 1.15]) for (let s = -Math.min(fork, 20); s < -1; s += 2) this.put(box(0.07, 0.012, 1.2), '#1f5fd6', x, 0.045, s);
    this.put(box(hw * 2 + 0.6, 0.014, 0.55), '#d6173a', 0, 0.05, 0);
    for (let i = 0; i < 16; i++) for (let k = 0; k < 2; k++) if ((i + k) % 2) this.put(box((hw * 2) / 16, 0.016, 0.3), INK, -hw + (i + 0.5) * ((hw * 2) / 16), 0.052, 0.45 + k * 0.3);
    const w = hw + 1.15;
    for (const x of [-w, w]) { // Türme aus Traversen
      for (const [a, b] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) this.put(tube(0.06, 0.06, 6.2, 5), '#c9d2e3', x + a, 3.1, b);
      for (let y = 0.5; y < 6; y += 0.9) { this.put(box(0.76, 0.05, 0.05), '#c9d2e3', x, y, -0.35, [0, 0, 0.6]); this.put(box(0.05, 0.05, 0.76), '#c9d2e3', x + Math.sign(x) * 0.35, y, 0, [0.6, 0, 0]); }
      this.put(box(1.3, 0.9, 1.3), INK, x, 0.45, 0); this.put(box(0.95, 2.6, 0.95), main, x, 2.3, 0);
    }
    this.put(box(w * 2 + 1.4, 1.7, 0.9), INK, 0, 5.5, 0); this.put(box(w * 2 + 1.6, 0.14, 1), '#ffd60a', 0, 6.4, 0); this.put(box(w * 2 + 1.6, 0.14, 1), '#ffd60a', 0, 4.62, 0);
    this.label('ZIEL', -1.9, 5.5, -0.47, 4, 1.45, 0, '#d6173a'); this.label(this.name, 2.35, 5.5, -0.47, 4.3, 1.45, 0, INK, '#ffd60a');
    this.label(this.name, 0, 5.5, 0.47, 8, 1.45, Math.PI, main);
    this.boards(hw + 0.6, -back + 4, start + 6, -1);
    // Auslauf: Fotografen und Betreuer mit Decken
    for (let i = 0; i < 9; i++) this.person(hw + 1.5 + rnd(i) * 0.8, 0, 9 + i * 1.7, i + 3);
    // Siegerpodest vor der Pressewand
    const ps = start + 11;
    if (ps < this.stand.ahead - 6) {
      this.put(box(7, 3, 0.2), WHITE, hw + 7.4, 1.5, ps + 1.6); this.label(this.race.competition ?? 'BIATHLON WELTCUP', hw + 7.4, 2.2, ps + 1.48, 6.4, 0.9, 0, WHITE, main); this.label(this.name, hw + 7.4, 1.2, ps + 1.48, 6.4, 0.9, 0, main);
      for (const [x, h, c] of [[0, 0.8, '#ffd60a'], [-1.4, 0.55, '#c9d2e3'], [1.4, 0.35, '#c98a4e']]) { this.put(box(1.35, h, 1.1), c, hw + 7.4 + x, h / 2, ps); }
    }
  }

  /** Startbereich hinter dem Zielauslauf. */
  #start() {
    const { hw } = this, s = this.stand.start + 1, w = hw + 1;
    this.put(box(hw * 2, 0.014, 0.16), '#d6173a', 0, 0.05, s);
    for (const x of [-w, w]) { this.put(tube(0.42, 0.52, 3.6, 10), INK, x, 1.8, s); this.put(tube(0.44, 0.44, 0.3, 10), '#58fadb', x, 2.6, s); }
    this.put(box(w * 2 + 0.9, 0.95, 0.8), INK, 0, 3.95, s); this.put(box(w * 2 + 1, 0.1, 0.86), '#58fadb', 0, 4.46, s);
    this.label('START', 0, 3.95, s - 0.42, 4.4, 0.8, 0, INK); this.label(this.race.competition ?? 'BIATHLON WELTCUP', 0, 3.95, s + 0.42, 6, 0.8, Math.PI, INK);
    this.put(box(1.3, 2.1, 1.3), INK, hw + 1.9, 1.05, s - 3); this.label('0:00', hw + 1.24, 1.5, s - 3, 1.1, 0.7, -Math.PI / 2, '#000000', '#ff5a3c'); // Startuhr
  }

  #range() {
    const { lanes, gap, first, lastS, laneS, mat, targets, aisle } = this.stand, { theme: T, main } = this, len = lanes * gap, mid = first + len / 2;
    this.put(box(3, 0.05, len + 1.5), '#dbe4f2', mat - 0.1, 0.025, mid);
    for (let i = 0; i < lanes; i++) {
      const s = laneS(i);
      this.put(box(2.1, 0.06, 1.1), i % 2 ? '#1c7a4c' : '#23905a', mat, 0.08, s); this.put(box(0.12, 0.07, 1.1), '#ffffff', mat - 1, 0.082, s);
      this.put(box(0.06, 0.5, 0.42), '#ffd60a', mat - 1.75, 0.45, s); this.put(box(0.05, 0.3, 0.05), STEEL, mat - 1.75, 0.15, s);
      // Scheibenkasten
      this.put(box(0.18, 0.66, 1.44), WHITE, targets, 1.05, s); this.put(box(0.2, 0.06, 1.5), INK, targets, 1.41, s); this.put(box(0.2, 0.06, 1.5), INK, targets, 0.7, s);
      for (const k of [-0.6, 0.6]) this.put(box(0.1, 0.75, 0.08), STEEL, targets, 0.36, s + k);
      if (i % 4 === 1) { this.put(tube(0.02, 0.02, 1.5, 4), '#e9eef7', mat - 14, 0.75, s + gap / 2); this.put(box(0.03, 0.2, 0.6), '#ff5a1f', mat - 14, 1.4, s + gap / 2 + 0.3); }
      if (i % 4 === 3) { this.put(tube(0.02, 0.02, 1.5, 4), '#e9eef7', mat - 26, 0.75, s + gap / 2); this.put(box(0.03, 0.2, 0.6), '#ff5a1f', mat - 26, 1.4, s + gap / 2 + 0.3); }
      // Trainer mit Fernrohr hinter der Gasse
      if (i % 2 === 0) { const x = aisle + 2.35; this.person(x, 0, s, i); this.put(tube(0.05, 0.07, 0.5, 6), INK, x - 0.45, 1.42, s, [0, 0, Math.PI / 2 - 0.1]); this.put(tube(0.02, 0.02, 1.4, 4), STEEL, x - 0.45, 0.7, s); }
    }
    this.put(box(0.05, 0.05, len), STEEL, aisle + 1.75, 0.9, mid); for (let i = 0; i <= lanes; i += 2) this.put(tube(0.035, 0.035, 0.9, 5), STEEL, aisle + 1.75, 0.45, first + i * gap);
    // Schutzdach und Holzwand hinter den Scheiben
    this.put(box(0.35, 3, len + 6), '#a9764a', targets - 2.2, 1.5, mid); this.put(box(2.6, 0.2, len + 7), '#6f4428', targets - 1.4, 3.1, mid, [0, 0, 0.1]); this.put(box(2.7, 0.14, len + 7), WHITE, targets - 1.45, 3.27, mid, [0, 0, 0.1]);
    for (let i = 0; i <= lanes; i += 3) this.put(box(0.16, 3, 0.16), '#6f4428', targets - 0.35, 1.5, first + i * gap);
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.62), new THREE.MeshLambertMaterial({ map: laneTexture(lanes) }));
    plane.position.set(targets + 0.12, 1.95, -mid); plane.rotation.y = Math.PI / 2; this.group.add(plane);
    this.put(box(0.1, 0.66, len), INK, targets + 0.05, 1.95, mid);
    const discs = this.discs = new THREE.InstancedMesh(new THREE.CircleGeometry(0.115, 18).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial(), lanes * 5), o = new THREE.Object3D(), ink = new THREE.Color(INK);
    for (let i = 0; i < lanes; i++) for (let k = 0; k < 5; k++) { o.position.set(targets + 0.1, 1.05, -(laneS(i) + (k - 2) * 0.265)); o.updateMatrix(); discs.setMatrixAt(i * 5 + k, o.matrix); discs.setColorAt(i * 5 + k, ink); }
    discs.frustumCulled = false; this.group.add(discs);
    // Fahnen aller Nationen über dem Kugelfang
    Object.values(NATIONS).forEach((n, i) => {
      const s = first - 2 + (i / 21) * (len + 4), y = this.ground.height(targets - 8, -s);
      this.put(tube(0.04, 0.05, 6, 5), '#e9eef7', targets - 8, y + 3, s); this.put(box(0.05, 1, 1.5), n.color, targets - 8, y + 5.4, s + 0.8); this.put(box(0.06, 0.34, 1.5), '#ffffff', targets - 8, y + 5.4, s + 0.8);
    });
    // Torbogen über der Einfahrt
    for (const k of [-1.9, 1.9]) this.put(box(0.3, 3.4, 0.3), INK, aisle + k, 1.7, first - 4);
    this.put(box(4.1, 0.8, 0.34), INK, aisle, 3.4, first - 4); this.label('SCHIESSSTAND', aisle, 3.4, first - 4.19, 3.8, 0.66, 0, INK, '#ffd60a');
    if (T.lamps) for (let i = 0; i < 4; i++) { const s = first + (i + 0.5) * (len / 4); this.put(tube(0.07, 0.1, 7, 6), STEEL, targets + 3, 3.5, s); this.light.push(part(box(0.3, 0.35, 1.3), '#fff6d8', [targets + 2.8, 7, -s])); }
  }

  #loop() {
    const { loop } = this.stand, rows = [], n = 90, L = this.race.penalty.length;
    for (let i = 0; i <= n; i++) { const p = this.loopLocal((i / n) * L, 0); rows.push({ x: p.d, y: 0, z: -p.s, h: p.h }); }
    const m = new THREE.Mesh(ribbon(rows, 1.9, 0.045, 6), new THREE.MeshLambertMaterial({ map: pisteTexture(this.theme.snow), color: '#dfe9ff' })); m.receiveShadow = true; this.group.add(m);
    for (let i = 0; i < 40; i++) for (const off of [-2.35, 2.35]) {
      const p = this.loopLocal((i / 40) * L, off);
      if (off > 0 && (p.s < loop.s + loop.straight + 3 && p.d > loop.d + 1)) continue; // Ein- und Ausfahrt frei
      this.put(tube(0.1, 0.13, 0.5, 7), i % 2 ? WHITE : '#d6173a', p.d, 0.25, p.s);
    }
    const x = loop.d - loop.r, s = loop.s + loop.straight + loop.r + 3.2;
    for (const k of [-2.4, 2.4]) this.put(tube(0.07, 0.07, 2.8, 6), STEEL, x + k, 1.4, s + 0.06);
    this.put(box(5.2, 1.1, 0.1), INK, x, 2.4, s + 0.06); this.label('STRAFRUNDE', x, 2.4, s, 5, 0.95, 0, '#d6173a');
    this.person(loop.d - loop.r, 0, loop.s + loop.straight / 2, 2); this.person(loop.d - loop.r + 0.9, 0, loop.s + loop.straight / 2 + 0.4, 5); // Rundenzähler
  }

  #tribune() {
    const { back, start } = this.stand, { hw, main, theme: T } = this, s0 = -back + 6, s1 = Math.min(this.stand.ahead - 14, start + 6), L = s1 - s0, c = (s0 + s1) / 2, rows = 9, x0 = hw + 3.6, deep = 0.95, o = new THREE.Object3D();
    for (let r = 0; r < rows; r++) this.put(box(deep, 0.7 + r * 0.5, L), r % 2 ? '#8fa2c2' : '#a7b7d2', x0 + r * deep, (0.7 + r * 0.5) / 2, c);
    for (let s = s0 + 5; s < s1 - 2; s += 9) for (let r = 0; r < rows; r++) this.put(box(deep, 0.06, 0.9), '#e8edf6', x0 + r * deep, 0.74 + r * 0.5, s); // Treppen
    const top = x0 + rows * deep;
    this.put(box(0.3, 8.6, L), main, top + 0.1, 4.3, c); this.put(box(7.6, 0.24, L + 1.6), WHITE, top - 3.3, 8.7, c, [0, 0, 0.07]); this.put(box(0.26, 0.7, L + 1.6), main, top - 7.1, 8.45, c);
    for (let s = s0; s <= s1 + 0.1; s += L / Math.max(2, Math.round(L / 10))) { this.put(tube(0.1, 0.12, 8.4, 7), STEEL, top - 0.5, 4.2, s); this.put(tube(0.06, 0.06, 6.6, 5), STEEL, top - 3.4, 7.7, s, [0, 0, 1.35]); }
    this.put(box(0.06, 0.9, L), INK, x0 - 0.62, 0.75, c); this.label(`WILLKOMMEN IN ${this.name}`, x0 - 0.67, 0.78, c, Math.min(14, L - 2), 0.75, -Math.PI / 2, INK, '#ffd60a');
    const seats = [];
    for (let r = 0; r < rows; r++) for (let s = s0 + 0.5; s < s1 - 0.3; s += 0.62) if (((s - s0 - 5) % 9 + 9) % 9 > 0.8 && rnd(r * 97 + Math.round(s * 10)) < 0.4 + 0.58 * T.crowd) seats.push([x0 + r * deep, 0.7 + r * 0.5, s + rnd(s * 3 + r) * 0.2]);
    this.fans = [0, 1, 2].map((wave) => {
      const list = seats.filter((_, i) => (i * 7 + (i >> 3)) % 3 === wave), arms = [0.35, 1.1, 0.7][wave];
      const body = new THREE.InstancedMesh(merge([
        part(tube(0.17, 0.2, 0.62, 7), '#ffffff', [0, 0.62, 0]),
        ...[-1, 1].map((sd) => part(tube(0.08, 0.07, 0.42, 5), '#334461', [sd * 0.1, 0.19, 0])),
      ]), paint(), list.length);
      const sleeves = new THREE.InstancedMesh(merge([-1, 1].flatMap((sd) => [
        part(tube(0.06, 0.06, 0.54, 6), '#ffffff', [sd * 0.25, 0.99, 0], [0, 0, -sd * arms]),
        part(ball(0.073, 0), '#36415f', [sd * (0.25 + 0.27 * Math.sin(arms)), 0.99 + 0.27 * Math.cos(arms), 0]),
      ])), paint(), list.length);
      const head = new THREE.InstancedMesh(merge([part(ball(0.125, 1), '#eec09b', [0, 1.1, 0]), part(ball(0.132, 1), '#33415f', [0, 1.16, 0], [0, 0, 0], [1, 0.72, 1])]), paint(), list.length), tint = new THREE.Color();
      list.forEach(([x, y, s], i) => { o.position.set(x, y, -s); o.rotation.set(0, -Math.PI / 2 + (rnd(i) - 0.5) * 0.6, 0); o.scale.setScalar(0.92 + rnd(i + 9) * 0.16); o.updateMatrix(); body.setMatrixAt(i, o.matrix); head.setMatrixAt(i, o.matrix); body.setColorAt(i, tint.set(JACKETS[Math.floor(rnd(i * 7 + wave) * JACKETS.length)])); });
      sleeves.instanceMatrix = body.instanceMatrix;
      sleeves.instanceColor = body.instanceColor;
      const g = new THREE.Group(); g.add(body, head, sleeves); this.group.add(g);
      return { g, sleeves };
    });
    this.flags = [];
    const cloth = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    // Gemeinsame Fahnengeometrie je Nation für Tribüne und Zielgasse.
    const stripes = [
      ['#191e2a', '#df2434', '#ffce31'], ['#d52035', '#ffffff', '#d52035'],
      ['#57b0ed', '#162035', '#ffffff'], ['#fff', '#fff', '#e72545'],
      ['#286ed1', '#286ed1', '#ffda25'], ['#facc37', '#1d985d', '#d32339'],
    ];
    const flag = (x, y, s, index) => {
      this.put(tube(0.026, 0.033, 2.25, 5), WHITE, x, y + 1.125, s);
      const geo = new THREE.PlaneGeometry(1.35, 0.84, 10, 3).toNonIndexed();
      const colors = new Float32Array(geo.attributes.position.count * 3);
      const bands = stripes[index % stripes.length];
      for (let k = 0; k < colors.length / 3; k++) new THREE.Color(bands[Math.floor(k / 60)]).toArray(colors, k * 3);
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const m = new THREE.Mesh(geo, cloth);
      m.rotation.y = Math.PI / 2;
      m.position.set(x, y + 1.79, -s - 0.675);
      this.flags.push(m); this.group.add(m);
    };
    for (let i = 0; i < 22; i++) flag(top - 6.8, 8.8, s0 + (i / 21) * (L - 1), i);
    for (let i = 0; i < 7; i++) flag(x0 - 0.82, 1.1, s0 + 2 + i * (L - 4) / 6, i);
  }

  /** Flutlicht, Videowand, Wachskabinen, Kameraturm, Schanze. */
  #around() {
    const { back, fork, first, lastS, targets, mat } = this.stand, { hw, main, theme: T } = this;
    for (const [x, s] of [[hw + 15, -back + 4], [hw + 15, this.stand.start + 6], [targets - 5, first - 9], [targets - 5, lastS + 5]]) {
      const y = this.ground.height(x, -s);
      this.put(tube(0.16, 0.28, 17, 8), '#6b7690', x, y + 8.5, s); this.put(box(0.24, 2.4, 3.8), '#3f4860', x, y + 17, s);
      for (let i = 0; i < 6; i++) this.light.push(part(box(0.12, 0.8, 0.9), T.stars ? '#fffbe6' : '#fff6d8', [x - Math.sign(x) * 0.16, y + 16.5 + (i % 2), -(s + (Math.floor(i / 2) - 1) * 1.15)]));
    }
    const vx = targets + 8, vs = lastS + 9; // Videowand
    this.put(box(0.5, 5, 8.6), INK, vx, 5.6, vs, [0, 0.35, 0]); for (const k of [-2.6, 2.6]) this.put(tube(0.18, 0.2, 4, 7), STEEL, vx - k * 0.34, 1.8, vs + k * 0.94);
    this.label(this.name, vx + 0.3, 6.5, vs + 0.1, 7.8, 2, Math.PI / 2 + 0.35, main); this.label('LIVE', vx + 0.3, 4.4, vs + 0.1, 7.8, 1.9, Math.PI / 2 + 0.35, INK, '#ff5a3c');
    for (let i = 0; i < 6; i++) { // Wachskabinen der Teams
      const s = -back + 5 + i * 4.8, x = mat - 13;
      if (s > first - 11) break;
      this.put(box(4.4, 2.5, 4), ['#c23a3a', '#2a5fc4', '#2a8a5a', '#c98a2e', '#6a4aa8', '#1fa3a3'][i], x, 1.25, s); this.put(box(4.9, 0.32, 4.4), WHITE, x, 2.66, s); this.put(box(0.05, 1.8, 0.95), '#2b3346', x + 2.22, 0.9, s - 1); this.put(box(0.05, 0.8, 1.2), T.stars ? '#ffd98a' : '#bcd6f2', x + 2.22, 1.5, s + 0.8);
      for (let k = 0; k < 4; k++) this.put(box(0.05, 1.9, 0.09), ['#d6173a', '#0a47c2', '#ffd60a', '#10192b'][k], x + 2.45, 0.95, s + 0.1 + k * 0.16, [0, 0, 0.12]);
    }
    const kx = hw + 2; // Kameraturm rechts neben dem Ziel, vor der Tribüne
    for (const [a, b] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) this.put(tube(0.05, 0.05, 3, 5), STEEL, kx + a, 1.5, -9 + b);
    this.put(box(1.5, 0.12, 1.5), '#8a6244', kx, 3, -9); this.person(kx - 0.2, 3.05, -9, 9); this.put(box(0.3, 0.35, 0.6), INK, kx + 0.4, 4.4, -9.3);
    if (T.special === 'jump') { // Schanzenturm über dem Schießstand
      const x = targets - 40;
      for (let i = 0; i < 16; i++) this.put(box(7, 0.8, 9), WHITE, x, 42 - i * 2.75 + i * i * 0.05, 44 - i * 7, [-0.35, 0, 0]);
      this.put(box(3, 44, 4), '#aebbd2', x, 20, 46); this.put(box(8, 7, 8), '#e7eefa', x, 46, 47); this.put(box(8.2, 1.4, 8.2), '#33507f', x, 46.6, 47);
    }
  }

  /** Punkt auf der Strafrunde: Einfahrtsgerade, links herum, zurück. */
  loopLocal(dist, off = 0) {
    const { s, d, straight, r } = this.stand.loop, arc = Math.PI * r, total = 2 * (straight + arc), R = r + off;
    let q = ((dist % total) + total) % total;
    if (q < straight) return { s: s + q, d: d + off, h: 0 };
    q -= straight;
    if (q < arc) { const a = q / r; return { s: s + straight + Math.sin(a) * R, d: d - r + Math.cos(a) * R, h: -a }; }
    q -= arc;
    if (q < straight) return { s: s + straight - q, d: d - 2 * r - off, h: -Math.PI };
    const a = (q - straight) / r;
    return { s: s - Math.sin(a) * R, d: d - r - Math.cos(a) * R, h: -Math.PI - a };
  }

  /** Scheiben der Bahn zeigen Treffer in Weiß. */
  showTargets(lane, hits) {
    const c = this.tint ??= new THREE.Color();
    for (let k = 0; k < 5; k++) this.discs.setColorAt(lane * 5 + k, c.set(hits?.[k] ? '#ffffff' : INK));
    this.discs.instanceColor.needsUpdate = true;
  }
  update(time, gust) {
    this.fans.forEach(({ g, sleeves }, i) => {
      const pulse = Math.sin(time * (4.8 + i * 0.4) + i * 2.1);
      g.position.y = Math.max(0, pulse) * 0.09;
      sleeves.position.y = pulse * 0.105;
      sleeves.position.x = Math.cos(time * 4 + i * 1.4) * 0.08;
    });
    this.flags.forEach(({ geometry }, i) => {
      const { position, uv } = geometry.attributes;
      for (let j = 0; j < position.count; j++) {
        const u = uv.getX(j), phase = u * 6 - time * 5 + i * 1.2;
        position.setZ(j, u * (0.17 * Math.sin(phase) + 0.09 * gust));
        position.setY(j, (uv.getY(j) - 0.5) * 0.84 + u * (0.065 * Math.cos(phase) - 0.09));
      }
      position.needsUpdate = true;
    });
  }
}
