import test from 'node:test';
import assert from 'node:assert/strict';
import { applyRace, buildRace, getPlayer, newSeason, rivalOf, train } from '../src/core/season.js';
import { make } from './season-player.js';

test('Saisonduelle zählen alle gemeinsamen Einzelstarts und bleiben beim Wechsel erhalten', () => {
  const c = make(76);
  while (c.phase !== 'event') train(c, 'light', 'balanced');
  assert.equal(c.duels, undefined); // Auch alte Spielstände beginnen ohne Bilanz.
  const a = rivalOf(c);
  assert.ok(c.event.team.includes(a.id));
  const results = [];
  for (let n = 0; n < 2; n++) {
    const race = buildRace(c, false);
    race.fastForward(() => false);
    results.push(applyRace(c, race).rows);
  }
  assert.equal(rivalOf(c).id, a.id);
  for (const id of c.event?.team ?? results[0].map((r) => r.id)) {
    if (id === getPlayer(c).id) continue;
    c.rivalId = id;
    const d = c.duels[rivalOf(c).id];
    const starts = results.filter((rows) => rows.some((r) => r.id === id));
    assert.equal(d.wins + d.losses, starts.length);
    assert.equal(d.wins, starts.filter((rows) => rows.find((r) => r.me).rank < rows.find((r) => r.id === id).rank).length);
    assert.equal(d.otherMisses, starts.reduce((n, rows) => n + rows.find((r) => r.id === id).misses, 0));
  }
  c.rivalId = a.id;
  assert.equal(JSON.parse(JSON.stringify(c)).duels[a.id].wins, c.duels[a.id].wins);
  newSeason(c);
  assert.deepEqual(c.duels, {});
  assert.notEqual(rivalOf(c).id, getPlayer(c).id);
});

test('Keine Duelle ohne eigenen Start oder in einer Staffel', () => {
  const c = make(76);
  while (c.phase !== 'event') train(c, 'light', 'balanced');
  const absent = buildRace(c, false);
  absent.skiers = absent.skiers.filter((s) => !s.athlete.isPlayer);
  absent.fastForward(() => false);
  applyRace(c, absent);
  assert.equal(c.duels, undefined);
  c.eventIndex = 1;
  c.raceIndex = 2;
  const relay = buildRace(c, false);
  assert.equal(relay.format, 'relay');
  relay.fastForward(() => false);
  const summary = applyRace(c, relay);
  assert.equal(c.duels, undefined);
  for (const row of summary.rows) assert.ok(c.athletes.some((a) => a.id === row.representative && a.nation === row.nation));
});
