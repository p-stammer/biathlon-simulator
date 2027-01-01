import { shootingStats } from './shooting.js';
import { FORMATS, raceTimes } from './race.js';
import { headline } from './story.js';
import { VENUES } from '../data/venues.js';

export function raceAnalysis(c, race, summary, results) {
  const me = race.skiers.find((sk) => sk.athlete.isPlayer);
  if (!me) return;
  // Ergebniszeilen und Ergebnisliste sind in derselben Zielreihenfolge.
  results.forEach((result, i) => {
    const runner = race.teams ? result.team.runners[me.leg] : result.sk;
    const times = raceTimes(runner);
    if (race.format === 'pursuit') times.start = runner.startTime;
    summary.rows[i].times = times;
  });
  const shots = me.shoots.map(({ hits, matTime, position, pulse, spares, impacts }) => ({ hits, matTime, position, pulse, spares, ...(impacts && { impacts }) }));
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
  const analysis = { shots, splits, crashes: me.crashes, penalty: me.timePenalty, net };
  if (race.teams) analysis.leg = me.leg + 1;
  summary.analysis = analysis;
  (c.story.results ??= []).push({
    venue: summary.venue, format: race.format, ibu: !!summary.ibu, rank: summary.playerRank, points: summary.points,
    champs: !!summary.champs, shooting: shootingStats(shots),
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
