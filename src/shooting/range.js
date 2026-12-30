import { aimProfile, steadiness, sway, windShift } from '../core/shooting.js';
import { clamp } from '../core/rng.js';

/**
 * Interaktiver Schießstand: Ein Daumen zielt und hält die Luft an, der andere drückt den Abzug.
 * Schnittstelle: new RangeGame({ canvas, trigger, race, skier, onShot }), update(dt), destroy()
 */
const TAU = Math.PI * 2, CALIBER = 0.04; // auch ein Randtreffer zählt
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(TAU * Math.random());

export class RangeGame {
  constructor({ canvas, trigger, race, skier, onShot = () => {} }) {
    Object.assign(this, { canvas, trigger, race, skier, onShot });
    this.series = skier.series;
    this.standing = this.series.position === 'standing';
    this.q = this.#profile();
    this.t = Math.random() * 20; this.beat = 0; this.held = -1;
    this.lock = this.q.setup; this.phase = 'setup';
    this.flash = null; this.pid = null; this.log = [];
    this.#next();
    this.off = [];
    const on = (el, ev, fn) => { el.addEventListener(ev, fn, { passive: false }); this.off.push(() => el.removeEventListener(ev, fn)); };
    on(canvas, 'pointerdown', (e) => {
      e.preventDefault();
      if (this.pid !== null) return;
      this.pid = e.pointerId; this.px = e.clientX; this.py = e.clientY;
      canvas.setPointerCapture?.(e.pointerId);
      if (this.lock <= 0) this.held = 0;
    });
    on(canvas, 'pointermove', (e) => {
      if (e.pointerId !== this.pid) return;
      const k = 2.5 / (Math.min(canvas.clientWidth, 520) / 2);
      if (!this.flash) {
        this.ax = clamp(this.ax + (e.clientX - this.px) * k, -3, 3);
        this.ay = clamp(this.ay + (e.clientY - this.py) * k, -3, 3);
      }
      this.px = e.clientX; this.py = e.clientY;
    });
    const release = (e) => { if (e.pointerId === this.pid) { this.pid = null; this.held = -1; } };
    on(canvas, 'pointerup', release); on(canvas, 'pointercancel', release);
    on(trigger, 'pointerdown', (e) => { e.preventDefault(); this.fire(); });
    on(window, 'keydown', (e) => { if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) this.fire(); } });
  }

  #profile() {
    return aimProfile(this.skier.athlete, this.series.position, { pulse: this.skier.pulse, pressure: this.series.pressure });
  }

  /** Neue Scheibe: Das Visier startet neben dem Schwarzen. */
  #next() {
    const n = this.series.shots.length;
    this.target = n < 5 ? n : this.series.hits.indexOf(false);
    const a = Math.random() * TAU;
    this.ax = Math.cos(a) * 1.9; this.ay = Math.sin(a) * 1.5;
    this.wind = clamp(this.series.wind + gauss() * 0.16, -1, 1); // Böen: jeder Schuss etwas anders
    this.shift = windShift(this.wind, this.series.position);
  }

  point() {
    const s = sway(this.q, this.t, this.held, this.beat);
    return [this.ax + s[0], this.ay + s[1]];
  }

  fire() {
    if (this.lock > 0 || this.series.leaveAt != null) return;
    const [px, py] = this.point();
    const y = py + gauss() * 0.05 * this.q.amp;
    const ix = px + this.shift + gauss() * 0.05 * this.q.amp; // Der Wind trägt den Schuss
    const hit = Math.hypot(ix, y) <= this.q.zone + CALIBER;
    this.flash = { x: ix, y, hit, t: 0 };
    this.race.fire(this.skier, this.target, hit);
    this.lock = this.q.load + (this.series.shots.length >= 5 ? 2.5 : 0); // Nachlader von Hand einlegen
    this.phase = 'load';
    this.held = -1;
    this.onShot(hit);
  }

  update(dt) {
    this.t += dt;
    this.beat = (this.beat + (dt * this.skier.pulse) / 60) % 1;
    this.q = this.#profile();
    if (this.held >= 0) this.held += dt;
    if (this.flash) this.flash.t += dt;
    if (this.lock > 0) {
      this.lock -= dt;
      if (this.lock <= 0 && this.series.leaveAt == null) {
        if (this.phase === 'load') this.#next();
        this.flash = null; this.phase = 'aim';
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
    const u = Math.min(W, 520 * d) / 2 / 2.75, cx = W / 2, cy = H * 0.4;
    const { q, series: s, flash: f } = this;
    const disc = (x, y, r, fill) => { g.beginPath(); g.arc(x, y, r, 0, TAU); if (fill) { g.fillStyle = fill; g.fill(); } };
    g.fillStyle = '#a9d3f5'; g.fillRect(0, 0, W, H);
    for (let i = -1; i < 9; i++) {
      const x = (i * W) / 7, top = H * (0.1 + 0.035 * (i & 1));
      g.fillStyle = '#2a7059'; g.beginPath(); g.moveTo(x, cy); g.lineTo(x + W / 11, top); g.lineTo(x + W / 11, cy); g.fill();
      g.fillStyle = '#1f5b4a'; g.beginPath(); g.moveTo(x + W / 11, cy); g.lineTo(x + W / 11, top); g.lineTo(x + W / 5.5, cy); g.fill();
    }
    g.fillStyle = '#eef5fd'; g.fillRect(0, cy - u * 1.7, W, H);
    g.fillStyle = '#ffffff'; g.fillRect(0, cy - u * 1.55, W, u * 3.1);
    g.fillStyle = '#10192b'; g.fillRect(0, cy - u * 1.58, W, 2 * d); g.fillRect(0, cy + u * 1.55, W, 2 * d);

    const over = s.leaveAt != null && (!f || f.t > 0.7);
    const covered = f?.hit && f.t > 0.08;
    if (!over) {
      disc(cx, cy, u, covered ? '#ffffff' : '#10192b');
      if (covered) { g.lineWidth = 3 * d; g.strokeStyle = '#10192b'; g.stroke(); }
      if (!this.standing && !covered) { g.lineWidth = 1.5 * d; g.strokeStyle = '#7f93b5'; disc(cx, cy, u * q.zone); g.stroke(); } // liegend zählt nur die Mitte
    }
    g.textAlign = 'center';
    if (over) {
      const n = s.hits.filter(Boolean).length;
      g.fillStyle = '#10192b'; g.font = `700 ${40 * d}px "Barlow Semi Condensed",sans-serif`;
      g.fillText(n === 5 ? 'Alles getroffen!' : `${n} von 5`, cx, cy + 14 * d);
    } else if (f) {
      disc(cx + f.x * u, cy + f.y * u, 6 * d, f.hit ? '#0a47c2' : '#d6173a');
      g.font = `700 ${26 * d}px "Barlow Semi Condensed",sans-serif`;
      g.fillText(f.hit ? 'Treffer' : 'Fehler', cx, cy + u * 2.05);
    } else if (this.phase === 'setup') {
      g.fillStyle = '#0a47c2'; g.font = `700 ${26 * d}px "Barlow Semi Condensed",sans-serif`;
      g.fillText(this.standing ? 'Stehend: ganze Scheibe zählt' : 'Liegend: nur die Mitte zählt', cx, cy + u * 2.05);
    } else {
      const [px, py] = this.point(), x = cx + px * u, y = cy + py * u;
      g.strokeStyle = this.held >= 0 ? '#0a47c2' : '#0a47c299';
      g.lineWidth = 5 * d; disc(x, y, u * 1.28); g.stroke();
      g.lineWidth = 2 * d; g.beginPath();
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(x + a * u * 1.28, y + b * u * 1.28); g.lineTo(x + a * u * 1.7, y + b * u * 1.7); }
      g.stroke(); disc(x, y, 4 * d, '#ffd60a');
    }

    // Scheibenleiste
    const top = (this.inset ?? 0) * d + 34 * d;
    for (let i = 0; i < 5; i++) {
      const x = cx + (i - 2) * 38 * d;
      disc(x, top, 13 * d, s.hits[i] ? '#ffffff' : '#10192b');
      g.lineWidth = (i === this.target ? 4 : 2) * d; g.strokeStyle = i === this.target && !over ? '#0a47c2' : '#10192b'; g.stroke();
      const tried = s.shots.length > i && !s.hits[i];
      if (tried) {
        g.strokeStyle = '#ff5470'; g.lineWidth = 3 * d; g.beginPath();
        g.moveTo(x - 5 * d, top - 5 * d); g.lineTo(x + 5 * d, top + 5 * d); g.moveTo(x + 5 * d, top - 5 * d); g.lineTo(x - 5 * d, top + 5 * d); g.stroke();
      }
    }
    g.fillStyle = '#ffffffd9'; g.fillRect(cx - 145 * d, top + 20 * d, 290 * d, (s.spares ? 44 : 24) * d);
    g.fillStyle = '#10192b'; g.font = `600 ${15 * d}px Barlow,sans-serif`;
    const w = Math.round(Math.abs(this.wind) * 5);
    g.fillText(w === 0 ? 'Kein Wind' : `Wind ${this.wind > 0 ? '→' : '←'} Stärke ${w} von 5`, cx, top + 36 * d);
    if (s.spares) g.fillText(`Nachlader übrig: ${Math.max(0, s.spares - Math.max(0, s.shots.length - 5))}`, cx, top + 56 * d);

    // Atem und Puls
    g.textAlign = 'left';
    const left = 20 * d, by = H - 74 * d - (this.insetBottom ?? 0) * d, bw = W - 170 * d;
    const calm = this.held > q.settle * 1.2 && this.held < q.win;
    const air = this.held < 0 ? 1 : Math.max(0, 1 - this.held / (q.win + 1.2));
    const label = this.lock > 0 ? (this.phase === 'setup' ? 'Anlegen' : 'Nachladen') : this.held < 0 ? 'Zielen: Finger auflegen' : calm ? 'Jetzt ruhig' : this.held < q.win ? 'Beruhigt sich' : 'Luft wird knapp';
    g.fillStyle = '#10192b'; g.fillText(label, left, by - 10 * d);
    g.fillStyle = '#c3d0e4'; g.fillRect(left, by, bw, 16 * d);
    g.fillStyle = this.held < 0 ? '#7f93b5' : calm ? '#0a47c2' : this.held < q.win ? '#5d8be6' : '#d6173a';
    g.fillRect(left, by, bw * air, 16 * d);
    disc(left + 8 * d, by + 38 * d, (5 + 3 * Math.exp(-this.beat * 5)) * d, '#d6173a');
    g.fillStyle = '#10192b'; g.fillText(`Puls ${Math.round(this.skier.pulse)}`, left + 24 * d, by + 43 * d);
  }

  /** Nur für Tests: aktuelle Ruhe des Visiers. */
  get steady() { return steadiness(this.q, this.held); }
  destroy() { this.off.forEach((f) => f()); }
}
