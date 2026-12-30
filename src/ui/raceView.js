import { RaceScene } from '../render/scene.js';
import { RangeGame } from '../shooting/range.js';
import { formatGap, formatTime } from '../core/race.js';
import { BOX_LEN, cornerLimit } from '../core/physics.js';
import { clamp, lerp } from '../core/rng.js';
import { NATIONS, fullName } from '../data/roster.js';

const BRAKE = 0.12, TUCK = 0.27; // Zonen des Temporeglers von unten
const HTML = `
<canvas class="scene"></canvas>
<div class="hud">
  <div class="top"><div><b data-h="rank"></b><span data-h="gap"></span></div>
    <div class="right"><b data-h="speed"></b><span data-h="lap"></span><span data-h="shots" class="dots"></span></div></div>
  <canvas class="map" width="300" height="70" aria-hidden="true"></canvas>
  <div class="chips"><span data-h="lead" class="chip" hidden></span><span data-h="draft" class="chip" hidden>Windschatten</span><span data-h="corner" class="chip warn" hidden></span></div>
  <div class="toast" data-h="toast" role="status"></div>
  <div class="steer" data-h="steer"><i></i><span>Lenken: seitlich ziehen</span></div>
  <button class="push" data-h="push" hidden>Anschieben</button>
  <div class="tempo" data-h="tempo" role="slider" tabindex="0" aria-label="Tempo" aria-valuemin="0" aria-valuemax="100"><em class="base"></em><i></i>
    <span style="bottom:88%">Sprint</span><span style="bottom:60%">Hart</span><span style="bottom:34%">Locker</span><span style="bottom:15%">Hocke</span><span style="bottom:2%">Bremse</span></div>
  <div class="energy"><i data-h="cap"></i><i data-h="energy"></i><span data-h="etext"></span></div>
  <button class="quit" data-h="pause" aria-label="Pause">II</button>
</div>
<div class="shoot" hidden><canvas></canvas><button class="trigger">Abzug</button><div class="ticker"></div></div>
<div class="wait" hidden><div><h2></h2><p></p><div class="load"><i></i></div></div></div>
<div class="pause" hidden><div><h2>Pause</h2><button data-act="resume" class="main">Weiter</button><button data-act="auto">Rest simulieren</button></div></div>`;

/** Führt ein von Hand gelaufenes Rennen: Steuerung, HUD, Schießstand, Vorspulen. */
export class RaceView {
  constructor(root, race, { yellowId, assist = true, onDone }) {
    this.root = root; this.race = race; this.onDone = onDone; this.assist = assist;
    root.innerHTML = HTML;
    root.className = 'race';
    this.h = Object.fromEntries([...root.querySelectorAll('[data-h]')].map((e) => [e.dataset.h, e]));
    this.scene = new RaceScene(root.querySelector('.scene'));
    this.scene.setRace(race, (sk) => (sk.athlete.id === yellowId && !race.teams ? '#ffd60a' : '#ffffff'));
    this.map = root.querySelector('.map').getContext('2d');
    this.tempo = 0.5; this.steer = 0; this.keys = new Set(); this.pushHeld = false;
    this.toastUntil = 0; this.paused = false; this.dead = false; this.finishedAt = null;
    this.off = [];
    this.#bind();
    this.#profile();
    this.last = performance.now();
    this.#await(() => race.player && race.time >= race.player.startTime - 4 && race.player.state === 'waiting' || race.player?.state === 'ski', race.teams ? 'Deine Mitläufer sind unterwegs' : 'Vor dir starten die Ersten');
    this.loop = (now) => this.#frame(now);
    this.raf = requestAnimationFrame(this.loop);
  }

  #on(el, ev, fn) { el.addEventListener(ev, fn, { passive: false }); this.off.push(() => el.removeEventListener(ev, fn)); }

  #bind() {
    const { tempo, steer, push } = this.h;
    const drag = (el, move, end) => {
      let id = null;
      this.#on(el, 'pointerdown', (e) => { e.preventDefault(); if (id !== null) return; id = e.pointerId; el.setPointerCapture?.(id); move(e, true); });
      this.#on(el, 'pointermove', (e) => { if (e.pointerId === id) move(e, false); });
      const up = (e) => { if (e.pointerId === id) { id = null; end?.(); } };
      this.#on(el, 'pointerup', up); this.#on(el, 'pointercancel', up);
    };
    drag(tempo, (e) => { const r = tempo.getBoundingClientRect(); this.tempo = clamp(1 - (e.clientY - r.top) / r.height, 0, 1); }, () => { if (this.tempo < BRAKE) this.tempo = (BRAKE + TUCK) / 2; }); // Bremse löst sich beim Loslassen
    let x0 = 0;
    drag(steer, (e, first) => { if (first) x0 = e.clientX; this.steer = clamp((e.clientX - x0) / 55, -1, 1); }, () => { this.steer = 0; });
    drag(push, () => { this.pushHeld = true; }, () => { this.pushHeld = false; });
    this.#on(window, 'keydown', (e) => { if (/^Arrow/.test(e.key) || e.code === 'Space') { e.preventDefault(); this.keys.add(e.code); } if (e.key === 'Escape') this.#pause(true); });
    this.#on(window, 'keyup', (e) => this.keys.delete(e.code));
    this.#on(window, 'resize', () => { this.scene.resize(); });
    this.#on(document, 'visibilitychange', () => { if (document.hidden && this.race.player?.state !== 'done') this.#pause(true); });
    this.#on(this.h.pause, 'click', () => this.#pause(true));
    this.#on(this.root.querySelector('.pause'), 'click', (e) => {
      const act = e.target.dataset.act;
      if (act === 'resume') this.#pause(false);
      if (act === 'auto') { this.#pause(false); this.#handOver(); }
    });
  }

  #pause(on) { this.paused = on; this.root.querySelector('.pause').hidden = !on; }

  /** Rest des Rennens an die KI geben. */
  #handOver() {
    const p = this.race.player;
    this.#closeRange();
    if (p) { p.isPlayer = false; if (p.series) { p.series.manual = false; p.series.nextAt = Math.max(p.series.nextAt, this.race.time); } }
    this.race.playerId = null;
    this.finishedAt = this.finishedAt ?? 0;
    this.#await(() => false, 'Das Rennen wird zu Ende gelaufen');
  }

  /** Vorspulen in kleinen Häppchen, damit das Handy bedienbar bleibt. */
  #await(until, title) {
    this.waiting = { until, title };
    const box = this.root.querySelector('.wait');
    box.hidden = false;
    box.querySelector('h2').textContent = title;
  }

  #frame(now) {
    if (this.dead) return;
    this.raf = requestAnimationFrame(this.loop);
    const real = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (this.paused) return;
    const { race } = this;
    if (this.waiting) {
      const done = race.fastForward(this.waiting.until, 28, 0.15);
      race.drainEvents();
      const box = this.root.querySelector('.wait');
      const all = race.teams ? race.teams.length * 4 : race.skiers.length;
      const fin = race.skiers.filter((s) => s.state === 'done').length;
      box.querySelector('p').textContent = `Rennzeit ${formatTime(race.time)}, ${fin} von ${all} im Ziel`;
      box.querySelector('i').style.width = `${(100 * fin) / all}%`;
      if (race.finished) { this.destroy(); this.onDone(race); return; }
      if (done) { this.waiting = null; box.hidden = true; }
      return;
    }
    const me = race.player;
    this.#input(me);
    let rest = Math.min(real, 0.07);
    while (rest > 1e-4) { const dt = Math.min(rest, 1 / 45); race.step(dt); rest -= dt; }
    this.#events(me);
    if (this.range) this.range.update(real);
    else this.scene.draw(me, real);
    this.#hud(me, now);
    if (me.state === 'done') {
      this.finishedAt ??= race.time;
      if (race.time - this.finishedAt > 2.5) this.#await(() => false, 'Warten auf die Konkurrenz');
    }
  }

  #input(me) {
    const k = this.keys, c = this.race.playerCtl;
    if (k.has('ArrowUp')) this.tempo = Math.min(1, this.tempo + 0.012);
    if (k.has('ArrowDown')) this.tempo = Math.max(0, this.tempo - 0.018);
    else if (this.tempo < BRAKE && !this.h.tempo.matches(':active') && k.size === 0 && this.keyBrake) this.tempo = 0.2;
    this.keyBrake = k.has('ArrowDown');
    const t = this.tempo;
    c.brake = t < BRAKE ? 0.4 + 0.6 * (1 - t / BRAKE) : 0;
    c.tuck = t >= BRAKE && t < TUCK;
    c.ratio = t < TUCK ? 0 : lerp(0.55, me.phys.maxRatio, (t - TUCK) / (1 - TUCK));
    let s = this.steer + (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0);
    if (this.assist) { // Lenkhilfe hält einen Teil der Fliehkraft
      const curve = me.track.curveAt(me.dist);
      s += (0.65 * Math.sign(curve) * Math.min(me.demand, 2) * 1.5) / me.phys.steer;
    }
    c.steer = clamp(s, -1, 1);
    c.push = this.pushHeld || k.has('Space');
    me.braking = c.brake > 0;
  }

  #toast(text, tone = '') { this.h.toast.textContent = text; this.h.toast.className = `toast on ${tone}`; this.toastUntil = this.race.time + 3.2; }

  #events(me) {
    const { race } = this;
    for (const e of race.drainEvents()) {
      if (this.range && e.type === 'shot' && !e.hit && e.sk !== me && this.#rival(e.sk, me)) this.#ticker(`${fullName(e.sk.athlete)} schießt daneben`);
      if (this.range && e.type === 'range-out' && e.sk !== me && this.#rival(e.sk, me)) this.#ticker(`${fullName(e.sk.athlete)} geht mit ${e.misses === 0 ? 'null Fehlern' : e.misses === 1 ? '1 Fehler' : `${e.misses} Fehlern`} raus`);
      if (e.sk !== me) continue;
      if (e.type === 'start') this.#toast('Los geht’s!');
      if (e.type === 'fall') this.#toast('Gestürzt! Gleich geht es weiter.', 'bad');
      if (e.type === 'split' && !race.massed) this.#toast(`${e.split.rank}. Zwischenzeit ${e.split.rank === 1 ? formatTime(e.split.net) : formatGap(e.split.gap)}`, e.split.rank <= 10 ? 'good' : '');
      if (e.type === 'range-in') this.#openRange(me);
      if (e.type === 'range-out') {
        this.#closeRange();
        if (!e.misses) this.#toast('Fehlerfrei!', 'good');
        else if (race.def.timePenalty) this.#toast(`${e.misses * race.cfg.timePenalty} Strafsekunden`, 'bad');
        else this.#toast(e.misses === 1 ? '1 Strafrunde' : `${e.misses} Strafrunden`, 'bad');
        this.tempo = Math.max(this.tempo, 0.5);
      }
      if (e.type === 'finish') this.#toast('Im Ziel!', 'good');
    }
  }

  #rival(sk, me) { return Math.abs(this.race.progressOf(sk) - this.race.progressOf(me)) < 60 || sk.athlete.nation === me.athlete.nation; }
  #ticker(text) { const t = this.root.querySelector('.ticker'); t.textContent = text; }

  #openRange(me) {
    const box = this.root.querySelector('.shoot');
    box.hidden = false;
    this.root.classList.add('shooting');
    this.#ticker(me.series.position === 'prone' ? 'Liegendschießen' : 'Stehendschießen');
    this.range = new RangeGame({ canvas: box.querySelector('canvas'), trigger: box.querySelector('.trigger'), race: this.race, skier: me });
    const css = getComputedStyle(document.documentElement);
    this.range.inset = 34 + (parseFloat(css.getPropertyValue('--sat')) || 0);
    this.range.insetBottom = parseFloat(css.getPropertyValue('--sab')) || 0;
  }
  #closeRange() {
    if (!this.range) return;
    this.range.destroy(); this.range = null;
    this.root.querySelector('.shoot').hidden = true;
    this.root.classList.remove('shooting');
  }

  #hud(me, now) {
    const { race, h } = this;
    if (now - (this.hudAt ?? 0) < 90) return;
    this.hudAt = now;
    const set = (el, text) => { if (el.textContent !== text) el.textContent = text; };
    if (race.massed) {
      const order = race.liveOrder(), i = order.findIndex((s) => s === me);
      set(h.rank, `${i + 1}.`);
      const other = i === 0 ? order[1] : order[0];
      const gap = other ? Math.abs(race.progressOf(other) - race.progressOf(me)) / 6.3 : 0;
      set(h.gap, other ? `${i === 0 ? 'Vorsprung' : 'Rückstand'} ${gap.toFixed(0)} s` : '');
    } else {
      set(h.rank, me.lastSplit ? `${me.lastSplit.rank}.` : '–');
      set(h.gap, formatTime(Math.max(0, race.time - me.startTime + me.timePenalty) * (me.state === 'done' ? 0 : 1) + (me.net ?? 0) * (me.state === 'done' ? 1 : 0)));
    }
    set(h.speed, `${Math.round(me.state === 'ski' ? me.v * 3.6 : 0)} km/h`);
    set(h.lap, me.track.kind === 'penalty' ? 'Strafrunde' : `Runde ${Math.min(me.lap + 1, race.def.laps)}/${race.def.laps}`);
    set(h.shots, me.shoots.length ? `Fehler ${me.shoots.map((s) => s.misses).join(' ')}` : '');
    h.energy.style.width = `${me.energy}%`;
    h.energy.className = me.blown ? 'empty' : me.energy < 20 ? 'low' : '';
    h.cap.style.width = `${me.cap}%`;
    set(h.etext, me.blown ? 'Eingebrochen, kurz rausnehmen' : 'Energie');
    h.draft.hidden = me.draft < 0.1 || me.state !== 'ski';
    if (!h.draft.hidden) set(h.draft, `Windschatten ${Math.round(me.draft * 100)} %`);
    let limit = 99;
    for (let x = 0; x < me.v * 2.5; x += 4) limit = Math.min(limit, Math.sqrt(cornerLimit(me.track, me.dist + x, me.phys.grip) ** 2 + 2 * 2.2 * x));
    const danger = me.state === 'ski' && (me.v > limit || me.risk > 0.05);
    h.corner.hidden = !danger;
    if (danger) { set(h.corner, me.risk > 0.05 ? 'Du rutschst! Bremsen!' : 'Kurve: Tempo raus'); h.corner.classList.toggle('hot', me.risk > 0.05); }
    const lead = me.leadGap;
    h.lead.hidden = !lead || lead.gap > 18 || me.state !== 'ski';
    if (!h.lead.hidden) set(h.lead, `${lead.sk.athlete.last} (${lead.sk.athlete.nation})`);
    const canPush = me.state === 'ski' && lead && lead.gap < BOX_LEN + 1.6 && Math.abs(lead.d - me.d) < 0.6 && me.v > 7 && lead.sk.tuck;
    if (h.push.hidden === !!canPush && !this.pushHeld) h.push.hidden = !canPush;
    h.push.classList.toggle('on', me.pushing);
    h.tempo.querySelector('i').style.bottom = `calc(${this.tempo * 100}% - ${this.tempo * 40}px)`;
    const base = TUCK + ((1 - 0.55) / (me.phys.maxRatio - 0.55)) * (1 - TUCK);
    h.tempo.querySelector('.base').style.bottom = `${base * 100}%`;
    h.tempo.setAttribute('aria-valuenow', Math.round(this.tempo * 100));
    h.steer.querySelector('i').style.transform = `translateX(${this.steer * 42}px)`;
    if (this.race.time > this.toastUntil) h.toast.classList.remove('on');
    this.#drawMap(me);
  }

  /** Höhenprofil der Runde mit allen Läufern in der Nähe. */
  #profile() {
    const t = this.race.track, ys = [];
    for (let i = 0; i <= 150; i++) ys.push(t.heightAt((i / 150) * t.length));
    const lo = Math.min(...ys), hi = Math.max(...ys);
    this.prof = ys.map((y) => 58 - ((y - lo) / (hi - lo)) * 42);
  }
  #drawMap(me) {
    const g = this.map, L = this.race.track.length;
    g.clearRect(0, 0, 300, 70);
    g.beginPath(); g.moveTo(0, 70);
    this.prof.forEach((y, i) => g.lineTo(i * 2, y));
    g.lineTo(300, 70); g.fillStyle = 'rgba(255,255,255,.85)'; g.fill();
    const dot = (s, r, c) => { const f = clamp(this.race.track.wrap(s) / L, 0, 1) * 150, i = Math.floor(f); g.beginPath(); g.arc(f * 2, this.prof[Math.min(150, i)] - 4, r, 0, 7); g.fillStyle = c; g.fill(); };
    for (const s of this.race.skiers) if (s !== me && s.state === 'ski' && s.track === this.race.track) dot(s.dist, 3.5, NATIONS[s.athlete.nation].color);
    if (me.track === this.race.track) { dot(me.dist, 7, '#10192b'); dot(me.dist, 5, '#ffd60a'); }
  }

  destroy() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.#closeRange();
    this.off.forEach((f) => f());
    this.scene.dispose();
  }
}
