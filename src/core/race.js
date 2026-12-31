import { clamp } from './rng.js';
import { derive } from './attributes.js';
import { BOX_LEN, BOX_WIDTH, draftFactor, stepSkier, updateEnergy } from './physics.js';
import { makeBrain, tacticOf, think } from './ai.js';
import { hitChance, shotTiming } from './shooting.js';
import { courseTrack, glidePath, penaltyTrack, standLayout } from './track.js';
import { VENUES } from '../data/venues.js';

const P = 'prone', S = 'standing';
export const FORMATS = {
  sprint: { name: 'Sprint', laps: 3, shoots: [P, S], start: 'interval' },
  individual: { name: 'Einzel', laps: 5, shoots: [P, S, P, S], start: 'interval', timePenalty: true },
  pursuit: { name: 'Verfolgung', laps: 5, shoots: [P, P, S, S], start: 'gaps', massed: true },
  mass: { name: 'Massenstart', laps: 5, shoots: [P, P, S, S], start: 'grid', massed: true },
  relay: { name: 'Staffel', laps: 3, shoots: [P, S], start: 'grid', massed: true, legs: 4, spares: 3 },
};

/** Renndauer: Rundenlänge, Strafrunde, Startabstand, Strafzeit und Energiespeicher (tank) wachsen gemeinsam. */
export const LENGTHS = {
  short: { name: 'Kurz', scale: 0.05, tank: 0.25, penalty: 52, interval: 5, timePenalty: 8 },
  medium: { name: 'Mittel', scale: 0.6, tank: 0.55, penalty: 60, interval: 7, timePenalty: 10 },
  long: { name: 'Lang', scale: 1.2, tank: 0.9, penalty: 84, interval: 11, timePenalty: 18 },
};
export const DIFFICULTY = {
  easy: { name: 'Leicht', cp: 0.95, shoot: -0.05 },
  normal: { name: 'Normal', cp: 0.985, shoot: -0.02 },
  hard: { name: 'Schwer', cp: 1.01, shoot: 0 },
};

const FALL_TIME = 3.5;
const THINK_EVERY = 0.2;
const SLIPPING = { ratio: 0, brake: 0, tuck: false, steer: 0, push: false };

export class Race {
  /**
   * entries: [{ athlete, fatigue, wax, startGap? }] bzw. Staffel [{ nation, name, legs: [entry x4] }]
   * playerId: Athlet, der von Hand gesteuert wird (null = alles simulieren)
   */
  constructor({ format, venue, entries, rng, length = 'medium', difficulty = 'normal', playerId = null }) {
    this.format = format;
    this.def = FORMATS[format];
    this.rng = rng;
    this.cfg = LENGTHS[length];
    this.diff = DIFFICULTY[difficulty];
    this.playerId = playerId;
    this.venueKey = venue;
    this.venue = VENUES[venue];
    this.track = courseTrack(this.venue, this.cfg.scale);
    this.penalty = penaltyTrack(this.cfg.penalty);
    this.total = this.def.laps * this.track.length;
    this.stand = standLayout(this.track, this.penalty);
    this.massed = !!this.def.massed;
    this.time = 0;
    this.wind = clamp(rng.gauss() * 0.35, -1, 1);
    this.events = [];
    this.playerCtl = { ratio: 0.8, brake: 0, tuck: false, steer: 0, push: false };
    this.#buildCheckpoints();
    const duration = this.total / 6.2;
    this.wearRate = 27 / duration;

    this.skiers = [];
    this.teams = null;
    const place = (i) => { const g = gridSlot(i); return { ...g, dist: g.dist + this.stand.start }; };
    if (this.def.legs) {
      this.teams = entries.map((t, i) => ({ ...t, bib: i + 1, leg: 0, done: null, misses: 0, spares: 0, runners: [] }));
      this.teams.forEach((t, i) => this.#addLeg(t, 0, place(i)));
    } else {
      entries.forEach((e, i) => {
        const slot = this.def.start === 'grid' ? place(i) : { dist: this.stand.start, d: 0 };
        const startTime = this.def.start === 'interval' ? (i + 1) * this.cfg.interval : this.def.start === 'gaps' ? e.startGap ?? 0 : 0;
        this.#add(e, { bib: i + 1, startTime, ...slot });
      });
    }
    this.player = this.skiers.find((s) => s.isPlayer) ?? null;
  }

  #buildCheckpoints() {
    const L = this.track.length;
    this.checkpoints = [];
    this.climbs = [];
    for (let lap = 0; lap < this.def.laps; lap++) {
      for (const { start, end } of this.track.terrain.climbs) {
        this.climbs.push({ start: lap * L + start, end: lap * L + end });
      }
      this.checkpoints.push({ dist: lap * L + L / 3, label: `Runde ${lap + 1}, Zwischenzeit 1` });
      this.checkpoints.push({ dist: lap * L + (2 * L) / 3, label: `Runde ${lap + 1}, Zwischenzeit 2` });
      if (lap < this.def.laps - 1) this.checkpoints.push({ dist: (lap + 1) * L + this.stand.exit, label: `Nach Schießen ${lap + 1}` });
    }
    for (const c of this.checkpoints) c.times = [];
  }

  #add(entry, { bib, startTime, dist, d, team = null, leg = 0 }) {
    const a = entry.athlete;
    const isPlayer = a.id === this.playerId;
    const phys = derive(a, { fatigue: entry.fatigue, wax: entry.wax, cpFactor: a.id === this.playerId || a.isPlayer ? 1 : this.diff.cp });
    phys.cp *= entry.power ?? 1;
    phys.grip *= entry.equipment?.grip ?? 1;
    phys.mu *= entry.equipment?.resistance ?? 1;
    phys.tank *= this.cfg.tank; // kurze Rennen: Energie leert und füllt sich schneller
    const sk = {
      athlete: a, isPlayer, bib, startTime, team, leg, phys, calm: entry.calm ?? 0,
      state: 'waiting', track: this.track, dist, d, v: 0, vd: 0, slot: { dist, d },
      energy: 100, cap: 100, blown: false, pulse: 105, work: 0, wearRate: this.wearRate, risk: 0, demand: 0, ratio: 0, draft: 0, tuck: false,
      lap: 0, climbTimes: [], climbStart: null, shoots: [], series: null, penaltyLeft: 0, timePenalty: 0, crashes: 0, nextCp: 0, lastSplit: null,
      finish: null, net: null, pushing: false, phase: this.rng.next() * 6,
      brain: { ...makeBrain(this.rng), tactic: tacticOf(a), opponent: entry.opponent }, ctl: null, ctlAt: -1,
    };
    this.skiers.push(sk);
    return sk;
  }

  #addLeg(team, leg, slot) {
    const sk = this.#add(team.legs[leg], { bib: team.bib, startTime: this.time, team, leg, ...slot });
    team.runners.push(sk);
    team.leg = leg;
    if (sk.isPlayer) this.player = sk;
    return sk;
  }

  emit(type, sk, data = {}) { this.events.push({ type, time: this.time, sk, ...data }); }
  drainEvents() { const e = this.events; this.events = []; return e; }

  get finished() { return this.teams ? this.teams.every((t) => t.done != null) : this.skiers.every((s) => s.state === 'done'); }

  /** Rechnet bis zur Bedingung vor, höchstens maxMs Rechenzeit. true = Bedingung erreicht. */
  fastForward(until, maxMs = Infinity, dt = 0.1) {
    const t0 = performance.now();
    while (!until(this) && !this.finished) {
      this.step(dt);
      if (performance.now() - t0 > maxMs) return false;
    }
    return true;
  }

  step(dt) {
    this.time += dt;
    const onMain = [], onPenalty = [];
    for (const sk of this.skiers) {
      if (sk.state === 'done') continue;
      if (sk.state === 'waiting' && this.time >= sk.startTime) { sk.state = 'ski'; sk.v = 1.5; this.emit('start', sk); }
      if (sk.state === 'range') this.#stepRange(sk, dt);
      else if (sk.state === 'fallen') this.#stepFallen(sk, dt);
      if (sk.state === 'ski') (sk.track === this.track ? onMain : onPenalty).push(sk);
    }
    if (onMain.length) this.#stepGroup(onMain, dt);
    if (onPenalty.length) this.#stepGroup(onPenalty, dt);
  }

  #stepGroup(list, dt) {
    const track = list[0].track, L = track.length;
    for (const sk of list) sk.s = track.wrap(sk.dist);
    list.sort((a, b) => a.s - b.s);
    const n = list.length;
    const gather = (i, dir, reach, max) => {
      const out = [], s = list[i].s;
      for (let k = 1; k < n && out.length < max; k++) {
        let j = i + dir * k;
        if (j >= n) j -= n; else if (j < 0) j += n;
        const o = list[j];
        let gap = (o.s - s) * dir;
        if (gap < 0) gap += L;
        if (gap > reach) break;
        out.push({ gap, d: o.d, sk: o });
      }
      return out;
    };
    const views = list.map((sk, i) => gather(i, 1, 20, 5));

    list.forEach((sk, i) => {
      const ahead = views[i];
      const draft = track.kind === 'penalty' ? 0 : draftFactor(sk.d, ahead);
      sk.leadGap = ahead[0] ?? null;
      let ctl;
      if (sk.isPlayer) ctl = this.playerCtl;
      else if (sk.ctl && this.time - sk.ctlAt < THINK_EVERY) ctl = sk.ctl;
      else {
        const last = sk.lap === this.def.laps - 1;
        ctl = think(sk, {
          ahead, behind: gather(i, -1, 10, 2), last, massed: this.massed,
          progress: clamp(sk.dist / this.total, 0, 1),
          remaining: this.total - sk.dist,
          toRange: last ? 1e9 : (sk.lap + 1) * this.track.length - this.stand.fork - sk.dist,
        }, this, THINK_EVERY);
        sk.ctl = ctl; sk.ctlAt = this.time;
        // Seltener Fahrfehler in schnellen Kurven, bei schwachem Ski-Handling häufiger
        if (track.kind !== 'penalty' && sk.demand > 0.6 && sk.v > 7 && this.rng.chance(0.0011 * (1.5 - sk.athlete.skills.handling / 99))) sk.slip = this.time + 3;
      }
      if (sk.slip) { if (this.time > sk.slip) sk.slip = 0; else ctl = SLIPPING; }
      sk.oldDist = sk.dist;
      const r = stepSkier(sk, ctl, track, draft, dt);
      sk.oldD = r.dBefore;
      sk.dist += sk.v * dt;
      sk.pushing = false;
      if (r.crash) this.#fall(sk);
      sk.wantsPush = ctl.push && sk.tuck;
    });

    this.#contacts(list, views, dt);
    for (const sk of list) {
      if (track === this.track) this.#timeClimb(sk, dt);
      if (sk.state !== 'ski') continue;
      // Sicherung: Wer mehrere Sekunden festhängt, darf kurz durch
      sk.stuck = sk.dist - sk.oldDist < 0.15 * dt ? (sk.stuck ?? 0) + dt : 0;
      if (sk.stuck > 3) { sk.freeUntil = this.time + 2; sk.stuck = 0; }
      this.#progress(sk);
    }
  }

  /** Athleten sind feste Boxen: Der Hintere kommt nicht durch, der Vordere spürt nichts (außer beim Anschieben). */
  #contacts(list, views, dt) {
    for (let i = list.length - 1; i >= 0; i--) {
      const sk = list[i];
      if (sk.state !== 'ski') continue;
      for (const { gap: before, d: dBefore, sk: o } of views[i]) {
        if (o.state !== 'ski' || before > 6 || sk.freeUntil > this.time) continue;
        if (before < 1e-6 && o.bib < sk.bib) continue; // exakt gleichauf: nur einer lässt den anderen vor, sonst blockieren sich beide
        const gap = before + (o.dist - o.oldDist) - (sk.dist - sk.oldDist);
        if (sk.wantsPush && o.tuck && gap < BOX_LEN + 0.45 && Math.abs(o.d - sk.d) < 0.5) {
          const v = (sk.v * sk.phys.mass + o.v * o.phys.mass) / (sk.phys.mass + o.phys.mass);
          if (sk.v > o.v) { o.v = v; sk.v = v; }
          o.v += 0.55 * dt; sk.v -= 0.2 * dt; // leichter Schub aus den Armen
          sk.pushing = true;
        }
        if (gap >= BOX_LEN || Math.abs(o.d - sk.d) >= BOX_WIDTH) continue;
        const sideBefore = Math.abs(dBefore - sk.oldD) >= BOX_WIDTH;
        if (sideBefore && before < BOX_LEN) { // seitlich angestoßen: Linie halten
          sk.d = sk.oldD; sk.vd = 0;
          if (Math.abs(o.d - sk.d) < BOX_WIDTH) { o.d = o.oldD; o.vd = 0; }
        } else {
          sk.dist = Math.max(sk.oldDist, sk.dist - (BOX_LEN - gap));
          sk.v = Math.min(sk.v, Math.max(0.4, o.v));
        }
      }
    }
  }

  #fall(sk) {
    sk.state = 'fallen';
    sk.upAt = this.time + FALL_TIME;
    sk.slip = 0; sk.risk = 0; sk.crashes++;
    sk.vd = Math.sign(sk.d) * Math.max(1.6, Math.abs(sk.vd)); // rutscht über den Rand in den Tiefschnee
    sk.energy = Math.max(5, sk.energy - 14);
    sk.cap = Math.max(35, sk.cap - 5);
    this.emit('fall', sk);
  }

  /** Aus der Kurve geflogen: ausrutschen, aufstehen, zurück auf die Strecke. */
  #stepFallen(sk, dt) {
    const rest = sk.upAt - this.time, hw = sk.track.halfWidth;
    if (rest <= 0) { sk.state = 'ski'; sk.v = 1.5; sk.vd = 0; sk.d = Math.sign(sk.d) * Math.min(Math.abs(sk.d), hw - 0.6); return; }
    const slow = Math.exp(-2.6 * dt);
    sk.oldDist = sk.dist;
    sk.v *= slow; sk.vd *= slow; sk.dist += sk.v * dt;
    if (sk.track === this.track) this.#timeClimb(sk, dt);
    sk.d = clamp(sk.d + sk.vd * dt, -hw - 0.9, hw + 0.9);
    if (rest < 1.4) sk.d += (Math.sign(sk.d) * (hw - 0.5) - sk.d) * Math.min(1, 3 * dt);
  }

  // Messlinien zwischen zwei Zeitschritten interpolieren, auch beim Ausrutschen.
  #timeClimb(sk, dt) {
    const gate = this.climbs[sk.climbTimes.length];
    if (!gate || sk.dist < gate.start || sk.dist <= sk.oldDist) return;
    const crossing = (s) => this.time - dt * clamp((sk.dist - s) / (sk.dist - sk.oldDist), 0, 1);
    sk.climbStart ??= crossing(gate.start);
    if (sk.dist >= gate.end) {
      sk.climbTimes.push(crossing(gate.end) - sk.climbStart);
      sk.climbStart = null;
    }
  }

  #progress(sk) {
    if (sk.track === this.penalty) {
      if (sk.dist >= sk.penaltyLeft) this.#toCourse(sk, [this.stand.loop.s, this.stand.loop.d + sk.d]);
      return;
    }
    const cp = this.checkpoints[sk.nextCp];
    if (cp && sk.dist >= cp.dist) {
      const net = this.time - (this.massed ? 0 : sk.startTime) + sk.timePenalty;
      const key = sk.leg;
      const same = cp.times.filter((t) => t.leg === key);
      const best = same.reduce((m, t) => Math.min(m, t.net), Infinity);
      const rank = 1 + same.filter((t) => t.net < net).length;
      cp.times.push({ sk, net, leg: key });
      sk.lastSplit = { cp, net, rank, gap: best === Infinity ? 0 : net - best, at: this.time };
      sk.nextCp++;
      this.emit('split', sk, { split: sk.lastSplit });
    }
    const L = this.track.length, last = sk.lap + 1 >= this.def.laps;
    if (sk.dist >= (sk.lap + 1) * L - (last ? 0 : this.stand.fork)) { // vor dem Ziel links ab zum Schießstand
      sk.lap++;
      if (sk.lap >= this.def.laps) this.#finish(sk);
      else this.#enterRange(sk);
    }
  }

  #pressure(sk) {
    const stage = sk.lap / (this.def.laps - 1);
    const rank = sk.lastSplit?.rank ?? 30;
    return clamp(0.15 + 0.45 * (stage >= 1 ? 1 : stage * 0.5) + (rank <= 6 ? 0.4 : rank <= 15 ? 0.2 : 0) - sk.calm, 0, 1);
  }

  #enterRange(sk) {
    const position = this.def.shoots[sk.lap - 1];
    sk.state = 'range';
    sk.vd = 0; sk.risk = 0; sk.slip = 0; sk.tuck = false; sk.draft = 0; sk.demand = 0; sk.leadGap = null; sk.pushing = false; sk.braking = false; sk.ctl = null;
    sk.lane = this.#freeLane(sk);
    const { laneS, mat, aisle, fork, first, gore } = this.stand, s = laneS(sk.lane);
    this.#glide(sk, 'in', [-fork, sk.d], [-11, gore], [first - 5, aisle], ...(s - 3.2 > first - 2 ? [[s - 3.2, aisle]] : []), [s, mat]); // hinter den anderen vorbei auf die eigene Matte
    const t = shotTiming(sk.athlete, position, this.rng);
    sk.series = {
      position, manual: sk.isPlayer, hits: [false, false, false, false, false], shots: [], spares: this.def.spares ?? 0,
      wind: clamp(this.wind + this.rng.gauss() * 0.2, -1, 1), pressure: this.#pressure(sk),
      nextAt: Infinity, timing: t, enteredAt: this.time, leaveAt: null,
    };
    this.emit('range-approach', sk);
  }

  /** Aufgefüllt wird wie in echt: zuerst Bahn 1 bei der Strafrunde (größter Index), zuletzt Bahn 30 am Eingang. Ist alles voll, wird geteilt. */
  #freeLane(sk) {
    const used = new Set(this.skiers.filter((o) => o !== sk && o.series).map((o) => o.lane)), n = this.stand.lanes;
    for (let i = n - 1; i >= 0; i--) if (!used.has(i)) return i;
    const next = this.skiers.filter((o) => o !== sk && o.series).sort((a, b) => b.series.shots.length - a.series.shots.length)[0]; // wird als Nächstes frei
    return next?.lane ?? 0;
  }

  /** Fahrt im Stadion abseits der Strecke. phase: in (zur Matte), mat (dort), loop (zur Strafrunde), out (zur Strecke). */
  #glide(sk, phase, from, ...to) { sk.via = { phase, path: glidePath(from, ...to), x: 0, s: from[0], d: from[1], h: sk.via?.h ?? 0 }; }

  #stepGlide(sk, dt) {
    const g = sk.via, left = g.path.length - g.x;
    const want = g.phase === 'in' ? Math.min(6.2, Math.sqrt(2 * 2.4 * left) + 0.5) : 5.6;
    sk.v = sk.v > want ? Math.max(want, sk.v - 5 * dt) : Math.min(want, sk.v + 2.8 * dt);
    g.x += sk.v * dt; sk.ratio = 0.65;
    const p = g.path.at(g.x);
    g.s = p.s; g.d = p.d; g.h += (p.h - g.h) * Math.min(1, 7 * dt);
    sk.dist = sk.lap * this.track.length + Math.min(g.s, this.stand.exit - 0.5);
    if (g.x < g.path.length) return;
    if (g.phase === 'in') {
      g.phase = 'mat'; g.since = this.time; sk.v = 0; sk.ratio = 0;
      sk.series.arrivalPulse = Math.round(sk.pulse);
      sk.series.nextAt = this.time + sk.series.timing.setup;
      this.emit('range-in', sk);
    } else if (g.phase === 'loop') {
      sk.state = 'ski'; sk.track = this.penalty; sk.dist = 0; sk.d = 0; sk.vd = 0; sk.via = null;
    } else this.#rejoin(sk);
  }

  #toCourse(sk, from) {
    if (sk.track === this.penalty) { sk.state = 'range'; sk.track = this.track; sk.penaltyLeft = 0; sk.ctl = null; sk.via = null; }
    sk.laneOut = this.#openLine(sk);
    const { lastS, aisle } = this.stand, back = from[0] < lastS ? [[Math.min(from[0] + 3.2, lastS + 1.5), aisle]] : [];
    if (back.length && back[0][0] < lastS + 0.5) back.push([lastS + 1.5, aisle]); // Gasse bis zum Ende, erst dann hinüber auf die Strecke
    this.#glide(sk, 'out', from, ...back, [this.stand.exit, sk.laneOut]);
  }

  /** Ein Schuss auf Scheibe `target` (0..4). Wird von der KI und vom Spielermodul benutzt. */
  fire(sk, target, hit) {
    const s = sk.series;
    if (!s || s.leaveAt != null) return;
    if (hit && target >= 0) s.hits[target] = true;
    s.shots.push(!!hit);
    this.emit('shot', sk, { hit, target });
    const left = s.hits.filter((h) => !h).length;
    if (left === 0 || s.shots.length >= 5 + s.spares) s.leaveAt = this.time + s.timing.leave;
  }

  #stepRange(sk, dt) {
    const moving = sk.via.phase !== 'mat';
    updateEnergy(sk, moving ? 0.45 : 0.12, dt);
    if (moving) { this.#stepGlide(sk, dt); return; }
    sk.via.h += (-Math.PI / 2 - sk.via.h) * Math.min(1, 6 * dt); // zur Scheibe drehen
    const s = sk.series;
    if (s.leaveAt != null) { if (this.time >= s.leaveAt) this.#leaveRange(sk); return; }
    if (s.manual || this.time < s.nextAt) return;
    const bonus = sk.athlete.isPlayer ? 0 : this.diff.shoot;
    const hit = this.rng.chance(hitChance(sk.athlete, s.position, { pulse: sk.pulse, pressure: s.pressure, wind: s.wind }) + bonus);
    const target = s.shots.length < 5 ? s.shots.length : s.hits.indexOf(false);
    this.fire(sk, target, hit);
    s.nextAt = this.time + s.timing.interval + (s.shots.length >= 5 ? 4 : 0);
  }

  #leaveRange(sk) {
    const s = sk.series;
    const misses = s.hits.filter((h) => !h).length;
    const spares = Math.max(0, s.shots.length - 5);
    sk.shoots.push({ position: s.position, misses, spares, matTime: this.time - sk.via.since, pulse: s.arrivalPulse, hits: s.hits.slice(), time: this.time - s.enteredAt });
    if (sk.team) { sk.team.misses += misses; sk.team.spares += spares; }
    sk.series = null;
    this.emit('range-out', sk, { misses });
    if (misses && this.def.timePenalty) {
      sk.timePenalty += misses * this.cfg.timePenalty;
    } else if (misses) {
      sk.penaltyLeft = misses * this.penalty.length;
      const { aisle, lastS, loop } = this.stand, s = sk.via.s + 3.2;
      const past = s < lastS - 1 ? [[lastS, aisle]] : []; // erst an allen Matten vorbei
      this.#glide(sk, 'loop', [sk.via.s, sk.via.d], [s, aisle], ...past, [loop.s, loop.d]);
      return;
    }
    this.#toCourse(sk, [sk.via.s, sk.via.d]);
  }

  #rejoin(sk) {
    sk.state = 'ski'; sk.via = null; sk.vd = 0; sk.ctl = null;
    sk.dist = sk.lap * this.track.length + this.stand.exit;
    sk.d = sk.laneOut;
  }

  /** Freie Spur zum Einreihen am Ausgang des Stadions. */
  #openLine(sk) {
    let best = 0, free = -1;
    for (const lane of [0, 1.2, -1.2, 2.4, -2.4]) {
      let min = 99;
      for (const o of this.skiers) {
        if (o === sk || o.state !== 'ski' || o.track !== this.track) continue;
        const gap = Math.abs(this.track.wrap(o.dist) - this.stand.exit + 15);
        if (Math.abs(o.d - lane) < 1) min = Math.min(min, gap);
      }
      if (min > free + 0.5) { free = min; best = lane; }
    }
    return best;
  }

  #finish(sk) {
    sk.state = 'done';
    sk.finish = this.time;
    sk.net = this.time - (this.massed ? 0 : sk.startTime) + sk.timePenalty;
    this.emit('finish', sk);
    if (!sk.team) return;
    const t = sk.team;
    if (sk.leg + 1 < this.def.legs) this.#addLeg(t, sk.leg + 1, { dist: 4, d: clamp(sk.d, -2, 2) });
    else t.done = this.time;
  }

  /** Vergleichswert im laufenden Rennen (höher = weiter vorn). */
  progressOf(sk) {
    // Jeder abgegebene Schuss zählt als Fortschritt, jede offene Strafrunde als Rückstand
    const perShot = 14, legLength = this.total + perShot * 5 * this.def.shoots.length;
    const shot = perShot * (sk.shoots.length * 5 + (sk.series ? Math.min(5, sk.series.shots.length) : 0));
    const gate = sk.leg * legLength + sk.lap * this.track.length, exit = this.stand.exit;
    if (sk.track === this.penalty) return gate + shot + exit * 0.7 - (sk.penaltyLeft - sk.dist);
    if (sk.state === 'range') { // unabhängig davon, wie weit hinten die eigene Matte liegt
      const u = sk.via.x / sk.via.path.length, p = sk.via.phase;
      if (p === 'loop') return gate + shot + exit * 0.5 - sk.penaltyLeft;
      if (p === 'out') return gate + shot + exit * (0.7 + 0.3 * Math.min(1, u));
      const wrong = this.def.timePenalty ? 0 : Math.max(0, Math.min(5, sk.series.shots.length) - sk.series.hits.filter(Boolean).length);
      return gate + shot + exit * (p === 'in' ? 0.3 * u : 0.3) - (p === 'in' ? this.stand.fork * (1 - u) : 0) - wrong * this.penalty.length;
    }
    return sk.leg * legLength + shot + sk.dist;
  }

  /** Aktueller Stand für Rennen Mann gegen Mann. */
  liveOrder() {
    const act = this.teams ? this.teams.map((t) => t.runners[t.runners.length - 1]) : this.skiers.slice();
    return act.sort((a, b) => {
      if (a.state === 'done' || b.state === 'done') return (a.finish ?? 1e9) - (b.finish ?? 1e9);
      return this.progressOf(b) - this.progressOf(a);
    });
  }

  results() {
    if (this.teams) {
      return this.teams.slice().sort((a, b) => a.done - b.done).map((t, i, all) => ({
        rank: i + 1, team: t, nation: t.nation, net: t.done, gap: t.done - all[0].done, misses: t.misses, spares: t.spares,
      }));
    }
    return this.skiers.slice().sort((a, b) => a.net - b.net).map((s, i, all) => ({
      rank: i + 1, sk: s, athlete: s.athlete, nation: s.athlete.nation, net: s.net, gap: s.net - all[0].net,
      misses: s.shoots.reduce((m, x) => m + x.misses, 0), shoots: s.shoots, crashes: s.crashes,
      skiTime: s.net - s.shoots.reduce((m, x) => m + x.time, 0),
    }));
  }
}

function gridSlot(i) {
  const row = Math.floor(i / 3);
  return { dist: -row * 3.2, d: [0, -1.9, 1.9][i % 3] };
}

export function formatTime(t) {
  const x = Math.round(t * 10) / 10;
  const m = Math.floor(x / 60);
  return `${m}:${(x - m * 60).toFixed(1).padStart(4, '0')}`;
}
export const formatGap = (g) => (g < 0.05 ? '0.0' : g < 60 ? `+${g.toFixed(1)}` : `+${formatTime(g)}`);
