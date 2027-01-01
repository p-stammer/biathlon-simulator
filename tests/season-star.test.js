import test from 'node:test';
import assert from 'node:assert/strict';
import { getPlayer, newSeason, standings, train } from '../src/core/season.js';
import { careerDuels, careerRecords } from '../src/core/history.js';
import { make, playSeason } from './season-player.js';

test('Weltstar bleibt im Team, kämpft um die Gesamtwertung und startet in die nächste Saison', () => {
  const star = make(93, { klass: 'star' });
  assert.ok(playSeason(star).every(Boolean));
  assert.ok(standings(star).indexOf(getPlayer(star)) < 8);
  assert.ok(standings(star)[0].points.total > 500);
  assert.equal(star.story.results.length, star.stats.races);
  assert.ok(Object.keys(star.records).length > 0);
  assert.ok(!Object.keys(star.records).some((key) => /pursuit|relay/.test(key)));
  const json = JSON.parse(JSON.stringify(star)); // Speicherstand bleibt spielbar
  const id = star.rivalId, { wins, losses } = star.duels[id];
  assert.ok(wins + losses > 0);
  assert.deepEqual(careerDuels(json, id), { wins, losses, past: [] });
  const records = careerRecords(json);
  assert.deepEqual(json.history[0].duels[id], [wins, losses]);
  delete json.history[0].duels; // alter Spielstand direkt vor dem Saisonwechsel
  newSeason(json);
  assert.deepEqual(careerDuels(json, id), { wins, losses, past: [{ season: json.history[0].season, wins, losses }] });
  assert.deepEqual(careerRecords(json).disciplines, records.disciplines);
  assert.equal(json.phase, 'offseason');
  assert.deepEqual(json.history[0].results, star.story.results);
  assert.deepEqual(json.records, star.records);
  assert.equal(json.story.results?.length ?? 0, 0);
  assert.equal(getPlayer(json).age, 29);
  train(json, 'hard', 'shooting');
});
