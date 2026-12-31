import test from 'node:test';
import assert from 'node:assert/strict';
import { Race } from '../src/core/race.js';
import { think, tacticOf } from '../src/core/ai.js';
import { prepareSkis } from '../src/core/service.js';
import { applyRace, buildRace, eventWeather, getPlayer, train } from '../src/core/season.js';
import { answerCoach, coachMessage, report } from '../src/core/story.js';
import { make } from './season-player.js';
import { athlete, rng, skills } from './helpers.js';

function event(klass = 'pro') {
  const c = make(74, { klass });
  while (c.phase !== 'event') train(c, 'light', 'balanced');
  return c;
}

test('Drei Strafrunden enden auf gleicher Höhe wie die Rückspur in Kontiolahti', () => {
  const r = new Race({ format: 'sprint', venue: 'kontiolahti', length: 'short', rng: rng(7), entries: [{ athlete: athlete() }] });
  const s = r.skiers[0];
  Object.assign(s, { state: 'ski', track: r.penalty, lap: 1, dist: 0, penaltyLeft: 3 * r.penalty.length, v: 5 });
  let samples = 0;
  while (r.time < 120 && (s.track === r.penalty || s.via)) {
    r.step(1 / 30);
    if (s.via?.phase === 'out') {
      samples++;
      if (Math.abs(s.via.d) <= r.track.halfWidth) assert.ok(Math.abs(r.track.heightAt(s.via.s)) < 0.001);
    }
  }
  assert.ok(samples > 20);
  assert.equal(s.state, 'ski');
  assert.equal(s.track, r.track);
  assert.ok(Math.abs(r.track.heightAt(s.dist)) < 0.001);
  assert.ok(Math.abs(s.dist - r.track.length - r.stand.exit) < 1);
});

test('Vorschau, manuelles Rennen und Simulation verwenden identisches Wetter und Material', () => {
  const c = event();
  c.service = { wax: 'warm', ski: 'glide' };
  const saved = structuredClone(c), preview = eventWeather(c);
  assert.deepEqual(c, saved);
  const a = buildRace(c, true), b = buildRace(saved, false);
  assert.deepEqual(a.weather, preview);
  assert.deepEqual(b.weather, preview);
  assert.equal(a.wind, preview.wind);
  assert.deepEqual(a.player.phys, b.skiers.find((s) => s.athlete.isPlayer).phys);
  assert.deepEqual(a.service, b.service);
  assert.ok(Math.abs(preview.actual - preview.forecast) <= 2);
});

test('Wachs beeinflusst Gleiten und der Temposki kostet Kurvenhalt', () => {
  const weather = { actual: -7, snow: true };
  const cold = prepareSkis(weather, { wax: 'cold' }, 0);
  assert.ok(cold.quality > prepareSkis(weather, null, 0).quality);
  assert.ok(prepareSkis(weather, { wax: 'warm' }, 0).quality < 0);
  assert.equal(prepareSkis({ actual: 0 }, { wax: 'warm' }, 0).quality, cold.quality);
  const a = event(), b = structuredClone(a);
  a.service = { ski: 'glide' };
  b.service = { ski: 'grip' };
  const fast = buildRace(a, true).player.phys, safe = buildRace(b, true).player.phys;
  assert.ok(fast.mu < safe.mu && fast.grip < safe.grip);
});

test('Rivalen kontern nur im direkten Duell auf derselben Runde', () => {
  const a = athlete({ id: 'a', skills: { ...skills(75), sprint: 85 } });
  assert.equal(tacticOf(a), 'sprint');
  const r = new Race({ format: 'mass', venue: 'oslo', length: 'short', rng: rng(6),
    entries: [{ athlete: a, opponent: 'b' }, { athlete: athlete({ id: 'b' }) }] });
  const [sk, rival] = r.skiers;
  const view = { ahead: [], behind: [{ gap: 3, sk: rival }], last: true, massed: true, remaining: 300, toRange: Infinity, progress: 0.85 };
  sk.lap = 4;
  r.time = 10;
  think(sk, view, r, 0.1);
  assert.ok(!sk.brain.countered);
  rival.lap = 4;
  r.time += 20;
  think(sk, view, r, 0.1);
  assert.ok(sk.brain.countered);
  assert.equal(r.drainEvents().filter((e) => e.type === 'counter').length, 1);
});

test('Eine offene Revanche bleibt an dieselbe Person gebunden und zählt nur einmal', () => {
  const c = make(74);
  while (c.phase !== 'week') train(c, 'light', 'fitness');
  const [other, replacement] = c.athletes;
  c.rivalId = other.id;
  c.duels = { [other.id]: { streak: -2 } };
  assert.match(coachMessage(c).text, /Revanche/);
  assert.ok(answerCoach(c, 'challenge'));
  c.rivalId = replacement.id;
  train(c, 'light', 'fitness');
  const row = { rank: 1, name: 'Spieler', shoots: [0, 0], misses: 0 };
  const summary = { venue: 'oslo', format: 'sprint', rows: [row] };
  report(c, summary, row);
  assert.equal(c.story.challenge, other.id);
  const trust = getPlayer(c).mind.trust;
  summary.rows.push({ rank: 2, id: other.id, name: other.last });
  report(c, summary, row);
  assert.ok(summary.challenge.won);
  assert.equal(getPlayer(c).mind.trust, trust + 8 + 7);
  assert.equal(c.story.challenge, undefined);
});

test('Rennanalyse bleibt nach dem IBU-Wochenende erhalten und ist als JSON speicherbar', () => {
  const c = event('talent');
  const race = buildRace(c, false);
  race.fastForward(() => false);
  const result = applyRace(c, race);
  const a = result.analysis;
  assert.equal(a.shots.length, 2);
  assert.ok(a.shots.every((s) => s.hits.length === 5 && s.pulse > 0 && s.matTime > 0));
  assert.equal(a.splits.length, race.checkpoints.length + 1);
  assert.equal(a.splits.at(-1).rank, result.playerRank);
  assert.equal(Object.values(c.records)[0], a.net);
  while (c.phase === 'event') {
    const next = buildRace(c, false);
    next.fastForward(() => false);
    applyRace(c, next);
  }
  assert.deepEqual(JSON.parse(JSON.stringify(c)).lastRace.analysis, a);
});

test('Zeitvergleich trennt mehrere Strafrunden von der Lauf- und Schießzeit', () => {
  const race = new Race({ format: 'sprint', venue: 'oslo', length: 'short', rng: rng(7),
    entries: [{ athlete: athlete({ id: 'me' }) }], playerId: 'me' });
  const sk = race.player;
  let loopTime = 0, visits = 0;
  while (!race.finished && race.time < 900) {
    if (sk.via?.phase === 'mat' && !sk.series.shots.length) {
      for (let i = 0; i < 5; i++) race.fire(sk, i, i >= sk.lap);
    }
    const before = sk.track;
    race.step(0.1);
    if (before === race.penalty) loopTime += 0.1;
    else if (sk.track === race.penalty) visits++;
  }
  assert.ok(race.finished);
  assert.equal(visits, 2);
  assert.deepEqual(sk.shoots.map((shot) => shot.misses), [1, 2]);
  assert.ok(Math.abs(loopTime - sk.loopTime) < 1e-6);
  const shooting = sk.shoots.reduce((sum, shot) => sum + shot.matTime, 0);
  assert.ok(Math.abs(race.results()[0].skiTime + shooting + loopTime - sk.net) < 1e-6);
});

test('Zeitvergleich berücksichtigt Strafsekunden im Einzel und den Startabstand in der Verfolgung', () => {
  for (const format of ['individual', 'pursuit', 'mass']) {
    const c = event();
    const entries = [getPlayer(c), ...c.athletes.filter((a) => !a.isPlayer).slice(0, 3)]
      .map((athlete, i) => ({ athlete, startGap: i * 7 }));
    const race = new Race({ format, venue: 'oslo', length: 'short', rng: rng(17), entries });
    race.fastForward(() => false);
    const result = applyRace(c, race);
    for (const row of result.rows) {
      const t = row.times;
      const sk = race.skiers.find((s) => s.athlete.id === row.id);
      assert.ok(Math.abs(t.ski + t.shooting + t.penalty + (t.start ?? 0) - row.net) < 1e-6);
      assert.equal(t.start, format === 'pursuit' ? sk.startTime : undefined);
      assert.equal(t.penalty, format === 'individual' ? row.misses * race.cfg.timePenalty : sk.loopTime);
      assert.equal(t.penalty > 0, row.misses > 0);
    }
    assert.deepEqual(JSON.parse(JSON.stringify(c)).lastRace.rows, result.rows);
  }
});

test('Die Staffel vergleicht bei allen Teams denselben Abschnitt ab dem Wechsel', () => {
  const c = make(92, { klass: 'star' });
  while (c.phase !== 'event') train(c, 'light', 'balanced');
  c.eventIndex = 1;
  c.raceIndex = 2;
  const r = buildRace(c, false, 2);
  r.fastForward(() => false);
  const result = applyRace(c, r);
  assert.equal(result.analysis.leg, 3);
  for (const row of result.rows) {
    const team = r.teams.find((t) => t.nation === row.nation);
    const { ski, shooting, penalty } = row.times;
    assert.ok(Math.abs(ski + shooting + penalty - (team.runners[2].finish - team.runners[1].finish)) < 1e-6);
  }
});
