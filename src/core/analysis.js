import { FORMATS } from './race.js';
import { headline } from './story.js';
import { VENUES } from '../data/venues.js';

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
  const analysis = { shots, splits, crashes: me.crashes, penalty: me.timePenalty, net };
  summary.analysis = analysis;
  (c.story.results ??= []).push({
    venue: summary.venue, format: race.format, ibu: !!summary.ibu, rank: summary.playerRank, points: summary.points,
  });
  // Startabstände der Verfolgung und wechselnde Staffelpositionen sind nicht vergleichbar.
  if (!race.teams && race.format !== 'pursuit') {
    const key = [summary.ibu ? 'ibu' : 'wc', summary.venue, race.format, c.length, c.difficulty].join('/');
    const records = c.records ??= {};
    const previous = records[key];
    if (previous != null) analysis.delta = net - previous;
    if (previous == null || net < previous) records[key] = net;
    if (analysis.delta < -0.05) headline(c, `Neue persönliche Bestzeit im ${FORMATS[race.format].name} in ${VENUES[summary.venue].name}.`);
  }
}
