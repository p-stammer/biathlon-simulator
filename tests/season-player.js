import assert from 'node:assert/strict';
import { applyRace, buildRace, createCareer, currentFormat, playerStarts, startField, train } from '../src/core/season.js';
import { skills } from './helpers.js';

export const make = (v, over = {}) => createCareer({ first: 'A', last: 'B', nation: 'GER', gender: 'm', klass: 'talent', height: 181, weight: 75, skills: skills(v), seed: 11, length: 'short', ...over });

export function playSeason(c, plan = 'light') {
  const log = [];
  while (c.phase !== 'seasonEnd') {
    if (c.phase !== 'event') { train(c, plan, 'fitness'); if (c.phase === 'event') log.push(c.onTeam); continue; }
    const format = currentFormat(c), starts = playerStarts(c), n = startField(c).length;
    if (format === 'pursuit') assert.equal(n, 60);
    if (format === 'mass') assert.equal(n, 30);
    const r = buildRace(c, false);
    r.fastForward(() => false);
    const s = applyRace(c, r);
    assert.equal(starts, s.playerRank != null);
  }
  return log;
}

