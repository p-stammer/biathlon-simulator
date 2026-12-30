import test from 'node:test';
import assert from 'node:assert/strict';
import { getPlayer, newSeason, standings, train } from '../src/core/season.js';
import { make, playSeason } from './season-player.js';

test('Weltstar bleibt im Team, kämpft um die Gesamtwertung und startet in die nächste Saison', () => {
  const star = make(93, { klass: 'star' });
  assert.ok(playSeason(star).every(Boolean));
  assert.ok(standings(star).indexOf(getPlayer(star)) < 8);
  assert.ok(standings(star)[0].points.total > 500);
  const json = JSON.parse(JSON.stringify(star)); // Speicherstand bleibt spielbar
  newSeason(json);
  assert.equal(json.phase, 'offseason');
  assert.equal(getPlayer(json).age, 29);
  train(json, 'hard', 'shooting');
});
