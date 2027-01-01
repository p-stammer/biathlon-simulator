import { racePace } from '../core/ai.js';
import { RaceAudio } from './audio.js';
import { RaceScene } from '../render/scene.js';
import { RangeGame } from '../shooting/range.js';
import { formatGap, formatTime } from '../core/race.js';
import { BOX_LEN, cornerLimit } from '../core/physics.js';
import { clamp, lerp } from '../core/rng.js';
import { NATIONS, fullName } from '../data/roster.js';
import { elevationScale, outline, slopeColor } from './courseMap.js';

const BRAKE = 0.12, TUCK = 0.27, EVEN = 0.56, HARD = 0.8; // Zonen des Temporeglers von unten; bei EVEN bleibt die Energie gleich
const HTML = `
<canvas class="scene"></canvas>
<div class="broadcast" hidden><span></span><strong></strong><small></small></div>
<div class="hud">
  <div class="rail">
    <div class="strip"><i data-h="progress"></i><b data-h="rank"></b><div class="info"><span data-h="gap"></span><span data-h="lap"></span></div><span data-h="shots" class="miss" hidden></span><div class="speed"><b data-h="speed"></b><small>km/h</small></div><button class="quit" data-h="pause" aria-label="Pause"><i></i></button></div>
    <div class="under"><div class="terrain"><canvas class="map" width="288" height="384" aria-hidden="true"></canvas><span data-h="grade"></span><span data-h="hill" hidden></span></div>
      <div class="feed"><div class="board" data-h="board" hidden></div><div class="toast" data-h="toast" role="status"></div>
        <div class="chips"><span data-h="corner" class="chip warn" hidden></span><span data-h="near" class="chip" hidden></span><span data-h="lead" class="chip" hidden></span><span data-h="draft" class="chip" hidden>Windschatten<i><em></em></i></span></div></div></div>
  </div>
  <div class="steer" data-h="steer"><i></i><span>Zum Lenken ziehen</span></div>
  <button class="push" data-h="push" hidden>Anschieben</button>
  <div class="tempo" data-h="tempo" role="slider" tabindex="0" aria-label="Tempo" aria-valuemin="0" aria-valuemax="100"><div class="groove"><em class="base"></em></div><em data-h="suggest" hidden></em><i><span data-h="zone"></span></i></div>
  <div class="foot"><div class="pulse" data-h="pulse"><i></i><b></b></div><div class="energy"><i data-h="cap"></i><i data-h="energy"></i><span data-h="etext"></span></div></div>
</div>
<div class="shoot" hidden><canvas></canvas><button class="trigger">Abzug</button><div class="ticker"></div></div>
<div class="wait" hidden><div><h2></h2><p></p><div class="load"><i></i></div></div></div>
<div class="pause" hidden><div><h2>Pause</h2><button data-act="resume" class="main">Weiter</button><button data-act="sound"></button><button data-act="auto">Rest simulieren</button></div></div>`;

/** Führt ein von Hand gelaufenes Rennen: Steuerung, HUD, Schießstand, Vorspulen. */
export class RaceView {
  constructor(root, race, { yellowId, rivalId, assist = true, onDone }) {
    this.root = root; this.race = race; this.onDone = onDone; this.assist = assist;
    root.innerHTML = HTML;
    root.className = 'race';
    this.h = Object.fromEntries([...root.querySelectorAll('[data-h]')].map((e) => [e.dataset.h, e]));
    this.audio = new RaceAudio();
    this.scene = new RaceScene(root.querySelector('.scene'));
    this.scene.setRace(race, (sk) => (sk.athlete.id === yellowId && !race.teams ? '#ffd60a' : '#ffffff'));
    this.broadcast = root.querySelector('.broadcast');
    this.soundButton = root.querySelector('[data-act=sound]');
    this.rivalId = rivalId;
    this.map = root.querySelector('.map').getContext('2d');
    this.tempo = EVEN; this.steer = 0; this.keys = new Set(); this.pushHeld = false;
    this.toastUntil = 0; this.paused = false; this.dead = false; this.finishedAt = null;
    this.off = [];
    this.#bind();
    this.#profile();
    this.hold = race.massed && race.player?.startTime === 0 && !race.time ? 4 : 0; // Kamerafahrt vor dem Startschuss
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
      if (act === 'sound') { this.audio.toggle(); this.#pause(true); }
      if (act === 'auto') { this.#pause(false); this.#handOver(); }
    });
  }

  #pause(on) {
    this.paused = on;
    if (this.range) this.range.paused = on;
    if (on) this.keys.clear();
    this.audio.pause(on);
    this.soundButton.textContent = this.audio.enabled ? 'Ton ausschalten' : 'Ton einschalten';
    this.root.querySelector('.pause').hidden = !on;
  }

  /** Rest des Rennens an die KI geben. */
  #handOver() {
    const p = this.race.player;
    this.#closeRange();
    if (p) { p.isPlayer = false; if (p.series) { p.series.manual = false; p.series.nextAt = Math.max(p.series.nextAt, this.race.time); } }
    this.race.playerId = null;
    this.audio.pause(true);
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
    if (this.hold > 0) { this.hold -= real; rest = 0; }
    while (rest > 1e-4) { const dt = Math.min(rest, 1 / 45); race.step(dt); rest -= dt; }
    this.#events(me);
    if (this.range) this.range.update(real);
    const aiming = this.range && this.range.phase !== 'setup';
    this.root.classList.toggle('settling', !!this.range && !aiming);
    this.scene.draw(me, real, { shot: this.range ? (aiming ? 'aim' : 'range') : me.state === 'waiting' && (this.hold > 0.9 || me.startTime - race.time > 0.9) ? 'intro' : me.state === 'done' ? 'finish' : 'chase' });
    this.#hud(me, now);
    this.#broadcast(me);
    this.audio.update(me, race, real, this.range?.held >= 0);

    if (me.state === 'done') {
      this.finishedAt ??= race.time;
      if (race.time - this.finishedAt > 5) {
        this.audio.pause(true);
        this.#await(() => false, 'Warten auf die Konkurrenz');
      }
    }
  }

  #broadcast(me) {
    const intro = me.state === 'waiting', finish = me.state === 'done';
    const panel = this.broadcast;
    if (intro || finish) {
      if (panel.hidden || panel.dataset.stage !== me.state) {
        this.root.classList.add('telecast');
        panel.hidden = false;
        panel.dataset.stage = me.state;
        panel.children[0].textContent = `${this.race.competition ?? 'Biathlon'} · ${this.race.venue.name} · ${this.race.def.name}`;
        panel.children[1].textContent = `${me.bib} · ${fullName(me.athlete)}`;
      }
      const remaining = Math.max(this.hold, me.startTime - this.race.time);
      const label = intro ? `Start in ${Math.max(1, Math.ceil(remaining))} s` : `${this.race.teams ? 'Wechsel / Ziel' : 'Zielzeit'} · ${formatTime(me.net)}`;
      if (panel.lastChild.textContent !== label) panel.lastChild.textContent = label;
    } else if (!panel.hidden) {
      panel.hidden = true;
      this.root.classList.remove('telecast');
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
    c.ratio = t < TUCK ? 0 : t < EVEN ? lerp(0.5, 1, (t - TUCK) / (EVEN - TUCK)) : t < HARD ? lerp(1, 1.4, (t - EVEN) / (HARD - EVEN)) : lerp(1.4, me.phys.maxRatio, Math.min(1, (t - HARD) / (0.95 - HARD)));
    let s = this.steer + (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0);
    if (this.assist) { // Lenkhilfe hält einen Teil der Fliehkraft
      const curve = me.track.curveAt(me.dist);
      s += (0.65 * Math.sign(curve) * Math.min(me.demand, 2) * 1.5) / me.phys.steer;
    }
    if (me.track.kind === 'penalty') s = (-me.d * 1.4 + Math.sign(me.track.curveAt(me.dist)) * Math.min(me.demand, 1) * 1.5) / me.phys.steer; // Strafrunde: Spur halten, nur das Tempo zählt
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
      if (e.type === 'kick' && me.state === 'ski' && e.sk !== me && me.leg === e.sk.leg && me.lap === e.sk.lap
        && Math.abs(e.sk.dist - me.dist) < 10 && !this.kickShown) {
        this.#toast(`${e.sk.athlete.last} zieht an!`);
        this.kickShown = true;
      }
      if (e.type === 'counter' && e.sk.athlete.id === this.rivalId && !this.range) this.#toast(`${e.sk.athlete.last} greift an!`);
      if (e.sk !== me) continue;
      this.audio.event(e.type, e.hit ?? e.misses === 0);
      if (e.type === 'start') this.#toast(race.weather ? `${race.weather.sky} · ${race.weather.actual} °C` : 'Los geht’s!');
      if (e.type === 'split' && e.split.cp.label.startsWith('Nach') && me.lap === race.def.laps - 1) this.#toast('Schlussrunde!', 'good');
      if (e.type === 'fall') this.#toast('Aus der Kurve geflogen!', 'bad');
      if (e.type === 'split') { this.board = { cp: e.split.cp, until: race.time + (e.split.cp.label.startsWith('Nach') ? 8 : 5) }; this.boardAt = 0; }
      if (e.type === 'split' && !race.massed && !(e.split.cp.label.startsWith('Nach') && me.lap === race.def.laps - 1)) this.#toast(`${e.split.rank}. Zwischenzeit ${e.split.rank === 1 ? formatTime(e.split.net) : formatGap(e.split.gap)}`, e.split.rank <= 10 ? 'good' : '');
      if (e.type === 'range-approach') this.#toast(`Schießstand: Bahn ${race.stand.lanes - me.lane}, ${me.series.position === 'prone' ? 'liegend' : 'stehend'}`);
      if (e.type === 'range-in') this.#openRange(me);
      if (e.type === 'range-out') {
        this.#closeRange();
        if (!e.misses) this.#toast('Fehlerfrei!', 'good');
        else if (race.def.timePenalty) this.#toast(`${e.misses * race.cfg.timePenalty} Strafsekunden`, 'bad');
        else this.#toast(e.misses === 1 ? '1 Strafrunde' : `${e.misses} Strafrunden`, 'bad');
        this.tempo = EVEN;
      }
      if (e.type === 'finish') { this.#toast('Im Ziel!', 'good'); if (!race.teams) this.board = { finish: true, until: race.time + 9 }; }
    }
  }

  #rival(sk, me) { return sk.athlete.id === this.rivalId || Math.abs(this.race.progressOf(sk) - this.race.progressOf(me)) < 60 || sk.athlete.nation === me.athlete.nation; }
  #ticker(text) { const t = this.root.querySelector('.ticker'); t.textContent = text; }

  #openRange(me) {
    const box = this.root.querySelector('.shoot');
    box.hidden = false;
    this.root.classList.add('shooting');
    const goal = this.race.rangeGoal === me.series.position && !me.shoots.some((s) => s.position === me.series.position);
    this.#ticker((me.series.position === 'prone' ? 'Liegendschießen' : 'Stehendschießen') + (goal ? ' · Ziel 4 von 5' : ''));
    this.range = new RangeGame({ canvas: box.querySelector('canvas'), trigger: box.querySelector('.trigger'), race: this.race, skier: me });
    const css = getComputedStyle(this.root);
    this.range.inset = (document.documentElement.classList.contains('installed') ? 56 : 42) + (parseFloat(css.getPropertyValue('--sat')) || 0);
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
    set(h.speed, `${Math.round(me.state === 'ski' || me.state === 'range' ? me.v * 3.6 : 0)}`);
    set(h.lap, me.track.kind === 'penalty' ? (me.penaltyLeft > me.track.length * 1.01 ? `Strafrunde ${Math.floor(me.dist / me.track.length) + 1} von ${Math.round(me.penaltyLeft / me.track.length)}` : 'Strafrunde') : me.state === 'range' ? ({ out: 'Ausfahrt', loop: 'Zur Strafrunde' }[me.via.phase] ?? 'Schießstand') : `Runde ${Math.min(me.lap + 1, race.def.laps)}/${race.def.laps}`);
    const onCourse = me.track === race.track && me.state === 'ski';
    const start = me.lap ? race.stand.exit : me.slot.dist;
    const lap = me.dist - me.lap * race.track.length;
    const end = race.track.length - (me.lap + 1 < race.def.laps ? race.stand.fork : 0);
    const fraction = (lap - start) / (end - start);
    h.progress.style.width = `${100 * clamp(me.state === 'done' ? 1 : fraction, 0, 1)}%`;
    h.progress.hidden = !onCourse && me.state !== 'done';
    h.grade.hidden = !onCourse;
    const climbs = race.track.terrain.climbs;
    const next = onCourse ? climbs.findIndex((c) => lap < c.end && c.start - lap <= 35) : -1;
    h.hill.hidden = next < 0;
    if (next >= 0) {
      const hill = climbs[next], before = lap < hill.start;
      const meters = Math.ceil((before ? hill.start : hill.end) - lap);
      set(h.hill, `Berg ${next + 1}/${climbs.length}\n${before ? 'in' : 'noch'} ${meters} m`);
      h.hill.classList.toggle('climbing', !before);
    }
    if (onCourse) {
      const grade = Math.round(race.track.gradeAt(me.dist) * 100);
      set(h.grade, `${grade > 0 ? '↗ +' : grade < 0 ? '↘ ' : '→ '}${grade} %`);
    }
    h.shots.hidden = !me.shoots.length;
    set(h.shots, me.shoots.map((s) => s.misses).join(' '));
    h.energy.style.width = `${me.energy}%`;
    h.energy.className = me.blown ? 'empty' : me.energy < 20 ? 'low' : '';
    h.cap.style.width = `${me.cap}%`;
    set(h.etext, me.blown ? 'Tempo reduzieren' : `Energie  ${Math.round(me.energy)} %`);
    h.draft.hidden = me.draft < 0.04 || me.state !== 'ski';
    h.draft.querySelector('em').style.width = `${Math.min(100, me.draft * 250)}%`;
    set(h.pulse.querySelector('b'), `${Math.round(me.pulse)}`);
    h.pulse.dataset.zone = me.pulse < 150 ? 'low' : me.pulse < 176 ? 'mid' : 'high';
    h.pulse.querySelector('i').style.animationDuration = `${(60 / me.pulse).toFixed(2)}s`;
    let limit = 99;
    for (let x = 0; x < me.v * 2.5; x += 4) limit = Math.min(limit, Math.sqrt(cornerLimit(me.track, me.dist + x, me.phys.grip) ** 2 + 2 * 2.2 * x));
    const danger = me.state === 'ski' && me.track === race.track && (me.v > limit || me.risk > 0);
    h.corner.hidden = !danger;
    if (danger) { set(h.corner, me.risk > 0 ? 'Du rutschst nach außen!' : 'Kurve: Tempo raus'); h.corner.classList.toggle('hot', me.risk > 0); }
    const toRange = me.lap < race.def.laps - 1 && me.state === 'ski' && me.track === race.track ? (me.lap + 1) * race.track.length - race.stand.fork - me.dist : 1e9;
    const last = me.lap === race.def.laps - 1, remaining = race.total - me.dist;
    h.suggest.hidden = !onCourse;
    if (onCourse) {
      const plan = racePace(me, { progress: clamp(me.dist / race.total, 0, 1), remaining, last, toRange }, me.track.gradeAt(me.dist));
      const ratio = me.blown ? 0.6 : plan.ratio;
      const pos = danger ? BRAKE / 2 : plan.tuck ? (BRAKE + TUCK) / 2
        : ratio < 1 ? lerp(TUCK, EVEN, Math.max(0, 2 * ratio - 1))
        : ratio < 1.4 ? lerp(EVEN, HARD, (ratio - 1) / 0.4) : lerp(HARD, 0.95, (ratio - 1.4) / (me.phys.maxRatio - 1.4));
      h.suggest.style.bottom = `${100 * pos}%`;
      if (last) set(h.lap, `${race.teams && me.leg < 3 ? 'Wechsel' : 'Ziel'} in ${Math.ceil(remaining)} m`);
    }
    h.near.hidden = toRange > 130;
    if (!h.near.hidden) set(h.near, `Schießstand in ${Math.ceil(toRange / 10) * 10} m`);
    const lead = me.leadGap;
    h.lead.hidden = !lead || lead.gap > 18 || me.state !== 'ski';
    if (!h.lead.hidden) set(h.lead, `${lead.sk.athlete.last} (${lead.sk.athlete.nation})`);
    const canPush = me.state === 'ski' && lead && lead.gap < BOX_LEN + 1.6 && Math.abs(lead.d - me.d) < 0.6 && me.v > 7 && lead.sk.tuck;
    if (h.push.hidden === !!canPush && !this.pushHeld) h.push.hidden = !canPush;
    h.push.classList.toggle('on', me.pushing);
    h.tempo.querySelector('i').style.bottom = `calc(${this.tempo * 100}% - ${this.tempo * 30}px)`;
    set(h.zone, this.tempo < BRAKE ? 'Bremse' : this.tempo < TUCK ? 'Hocke' : this.tempo < 0.5 ? 'Locker' : this.tempo < 0.62 ? 'Renntempo' : this.tempo < HARD ? 'Hart' : 'Sprint');
    h.steer.classList.toggle('known', race.time - me.startTime > 9);
    h.tempo.setAttribute('aria-valuenow', Math.round(this.tempo * 100));
    h.steer.querySelector('i').style.transform = `translateX(${this.steer * 38}px)`;
    if (this.race.time > this.toastUntil) h.toast.classList.remove('on');
    this.#board(me);
    this.#drawMap(me);
  }

  /** Zwischenstand: die ersten drei und die Plätze um dich herum. Neue Zeiten rücken live nach. */
  #board(me) {
    const { board, race } = this, el = this.h.board;
    el.hidden = !board || race.time > board.until || !!this.range;
    this.root.classList.toggle('boarded', !el.hidden);
    if (el.hidden || race.time < this.boardAt) return;
    this.boardAt = race.time + 0.3;
    const all = (board.finish ? race.skiers.filter((s) => s.state === 'done').map((sk) => ({ sk, net: sk.net })) : board.cp.times.filter((t) => t.leg === me.leg)).sort((a, b) => a.net - b.net);
    const mine = all.findIndex((t) => t.sk === me);
    if (mine < 0) { el.hidden = true; return; }
    const pick = [...new Set([0, 1, 2, mine - 1, mine, mine + 1])].filter((i) => i >= 0 && i < all.length).sort((a, b) => a - b);
    const shot = !board.finish && /^Nach Schießen (\d)/.exec(board.cp.label), n = shot ? +shot[1] - 1 : 0;
    const miss = (sk) => (board.finish ? sk.shoots.reduce((a, s) => a + s.misses, 0) : sk.shoots[n]?.misses ?? 0);
    const counts = shot || board.finish;
    el.replaceChildren();
    const row = (cls, ...cells) => { const r = document.createElement('div'); r.className = cls; for (const c of cells) { const s = document.createElement('span'); if (c?.color) { s.style.background = c.color; s.className = 'nat'; } else s.textContent = c; r.append(s); } el.append(r); };
    row('cap', board.finish ? 'Ziel' : shot ? `Nach dem ${n + 1}. Schießen` : board.cp.label, counts ? 'Fehler' : '');
    const rival = this.rivalId && all.find((t) => t.sk.athlete.id === this.rivalId);
    if (rival) {
      const diff = all[mine].net - rival.net;
      row('versus', `Duell · ${rival.sk.athlete.last}`, Math.abs(diff) < 0.05 ? 'zeitgleich' : `${Math.abs(diff).toFixed(1).replace('.', ',')} s ${diff < 0 ? 'vor' : 'zurück'}`);
    }
    let prev = -1;
    for (const i of pick) {
      const { sk, net } = all[i];
      row(`${sk === me ? 'me' : sk.athlete.id === this.rivalId ? 'rival' : ''} ${i > prev + 1 ? 'cut' : ''}`, `${i + 1}`, { color: NATIONS[sk.athlete.nation].color }, sk.athlete.last, counts ? `${miss(sk)}` : '', i === 0 ? formatTime(net) : formatGap(net - all[0].net));
      prev = i;
    }
  }

  /** Karte und Höhenprofil einmal vorzeichnen, danach nur noch die Punkte. */
  #profile() {
    const t = this.race.track, W = 288, H = 288;
    this.way = outline(t, W, H, 26);
    const { lo, span } = elevationScale(t);
    this.prof = [...t.y].map((y, i) => [16 + (i / t.n) * (W - 32), 364 - ((y - lo) / span) * 64]);
    const c = this.mapBase = Object.assign(document.createElement('canvas'), { width: W, height: 384 }), g = c.getContext('2d');
    g.fillStyle = 'rgba(7,26,50,.90)'; g.beginPath(); g.roundRect(0, 0, W, 384, 30); g.fill();
    g.lineCap = g.lineJoin = 'round';
    for (const [pts, w] of [[this.way, 11], [this.prof, 7]]) for (let i = 0; i < t.n; i++) {
      if (i === t.n - 1 && pts === this.prof) break;
      const a = pts[i], b = pts[(i + 1) % t.n];
      g.strokeStyle = slopeColor(t.grade[i]); g.lineWidth = w; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke();
    }
    const [x, y] = this.way[0]; g.fillStyle = '#041226'; g.fillRect(x - 13, y - 13, 26, 26); g.fillStyle = '#fff'; g.fillRect(x - 9, y - 9, 9, 9); g.fillRect(x, y, 9, 9);
  }
  #drawMap(me) {
    const g = this.map, t = this.race.track;
    g.clearRect(0, 0, 288, 384); g.drawImage(this.mapBase, 0, 0);
    const dot = (pts, s, r, c) => { g.beginPath(); g.arc(...pts[Math.min(t.n - 1, Math.floor(t.wrap(s) / t.step))], r, 0, 7); g.fillStyle = c; g.fill(); };
    for (const s of this.race.skiers) if (s !== me && s.state === 'ski' && s.track === t) { dot(this.way, s.dist, 9, '#fff'); dot(this.way, s.dist, 7, NATIONS[s.athlete.nation].color); }
    const at = me.track === t ? me.dist : 0;
    for (const p of [this.way, this.prof]) { dot(p, at, 17, '#10192b'); dot(p, at, 12, '#53f2d3'); }
  }

  destroy() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.#closeRange();
    this.off.forEach((f) => f());
    this.audio.dispose();
    this.scene.dispose();
  }
}
