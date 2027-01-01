import test from 'node:test';
import assert from 'node:assert/strict';
import { applyRace, buildRace, coachScore, getPlayer, ibuPending, newSeason, playerStarts, startField, train, trainingPreview } from '../src/core/season.js';
import { answerCoach, coachMessage, condition, goals, report } from '../src/core/story.js';
import { check } from '../src/ui/store.js';
import { NATIONS } from '../src/data/roster.js';
import { make } from './season-player.js';

function prepare(c) {
  while (c.phase === 'offseason') train(c, 'light', 'balanced');
  return c;
}

function simulate(c) {
  const race = buildRace(c, false);
  race.fastForward(() => false);
  return applyRace(c, race);
}

test('Talent läuft einen spielbaren IBU-Sprint vor dem Weltcup, ohne Weltcup-Punkte oder Duelle', () => {
  const c = prepare(make(62, { klass: 'talent' }));
  assert.match(coachMessage(c).text, /IBU-Cup/);
  train(c, 'light', 'fitness');
  assert.ok(!c.onTeam && ibuPending(c) && playerStarts(c));
  assert.ok(startField(c).every(({ athlete }) => !c.event.team.includes(athlete.id)));
  const manual = buildRace(structuredClone(c), true);
  assert.equal(manual.player.athlete.id, 'player');
  assert.ok(manual.ibu);
  const r = simulate(c);
  assert.ok(r.ibu && !r.champs && r.playerRank);
  assert.equal(c.story.tickets, r.playerRank <= 5 ? 3 : r.playerRank <= 15 ? 2 : 1);
  assert.equal(c.raceIndex, 0);
  assert.equal(c.stats.races, 0);
  assert.equal(c.duels, undefined);
  assert.equal(c.athletes.reduce((total, a) => total + a.points.total, 0), 0);
  assert.equal(ibuPending(check(structuredClone(c))), false);
  while (c.phase === 'event') simulate(c);
  assert.equal(c.eventIndex, 1);
  assert.equal(c.story.last.rank, r.playerRank);
  assert.ok(c.story.headlines.some((text) => text.includes('Sprint')));
});

test('IBU-Qualifikation und Top 40 garantieren die nächste Nominierung auch unter der Kadergrenze', () => {
  const c = prepare(make(40, { klass: 'talent' }));
  train(c, 'light', 'fitness');
  const summary = { venue: 'kontiolahti', format: 'sprint', ibu: true };
  for (const [rank, points] of [[16, 1], [15, 3], [5, 3]]) {
    report(c, summary, { rank, shoots: [0, 0], misses: 0 });
    assert.equal(c.story.tickets, points);
  }
  c.phase = 'week'; c.eventIndex = 1;
  train(c, 'rest', 'fitness');
  assert.equal(c.event.reason, 'Aufstieg aus dem IBU-Cup');
  assert.equal(c.story.tickets, 0);
  assert.ok(c.onTeam);
  assert.equal(startField(c).filter(({ athlete }) => athlete.nation === 'GER').length, NATIONS.GER.quota);
  const row = { rank: 40, shoots: [0, 1], misses: 1, name: 'Test' };
  report(c, { ...summary, ibu: false, rows: [row] }, row);
  assert.ok(c.event.protected);
  while (c.phase === 'event') simulate(c);
  train(c, 'light', 'fitness');
  assert.ok(c.onTeam);
  assert.match(c.event.reason, /Top 40/);
});

test('Trainerwahl bleibt nach Laden verbindlich und beeinflusst Kader und Training', () => {
  const c = prepare(make(72)), p = getPlayer(c), before = coachScore(p);
  assert.equal(answerCoach(c, 'media'), false);
  assert.ok(answerCoach(c, 'team'));
  assert.ok(coachScore(p) > before);
  assert.equal(answerCoach(check(structuredClone(c)), 'team'), false);
  const points = trainingPreview(c, 'hard').points;
  p.mind.motivation -= 10;
  assert.ok(trainingPreview(c, 'hard').points < points);
});

test('Formhöhepunkt wirkt beim Spielen und Simulieren gleich, Versprechen gilt einmal', () => {
  const c = prepare(make(72));
  c.story.peak = 1;
  assert.ok(answerCoach(c, 'promise'));
  train(c, 'light', 'balanced');
  const base = structuredClone(c);
  base.story.peak = null;
  assert.equal(condition(c).form - condition(base).form, 16);
  const manual = buildRace(structuredClone(c), true);
  const auto = buildRace(structuredClone(c), false).skiers.find((sk) => sk.athlete.isPlayer);
  assert.equal(manual.player.phys.cp, auto.phys.cp);
  assert.ok(auto.phys.cp > buildRace(base, true).player.phys.cp);
  const first = simulate(c);
  assert.match(first.promise, /Vertrauen/);
  assert.equal(simulate(c).promise, undefined);
  assert.equal(condition(c).peak, false);
});

test('Comeback startet mit Erfahrung, Saisonwechsel behält sie und setzt die Ziele zurück', () => {
  const c = make(76, { klass: 'comeback' }), p = getPlayer(c);
  assert.ok(p.mind.experience > 70 && p.mind.fitness < 50);
  c.story.starts = 1;
  assert.ok(goals(c)[0][1]);
  const xp = p.mind.experience;
  newSeason(c);
  assert.equal(p.mind.experience, xp);
  assert.ok(!goals(c).some(([, done]) => done));
  assert.equal(c.story.tier, 'pro');
});

test('Alter Spielstand behält Punkte und laufendes Wochenende beim Laden', () => {
  const c = prepare(make(72));
  train(c, 'light', 'fitness');
  delete c.story;
  delete getPlayer(c).mind;
  getPlayer(c).points.total = 87;
  const team = [...c.event.team];
  const loaded = check(JSON.parse(JSON.stringify(c)));
  assert.equal(getPlayer(loaded).points.total, 87);
  assert.deepEqual(loaded.event.team, team);
  assert.equal(loaded.story.path, 'pro');
  assert.equal(buildRace(loaded, true).format, 'individual');
});

test('Auch alte Karrieren ab der zweiten Saison lassen sich fortsetzen', () => {
  const c = make(76);
  newSeason(c);
  delete c.story;
  delete getPlayer(c).mind;
  const migrated = check(JSON.parse(JSON.stringify(c)));
  assert.equal(getPlayer(migrated).mind.trust, 50);
  assert.equal(migrated.story.tier, 'pro');
  prepare(migrated);
  assert.ok(coachMessage(migrated));
});

test('Nach schwacher Serie kann ein Schießziel für den nächsten Einzelstart vereinbart werden', () => {
  const c = prepare(make(72)), me = { rank: 45, name: 'Spieler', shoots: [0, 3], misses: 3 };
  const summary = { venue: 'oslo', format: 'sprint', rows: [me] };
  report(c, summary, me);
  assert.match(coachMessage(c).text, /Stehendserie 2 von 5/);
  assert.ok(answerCoach(c, 'precision'));
  assert.ok(!answerCoach(c, 'precision'));
  const loaded = check(JSON.parse(JSON.stringify(c)));
  assert.equal(loaded.story.rangeGoal, 'standing');
  train(loaded, 'light', 'balanced');
  assert.equal(buildRace(loaded, true).rangeGoal, 'standing');
  report(loaded, { ...summary, format: 'relay' }, me);
  report(loaded, summary, null);
  assert.equal(loaded.story.rangeGoal, 'standing');
  for (const [misses, change] of [[1, 6], [2, -2]]) {
    const next = structuredClone(loaded);
    const row = { ...me, shoots: [2, 0, misses, 0], misses: 2 + misses };
    const race = { ...summary, format: 'pursuit', rows: [row] };
    report(next, race, row);
    assert.deepEqual(race.rangeGoal, { position: 'standing', hits: 5 - misses, change, won: misses === 1 });
    assert.equal(next.story.rangeGoal, undefined);
    const again = { ...summary };
    report(next, again, me);
    assert.equal(again.rangeGoal, undefined);
  }
});

test('Vorschau begrenzt die Müdigkeit und entspricht dem gewählten Trainingsschwerpunkt', () => {
  for (const [fatigue, plan, focus, after] of [[5, 'rest', 'fitness', 0], [99, 'hard', 'shooting', 100]]) {
    const c = make(64), p = getPlayer(c);
    p.fatigue = fatigue;
    const before = structuredClone(c);
    const preview = trainingPreview(c, plan, focus);
    assert.deepEqual(c, before);
    assert.equal(preview.after, after);
    assert.equal(preview.fatigue, after - fatigue);
    train(c, plan, focus);
    assert.equal(p.fatigue, after);
    assert.deepEqual(c.pools, preview.gains);
  }
});

test('Drei schwache Einzelstarts führen zu einem begrenzten Formtief mit mehreren Auswegen', () => {
  const c = prepare(make(74)), before = condition(c).form;
  const race = (career, misses = 3, format = 'sprint', rank = 45) => {
    const row = { rank, name: 'Spieler', shoots: [misses, 0], misses };
    const summary = { venue: 'oslo', format, rows: [row] };
    report(career, summary, row);
    return summary.formEvent;
  };
  race(c); race(c); race(c, 2); // 80 % unterbricht die Serie
  race(c); race(c);
  assert.equal(condition(c).form, before);
  assert.match(race(c), /Formkrise/);
  assert.equal(condition(c).form, before - 5);
  race(c, 0, 'relay');
  report(c, { venue: 'oslo', format: 'sprint', rows: [{ name: 'A' }] }, null);
  assert.equal(c.story.slump, 3);
  const loaded = check(JSON.parse(JSON.stringify(c)));
  getPlayer(loaded).fatigue = 17;
  const fitness = getPlayer(loaded).mind.fitness;
  assert.ok(answerCoach(loaded, 'reset'));
  assert.ok(!answerCoach(loaded, 'reset'));
  assert.equal(getPlayer(loaded).fatigue, 5);
  assert.equal(getPlayer(loaded).mind.fitness, fitness - 6);
  assert.equal(condition(loaded).slump, 0);
  const podium = structuredClone(c);
  podium.event = {};
  assert.match(race(podium, 3, 'sprint', 3), /Zurück in Form/);
  assert.match(race(structuredClone(c), 1), /Zurück in Form/);
  race(c); race(c);
  assert.equal(c.story.slump, 1);
  assert.match(race(c), /vorbei/);
  assert.equal(condition(c).form, before);
});

test('Nach verlorenem Vorjahr bietet der Trainer beim Saisonstart eine Revanche an', () => {
  const c = prepare(make(74));
  c.rivalId = c.athletes.find((a) => !a.isPlayer).id;
  c.history.push({ season: '2025/26', duels: { [c.rivalId]: [2, 4] } });
  c.seasonsDone = 1;
  assert.match(coachMessage(c).text, /4 zu 2/);
  assert.ok(answerCoach(c, 'challenge'));
  assert.equal(c.story.challenge, c.rivalId);
});
