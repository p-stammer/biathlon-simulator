import test from 'node:test';
import assert from 'node:assert/strict';
import { LENGTHS, Race } from '../src/core/race.js';
import { courseTrack } from '../src/core/track.js';
import { applyRace, buildRace, train } from '../src/core/season.js';
import { VENUES } from '../src/data/venues.js';
import { elevationScale } from '../src/ui/courseMap.js';
import { make } from './season-player.js';
import { athlete, rng, skills } from './helpers.js';

const short = (v) => courseTrack(v, LENGTHS.short.scale);

test('Kurzprofile unterscheiden sich bei Anzahl, Höhenmetern und maximaler Steigung', () => {
  const tracks = Object.values(VENUES).map(short);
  const climbs = tracks.map((t) => t.terrain.climbs.length);
  assert.deepEqual(new Set(climbs), new Set([1, 2, 3]));
  assert.ok(climbs.filter((n) => n === 1).length >= 3);
  assert.equal(new Set(tracks.map((t) => elevationScale(t).span)).size, 1);
  const gains = tracks.map((t) => t.terrain.gain);
  const steepness = tracks.map((t) => t.terrain.steepest);
  assert.ok(Math.max(...gains) >= 3 * Math.min(...gains));
  assert.ok(Math.max(...steepness) - Math.min(...steepness) > 0.1);
  for (const t of tracks) {
    const { climbs, gain, steepest } = t.terrain;
    const ascent = t.y.reduce((sum, h, i) => sum + Math.max(0, t.y[(i + 1) % t.n] - h), 0);
    assert.ok(Math.abs(ascent - gain) < 0.001, t.name);
    assert.ok(Math.abs(Math.max(...t.grade) - steepest) < 0.00001);
    assert.ok(steepest < 0.19 && Math.min(...t.grade) > -0.14);
    for (const c of climbs) {
      assert.ok(c.start >= 76 && c.end < t.length - 34);
      assert.ok(Math.abs(c.rise - t.heightAt(c.end) + t.heightAt(c.start)) < 0.001);
    }
  }
});

test('Alle kurzen Sprints bleiben für unterschiedliche Leistungsstufen fahrbar und messen jeden Anstieg', () => {
  for (const venue in VENUES) {
    const r = new Race({ format: 'sprint', venue, length: 'short', rng: rng(7),
      entries: [42, 75, 90].map((v) => ({ athlete: athlete({ skills: skills(v) }) })) });
    r.fastForward(() => r.time > 800);
    assert.ok(r.finished, venue);
    for (const sk of r.skiers) {
      assert.equal(sk.climbTimes.length, 3 * r.track.terrain.climbs.length, venue);
      assert.ok(sk.climbTimes.every((t) => Number.isFinite(t) && t > 0));
      assert.ok(sk.climbTimes.reduce((a, b) => a + b) < sk.net);
    }
  }
});

test('Bergwertung, alte Bestzeit und neuer Kurzrekord bleiben im Spielstand erhalten', () => {
  const c = make(76, { klass: 'talent' });
  while (c.phase !== 'event') train(c, 'light', 'balanced');
  const key = 'ibu/kontiolahti/sprint/short/normal';
  c.records = { [key]: 90 };
  const r = buildRace(c, false);
  r.fastForward(() => false);
  const result = applyRace(c, r);
  const a = result.analysis, m = a.mountain;
  const total = (s) => s.climbTimes.reduce((a, b) => a + b);
  assert.equal(m.total, total(r.skiers.find((s) => s.athlete.isPlayer)));
  assert.equal(m.laps.length, 3);
  assert.ok(m.laps.every((lap) => lap.length === 1));
  assert.equal(m.rank, 1 + r.skiers.filter((s) => total(s) < m.total).length);
  assert.equal(m.gap, m.total - Math.min(...r.skiers.map(total)));
  assert.equal(a.delta, undefined);
  const saved = JSON.parse(JSON.stringify(c));
  assert.equal(saved.records[key], 90);
  assert.equal(saved.records[key + '/v2'], a.net);
  assert.deepEqual(saved.lastRace.analysis.mountain, m);
});

test('In der Staffel gilt die Bergwertung nur für den eigenen Abschnitt', () => {
  const c = make(92, { klass: 'star' });
  while (c.phase !== 'event') train(c, 'light', 'balanced');
  c.eventIndex = 1;
  c.raceIndex = 2;
  const r = buildRace(c, false, 2);
  r.fastForward(() => false);
  const result = applyRace(c, r);
  assert.equal(result.analysis.mountain.field, r.teams.length);
  assert.equal(result.analysis.mountain.laps.length, 3);
  assert.ok(result.analysis.mountain.laps.every((lap) => lap.length === 2));
});
