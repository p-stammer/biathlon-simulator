import test from 'node:test';
import assert from 'node:assert/strict';
import { derive } from '../src/core/attributes.js';
import { BOX_LEN, BOX_WIDTH, cornerLimit, draftFactor, ratioFor } from '../src/core/physics.js';
import { Race } from '../src/core/race.js';
import { Track } from '../src/core/track.js';
import { VENUES } from '../src/data/venues.js';
import { athlete, rng, skills } from './helpers.js';

/** Tempo bei fester Leistung auf gleichbleibender Steigung. */
function steady(a, grade, ratio = 1) {
  const p = derive(a);
  let lo = 0.5, hi = 12;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (ratioFor(p, m, grade) < ratio) lo = m; else hi = m; }
  return lo;
}

test('Körperbau: leicht ist am Berg schneller, schwer in der Ebene', () => {
  const light = athlete({ weight: 64, height: 174 }), heavy = athlete({ weight: 88, height: 190 });
  assert.ok(steady(light, 0.1) > steady(heavy, 0.1) * 1.01);
  assert.ok(steady(heavy, 0) > steady(light, 0) * 1.005);
});

test('Fähigkeiten und Ermüdung wirken auf das Tempo', () => {
  assert.ok(steady(athlete({ skills: skills(90) }), 0.03) > steady(athlete({ skills: skills(60) }), 0.03) * 1.05);
  assert.ok(derive(athlete(), { fatigue: 60 }).cp < derive(athlete()).cp);
  assert.ok(derive(athlete(), { wax: 1 }).mu < derive(athlete(), { wax: -1 }).mu);
});

test('Windschatten: direkt dahinter > seitlich > weit weg, Gruppe > Einzelner', () => {
  const near = draftFactor(0, [{ gap: 2.5, d: 0 }]);
  assert.ok(near > 0.25);
  assert.ok(draftFactor(0, [{ gap: 2.5, d: 0.8 }]) < near * 0.4);
  assert.ok(draftFactor(0, [{ gap: 8, d: 0 }]) < near * 0.6);
  assert.ok(draftFactor(0, [{ gap: 2.5, d: 0 }, { gap: 5, d: 0 }, { gap: 7.5, d: 0 }]) > near * 1.1);
  assert.equal(draftFactor(0, [{ gap: 15, d: 0 }]), 0);
});

test('Strecken: Runde schließt sich und hat Kurven, die zum Bremsen zwingen', () => {
  for (const v of Object.values(VENUES)) {
    const t = new Track(v);
    const a = t.pos(0), b = t.pos(t.length - 0.01);
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 3, v.name);
    assert.ok(Math.abs(a.y - b.y) < 0.5, v.name);
    let min = 99;
    for (let s = 0; s < t.length; s += 2) min = Math.min(min, cornerLimit(t, s, derive(athlete()).grip));
    assert.ok(min < 13.5, `${v.name} ${min}`);
  }
});

const solo = (n = 2, over = {}) => new Race({
  format: 'mass', venue: 'oberhof', rng: rng(3), playerId: 'player',
  entries: Array.from({ length: n }, (_, i) => ({ athlete: athlete(i === 0 ? { id: 'player', isPlayer: true } : {}), fatigue: 0, wax: 0 })), ...over,
});

test('Boxen: niemand läuft durch einen anderen, der Vordere wird nicht beeinflusst', () => {
  const r = solo();
  const [me, other] = r.skiers;
  r.step(0.05);
  me.dist = 100; other.dist = 105; me.d = other.d = 0; me.v = 9; other.v = 3; other.ctl = { ratio: 0.6, brake: 0, tuck: false, steer: 0 };
  r.playerCtl = { ratio: 1.8, brake: 0, tuck: false, steer: 0, push: false };
  const alone = solo().skiers[1];
  void alone;
  for (let i = 0; i < 40; i++) {
    other.ctlAt = r.time + 1; other.d = 0; me.d = 0;
    const v = other.v;
    r.step(0.05);
    assert.ok(other.dist - me.dist >= BOX_LEN - 0.05, 'Überlappung');
    assert.ok(Math.abs(other.v - v) < 0.2, 'Vordermann bekam einen Stoß');
  }
  assert.ok(BOX_WIDTH < 1);
});

test('Anschieben wirkt nur auf Knopfdruck', () => {
  const run = (push) => {
    const r = solo();
    const [me, other] = r.skiers;
    r.step(0.05);
    me.dist = 90; other.dist = 91.9; me.v = 11; other.v = 9.5;
    r.playerCtl = { ratio: 0, brake: 0, tuck: true, steer: 0, push };
    for (let i = 0; i < 30; i++) {
      other.ctl = { ratio: 0, brake: 0, tuck: true, steer: 0 }; other.ctlAt = r.time + 1; other.d = 0; me.d = 0;
      r.step(0.05);
    }
    return other.v;
  };
  assert.ok(run(true) > run(false) + 0.5);
});

test('Sturz: zu schnell in der Kurve, danach kurze Pause, Energieverlust, weiter geht es', () => {
  const r = solo(1);
  const me = r.skiers[0];
  r.step(0.05);
  let s = 0;
  while (cornerLimit(r.track, s, me.phys.grip) > 12) s += 2;
  me.dist = s; me.v = 17;
  r.playerCtl = { ratio: 1, brake: 0, tuck: true, steer: 0, push: false };
  const before = me.energy;
  for (let i = 0; i < 80 && me.state !== 'fallen'; i++) r.step(0.05);
  assert.equal(me.state, 'fallen');
  assert.ok(me.energy < before);
  for (let i = 0; i < 80; i++) r.step(0.05);
  assert.equal(me.state, 'ski');
  assert.equal(me.crashes, 1);
});

test('Energie: Sprint leert den Speicher, die Hocke füllt ihn', () => {
  const r = solo(1);
  const me = r.skiers[0];
  r.playerCtl = { ratio: 9, brake: 0, tuck: false, steer: 0, push: false };
  for (let i = 0; i < 400; i++) r.step(0.05);
  const low = me.energy;
  assert.ok(low < 85);
  r.playerCtl = { ratio: 0, brake: 0, tuck: true, steer: 0, push: false };
  for (let i = 0; i < 200; i++) { me.d = 0; r.step(0.05); } // ohne Lenken flöge man sonst aus der Kurve
  assert.ok(me.energy > low + 10);
});

test('Stürze passieren nur am Streckenrand, nie mitten auf der Strecke', () => {
  const r = solo(1);
  const me = r.skiers[0];
  r.playerCtl = { ratio: 1, brake: 0, tuck: false, steer: 0, push: false };
  let falls = 0;
  for (let i = 0; i < 4000 && falls < 3; i++) {
    const was = me.state;
    if (me.state === 'ski') me.v = Math.max(me.v, 15); // viel zu schnell für jede Kurve
    r.step(0.05);
    if (me.state === 'range') break;
    if (was === 'ski' && me.state === 'fallen') { falls++; assert.ok(Math.abs(me.d) >= r.track.halfWidth - 0.4); }
  }
  assert.ok(falls > 0);
});

test('Tempo: Dauersprint lohnt sich in keiner Renndauer, kurze Rennen leeren den Speicher schneller', () => {
  const run = (length, ratio) => {
    const r = new Race({ format: 'individual', venue: 'oslo', length, rng: rng(3), playerId: 'player', entries: [{ athlete: athlete({ id: 'player', isPlayer: true }) }] });
    const me = r.skiers[0];
    let ski = 0, empty = null;
    while (!r.finished && r.time < 3000) {
      if (me.series) me.series.manual = false;
      if (me.state === 'ski') { ski += 0.05; if (me.blown) empty ??= ski; }
      const s = (-me.d * 1.4 + Math.sign(me.track.curveAt(me.dist)) * Math.min(me.demand, 1) * 1.5) / me.phys.steer;
      let brake = 0;
      for (let x = 0; x < 30; x += 4) { const l = cornerLimit(me.track, me.dist + x, me.phys.grip) * 0.9; if (me.v > Math.sqrt(l * l + 4.8 * x)) brake = 0.6; }
      r.playerCtl = { ratio, brake, tuck: !brake && me.v > 9.8, steer: Math.max(-1, Math.min(1, s)), push: false };
      r.step(0.05);
    }
    return { ski, empty };
  };
  const empty = ['short', 'medium', 'long'].map((length) => {
    const sprint = run(length, 9), hard = run(length, 1.3), easy = run(length, 0.65);
    assert.ok(sprint.ski > hard.ski * 1.08, `${length}: ${sprint.ski} gegen ${hard.ski}`);
    assert.ok(easy.ski > hard.ski * 1.2);
    return sprint.empty;
  });
  assert.ok(empty[0] < empty[1] && empty[1] < empty[2], empty.join());
});
