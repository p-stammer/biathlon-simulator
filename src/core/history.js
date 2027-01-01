import { seasonShooting } from './shooting.js';

// Die laufende Saison steht bei Saisonende schon in der Historie.
export function careerDuels(c, id) {
  const d = c.duels?.[id];
  const balance = { wins: d?.wins ?? 0, losses: d?.losses ?? 0, past: [] };
  for (const h of c.history.slice(0, c.seasonsDone)) {
    const pair = h.duels?.[id];
    if (!pair) continue;
    balance.wins += pair[0];
    balance.losses += pair[1];
    balance.past.push({ season: h.season, wins: pair[0], losses: pair[1] });
  }
  return balance;
}

export function seasonStats(results = []) {
  const wc = results.filter((r) => !r.ibu);
  const { prone, standing } = seasonShooting(results);
  const shots = prone.shots + standing.shots;
  return {
    starts: wc.length, ibu: results.length - wc.length,
    wins: wc.filter((r) => r.rank === 1).length,
    podiums: wc.filter((r) => r.rank <= 3).length,
    accuracy: shots ? Math.round((prone.hits + standing.hits) * 100 / shots) : null,
  };
}

export function careerRecords(c) {
  const seasons = c.history.map((h) => ({ ...h, ...seasonStats(h.results) }));
  const current = seasonStats(c.story.results);
  const best = (key) => seasons.reduce((a, b) => b[key] > (a?.[key] ?? 0) ? b : a, null);
  const points = best('points'), wins = best('wins'), podiums = best('podiums');
  const overall = seasons.filter((h) => h.points).sort((a, b) => a.rank - b.rank)[0];
  const disciplines = {};
  let clean = 0, streak = 0, record = 0;
  for (const h of c.phase === 'seasonEnd' ? seasons : [...seasons, c.story]) {
    if (!h.results) { streak = 0; continue; }
    for (const r of h.results) {
      if (r.ibu || r.format === 'relay') continue;
      const d = disciplines[r.format] ??= { starts: 0, wins: 0, best: r.rank };
      d.starts++;
      if (r.rank === 1) d.wins++;
      d.best = Math.min(d.best, r.rank);
      streak = r.rank <= 3 ? streak + 1 : 0;
      record = Math.max(record, streak);
      const s = r.shooting;
      if (s && s.prone.hits === s.prone.shots && s.standing.hits === s.standing.shots) clean++;
    }
  }
  return { current, points, wins, podiums, overall, disciplines, clean, streak: record };
}
