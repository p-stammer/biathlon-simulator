import test from 'node:test';
import assert from 'node:assert/strict';
import { FORMATS, Race } from '../src/core/race.js';
import { aimProfile, hitChance, steadiness } from '../src/core/shooting.js';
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
