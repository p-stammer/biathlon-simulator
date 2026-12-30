import test from 'node:test';
import assert from 'node:assert/strict';
import { CALENDAR } from '../src/core/season.js';
import { make, playSeason } from './season-player.js';

test('Schwacher Athlet hat zwei Wochen Bewährung und fliegt dann aus dem Team', () => {
  const log = playSeason(make(52));
  assert.equal(log.length, CALENDAR.length);
  assert.ok(log[0] && log[1]);
  assert.ok(log.slice(2).some((x) => !x));
});
