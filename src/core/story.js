import { careerDuels } from './history.js';
import { clamp, Rng } from './rng.js';
import { FORMATS } from './race.js';
import { overall } from './attributes.js';
import { VENUES } from '../data/venues.js';

const player = (c) => c.athletes.find((a) => a.isPlayer);
const bounded = (x) => clamp(Math.round(x), 0, 100);

export function startChapter(c, path) {
  const p = player(c);
  const comeback = path === 'comeback' && !c.seasonsDone;
  const level = overall(p.skills);
  const tier = c.seasonsDone ? (level >= 82 ? 'star' : level < 68 ? 'talent' : 'pro') : path;
  p.mind = {
    trust: c.seasonsDone ? bounded(50 + ((p.mind?.trust ?? 50) - 50) * 0.6) : { talent: 42, pro: 58, star: 78, comeback: 45 }[path],
    fitness: comeback ? 42 : 65, confidence: comeback ? 40 : 60,
    motivation: 70, experience: p.mind?.experience ?? bounded((p.age - 19) * 6),
  };
  c.story = {
    path, tier, peak: null, tickets: c.story?.tickets ?? 0, protected: !!c.story?.protected,
    starts: 0, best: null, ibuBest: null,
    clean: 0, wins: 0, medals: 0, last: null, response: '', headlines: [],
  };
}

// Vorhandene Spielstände behalten ihre Nominierung, Rennfolge und alle Punkte.
export function restoreChapter(c) {
  if (!c.story) {
    const p = player(c);
    const age = p.age - c.seasonsDone;
    startChapter(c, age === 20 ? 'talent' : age === 28 ? 'star' : 'pro');
    if (p.points.total > 0) c.story.starts = 1; // Mindestens ein Start ist sicher belegt.
    if (c.event) c.event.ibuDone = !c.onTeam && c.raceIndex > 0;
  }
  return c;
}

export function goals(c) {
  const s = c.story;
  const tier = s.tier;
  const rank = s.best ?? Infinity;
  const points = player(c).points.total;
  const start = ['Im Weltcup starten', s.starts > 0];
  const clean = ['Eine Serie ohne Fehler', s.clean > 0];
  const score = ['Weltcup-Punkte holen', points > 0];
  if (tier === 'talent') return [clean, start, ['Unter die besten 60 laufen', rank <= 60]];
  if (tier === 'comeback') return [start, score, ['Zurück in die Top 20', rank <= 20]];
  if (tier === 'star') return [['Einen Podestplatz holen', rank <= 3], ['Ein Rennen gewinnen', s.wins > 0], ['Eine WM-Medaille holen', s.medals > 0]];
  return [score, ['Fünf Weltcup-Starts', s.starts >= 5], ['Unter die besten 25 laufen', rank <= 25]];
}

// Tagesform ist für Vorschau, manuelles Rennen und Simulation identisch.
export function condition(c) {
  const p = player(c), m = p.mind;
  const day = new Rng(c.seed + c.year * 337 + c.eventIndex * 131 + c.raceIndex * 11).int(-5, 5);
  const peak = c.phase === 'event' && c.story.peak === c.eventIndex + 1;
  const slump = c.story.slump ? 5 : 0;
  const form = bounded(65 - slump + (m.fitness - 60) * 0.52 - p.fatigue * 0.24 + (peak ? 16 : 0) + (c.phase === 'event' ? day : 0));
  return { form, peak, slump, power: 1 + (form - 65) * 0.00072, calm: (m.confidence - 55) / 280 + (m.experience - 40) / 480 };
}

export function trainMind(p, plan) {
  const m = p.mind;
  m.fitness = bounded(m.fitness + ({ hard: 8, light: 2, rest: -4 })[plan] - (p.fatigue > 65 ? 6 : 0));
  m.motivation = bounded(m.motivation + ({ hard: -6, light: 2, rest: 9 })[plan]);
}

export function headline(c, text) {
  c.story.headlines.unshift(text);
  c.story.headlines.length = Math.min(10, c.story.headlines.length);
}

export const stanceName = (position) => position === 'prone' ? 'Liegend' : 'Stehend';

// Einzelstarts zählen, unabhängig davon, ob die KI gelaufen ist.
// Ein Podest oder eine sichere Serie beendet das Tief vorzeitig.
function trackForm(c, summary, me, place) {
  const s = c.story;
  const accuracy = s.last.hits / s.last.shots;
  if (s.slump) {
    const back = accuracy >= 0.85 || me.rank <= 3;
    if (back || --s.slump === 0) {
      s.slump = 0;
      s.dips = 0;
      summary.formEvent = back ? `Zurück in Form in ${place} · ${s.last.hits} von ${s.last.shots} Treffern, Platz ${me.rank}.`
        : 'Die Formkrise ist vorbei. Die nächsten Rennen beginnen wieder ohne Formabzug.';
      headline(c, summary.formEvent);
    }
    return;
  }
  const struggling = accuracy < 0.75 && me.rank > (summary.ibu ? 10 : 25);
  s.dips = struggling ? (s.dips ?? 0) + 1 : 0;
  if (s.dips === 3) {
    s.slump = 3;
    summary.formEvent = 'Formkrise · Drei schwierige Rennen in Folge. Deine Form sinkt vorübergehend um 5.';
    headline(c, `${player(c).last} sucht nach drei schwachen Schießleistungen den Anschluss.`);
  }
}

export function report(c, summary, me) {
  const s = c.story, p = player(c), m = p.mind;
  const place = VENUES[summary.venue].name;
  const discipline = FORMATS[summary.format].name;
  if (!summary.ibu) headline(c, `${discipline} in ${place} · ${summary.rows[0].name} gewinnt${summary.champs ? ' WM-Gold' : ''}.`);
  if (!me) return;
  if (summary.champs && me.rank <= 3) s.medals++;
  if (summary.format === 'relay') return;
  const shots = me.shoots.length * 5;
  s.clean += me.shoots.filter((n) => !n).length;
  s.last = { place, rank: me.rank, ibu: !!summary.ibu, hits: shots - me.misses, shots };
  trackForm(c, summary, me, place);
  const positions = FORMATS[summary.format].shoots;
  const worst = Math.max(...me.shoots);
  // Nach einem vereinbarten Ziel nicht gleich die nächste Zusage verlangen.
  if (worst >= 2 && !s.rangeGoal) {
    s.last.weak = positions[me.shoots.indexOf(worst)];
    s.last.weakHits = 5 - worst;
  }
  const opponent = s.challenge && !summary.ibu && summary.rows.find((row) => row.id === s.challenge);
  if (opponent) {
    const won = me.rank < opponent.rank;
    m.trust = bounded(m.trust + (won ? 8 : -3));
    summary.challenge = { name: opponent.name, won };
    headline(c, won ? `${p.last} gewinnt die Revanche gegen ${opponent.name} in ${place}.` : `${opponent.name} wehrt die Revanche von ${p.last} in ${place} ab.`);
    delete s.challenge;
  }
  if (s.promise) {
    const kept = me.misses <= 1;
    const change = kept ? 10 : -5;
    m.trust = bounded(m.trust + change);
    summary.promise = kept ? 'Wort gehalten · +10 Vertrauen' : 'Mehr als ein Fehler · −5 Vertrauen';
    s.promise = false;
    headline(c, kept ? `${p.last} hält Wort und überzeugt am Schießstand in ${place}.` : `${p.last} verpasst das versprochene Schießziel in ${place}.`);
  }
  const top = summary.ibu ? me.rank <= 10 : me.rank <= 25;
  const before = summary.ibu ? s.ibuBest : s.best;
  if (summary.ibu) {
    s.ibuBest = Math.min(before ?? Infinity, me.rank);
    s.tickets = Math.min(3, s.tickets + (me.rank <= 5 ? 3 : me.rank <= 15 ? 2 : 1));
  } else {
    s.starts++;
    s.best = Math.min(before ?? Infinity, me.rank);
    if (me.rank === 1) s.wins++;
    if (me.rank <= 40) c.event.protected = true;
  }
  m.experience = bounded(m.experience + 1);
  m.trust = bounded(m.trust + (top ? 7 : summary.ibu ? 2 : me.rank <= 40 ? 3 : -4));
  m.confidence = bounded(m.confidence + (me.misses === 0 ? 9 : me.misses / shots > 0.3 ? -6 : top ? 4 : 0));
  if (s.rangeGoal) {
    const position = s.rangeGoal;
    const hits = 5 - me.shoots[positions.indexOf(position)];
    const won = hits >= 4;
    const before = m.confidence;
    m.confidence = bounded(before + (won ? 6 : -2));
    summary.rangeGoal = { position, hits, won, change: m.confidence - before };
    headline(c, `${p.last} ${won ? 'erreicht' : 'verpasst'} das Schießziel in ${place} mit ${hits} von 5 Treffern im ersten ${stanceName(position)}anschlag.`);
    delete s.rangeGoal;
  }
  m.motivation = bounded(m.motivation + (top ? 5 : -1));
  const tag = summary.ibu ? 'IBU-Cup' : summary.champs ? 'WM' : 'Weltcup';
  if (!before || me.rank < before) headline(c, `${p.last} läuft in ${place} auf Platz ${me.rank} – ${before ? 'neue Saisonbestleistung' : 'erster Einzelstart'} (${tag}).`);
  else if (!me.misses) headline(c, `${p.last} trifft in ${place} alle ${shots} Scheiben.`);
  const rival = !summary.ibu && summary.rows.find((row) => row.id === c.rivalId);
  if (rival && Math.abs(me.net - rival.net) < 5) headline(c, `Fotofinish in ${place} · ${me.rank < rival.rank ? p.last : rival.name} gewinnt das Duell mit ${Math.abs(me.net - rival.net).toFixed(1).replace('.', ',')} s Vorsprung.`);
}

const options = {
  reset: ['Belastung reduzieren', 'Formkrise beenden · −6 Fitness · −12 Müdigkeit'],
  challenge: ['Revanche annehmen', 'Vertrauen bei Sieg +8, sonst −3'],
  promise: ['Höchstens einen Fehler versprechen', 'Vertrauen bei Erfolg +10, sonst −5'],
  precision: ['Mindestens vier Treffer zusagen', 'Selbstvertrauen bei Erfolg +6, sonst −2'],
  range: ['Extra Schießtraining', '+1 Schießpunkt · +9 Müdigkeit'],
  rest: ['Freier Tag', '−12 Müdigkeit · −3 Fitness'],
  media: ['Interview geben', '+8 Motivation · +4 Müdigkeit'],
  team: ['Mit dem Team trainieren', '+5 Vertrauen · +6 Müdigkeit'],
  calm: ['Mentaltraining', '+7 Selbstvertrauen · −4 Motivation'],
  stay: ['Plan beibehalten', 'Keine Änderung'],
};

export function coachMessage(c) {
  const s = c.story, p = player(c), last = s.last;
  if (s.response || c.phase !== 'week') return null;
  const rival = c.athletes.find((a) => a.id === c.rivalId);
  const streak = c.duels?.[c.rivalId]?.streak;
  let text, keys;
  const previous = rival && c.seasonsDone && careerDuels(c, rival.id).past.at(-1);
  if (s.slump) {
    text = 'Dir fehlt die Sicherheit. Wir können das Formtief mit einer Pause beenden. Oder du kämpfst dich mit 85 % Treffern oder einem Podest zurück.';
    keys = ['reset', 'range'];
  } else if (s.peak === c.eventIndex + 1) {
    text = 'Auf dieses Wochenende haben wir hingearbeitet. Willst du dich für das erste Rennen auf ein Schießziel festlegen?';
    keys = ['promise', 'calm'];
  } else if (p.fatigue >= 40) {
    text = 'Du wirkst müde. Sollen wir den nächsten Belastungstag streichen?';
    keys = ['rest', 'calm'];
  } else if (rival && streak <= -2 && !s.challenge && !last?.ibu) {
    text = `${rival.last} hat dich ${-streak} Mal in Folge geschlagen. Traust du dir die Revanche beim nächsten gemeinsamen Einzelstart dieser Saison zu?`;
    keys = ['challenge', 'calm'];
  } else if (!last && previous && previous.losses > previous.wins && !s.challenge) {
    text = `Die letzte gemeinsame Saison ging mit ${previous.losses} zu ${previous.wins} an ${rival.last}. Willst du beim ersten gemeinsamen Einzelstart Revanche?`;
    keys = ['challenge', 'team'];
  } else if (last?.weak && !s.rangeGoal) {
    const stance = stanceName(last.weak);
    text = `In ${last.place} hast du in einer ${stance}serie ${last.weakHits} von 5 getroffen. Schaffst du beim nächsten Start vier Treffer in der ersten ${stance}serie? Staffeln zählen hier nicht.`;
    keys = ['precision', 'range'];
  } else if (last && last.hits / last.shots < 0.75) {
    text = `In ${last.place} hast du ${last.hits} von ${last.shots} Scheiben getroffen. Woran arbeiten wir vor dem nächsten Start?`;
    keys = ['range', 'promise'];
  } else if (last?.ibu) {
    text = s.tickets >= 3 ? 'Du hast den Aufstieg geschafft. Wie bereiten wir uns auf den Weltcup vor?' : `Platz ${last.rank} im IBU-Cup. ${s.tickets === 2 ? 'Noch ein Punkt fehlt' : 'Noch zwei Punkte fehlen'} für einen sicheren Start im Weltcup.`;
    keys = ['team', 'calm'];
  } else if (last && last.rank <= 25) {
    text = `Platz ${last.rank} in ${last.place} hat Aufmerksamkeit geweckt. Die Presse wartet auf dich.`;
    keys = ['media', 'rest'];
  } else {
    const intro = {
      talent: 'Dein erster Sprint im IBU-Cup steht an. Mit Platz fünf oder besser bist du sofort im Weltcup. Wie nutzen wir den letzten freien Tag?',
      comeback: 'Die Erfahrung ist da. Jetzt musst du wieder in Form kommen. Wie willst du die Rückkehr angehen?',
      star: 'Alle schauen beim Auftakt auf dich. Was brauchst du für den ersten Podestplatz?',
      pro: 'Zwei Weltcup-Wochenenden sind dir sicher. Mit einem Top-40-Ergebnis verlängerst du deinen Startplatz. Was willst du noch trainieren?',
    };
    text = last ? `Nach Platz ${last.rank} in ${last.place} zählt jeder Trainingsreiz. Wie nutzen wir den freien Tag?` : c.seasonsDone ? 'Die neue Saison steht vor der Tür. Was trainieren wir vor der Nominierung?' : intro[s.path];
    keys = ['team', 'range'];
  }
  return { text, choices: [...keys, 'stay'].map((key) => ({ key, label: options[key][0], info: options[key][1] })) };
}

export function answerCoach(c, key) {
  if (!coachMessage(c)?.choices.some((o) => o.key === key)) return false;
  const p = player(c), m = p.mind;
  if (key === 'challenge') c.story.challenge = c.rivalId;
  if (key === 'reset') {
    c.story.slump = 0;
    c.story.dips = 0;
    p.fatigue = bounded(p.fatigue - 12);
    m.fitness = bounded(m.fitness - 6);
    headline(c, `${p.last} nimmt nach der Formkrise Belastung aus dem Training.`);
  }
  if (key === 'precision') c.story.rangeGoal = c.story.last.weak;
  if (key === 'promise') c.story.promise = true;
  if (key === 'range') { c.pools.shooting++; p.fatigue = clamp(p.fatigue + 9, 0, 100); }
  if (key === 'rest') { p.fatigue = clamp(p.fatigue - 12, 0, 100); m.fitness = bounded(m.fitness - 3); }
  if (key === 'media') { m.motivation = bounded(m.motivation + 8); p.fatigue = clamp(p.fatigue + 4, 0, 100); }
  if (key === 'team') { m.trust = bounded(m.trust + 5); p.fatigue = clamp(p.fatigue + 6, 0, 100); }
  if (key === 'calm') { m.confidence = bounded(m.confidence + 7); m.motivation = bounded(m.motivation - 4); }
  c.story.response = options[key][0];
  return true;
}
