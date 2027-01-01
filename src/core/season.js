import { careerDuels } from './history.js';
import { RACE_PLANS } from './ai.js';
import { raceAnalysis } from './analysis.js';
import { prepareSkis, raceWeather, waxTip } from './service.js';
import { condition, goals, headline, report, startChapter, trainMind } from './story.js';
import { Rng, clamp } from './rng.js';
import { ATTRS, CLASSES, POOLS, MAX_RATING, devFactor, overall } from './attributes.js';
import { FORMATS, Race } from './race.js';
import { VENUES } from '../data/venues.js';
import { NATIONS, buildField, fullName, makeAthlete } from '../data/roster.js';

// Weltcup 2026/27 ohne die Mixed-Wettbewerbe
export const CALENDAR = [
  { venue: 'kontiolahti', date: 'Ende November', races: ['individual', 'sprint'] },
  { venue: 'hochfilzen', date: 'Anfang Dezember', races: ['sprint', 'pursuit', 'relay'] },
  { venue: 'legrandbornand', date: 'Mitte Dezember', races: ['sprint', 'pursuit', 'mass'] },
  { venue: 'pokljuka', date: 'Anfang Januar', races: ['sprint', 'relay'] },
  { venue: 'ruhpolding', date: 'Januar', races: ['sprint', 'pursuit', 'relay'] },
  { venue: 'antholz', date: 'Mitte Januar', races: ['individual', 'mass'] },
  { venue: 'novemesto', date: 'Ende Januar', races: ['sprint', 'mass', 'relay'] },
  { venue: 'otepaeae', date: 'Februar', races: ['sprint', 'pursuit', 'individual', 'relay', 'mass'], champs: true },
  { venue: 'oberhof', date: 'Anfang März', races: ['sprint', 'pursuit', 'relay'] },
  { venue: 'oestersund', date: 'Mitte März', races: ['individual', 'mass'] },
  { venue: 'oslo', date: 'Ende März', races: ['sprint', 'pursuit', 'mass'] },
];
export const OFFSEASON = ['Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober'];

/** Trainingspläne: Punkte für den gewählten Schwerpunkt und Wirkung auf die Ermüdung. */
export const PLANS = {
  rest: { name: 'Regeneration', gain: 'Geringe Verbesserung', info: 'Erholen, kaum Trainingsreiz', week: { points: 0.3, fatigue: -38 }, month: { points: 1, fatigue: -40 } },
  light: { name: 'Leichtes Training', gain: 'Mittlere Verbesserung', info: 'Guter Mittelweg', week: { points: 1.2, fatigue: -22 }, month: { points: 3, fatigue: -8 } },
  hard: { name: 'Hartes Training', gain: 'Starke Verbesserung', info: 'Harter Reiz, macht müde', week: { points: 3, fatigue: 5 }, month: { points: 6, fatigue: 24 } },
};

/** Verteilung der Trainingswirkung: Der Schwerpunkt wächst schnell, der Rest deutlich langsamer. */
export const FOCUS = { balanced: 'Ausgewogen', ...POOLS };
const PACE = 0.32; // Grundtempo der Entwicklung
const SHARE = { focus: 0.85, side: 0.2, balanced: 0.42 };

const POINTS = [90, 75, 65, 55, 50, 45, 41, 37, 34, 31];
/** IBU-Punkte: bis Platz 40, im Massenstart ab Platz 21 in Zweierschritten bis Platz 30. */
export const worldCupPoints = (rank, format) => {
  if (rank <= 10) return POINTS[rank - 1];
  if (format === 'mass' && rank > 21) return Math.max(0, 62 - 2 * rank);
  return rank <= 40 ? 41 - rank : 0;
};
const IBU_LOAD = 10.5, PURSUIT_FIELD = 60, MASS_FIELD = 30, MASS_BY_STANDING = 25, GRACE_EVENTS = 2;
export const SAVE_VERSION = 1;

const emptyPoints = () => ({ total: 0, sprint: 0, individual: 0, pursuit: 0, mass: 0 });
const emptyStats = () => ({ races: 0, wins: 0, podiums: 0, medals: [0, 0, 0], globes: 0, best: null });

export function createCareer({ first, last, nation, gender, klass, height, weight, skills, seed = Date.now() % 1e9, length = 'medium', difficulty = 'normal', looks = {} }) {
  const c = CLASSES[klass];
  const athletes = buildField(gender, seed);
  const player = {
    id: 'player', isPlayer: true, first, last, nation, gender, age: c.age, height, weight, skills: { ...skills }, looks: { ...looks }, fatigue: 5,
  };
  athletes.push(player);
  for (const a of athletes) { a.points = emptyPoints(); a.perf = []; }
  const career = {
    version: SAVE_VERSION, seed, tick: 1, length, difficulty, gender, year: 2026,
    athletes, phase: 'offseason', block: 4, eventIndex: 0, raceIndex: 0, event: null,
    onTeam: klass !== 'talent', seasonsDone: 0, pools: { fitness: 0, shooting: 0, technique: 0 }, news: [], stats: emptyStats(), history: [], lastRace: null,
  };
  startChapter(career, klass);
  pushNews(career, `Willkommen im Kader von ${NATIONS[nation].name}! Noch zwei Trainingsmonate bis zum Saisonstart.`);
  return career;
}

export const getPlayer = (career) => career.athletes.find((a) => a.isPlayer);
export const seasonLabel = (career) => `${career.year}/${String(career.year + 1).slice(2)}`;
const rngFor = (career) => new Rng(career.seed * 31 + career.tick++ * 7919);

function pushNews(career, text, tone = 'info') {
  career.news.unshift({ text, tone });
  career.news.length = Math.min(career.news.length, 12);
}

// ---------- Training ----------

export function trainingPreview(career, plan, focus = 'balanced') {
  const p = getPlayer(career);
  const t = PLANS[plan][career.phase === 'offseason' ? 'month' : 'week'];
  const tired = p.fatigue > 65 ? 0.5 : 1;
  const rec = 0.75 + 0.005 * p.skills.recovery;
  const points = t.points * PACE * devFactor(p.age, overall(p.skills)) * tired * (1 + (p.mind.motivation - 70) * 0.003);
  const gains = {};
  for (const pool in POOLS) {
    gains[pool] = points * (focus === 'balanced' ? SHARE.balanced : pool === focus ? SHARE.focus : SHARE.side);
  }
  const after = clamp(p.fatigue + (t.fatigue < 0 ? t.fatigue * rec : t.fatigue / rec), 0, 100);
  return { points, gains, after, fatigue: after - p.fatigue, halved: tired < 1 };
}

/** Eine Trainingseinheit (Monat in der Vorbereitung, Woche in der Saison), danach geht es weiter. */
export function train(career, plan, focus) {
  const p = getPlayer(career);
  const t = trainingPreview(career, plan, focus);
  const { gains } = t;
  for (const pool in POOLS) career.pools[pool] += gains[pool];
  pushNews(career, `Training: ${Object.keys(POOLS).map((k) => `${POOLS[k]} +${gains[k].toFixed(1).replace('.', ',')}`).join(', ')}.`);
  p.fatigue = t.after;
  trainMind(p, plan);
  for (const a of career.athletes) if (!a.isPlayer) a.fatigue = clamp(a.fatigue - 24, 4, 100);
  if (career.phase === 'offseason') {
    career.block++;
    if (career.block >= OFFSEASON.length) {
      career.phase = 'week';
      career.eventIndex = 0;
      pushNews(career, `Die Saison ${seasonLabel(career)} beginnt in ${VENUES[CALENDAR[0].venue].name}.`);
    }
  } else {
    relaxPerf(career);
    openEvent(career);
  }
  return t;
}

export function upgrade(career, key) {
  const p = getPlayer(career);
  const pool = ATTRS.find((a) => a.key === key).pool;
  if (career.pools[pool] < 1 || p.skills[key] >= MAX_RATING) return false;
  career.pools[pool]--;
  p.skills[key]++;
  return true;
}

// ---------- Nominierung ----------

/** Wie der Trainer einen Athleten sieht: halb Können, halb jüngste Ergebnisse, plus Vertrauen. */
export function coachScore(a) {
  const skill = overall(a.skills);
  const trust = a.mind ? (a.mind.trust - 50) * 0.11 : 0;
  if (!a.perf.length) return skill + trust;
  return trust + 0.5 * skill + (0.5 * a.perf.reduce((x, y) => x + y, 0)) / a.perf.length;
}
const performance = (rank) => clamp(96 - rank * 0.55, 45, 96);

/** Alte Ergebnisse verblassen: Wer pausiert und besser wird, bekommt wieder eine Chance. */
function relaxPerf(career) {
  for (const a of career.athletes) {
    const skill = overall(a.skills);
    a.perf = a.perf.map((x) => x + (skill + 1 - x) * (a.isPlayer && !career.onTeam ? 0.3 : 0.12));
  }
}

export function nationRanking(career, nation) {
  return career.athletes.filter((a) => a.nation === nation).sort((a, b) => coachScore(b) - coachScore(a));
}

export function selectionReason(career) {
  const s = career.story;
  if (s.protected) return 'Top 40 am letzten Wochenende';
  if (s.tickets >= 3) return 'Aufstieg aus dem IBU-Cup';
  if (!career.seasonsDone && career.eventIndex < GRACE_EVENTS && s.path !== 'talent') return 'Garantierter Saisonstart';
  return '';
}

function openEvent(career) {
  const reason = selectionReason(career);
  const debut = career.story.path === 'talent' && !career.seasonsDone && !career.eventIndex;
  const player = getPlayer(career);
  const team = [];
  const rng = rngFor(career);
  for (const [code, n] of Object.entries(NATIONS)) {
    const list = nationRanking(career, code).filter((a) => a.isPlayer ? !debut : !rng.chance(0.07)); // Pausen und Erkältungen schaffen Lücken
    const squad = list.slice(0, n.quota);
    if (code === player.nation && reason && !squad.includes(player)) squad[squad.length - 1] = player;
    team.push(...squad.map((a) => a.id));
  }
  const was = career.onTeam;
  career.onTeam = team.includes(player.id);
  const place = VENUES[CALENDAR[career.eventIndex].venue].name;
  if (was && !career.onTeam) pushNews(career, `Du wurdest für ${place} aus dem Team gestrichen. Trainiere weiter und empfiehl dich neu.`, 'bad');
  if (!was && career.onTeam) pushNews(career, `Du bist in ${place} im Weltcup-Team!`, 'good');
  career.story.protected = false;
  if (career.onTeam) career.story.tickets = 0;
  career.event = { team, results: {}, points: {}, reason: reason || (debut ? 'Debüt im IBU-Cup' : 'Trainerrang') };
  career.raceIndex = 0;
  career.phase = 'event';
}

// ---------- Rennen ----------

export const currentEvent = (career) => CALENDAR[career.eventIndex];
export const ibuPending = (c) => c.phase === 'event' && !c.onTeam && !c.event.ibuDone;
export const currentFormat = (career) => ibuPending(career) ? 'sprint' : currentEvent(career).races[career.raceIndex];

export function standings(career, key = 'total') {
  return career.athletes.slice().sort((a, b) => b.points[key] - a.points[key] || overall(b.skills) - overall(a.skills));
}

/** Startfeld des nächsten Rennens nach den Qualifikationsregeln. */
export function startField(career) {
  const format = currentFormat(career);
  if (ibuPending(career)) {
    const reserves = career.athletes.filter((a) => !a.isPlayer && !career.event.team.includes(a.id));
    reserves.sort((a, b) => overall(a.skills) - overall(b.skills));
    return [getPlayer(career), ...reserves.slice(0, 32)].map((athlete) => ({ athlete }));
  }
  const byId = new Map(career.athletes.map((a) => [a.id, a]));
  const team = career.event.team.map((id) => byId.get(id));
  if (format === 'pursuit') {
    return career.event.results.sprint.filter((r) => r.rank <= PURSUIT_FIELD).map((r) => ({ athlete: byId.get(r.id), startGap: r.gap }));
  }
  if (format === 'mass') {
    const inTeam = new Set(career.event.team);
    const field = standings(career).filter((a) => inTeam.has(a.id) && a.points.total > 0).slice(0, MASS_BY_STANDING);
    const pts = career.event.points;
    const rest = team.filter((a) => !field.includes(a)).sort((a, b) => (pts[b.id] ?? 0) - (pts[a.id] ?? 0) || coachScore(b) - coachScore(a));
    return field.concat(rest.slice(0, MASS_FIELD - field.length)).map((athlete) => ({ athlete }));
  }
  if (format === 'relay') {
    const teams = Object.entries(NATIONS).map(([nation, n]) => {
      // Kleine Teams füllen für die Staffel mit Reserve auf
      const squad = nationRanking(career, nation).filter((a) => career.event.team.includes(a.id) || (!a.isPlayer && n.quota < 4));
      return { nation, name: n.name, legs: squad.slice(0, 4).map((athlete) => ({ athlete })) };
    });
    const power = (t) => t.legs.reduce((s, l) => s + coachScore(l.athlete), 0);
    return teams.filter((t) => t.legs.length === 4).sort((a, b) => power(b) - power(a));
  }
  return team.map((athlete) => ({ athlete }));
}

export function playerStarts(career) {
  return startField(career).some((e) => (e.legs ? e.legs.some((l) => l.athlete.isPlayer) : e.athlete.isPlayer));
}

export const eventWeather = (c) => raceWeather(c, currentEvent(c).venue, ibuPending(c));
export const waxLabel = (w) => (w > 1 ? 'hervorragend' : w > 0.35 ? 'gut' : w > -0.35 ? 'normal' : w > -1 ? 'eher stumpf' : 'schlecht');

/** Baut das nächste Rennen. manual = Spieler steuert selbst, sonst übernimmt die KI. */
export function buildRace(career, manual, relayLeg = 3) {
  const rng = rngFor(career);
  const format = currentFormat(career);
  let entries = startField(career);
  const nationWax = {}, weather = eventWeather(career);
  const rival = !ibuPending(career) && !FORMATS[format].legs ? rivalOf(career).id : null;
  let service;
  const plan = Object.hasOwn(RACE_PLANS, career.plan) ? career.plan : 'steady';
  const prep = (e) => {
    const a = e.athlete;
    nationWax[a.nation] ??= rng.gauss() * 0.75;
    const form = a.isPlayer ? condition(career) : {};
    const choice = a.isPlayer ? career.service : { wax: waxTip(weather.forecast) };
    const equipment = prepareSkis(weather, choice, nationWax[a.nation] * 0.55 + rng.gauss() * 0.28);
    if (a.isPlayer) service = equipment;
    const opponent = a.isPlayer ? rival : a.id === rival ? 'player' : null;
    return { ...e, opponent, plan: a.isPlayer ? plan : null, power: form.power, calm: form.calm, fatigue: a.fatigue, wax: equipment.quality, equipment };
  };
  if (FORMATS[format].legs) {
    entries = entries.map((t) => {
      // Reihenfolge wie üblich: die Stärksten zum Schluss, der eigene Abschnitt ist wählbar
      const legs = [t.legs[2], t.legs[3], t.legs[1], t.legs[0]];
      const mine = legs.findIndex((l) => l.athlete.isPlayer);
      if (mine >= 0) [legs[mine], legs[relayLeg]] = [legs[relayLeg], legs[mine]];
      return { ...t, legs: legs.map(prep) };
    });
  } else {
    entries = entries.map(prep);
    if (FORMATS[format].start === 'interval') { // Die Besten starten in der ersten Hälfte, sonst wird gelost
      const order = entries.slice().sort((a, b) => b.athlete.points.total - a.athlete.points.total || coachScore(b.athlete) - coachScore(a.athlete));
      const front = rng.shuffle(order.slice(0, 40)), back = rng.shuffle(order.slice(40));
      entries = front.concat(back);
    }
  }
  const race = new Race({
    format, venue: currentEvent(career).venue, entries, rng, length: career.length, difficulty: career.difficulty,
    playerId: manual ? 'player' : null,
  });
  race.ibu = ibuPending(career);
  if (!race.teams) race.rangeGoal = career.story.rangeGoal;
  race.competition = race.ibu ? 'IBU-CUP' : currentEvent(career).champs ? 'BIATHLON WM' : 'BIATHLON WELTCUP';
  race.season = seasonLabel(career);
  race.weather = weather;
  race.wind = weather.wind;
  race.service = service;
  race.plan = plan;
  return race;
}

/** Persönlicher Vergleich. Ohne Auswahl zählt der erste ähnlich starke Gegner im gemeinsamen Feld. */
export function rivalOf(career) {
  const others = career.athletes.filter((a) => !a.isPlayer);
  const chosen = others.find((a) => a.id === career.rivalId);
  if (chosen) return chosen;
  const level = overall(getPlayer(career).skills);
  const starters = others.filter((a) => career.event?.team.includes(a.id));
  const candidates = starters.length ? starters : others;
  return candidates.sort((a, b) => Math.abs(overall(a.skills) - level) - Math.abs(overall(b.skills) - level))[0];
}

// Alle gemeinsamen Einzelstarts zählen, auch wenn man später den Rivalen wechselt.
function recordDuels(career, rows, me) {
  career.rivalId = rivalOf(career).id;
  career.duels ??= {};
  for (const r of rows) {
    if (r.me) continue;
    const d = career.duels[r.id] ??= { wins: 0, losses: 0, gap: 0, misses: 0, otherMisses: 0 };
    const won = me.rank < r.rank;
    const run = d.streak ?? 0;
    d.streak = won ? Math.max(0, run) + 1 : Math.min(0, run) - 1;
    d.recent = [...(d.recent ?? []), won].slice(-5);
    if (r.id === career.rivalId) {
      const player = getPlayer(career);
      const { wins, losses, past } = careerDuels(career, r.id);
      if (past.length && (wins === losses || wins + (won ? 1 : -1) === losses)) {
        const score = `${wins + Number(won)}:${losses + Number(!won)}`;
        const note = wins === losses ? `${won ? player.last : r.name} übernimmt die Führung` : 'Gleichstand';
        headline(career, `${note} im Karriereduell · ${player.last} gegen ${r.name} steht jetzt ${score}.`);
      }
      if (d.streak === 3 || (won && run <= -2)) {
        player.mind.confidence = Math.min(100, player.mind.confidence + 5);
        headline(career, d.streak === 3 ? `${player.last} schlägt ${r.name} zum dritten Mal in Folge.` : `${player.last} beendet die Niederlagenserie gegen ${r.name}.`);
      } else if (d.streak === -3) headline(career, `${r.name} gewinnt das dritte Duell in Folge gegen ${player.last}.`);
    }
    if (won) d.wins++;
    else d.losses++;
    d.gap += me.net - r.net;
    d.misses += me.misses;
    d.otherMisses += r.misses;
  }
}

/** Übernimmt das Ergebnis: Punkte, Ermüdung, Trainerurteil, Medaillen, nächster Termin. */
export function applyRace(career, race) {
  const event = currentEvent(career);
  const format = race.format;
  const res = race.results();
  const player = getPlayer(career);
  const stats = career.stats;
  const previous = goals(career);
  const summary = { format, venue: event.venue, champs: !!event.champs, rows: [], playerRank: null, points: 0 };

  if (race.plan) summary.plan = race.plan;
  if (race.service) summary.service = { ...race.service, actual: race.weather.actual, sky: race.weather.sky };
  const updateStory = (me) => {
    report(career, summary, me);
    if (me) raceAnalysis(career, race, summary, res);
    summary.achieved = goals(career).filter(([, done], i) => done && !previous[i][1]).map(([name]) => name);
    player.mind.motivation = Math.min(100, player.mind.motivation + summary.achieved.length * 5);
  };
  if (!race.teams) summary.rows = res.map((r) => ({ rank: r.rank, id: r.athlete.id, nation: r.nation, name: fullName(r.athlete), net: r.net, gap: r.gap, misses: r.misses, shoots: r.shoots.map((s) => s.misses), me: !!r.athlete.isPlayer }));
  if (race.ibu) {
    const me = summary.rows.find((row) => row.me);
    Object.assign(summary, { ibu: true, champs: false, playerRank: me.rank });
    const before = player.fatigue;
    player.fatigue = clamp(before + IBU_LOAD, 0, 100);
    player.perf.push(clamp(83 - me.rank, 45, 85));
    if (player.perf.length > 5) player.perf.shift();
    career.event.ibuDone = true;
    updateStory(me);
    pushNews(career, `IBU-Cup · Platz ${me.rank}, Müdigkeit +${Math.round(player.fatigue - before)}. Aufstieg ${career.story.tickets}/3.`, 'good');
    career.lastRace = summary;
    return summary;
  }

  for (const a of career.athletes) if (!race.skiers.some((s) => s.athlete === a) && !(a.isPlayer && !career.onTeam)) a.fatigue = clamp(a.fatigue - 9, 0, 100);
  for (const s of race.skiers) {
    const load = 5 + race.def.laps * 2 + (s.work / (race.total / 6.2)) * 3 + s.crashes * 7;
    const nightly = 7 + 0.06 * s.athlete.skills.recovery;
    s.athlete.fatigue = clamp(s.athlete.fatigue + load - nightly, 0, 100);
  }

  if (race.teams) {
    summary.rows = res.map((r) => ({ rank: r.rank, nation: r.nation, name: r.team.name, representative: (r.team.legs.find((l) => l.athlete.isPlayer) ?? r.team.legs[0]).athlete.id, net: r.net, gap: r.gap, misses: r.misses, spares: r.spares, me: r.team.legs.some((l) => l.athlete.isPlayer) }));
    summary.playerRank = summary.rows.find((r) => r.me)?.rank ?? null;
  } else {
    career.event.results[format] = res.map((r) => ({ id: r.athlete.id, rank: r.rank, gap: r.gap }));
    for (const r of res) {
      const a = r.athlete;
      a.perf.push(performance(r.rank));
      if (a.perf.length > 5) a.perf.shift();
      if (!event.champs) {
        const p = worldCupPoints(r.rank, format);
        a.points.total += p; a.points[format] += p;
      }
      career.event.points[a.id] = (career.event.points[a.id] ?? 0) + worldCupPoints(r.rank, format);
    }
    const mine = summary.rows.find((r) => r.me);
    if (mine) recordDuels(career, summary.rows, mine);
    if (mine) { summary.playerRank = mine.rank; summary.points = event.champs ? 0 : worldCupPoints(mine.rank, format); }
  }
  if (summary.playerRank) {
    stats.races++;
    if (summary.playerRank === 1) stats.wins++;
    if (summary.playerRank <= 3) {
      stats.podiums++;
      if (event.champs) stats.medals[summary.playerRank - 1]++;
    }
    if (!race.teams) stats.best = Math.min(stats.best ?? 999, summary.playerRank);
  }
  updateStory(summary.rows.find((row) => row.me));
  if (summary.playerRank) career.lastRace = summary;
  career.raceIndex++;
  if (career.raceIndex >= event.races.length) endEvent(career, player);
  return summary;
}

function duelTotals(career) {
  return Object.fromEntries(Object.entries(career.duels ?? {}).map(([id, d]) => [id, [d.wins, d.losses]]));
}

function endEvent(career, player) {
  career.story.response = '';
  career.story.protected = !!career.event.protected;
  career.eventIndex++;
  career.event = null;
  career.raceIndex = 0;
  if (career.eventIndex < CALENDAR.length) { career.phase = 'week'; return; }
  career.phase = 'seasonEnd';
  const table = standings(career);
  const rank = table.indexOf(player) + 1;
  const globes = ['total', 'sprint', 'individual', 'pursuit', 'mass'].filter((k) => player.points[k] > 0 && standings(career, k)[0] === player);
  career.stats.globes += globes.length;
  const duels = duelTotals(career);
  career.history.push({ duels, results: career.story.results ?? [], goals: goals(career), season: seasonLabel(career), rank, points: player.points.total, globes, winner: fullName(table[0]), overall: Math.round(overall(player.skills)) });
}

/** Saisonwechsel: alle werden ein Jahr älter, Rücktritte und Nachwuchs. */
export function newSeason(career) {
  // Bei älteren Spielständen am Saisonende existiert nur noch die laufende Duellbilanz.
  const previous = career.history.at(-1);
  if (previous?.season === seasonLabel(career)) previous.duels ??= duelTotals(career);
  const rng = rngFor(career);
  career.year++;
  career.seasonsDone++;
  const taken = new Set(career.athletes.map((a) => a.first + a.last));
  career.athletes = career.athletes.map((a) => {
    a.age++;
    const quit = !a.isPlayer && (a.age > 37 || (a.age > 31 && rng.chance(0.16)));
    const next = quit ? makeAthlete(a.nation, a.gender, clamp(overall(a.skills) - 3 + rng.gauss() * 4, 58, 86), rng, taken, rng.int(19, 22)) : a;
    if (!quit) {
      const drift = a.age < 24 ? 1.8 : a.age < 30 ? 0.4 : a.age < 34 ? -0.5 : -1.6;
      for (const { key, pool } of ATTRS) {
        if (a.isPlayer) { if (a.age >= 33 && pool === 'fitness') a.skills[key] = Math.max(35, a.skills[key] - (a.age >= 35 ? 2 : 1)); }
        else a.skills[key] = Math.round(clamp(a.skills[key] + drift + rng.gauss() * 1.3, 35, 97));
      }
    }
    next.points = emptyPoints();
    next.perf = [];
    next.fatigue = 10;
    return next;
  });
  career.duels = {};
  if (!career.athletes.some((a) => a.id === career.rivalId)) delete career.rivalId;
  career.phase = 'offseason';
  career.block = 0;
  career.eventIndex = 0;
  career.onTeam = true;
  startChapter(career, career.story.path);
  const rival = career.athletes.find((a) => a.id === career.rivalId);
  if (rival) {
    const { wins, losses } = careerDuels(career, rival.id);
    if (wins + losses) headline(career, `Neue Saison, altes Duell · ${getPlayer(career).last} gegen ${rival.last} steht ${wins}:${losses}.`);
  }
  pushNews(career, `Neue Saison ${seasonLabel(career)}: sechs Monate Vorbereitung liegen vor dir.`);
}
