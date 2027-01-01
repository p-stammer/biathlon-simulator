import test from 'node:test';
import assert from 'node:assert/strict';
import { racePace, think } from '../src/core/ai.js';
import { careerDuels, careerRecords } from '../src/core/history.js';
import { Race } from '../src/core/race.js';
import { buildRace, train } from '../src/core/season.js';
import { VENUES } from '../src/data/venues.js';
import { SITES } from '../src/render/themes.js';
import { athlete, rng } from './helpers.js';
import { make } from './season-player.js';

test('Rennplan gilt beim eigenen Start sowie in der Simulation und beeinflusst die Reserven', () => {
  const c = make(85);
  while (c.phase !== 'event') train(c, 'light', 'balanced');
  assert.equal(buildRace(c, true).player.brain.plan, 'steady');
  c.plan = 'attack';
  const sk = buildRace(c, true).player;
  assert.equal(sk.brain.plan, 'attack');
  const sim = buildRace(c, false);
  assert.equal(sim.skiers.find((s) => s.athlete.isPlayer).brain.plan, 'attack');
  assert.ok(sim.skiers.every((s) => s.athlete.isPlayer || !s.brain.plan));
  Object.assign(sk, { energy: 60, pulse: 170, v: 8 });
  sk.brain.pace = 0;
  const view = { progress: 0.35, toRange: 90 };
  const attack = racePace(sk, view, 0);
  sk.brain.plan = 'steady';
  const steady = racePace(sk, view, 0);
  sk.brain.plan = 'conserve';
  const conserve = racePace(sk, view, 0);
  assert.ok(attack.ratio > steady.ratio && steady.ratio > conserve.ratio);
  assert.equal(racePace(sk, view, -0.1).tuck, true);
  assert.equal(conserve.tuck, false);
  const end = { progress: 0.94, last: true, remaining: 210, toRange: Infinity };
  assert.equal(racePace(sk, end, 0).finishing, false);
  sk.brain.plan = 'attack';
  assert.equal(racePace(sk, end, 0).finishing, true);
});

test('Nur ein direktes Duell auf derselben Runde und Staffelposition löst einen Zielsprint aus', () => {
  const entries = ['a', 'b'].map((id) => ({ athlete: athlete({ id }) }));
  const r = new Race({ format: 'mass', venue: 'oslo', length: 'short', rng: rng(7), entries });
  const [sk, other] = r.skiers;
  sk.lap = r.def.laps - 1;
  const view = { progress: 0.99, last: true, remaining: 50, toRange: Infinity, massed: true,
    ahead: [], behind: [{ gap: 2, d: 0, sk: other }] };
  const run = () => think(sk, view, r, 0.2);
  run();
  other.lap = sk.lap;
  other.leg = 1;
  run();
  assert.equal(r.drainEvents().length, 0);
  other.leg = sk.leg;
  run(); run();
  assert.deepEqual(r.drainEvents().map((e) => e.type), ['kick']);
});

test('Karriererekorde trennen Einzelstarts von Staffeln und IBU-Cup auch bei alten Spielständen', () => {
  const clean = { hits: 5, shots: 5 };
  const results = [
    { format: 'sprint', rank: 2, shooting: { prone: clean, standing: clean } },
    { format: 'relay', rank: 1 }, { format: 'sprint', rank: 1, ibu: true },
    { format: 'sprint', rank: 3 }, { format: 'mass', rank: 7 },
  ];
  const c = { history: [{ season: 'A', rank: 6, points: 550 }, { season: 'B', rank: 4, points: 510, results }],
    story: { results }, seasonsDone: 1, phase: 'seasonEnd' };
  const b = careerRecords(c);
  assert.deepEqual(b.disciplines.sprint, { starts: 2, wins: 0, best: 2 });
  assert.equal(b.disciplines.relay, undefined);
  assert.equal(b.clean, 1);
  assert.equal(b.streak, 2);
  assert.equal(b.points.season, 'A');
  assert.equal(b.overall.season, 'B');
  assert.deepEqual(careerDuels(c, 'a'), { wins: 0, losses: 0, past: [] });
});

test('Jeder Austragungsort hat eine eigene Kombination von Ortsfarben und Streckendetails', () => {
  const sites = Object.keys(VENUES).map((id) => SITES[id]);
  assert.ok(sites.every((s) => s?.ink && s.accent && s.bridge && s.feature));
  assert.equal(new Set(sites.map((s) => JSON.stringify(s))).size, sites.length);
});
