import test from 'node:test';
import assert from 'node:assert/strict';
import { FORMATS, Race } from '../src/core/race.js';
import { aimProfile, hitChance, markShot, seasonShooting, shootingStats, steadiness, sway, windShift } from '../src/core/shooting.js';
import { NATIONS, buildField } from '../src/data/roster.js';
import { athlete, rng, skills } from './helpers.js';

const field = buildField('m', 5);
const single = (n) => field.slice(0, n).map((a, i) => ({ athlete: a, fatigue: 10, wax: 0, startGap: i }));

for (const format of Object.keys(FORMATS)) {
  test(`${FORMATS[format].name} läuft vollständig durch`, () => {
    const entries = format === 'relay'
      ? Object.keys(NATIONS).map((n) => ({ nation: n, name: n, legs: field.filter((a) => a.nation === n).slice(0, 4).map((a) => ({ athlete: a, fatigue: 5, wax: 0 })) }))
      : single(30);
    const r = new Race({ format, venue: 'oslo', entries, rng: rng(8), length: 'short' });
    r.fastForward(() => r.time > 7200);
    assert.ok(r.finished);
    const res = r.results();
    assert.equal(res.length, entries.length);
    res.forEach((x, i) => { assert.ok(Number.isFinite(x.net)); if (i) assert.ok(x.net >= res[i - 1].net); });
    if (format !== 'relay') for (const x of res) assert.equal(x.shoots.length, FORMATS[format].shoots.length);
  });
}

test('Gleicher Zufallsstart ergibt gleiches Rennen', () => {
  const run = () => { const r = new Race({ format: 'mass', venue: 'oberhof', entries: single(12), rng: rng(4), length: 'short' }); r.fastForward(() => false); return r.results().map((x) => x.net); };
  assert.deepEqual(run(), run());
});

test('Massenstart: Feld bleibt anfangs zusammen und nutzt Windschatten', () => {
  const r = new Race({ format: 'mass', venue: 'ruhpolding', entries: single(30), rng: rng(4) });
  let draft = 0, n = 0;
  while (r.time < 90) { r.step(0.05); for (const s of r.skiers) { n++; if (s.draft > 0.1) draft++; } }
  const o = r.liveOrder();
  assert.ok(o[0].dist - o[14].dist < 130, `${o[0].dist - o[14].dist}`); // rund 13 Sekunden in der Abfahrt
  assert.ok(draft / n > 0.3, `${draft / n}`);
});

test('Trefferquote steigt mit Können und sinkt mit Puls', () => {
  const good = athlete({ skills: skills(92) }), weak = athlete({ skills: skills(55) });
  assert.ok(hitChance(good, 'prone') > hitChance(weak, 'prone') + 0.07);
  assert.ok(hitChance(good, 'standing') < hitChance(good, 'prone'));
  assert.ok(hitChance(good, 'prone', { pulse: 185 }) < hitChance(good, 'prone', { pulse: 140 }));
});

test('Schießstand: liegend kleinere Zone und mehr Ruhe, Können und Puls wirken', () => {
  const good = athlete({ skills: skills(88) }), weak = athlete({ skills: skills(45) }), at = { pulse: 155 };
  const p = aimProfile(good, 'prone', at), s = aimProfile(good, 'standing', at);
  assert.equal(p.zone, 0.39);
  assert.ok(p.amp < s.amp * 0.5);
  assert.ok(aimProfile(weak, 'prone', at).amp > p.amp * 1.3);
  assert.ok(aimProfile(good, 'prone', { pulse: 180 }).amp > p.amp);
  assert.ok(steadiness(p, 1) < steadiness(p, 0) && steadiness(p, p.win + 2) > steadiness(p, 1));
});

test('Gleichauf in der Strafrunde: niemand blockiert sich gegenseitig', () => {
  const r = new Race({ format: 'mass', venue: 'oslo', entries: single(3), rng: rng(2), length: 'medium' });
  r.step(0.1);
  for (const s of r.skiers) { s.track = r.penalty; s.dist = 0; s.d = 0; s.penaltyLeft = r.penalty.length; s.lap = 1; }
  for (let i = 0; i < 400; i++) r.step(0.1);
  assert.ok(r.skiers.every((s) => s.track === r.track));
});

test('Schießstand: jeder fährt zur Matte, schießt und kommt ohne Sprung zurück auf die Strecke', () => {
  const r = new Race({ format: 'mass', venue: 'oslo', entries: single(30), rng: rng(5), length: 'short' });
  const at = (s) => (s.state === 'range' ? [s.via.s, s.via.d] : s.track === r.penalty ? null : [s.dist - s.lap * r.track.length, s.d]);
  const last = new Map();
  let visits = 0;
  while (!r.finished && r.time < 900) {
    r.step(1 / 30);
    for (const e of r.drainEvents()) if (e.type === 'range-in') visits++;
    for (const s of r.skiers) {
      const p = at(s), q = last.get(s);
      if (p && q && q.lap === s.lap && s.state !== 'done') assert.ok(Math.hypot(p[0] - q.p[0], p[1] - q.p[1]) < 1.2, `${s.state} ${q.p} -> ${p}`);
      last.set(s, p && { p, lap: s.lap });
    }
  }
  assert.ok(r.finished);
  assert.equal(visits, 30 * 4);
});

test('Jede Runde schließt sich, und nichts führt durch das Stadion', async () => {
  const { VENUES } = await import('../src/data/venues.js');
  const { courseTrack, penaltyTrack, standLayout } = await import('../src/core/track.js');
  const { LENGTHS } = await import('../src/core/race.js');
  for (const { scale, penalty } of Object.values(LENGTHS)) for (const key in VENUES) {
    const t = courseTrack(VENUES[key], scale), s = standLayout(t, penaltyTrack(penalty)), name = `${key} ${scale}`;
    let h = 0, x = 0, z = 0;
    for (let j = 0; j < t.n; j++) { h += t.curve[j] * t.step; x += Math.sin(h) * t.step; z += Math.cos(h) * t.step; }
    assert.ok(Math.hypot(x, z) < 0.05 && Math.abs(h - 2 * Math.PI) < 1e-3, `${name}: offen`);
    assert.ok(s.exit < s.ahead - 1 && s.fork < s.back, `${name}: Gerade zu kurz`);
    // Strafrunde und Gasse sind eben. Wo die Loipen sich überlappen,
    // darf die Hauptstrecke weder den Läufer verdecken noch unter ihm wegsacken.
    for (let q = -s.fork; q <= s.exit + 5; q += 0.5) {
      assert.ok(Math.abs(t.heightAt(q)) < 0.001, `${name}: Höhenversatz bei ${q} m`);
    }
    for (let q = s.ahead + 14; q < t.length - s.back - 14; q += 2) { // Tribüne rechts, Schießstand links
      const p = t.pos(q);
      assert.ok(!(p.x > s.targets - 4 && p.x < 20 && p.z > -s.back && p.z < s.ahead - 6), `${name}: Strecke im Stadion bei ${q | 0}`);
    }
    for (let a = 0; a < t.length; a += 6) for (let b = a + 60; b < t.length - 60 + Math.min(0, a); b += 6) {
      const p = t.pos(a), q = t.pos(b);
      assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > 14, `${name}: Strecke zu nah bei ${a} und ${b}`);
    }
  }
});

test('Visier bewegt sich immer flüssig, auch wenn Puls, Atem und Luftanhalten wechseln', async () => {
  globalThis.window ??= { addEventListener() {}, removeEventListener() {} };
  globalThis.devicePixelRatio ??= 1;
  const { RangeGame } = await import('../src/shooting/range.js');
  const on = {}, g = new Proxy({}, { get: (t, k) => t[k] ?? (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  const el = { addEventListener: (e, f) => { on[e] = f; }, removeEventListener() {}, clientWidth: 390, clientHeight: 700, getContext: () => g };
  const series = { position: 'standing', hits: Array(5).fill(false), shots: [], spares: 0, wind: 0.4, pressure: 1, leaveAt: null };
  const skier = { athlete: athlete({ skills: skills(40) }), pulse: 185, series };
  const game = new RangeGame({ canvas: el, trigger: { addEventListener() {} }, skier, race: { fire: (s, t, hit) => { series.hits[t] = hit; series.shots.push(hit); if (series.shots.length > 4) series.leaveAt = 1; } } });
  const abs = () => { const p = game.point(); return [p[0] + game.view * 2.95, p[1]]; };
  let before = null, v = null, jump = 0;
  for (let i = 0; i < 2600; i++) {
    if (i % 90 === 0) on.pointerdown({ pointerId: 1, clientX: 0, clientY: 0, preventDefault() {} });
    if (i % 90 === 70) on.pointerup({ pointerId: 1 });
    if (i === 360) {
      game.paused = true;
      game.fire();
      assert.equal(series.shots.length, 0);
      assert.equal(series.impacts, undefined);
      game.paused = false;
    }
    if (i % 400 === 399) game.fire();
    skier.pulse = Math.max(130, skier.pulse - 0.02);
    game.update(1 / 60);
    const now = abs();
    if (before) { const w = [now[0] - before[0], now[1] - before[1]]; if (v) jump = Math.max(jump, Math.hypot(w[0] - v[0], w[1] - v[1])); v = w; }
    before = now;
  }
  assert.equal(series.shots.length, 5);
  assert.equal(series.impacts.length, 5);
  assert.deepEqual(series.impacts.map((s) => s.hit), series.shots);
  assert.deepEqual(series.impacts.map((s) => s.target), [0, 1, 2, 3, 4]);
  assert.equal(game.wind, 0.4);
  assert.ok(jump < 0.06 * game.q.amp, `Sprung ${jump} bei Schwankung ${game.q.amp}`); // Änderung je Bild im Verhältnis zur Schwankung
});

test('Schießtempo: Bester ist beim Anlegen und Nachladen ein Vielfaches schneller als ein Anfänger', () => {
  const at = (n) => aimProfile(athlete({ skills: skills(n) }), 'prone', { pulse: 150 });
  assert.ok(at(40).load > at(99).load * 3 && at(40).setup > at(99).setup * 2.5);
});

test('Einfahrt führt an Kegeln vorbei, Ausfahrt an Betreuern und Startbogen, Bahn 1 wird zuerst belegt', () => {
  for (const length of ['short', 'long']) for (const d of [-3, 0, 3]) {
    const r = new Race({ format: 'mass', venue: 'oslo', entries: single(30), rng: rng(2), length });
    assert.equal(r.stand.lanes, 30);
    const me = r.skiers[0];
    me.state = 'ski'; me.dist = r.track.length - r.stand.fork - 0.1; me.d = d; me.v = 6;
    for (let i = 0; i < 400 && me.via?.phase !== 'mat'; i++) {
      r.step(0.05);
      if (me.via && me.via.s > -13 && me.via.s < 34) assert.ok(me.via.d < -(r.track.halfWidth + 0.6) - 0.5, `${length} ${d}: s ${me.via.s} d ${me.via.d}`);
    }
    assert.equal(me.via.phase, 'mat');
    assert.equal(r.stand.lanes - me.lane, 1);
    // auch von der hintersten Matte: erst die Gasse entlang, dann hinüber
    me.via.s = r.stand.laneS(0); me.lane = 0;
    me.series.hits.fill(true); me.series.leaveAt = r.time;
    for (let i = 0; i < 900 && me.state === 'range'; i++) {
      r.step(0.05);
      if (me.via && me.via.s < r.stand.lastS) assert.ok(me.via.d < r.stand.aisle + 0.7, `Ausfahrt s ${me.via.s} d ${me.via.d}`);
    }
    assert.equal(me.state, 'ski');
  }
});

test('Bis zur blauen Linie bremst der Streckenrand nicht', () => {
  const r = new Race({ format: 'mass', venue: 'oslo', entries: single(1), rng: rng(2), playerId: 'none' }), me = r.skiers[0];
  const speed = (d) => { me.state = 'ski'; me.dist = 40; me.v = 7; me.vd = 0; me.d = d; for (let i = 0; i < 20; i++) { me.d = d; me.ctl = { ratio: 1, brake: 0, tuck: false, steer: 0 }; me.ctlAt = r.time + 1; r.step(0.05); } return me.v; };
  assert.ok(Math.abs(speed(0) - speed(-(r.track.halfWidth - 0.1))) < 0.05);
  assert.ok(speed(-(r.track.halfWidth + 0.45)) < speed(0) - 0.5);
});

test('Saisonquote zählt Nachlader und gewichtet jeden Schuss gleich, auch bei älteren Spielständen', () => {
  const s = { position: 'standing', spares: 3, hits: Array(5).fill(false), shots: [] };
  for (let i = 0; i < 5; i++) assert.equal(markShot(s, i, i > 0), false);
  assert.equal(markShot(s, 0, true), true);
  const a = shootingStats([{ ...s, spares: 1 }]);
  const b = shootingStats([{ position: 'standing', hits: [true, false, false, false, false] }]);
  assert.deepEqual(seasonShooting([{}, { shooting: a }, { shooting: b }]), {
    races: 2, standing: { hits: 6, shots: 11 }, prone: { hits: 0, shots: 0 },
  });
  assert.equal(seasonShooting().races, 0);
});

test('Weltklasse zielt bei normalem Puls wesentlich ruhiger, bei Maximalbelastung schwindet der Vorteil', () => {
  for (const position of ['prone', 'standing']) {
    const at = (value, pulse) => aimProfile(athlete({ skills: { ...skills(75), [position]: value } }), position, { pulse });
    for (const pulse of [120, 155]) {
      const pro = at(95, pulse), mid = at(75, pulse);
      assert.ok(pro.amp < mid.amp / 3 && pro.breath < mid.breath / 2);
      assert.ok(pro.settle < mid.settle / 2 && pro.win > mid.win + 1);
      assert.ok(pro.offset < mid.offset * 0.7);
      assert.equal(pro.zone, mid.zone);
      assert.equal(pro.load, mid.load);
      assert.ok(at(99, pulse).amp < pro.amp);
    }
    assert.ok(at(95, 185).amp > at(95, 155).amp * 2.5);
    assert.ok(at(95, 185).amp < at(75, 185).amp);
  }
});

test('Liegend bleibt das Visier auch relativ zum kleineren Trefferradius ruhiger', () => {
  for (const value of [55, 75, 95]) for (const pulse of [120, 155, 185]) {
    const a = athlete({ skills: skills(value) });
    const prone = aimProfile(a, 'prone', { pulse }), standing = aimProfile(a, 'standing', { pulse });
    assert.equal(prone.zone, 0.39);
    assert.equal(standing.zone, 1);
    assert.ok(prone.offset < standing.offset);
    assert.ok(Math.abs(windShift(1, 'prone') / prone.zone - windShift(1, 'standing')) < 1e-9);
    for (const held of [-1, 1]) {
      const travel = (q) => {
        let total = 0;
        for (let i = 0; i < 300; i++) {
          const t = i / 60;
          const [x, y] = sway(q, t, steadiness(q, held), held < 0 ? 1 : 0, t * q.rate, (t * pulse / 60) % 1);
          total += Math.hypot(x, y) / q.zone;
        }
        return total;
      };
      assert.ok(travel(prone) < 0.65 * travel(standing));
    }
  }
});
