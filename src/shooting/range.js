import { aimProfile, steadiness, sway, windShift } from '../core/shooting.js';
import { clamp } from '../core/rng.js';

/**
 * Interaktiver Schießstand: Ein Daumen zielt und hält die Luft an, der andere drückt den Abzug.
 * Schnittstelle: new RangeGame({ canvas, trigger, race, skier, onShot }), update(dt), destroy()
 */
const TAU = Math.PI * 2, CALIBER = 0.03; // auch ein Randtreffer zählt
const SIZE = 0.8; // Scheibe auf dem Bildschirm: kleiner = schwerer, das Schwanken bleibt gleich groß
const PITCH = 2.95, SHOW = 0.32; // Abstand der Scheiben, Anzeige des Treffers in Sekunden
const ease = (x) => x * x * x * (x * (6 * x - 15) + 10);
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(TAU * Math.random());

export class RangeGame {
  constructor({ canvas, trigger, race, skier, onShot = () => {} }) {
    Object.assign(this, { canvas, trigger, race, skier, onShot });
    this.series = skier.series;
    this.standing = this.series.position === 'standing';
    this.q = this.#profile();
    this.t = Math.random() * 20; this.beat = 0; this.held = -1; this.calm = this.calmTo = 1; this.air = this.airTo = 1; this.breath = Math.random() * TAU; this.kick = 0;
    this.wind = this.series.wind; this.shift = windShift(this.wind, this.series.position) / SIZE; // Der Wind gilt für die ganze Serie
    this.view = 0;
    this.lock = this.q.setup; this.phase = 'setup';
    this.flash = null; this.pid = null; this.paused = false;
    this.target = 0; this.view = 0; this.#aside();
    this.off = [];
    const on = (el, ev, fn) => { el.addEventListener(ev, fn, { passive: false }); this.off.push(() => el.removeEventListener(ev, fn)); };
    on(canvas, 'pointerdown', (e) => {
      e.preventDefault();
      if (this.paused || this.pid !== null) return;
      this.pid = e.pointerId; this.px = e.clientX; this.py = e.clientY;
      canvas.setPointerCapture?.(e.pointerId);
      if (this.lock <= 0) this.held = 0;
    });
    on(canvas, 'pointermove', (e) => {
      if (this.paused || e.pointerId !== this.pid) return;
      const k = (this.standing ? 2.5 : 1.25) / SIZE / (Math.min(canvas.clientWidth, 520) / 2);
      this.ax = clamp(this.ax + (e.clientX - this.px) * k, -3.6, 3.6);
      this.ay = clamp(this.ay + (e.clientY - this.py) * k, -3.6, 3.6);
      this.px = e.clientX; this.py = e.clientY;
    });
    const release = (e) => { if (e.pointerId === this.pid) { this.pid = null; this.held = -1; } };
    on(canvas, 'pointerup', release); on(canvas, 'pointercancel', release);
    on(trigger, 'pointerdown', (e) => { e.preventDefault(); this.fire(); });
    on(window, 'keydown', (e) => { if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) this.fire(); } });
  }

  #profile() {
    const q = aimProfile(this.skier.athlete, this.series.position, { pulse: this.skier.pulse, pressure: this.series.pressure });
    q.amp /= SIZE; q.breath /= SIZE;
    return q;
  }

  /** Das Visier kommt neben dem Schwarzen an. */
  #aside() {
    const a = Math.random() * TAU, offset = this.q.offset;
    this.ax = Math.cos(a) * 2.1 * offset; this.ay = Math.sin(a) * 1.7 * offset;
  }

  /** Nach dem Schuss: Der Lauf schwenkt zur nächsten offenen Scheibe, so schnell wie das Schießtempo des Athleten. */
  #swing() {
    const n = this.series.shots.length, to = n < 5 ? n : this.series.hits.indexOf(false), a = Math.random() * TAU;
    this.move = { from: this.view, to, x: this.ax, y: this.ay, dx: Math.cos(a) * 1.5 * this.q.offset, dy: Math.sin(a) * 1.3 * this.q.offset, done: 0, time: this.lock - SHOW };
  }

  /** Visier relativ zur Scheibe `target`. */
  point() {
    const s = sway(this.q, this.t, this.calm, this.air, this.breath, this.beat);
    return [this.ax + s[0], this.ay + s[1] - this.kick];
  }

  get timing() {
    if (this.held < 0) return 'free';
    if (this.held >= this.q.win) return 'late';
    return this.held > this.q.settle * 1.2 ? 'calm' : 'early';
  }

  fire() {
    if (this.paused || this.lock > 0 || this.series.leaveAt != null) return;
    const [px, py] = this.point();
    const y = py + gauss() * 0.05 * this.q.amp;
    const ix = px + this.shift + gauss() * 0.05 * this.q.amp; // Der Wind trägt den Schuss
    const hit = Math.hypot(ix, y) <= this.q.zone + CALIBER;
    this.flash = { x: ix, y, hit, t: 0, target: this.target };
    this.trigger.disabled = true;
    (this.series.impacts ??= []).push({ x: ix, y, hit, target: this.target, timing: this.timing });
    this.race.fire(this.skier, this.target, hit);
    this.recoil = 0;
    this.lock = this.q.load + (this.series.shots.length >= 5 ? 2.5 : 0); // Nachlader von Hand einlegen
    this.phase = 'load';
    this.held = -1;
    if (this.series.leaveAt == null) this.#swing();
    this.onShot(hit);
  }

  update(dt) {
    this.t += dt;
    this.beat = (this.beat + (dt * this.skier.pulse) / 60) % 1;
    this.q = this.#profile();
    if (this.held >= 0) this.held += dt;
    // Alles, was das Visier bewegt, läuft weich nach, nichts springt
    this.breath += dt * this.q.rate;
    const soft = 1 - Math.exp(-dt * 12);
    this.calmTo += (steadiness(this.q, this.held) - this.calmTo) * soft; this.calm += (this.calmTo - this.calm) * soft;
    this.airTo += ((this.held < 0 ? 1 : 0) - this.airTo) * soft; this.air += (this.airTo - this.air) * soft;
    if (this.recoil != null) { this.recoil += dt; const x = this.recoil / 0.09; this.kick = 0.25 * x * x * Math.exp(2 - x); if (x > 14) { this.recoil = null; this.kick = 0; } }
    if (this.flash) { this.flash.t += dt; if (this.flash.t > SHOW + 0.25 && this.series.leaveAt == null) this.flash = null; }
    const m = this.move;
    if (m && this.lock - dt <= m.time) {
      const was = ease(m.done);
      m.done = clamp(1 - (this.lock - dt) / m.time, 0, 1);
      const now = ease(m.done), d = now - was;
      this.view = m.from + (m.to - m.from) * now; this.target = m.to;
      this.ax = clamp(this.ax + (m.dx - m.x) * d, -3.6, 3.6); this.ay = clamp(this.ay + (m.dy - m.y) * d, -3.6, 3.6);
      if (m.done >= 1) this.move = null;
    }
    this.series.view = this.view; // Die Kamera schwenkt mit
    if (this.lock > 0) {
      this.lock -= dt;
      if (this.lock <= 0 && this.series.leaveAt == null) {
        this.phase = 'aim';
        if (this.pid !== null) this.held = 0;
      }
    }
    this.trigger.disabled = this.lock > 0 || this.series.leaveAt != null;
    this.#draw();
  }

  #draw() {
    const c = this.canvas, d = Math.min(devicePixelRatio || 1, 2);
    const W = Math.round(c.clientWidth * d), H = Math.round(c.clientHeight * d);
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const g = c.getContext('2d');
    const u = SIZE * Math.min(W, 520 * d) / 2 / 2.75, cx = W / 2, cy = H * 0.4;
    const { q, series: s, flash: f } = this;
    const disc = (x, y, r, fill) => { g.beginPath(); g.arc(x, y, r, 0, TAU); if (fill) { g.fillStyle = fill; g.fill(); } };
    g.clearRect(0, 0, W, H);
    if (this.phase === 'setup') { this.#status(g, W, H, d, q); this.#strip(g, cx, d, false); return; }
    // Abgedunkelter Rand wie beim Blick durch die Visierung.
    const shade = g.createRadialGradient(cx, cy, u * 1.7, cx, cy, u * 4.5);
    shade.addColorStop(0, '#08162811'); shade.addColorStop(1, '#06172de8');
    g.fillStyle = shade; g.fillRect(0, 0, W, H);
    // Scheibenkasten: weißes Stahlblech, die Nachbarscheiben ragen ins Bild
    const plate = g.createLinearGradient(0, cy - u * 1.85 * 1.03, 0, cy + u * 1.85 * 1.03);
    plate.addColorStop(0, '#ffffff'); plate.addColorStop(1, '#dfe7f2');
    g.fillStyle = '#10192b55'; g.fillRect(0, cy - u * 1.85 * 0.95, W, u * 1.85 * 2.01);
    g.fillStyle = plate; g.fillRect(0, cy - u * 1.85, W, u * 1.85 * 2);
    g.fillStyle = '#10192b'; g.fillRect(0, cy - u * 1.85 * 1.02, W, 3 * d); g.fillRect(0, cy + u * 1.85, W, 3 * d);
    for (let i = 0; i < 5; i++) {
      const x = cx + (i - this.view) * PITCH * u, hit = s.hits[i] && !(f?.target === i && f.t < 0.08);
      if (x < -u * 1.2 || x > W + u * 1.2) continue;
      disc(x, cy, u + 5 * d, '#aebed0');
      disc(x, cy, u + 3 * d, '#ffffff');
      disc(x, cy, u, hit ? '#ffffff' : '#10192b');
      if (hit) { g.lineWidth = 3 * d; g.strokeStyle = '#10192b'; g.stroke(); }
      else if (!this.standing) { g.lineWidth = 1.5 * d; g.strokeStyle = '#7f93b5'; disc(x, cy, u * q.zone); g.stroke(); } // liegend zählt nur die Mitte
    }
    const over = s.leaveAt != null && (!f || f.t > 0.7);
    g.textAlign = 'center';
    if (over) {
      const n = s.hits.filter(Boolean).length;
      g.fillStyle = '#10192b'; g.font = `700 ${40 * d}px "Barlow Semi Condensed",sans-serif`;
      g.fillText(n === 5 ? 'Alles getroffen!' : `${n} von 5`, cx, cy + 14 * d);
    } else {
      if (f) {
        disc(cx + ((f.target - this.view) * PITCH + f.x) * u, cy + f.y * u, 6 * d, f.hit ? '#0a47c2' : '#d6173a');
        g.fillStyle = f.hit ? '#0a47c2' : '#d6173a'; g.font = `700 ${26 * d}px "Barlow Semi Condensed",sans-serif`;
        g.fillText(f.hit ? 'Treffer' : 'Fehler', cx, cy + u * 2.45);
      }
      // Während des Schwenks bewegt sich die Reihe unter dem Visier
      const [px, py] = this.point(), x = cx + px * u, y = cy + py * u;
      g.strokeStyle = '#071a32bb';
      g.lineWidth = 7 * d; disc(x, y, u * 1.28); g.stroke();
      g.strokeStyle = this.held >= 0 ? '#22d8c1' : '#367da8';
      g.lineWidth = 3 * d; disc(x, y, u * 1.28); g.stroke();
      g.lineWidth = 2 * d; g.beginPath();
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(x + a * u * 1.28, y + b * u * 1.28); g.lineTo(x + a * u * 1.7, y + b * u * 1.7); }
      g.stroke(); disc(x, y, 4 * d, '#ffd60a');
      // Ein ausgelagertes Visier bleibt auch bei starkem Schwanken auffindbar.
      const ax = clamp(x, 14 * d, W - 14 * d);
      const ay = clamp(y, ((this.inset ?? 0) + (s.spares ? 120 : 100)) * d, H - (168 + (this.insetBottom ?? 0)) * d);
      if (this.phase === 'aim' && (ax !== x || ay !== y)) {
        const a = Math.atan2(y - ay, x - ax);
        g.beginPath();
        for (const delta of [0, 2.45, -2.45]) g.lineTo(ax + 11 * d * Math.cos(a + delta), ay + 11 * d * Math.sin(a + delta));
        g.closePath(); g.strokeStyle = '#071a32'; g.stroke(); g.fillStyle = '#ffd60a'; g.fill();
      }
    }

    this.#strip(g, cx, d, over);
    this.#status(g, W, H, d, q);
  }

  /** Fünf Scheiben, Wind und Nachlader am oberen Rand. */
  #strip(g, cx, d, over) {
    const s = this.series, top = (this.inset ?? 0) * d + 34 * d;
    const disc = (x, y, r, fill) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = fill; g.fill(); };
    g.fillStyle = '#071a32ed'; g.beginPath(); g.roundRect(cx - 112 * d, top - 22 * d, 224 * d, (s.spares ? 92 : 72) * d, 12 * d); g.fill();
    for (let i = 0; i < 5; i++) {
      const x = cx + (i - 2) * 38 * d, now = i === this.target && !over;
      disc(x, top, 13 * d, s.hits[i] ? '#ffffff' : '#10192b');
      g.lineWidth = (now ? 4 : 2) * d; g.strokeStyle = now ? '#53f2d3' : '#ffffff'; g.stroke();
      if (s.shots.length > i && !s.hits[i]) {
        g.strokeStyle = '#ff5470'; g.lineWidth = 3 * d; g.beginPath();
        g.moveTo(x - 5 * d, top - 5 * d); g.lineTo(x + 5 * d, top + 5 * d); g.moveTo(x + 5 * d, top - 5 * d); g.lineTo(x - 5 * d, top + 5 * d); g.stroke();
      }
    }
    g.textAlign = 'center'; g.fillStyle = '#ffffff'; g.font = `600 ${15 * d}px Barlow,sans-serif`;
    const w = Math.round(Math.abs(this.wind) * 5);
    g.fillText(w === 0 ? 'Kein Wind' : `Wind ${this.wind > 0 ? '→' : '←'} Stärke ${w} von 5`, cx, top + 38 * d);
    if (s.spares) g.fillText(`Nachlader übrig: ${Math.max(0, s.spares - Math.max(0, s.shots.length - 5))}`, cx, top + 58 * d);
  }

  /** Atem und Puls. */
  #status(g, W, H, d, q) {
    const left = 20 * d, by = H - 74 * d - (this.insetBottom ?? 0) * d, bw = W - 170 * d;
    const calm = this.timing === 'calm', air = this.held < 0 ? 1 : Math.max(0, 1 - this.held / (q.win + 1.2));
    const label = this.lock > 0 ? (this.phase === 'setup' ? (this.standing ? 'Stehend anlegen' : 'Liegend anlegen') : 'Nachladen') : this.held < 0 ? 'Zielen: Finger auflegen' : calm ? 'Jetzt ruhig' : this.held < q.win ? 'Beruhigt sich' : 'Luft wird knapp';
    g.fillStyle = '#071a32ed'; g.beginPath(); g.roundRect(left - 10 * d, by - 32 * d, bw + 20 * d, 86 * d, 12 * d); g.fill();
    g.textAlign = 'left'; g.font = `600 ${15 * d}px Barlow,sans-serif`; g.fillStyle = '#ffffff'; g.fillText(label, left, by - 10 * d, bw);
    g.fillStyle = '#ffffff33'; g.fillRect(left, by, bw, 16 * d);
    g.fillStyle = this.held < 0 ? '#7f93b5' : calm ? '#53f2d3' : this.held < q.win ? '#5d8be6' : '#d6173a'; g.fillRect(left, by, bw * air, 16 * d);
    g.beginPath(); g.arc(left + 8 * d, by + 36 * d, (5 + 3 * Math.exp(-this.beat * 5)) * d, 0, TAU); g.fillStyle = '#d6173a'; g.fill();
    g.fillStyle = '#ffffff'; g.fillText(`Puls ${Math.round(this.skier.pulse)}`, left + 24 * d, by + 41 * d);
  }

  /** Nur für Tests: aktuelle Ruhe des Visiers. */
  get steady() { return steadiness(this.q, this.held); }
  destroy() { this.off.forEach((f) => f()); }
}
