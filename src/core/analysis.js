import { FORMATS } from './race.js';
import { headline } from './story.js';
import { VENUES } from '../data/venues.js';

// Vergleich nur mit demselben Staffelabschnitt. Die Strafrunde zählt nie als Anstieg.
function mountainRanking(race, me) {
  const count = race.track.terrain.climbs.length;
  if (!count || me.climbTimes.length !== race.climbs.length) return null;
  const field = race.skiers.filter((sk) => sk.leg === me.leg && sk.climbTimes.length === race.climbs.length);
  const sum = (sk) => sk.climbTimes.reduce((total, seconds) => total + seconds, 0);
  const mine = sum(me);
  const times = field.map(sum);
  return {
    rank: 1 + times.filter((t) => t < mine).length,
    total: mine, gap: mine - Math.min(...times), field: field.length,
    laps: Array.from({ length: race.def.laps }, (_, i) => me.climbTimes.slice(i * count, (i + 1) * count)),
  };
}

// Die Matte wird separat gemessen. Die Fahrt durch die Gasse gehört zur Laufzeit.
export function raceAnalysis(c, race, summary) {
  const me = race.skiers.find((sk) => sk.athlete.isPlayer);
  if (!me) return;
  const shots = me.shoots.map(({ hits, matTime, position, pulse, spares }) => ({ hits, matTime, position, pulse, spares }));
  const net = me.finish - me.startTime + me.timePenalty;
  const splits = [];
  if (!race.teams) {
    for (const cp of race.checkpoints) {
      const mine = cp.times.find((t) => t.sk === me);
      if (!mine) continue;
      const best = Math.min(...cp.times.map((t) => t.net));
      const rank = 1 + cp.times.filter((t) => t.net < mine.net).length;
      splits.push({ label: cp.label, rank, gap: mine.net - best });
    }
    splits.push({ label: 'Ziel', rank: summary.playerRank, gap: summary.rows.find((row) => row.me).gap });
  }
  const analysis = { shots, splits, mountain: mountainRanking(race, me), crashes: me.crashes, penalty: me.timePenalty, net };
  summary.analysis = analysis;
  (c.story.results ??= []).push({
    venue: summary.venue, format: race.format, ibu: !!summary.ibu, rank: summary.playerRank, points: summary.points,
  });
  // Startabstände der Verfolgung und wechselnde Staffelpositionen sind nicht vergleichbar.
  if (!race.teams && race.format !== 'pursuit') {
    // Frühere Kurzprofile hatten andere Höhenmeter. Vorhandene Bestzeiten bleiben im Archiv.
    const key = [summary.ibu ? 'ibu' : 'wc', summary.venue, race.format, c.length, c.difficulty].join('/')
      + (c.length === 'short' ? '/v2' : '');
    const records = c.records ??= {};
    const previous = records[key];
    if (previous != null) analysis.delta = net - previous;
    if (previous == null || net < previous) records[key] = net;
    if (analysis.delta < -0.05) headline(c, `Neue persönliche Bestzeit im ${FORMATS[race.format].name} in ${VENUES[summary.venue].name}.`);
  }
}
