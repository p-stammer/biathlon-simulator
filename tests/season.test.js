import test from 'node:test';
import assert from 'node:assert/strict';
import { CLASSES, devFactor, pointsLeft } from '../src/core/attributes.js';
import { skills } from './helpers.js';
import { applyRace, buildRace, getPlayer, train, trainingPreview, upgrade } from '../src/core/season.js';
import { make } from './season-player.js';

test('Wer nach der Streichung besser wird, kommt zurück', () => {
  const c = make(52);
  let dropped = false, back = false;
  while (c.phase !== 'seasonEnd') {
    if (c.phase === 'event') { const r = buildRace(c, false); r.fastForward(() => false); applyRace(c, r); continue; }
    if (!c.onTeam) { dropped = true; for (const k in getPlayer(c).skills) getPlayer(c).skills[k] = 88; }
    train(c, 'rest', 'fitness');
    if (dropped && c.phase === 'event' && c.onTeam) { back = true; break; }
  }
  assert.ok(dropped && back);
});

test('Hartes Training: mehr Punkte, mehr Ermüdung; Punkte lassen sich einlösen', () => {
  const c = make(60);
  assert.ok(trainingPreview(c, 'hard').points > trainingPreview(c, 'light').points);
  assert.ok(trainingPreview(c, 'hard').fatigue > 0 && trainingPreview(c, 'rest').fatigue < 0);
  train(c, 'hard', 'fitness');
  assert.ok(upgrade(c, 'endurance'));
  assert.equal(getPlayer(c).skills.endurance, 61);
  while (upgrade(c, 'prone'));
  assert.ok(c.pools.shooting < 1); // nie mehr ausgeben als vorhanden
});

test('Schwerpunkt wächst schnell, der Rest langsam, ausgewogen gleichmäßig', () => {
  const a = make(60), b = make(60);
  train(a, 'hard', 'shooting');
  assert.ok(a.pools.shooting > 3 * a.pools.fitness && a.pools.fitness > 0 && a.pools.technique > 0);
  train(b, 'hard', 'balanced');
  assert.ok(b.pools.fitness === b.pools.shooting && b.pools.shooting === b.pools.technique);
});

test('Startpunkte: gleicher Grundwert, freie Punkte, Senken gibt zurück', () => {
  const s = skills(CLASSES.talent.base);
  assert.equal(pointsLeft('talent', s), 15);
  s.prone = 35;
  assert.equal(pointsLeft('talent', s), 40);
});

test('Punkte kosten immer gleich viel, Alter und Stärke bestimmen das Tempo', () => {
  const c = make(60);
  c.pools.fitness = 30; getPlayer(c).skills.endurance = 75;
  while (upgrade(c, 'endurance'));
  assert.equal(getPlayer(c).skills.endurance, 99); // nie über 99
  assert.equal(c.pools.fitness, 6);
  assert.ok(devFactor(20, 65) > devFactor(27, 65) && devFactor(20, 65) > devFactor(20, 85));
});

test('IBU-Cup-Rennen machen müde', () => {
  const c = make(40);
  while (c.onTeam || c.phase !== 'event') { // bis zur Streichung
    if (c.phase === 'event') { const r = buildRace(c, false); r.fastForward(() => false); applyRace(c, r); } else train(c, 'rest', 'fitness');
  }
  const before = getPlayer(c).fatigue;
  while (c.phase === 'event') { const r = buildRace(c, false); r.fastForward(() => false); applyRace(c, r); }
  assert.ok(getPlayer(c).fatigue > before + 8);
  assert.match(c.news[0].text, /IBU-Cup.*Müdigkeit \+/);
});
