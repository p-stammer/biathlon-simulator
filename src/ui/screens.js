import { ATTRS, CLASSES, MIN_RATING, POOLS, MAX_RATING, bodyProfile, devFactor, devLabel, overall, pointsLeft } from '../core/attributes.js';
import { DIFFICULTY, FORMATS, LENGTHS, formatGap, formatTime } from '../core/race.js';
import { CALENDAR, FOCUS, OFFSEASON, PLANS, coachScore, currentEvent, currentFormat, getPlayer, nationRanking, playerStarts, seasonLabel, standings, trainingPreview } from '../core/season.js';
import { BEARDS, HAIR, HEADWEAR, LENS, SKIN, SKIS, STYLES } from '../render/looks.js';
import { NATIONS, fullName } from '../data/roster.js';
import { VENUES } from '../data/venues.js';
import { courseMap } from './courseMap.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const n1 = (x) => x.toFixed(1).replace('.', ',');
const seg = (name, options, value) => `<div class="seg" role="group">${options.map(([v, l]) => `<button type="button" data-set="${name}" data-value="${v}" aria-pressed="${String(v) === String(value)}">${l}</button>`).join('')}</div>`;
const meter = (label, value, text = Math.round(value), extra = '') => `<div class="meter"><span>${label}</span><u><i style="width:${Math.max(0, Math.min(100, value))}%"></i></u><em>${text}</em>${extra}</div>`;
const flag = (n) => `<i class="nat" style="background:${NATIONS[n].color}"></i>${n}`;

const swatches = (name, table, value) => `<div class="swatches" role="group">${Object.entries(table).map(([k, c]) => `<button type="button" data-look="${name}" data-value="${k}" aria-pressed="${k === value}" aria-label="${k}" style="background:${c ?? '#fff'}">${c ? '' : 'Ohne'}</button>`).join('')}</div>`;
const looks = (name, table, value) => `<div class="seg" role="group">${Object.entries(table).map(([k, l]) => `<button type="button" data-look="${name}" data-value="${k}" aria-pressed="${k === value}">${l}</button>`).join('')}</div>`;

export const draftFor = (klass) => Object.fromEntries(ATTRS.map((a) => [a.key, CLASSES[klass].base]));

const ART = `<svg class="art" viewBox="0 0 400 300" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path fill="#3f78e0" d="M0 170 80 70l60 70 70-100 90 110 50-60 50 60v150H0z"/><path fill="#fff" d="m80 70 22 26-20-6-24 8zM210 40l27 33-25-9-27 12z"/><path fill="#1f5b4a" d="m20 250 28-90 28 90zm50 10 22-70 22 70zm220-6 28-92 28 92zm54 8 20-66 20 66z"/><path fill="#2a7059" d="m48 160 28 90H48zm44 30 22 70H92zm226-28 28 92h-28zm46 34 20 66h-20z"/><path fill="#eef5fd" d="M0 245q110-34 210-8t190-10v73H0z"/><g fill="#10192b"><circle cx="152" cy="272" r="11"/><circle cx="176" cy="272" r="11"/><circle cx="200" cy="272" r="11"/><circle cx="224" cy="272" r="11"/><circle cx="248" cy="272" r="11"/></g><circle cx="200" cy="272" r="17" fill="none" stroke="#ffd60a" stroke-width="4"/></svg>`;

const HELP = `<h2>So läuft ein Rennen</h2><ul><li>Rechts stellst du das Tempo ein. Grün ist locker und lädt deine Energie, über der weißen Linie leert sie sich. Voller Sprint reicht nur für kurze Attacken: Ist die Energie leer, brichst du ein und musst dich erst erholen. Je kürzer die Renndauer, desto schneller leert und füllt sie sich.</li><li>Links lenkst du durch seitliches Ziehen. Bist du in einer Kurve zu schnell, trägt es dich nach außen. Fliegst du dabei von der Strecke, stürzt du.</li><li>Direkt hinter anderen sparst du Kraft, der Balken zeigt den Windschatten. In der Abfahrt erscheint beim Auflaufen „Anschieben“.</li><li>Zum Schießstand fährst du automatisch auf deine Matte. Nimm vorher Tempo raus, damit der Puls sinkt. Dann zielt ein Daumen und hält die Luft an, der andere drückt den Abzug. Der Wind trägt den Schuss in Pfeilrichtung, ziele also etwas dagegen.</li><li>Am Computer: Pfeiltasten und Leertaste.</li></ul>`;

export const splashScreen = () => `<div class="splash" data-act="menu"><h1>Biathlon-Karriere</h1><p>Weltcup 2026/27</p>${ART}</div>`;

export function menuScreen(career, page) {
  const p = career && getPlayer(career);
  const inner = page === 'help' ? `<div class="sheet">${HELP}<button data-act="menu">Zurück</button></div>` : `<div class="menu">
    ${p ? `<button class="main" data-act="resume">Karriere fortsetzen<small>${esc(fullName(p))}, Saison ${seasonLabel(career)}</small></button>` : ''}
    <button class="${p ? '' : 'main'}" data-act="create">Neue Karriere</button>
    <button data-act="help">So wird gespielt</button>
    <label class="file">Spielstand laden<input type="file" accept="application/json,.json" data-import></label></div>`;
  return `<div class="splash still"><h1>Biathlon-Karriere</h1><p>Weltcup 2026/27</p>${ART}${inner}</div>`;
}

export function createScreen(d) {
  const c = CLASSES[d.klass];
  const left = pointsLeft(d.klass, d.skills), k = d.looks;
  const body = bodyProfile(d.weight, d.height, d.gender);
  const n = NATIONS[d.nation];
  return `<header class="hero"><button class="back" data-act="menu">Zurück</button><h1>Neue Karriere</h1></header>
  <main>
  <section><h2>Wer bist du?</h2>
    <div class="two"><label>Vorname<input data-field="first" value="${esc(d.first)}" maxlength="18" autocomplete="off"></label><label>Nachname<input data-field="last" value="${esc(d.last)}" maxlength="22" autocomplete="off"></label></div>
    ${seg('gender', [['m', 'Herren-Weltcup'], ['f', 'Damen-Weltcup']], d.gender)}
    <label>Nation<select data-field="nation">${Object.entries(NATIONS).map(([k, v]) => `<option value="${k}" ${k === d.nation ? 'selected' : ''}>${v.name}</option>`).join('')}</select></label>
    <p class="hint">${n.level >= 78 ? 'Starkes Team: Der Kaderplatz ist hart umkämpft.' : n.level >= 70 ? 'Mittleres Team: Mit guten Ergebnissen bleibst du dabei.' : 'Kleines Team: Der Kaderplatz ist leichter zu halten.'}</p></section>
  <section><h2>Karrierestart</h2>${seg('klass', Object.entries(CLASSES).map(([k, v]) => [k, `${v.name}, ${v.age}`]), d.klass)}<p class="hint">${c.info}</p></section>
  <section><h2>Aussehen</h2><div class="preview" data-preview></div>
    <h3>Frisur</h3>${looks('style', STYLES, k.style)}
    ${k.style === 'glatze' && (d.gender === 'f' || k.beard === 'ohne') ? '' : `<h3>Haarfarbe</h3>${swatches('hair', HAIR, k.hair)}`}
    ${d.gender === 'm' ? `<h3>Bart</h3>${looks('beard', BEARDS, k.beard)}` : ''}
    <h3>Kopfbedeckung</h3>${looks('headwear', HEADWEAR, k.headwear)}
    <h3>Brille</h3>${swatches('lens', LENS, k.lens)}<h3>Hautton</h3>${swatches('skin', SKIN, k.skin)}<h3>Skifarbe</h3>${swatches('skis', SKIS, k.skis)}
    <h2 class="gap">Körperbau</h2>
    <label>Größe <output>${d.height} cm</output><input type="range" data-field="height" min="${d.gender === 'f' ? 155 : 165}" max="${d.gender === 'f' ? 186 : 200}" value="${d.height}"></label>
    <label>Gewicht <output>${d.weight} kg</output><input type="range" data-field="weight" min="${d.gender === 'f' ? 46 : 58}" max="${d.gender === 'f' ? 80 : 98}" value="${d.weight}"></label>
    ${meter('Anstieg, Antritt', 50 - body * 45, body < -0.25 ? 'stark' : body > 0.25 ? 'schwach' : 'mittel')}${meter('Ebene, Abfahrt', 50 + body * 45, body > 0.25 ? 'stark' : body < -0.25 ? 'schwach' : 'mittel')}</section>
  <section><div class="sticky"><h2>Fähigkeiten</h2><strong class="${left ? '' : 'zero'}">${left} Punkte übrig</strong></div>
    ${ATTRS.map((a) => `<div class="attr"><div><b>${a.name}</b><small>${a.info}</small></div><div class="step"><button type="button" data-step="${a.key}" data-by="-1" ${d.skills[a.key] <= MIN_RATING ? 'disabled' : ''} aria-label="${a.name} senken">−</button><strong>${d.skills[a.key]}</strong><button type="button" data-step="${a.key}" data-by="1" ${left <= 0 || d.skills[a.key] >= c.cap ? 'disabled' : ''} aria-label="${a.name} erhöhen">+</button></div></div>`).join('')}
    <p class="hint">Alle Werte starten bei ${c.base}. Senkst du einen Wert, bekommst du die Punkte zurück. Möglich sind ${MIN_RATING} bis ${c.cap}. Gedrückt halten geht schneller.</p></section>
  <section><h2>Spiel</h2><h3>Renndauer</h3>${seg('length', Object.entries(LENGTHS).map(([k, v]) => [k, v.name]), d.length)}<p class="hint">Ein Sprint dauert etwa ${{ short: "gut drei", medium: "fünf", long: "neun" }[d.length]} Minuten, eine Verfolgung oder ein Massenstart knapp doppelt so lange. Später jederzeit änderbar.</p>
    <h3>Gegner</h3>${seg('difficulty', Object.entries(DIFFICULTY).map(([k, v]) => [k, v.name]), d.difficulty)}</section>
  </main><footer class="bar"><button class="main" data-act="start" ${left > 0 || !d.first.trim() || !d.last.trim() ? 'disabled' : ''}>${left > 0 ? `Noch ${left} Punkte verteilen` : 'Karriere starten'}</button></footer>`;
}

const TABS = [['home', 'Karriere', 'M3 20 9 9l4 6 3-4 5 9zM16 5.500a1.500 1.500 0 1 0 .01 0'], ['athlete', 'Athlet', 'M12 11a4 4 0 1 0-.01 0M4 21c0-4 4-6 8-6s8 2 8 6'], ['table', 'Weltcup', 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 4 3 4M17 6h3c0 3-1 4-3 4M12 14v4M8 21h8'], ['more', 'Mehr', 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4']];
export function shell(career, tab, inner, action = '') {
  const p = getPlayer(career);
  return `<header class="head"><div><h1>${esc(fullName(p))}</h1><p>${flag(p.nation)}, ${p.age} Jahre, Saison ${seasonLabel(career)}</p></div><b class="ovr">${Math.round(overall(p.skills))}<small>Gesamt</small></b></header>
  <main>${inner}</main>${action ? `<footer class="bar over">${action}</footer>` : ''}
  <nav>${TABS.map(([k, l, d]) => `<button data-tab="${k}" ${k === tab ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>${l}</button>`).join('')}</nav>`;
}

export function homeScreen(career, ui) {
  const p = getPlayer(career);
  const news = career.news.slice(0, 3).map((x) => `<p class="news ${x.tone}">${esc(x.text)}</p>`).join('');
  const state = `<section>${meter('Müdigkeit', p.fatigue)}<p class="hint">${p.fatigue < 20 ? 'Du bist frisch.' : p.fatigue < 45 ? 'Du spürst die letzten Tage.' : 'Du bist müde: weniger Dauertempo und kleinerer Energiespeicher.'}${career.onTeam ? '' : ' Zurzeit bist du nicht im Weltcup-Team.'}</p></section>`;
  if (career.phase === 'seasonEnd') return shell(career, 'home', seasonEnd(career), '<button class="main" data-act="new-season">Neue Saison beginnen</button>');
  if (career.phase === 'event') {
    const e = currentEvent(career), fmt = currentFormat(career), f = FORMATS[fmt], starts = playerStarts(career);
    const why = !career.onTeam ? 'Du bist nicht im Team und läufst an diesem Wochenende im IBU-Cup.' : fmt === 'pursuit' ? 'Nur die besten 60 aus dem Sprint starten.' : fmt === 'mass' ? 'Nur die besten 25 im Weltcup und fünf vom Wochenende starten.' : fmt === 'relay' ? 'Vier andere waren dem Trainer lieber, oder dein Team stellt keine Staffel.' : '';
    return shell(career, 'home', `${news}<section class="next"><p>${e.champs ? 'Weltmeisterschaft' : 'Weltcup'} ${VENUES[e.venue].name}, ${e.date}</p><h2>${f.name}</h2>
      <p>${f.legs ? '4 × ' : ''}${f.laps} Runden, ${f.shoots.map((s) => (s === 'prone' ? 'liegend' : 'stehend')).join(', ')}. ${f.timePenalty ? `${LENGTHS[career.length].timePenalty} Strafsekunden je Fehler.` : 'Strafrunde je Fehler.'}${f.spares ? ' Drei Nachlader je Schießen.' : ''}</p>
      <ol class="days">${e.races.map((r, i) => `<li class="${i < career.raceIndex ? 'done' : i === career.raceIndex ? 'now' : ''}">${FORMATS[r].name}</li>`).join('')}</ol>
      ${starts && fmt === 'relay' ? `<h3>Deine Position</h3>${seg('leg', [[0, 'Start'], [1, '2.'], [2, '3.'], [3, 'Schluss']], ui.leg)}` : ''}
      ${starts ? '' : `<p class="news bad">Nicht am Start. ${why}</p>`}</section><section><h2>Strecke</h2>${courseMap(e.venue, LENGTHS[career.length].scale)}</section>${state}`,
    starts ? '<button data-act="simulate">Simulieren</button><button class="main" data-act="race">Rennen starten</button>' : `<button data-act="simulate">Ergebnis ansehen</button><button class="main" data-act="skip">Weiter</button>`);
  }
  const off = career.phase === 'offseason';
  const title = off ? `Vorbereitung: ${OFFSEASON[career.block]}` : `Trainingswoche vor ${VENUES[CALENDAR[career.eventIndex].venue].name}`;
  return shell(career, 'home', `${news}${state}<section><h2>${title}</h2>
    <div class="plans">${Object.entries(PLANS).map(([k, v]) => { const t = trainingPreview(career, k); return `<button data-set="plan" data-value="${k}" aria-pressed="${k === ui.plan}"><b>${v.name}</b><span>${v.info}</span><em>${v.gain}</em><em>Müdigkeit ${t.fatigue > 0 ? '+' : '−'}${Math.abs(Math.round(t.fatigue))}</em></button>`; }).join('')}</div>
    ${trainingPreview(career, 'light').halved ? '<p class="news bad">Du bist zu müde, Training wirkt nur halb so stark.</p>' : ''}
    <h3>Schwerpunkt</h3>${seg('focus', Object.entries(FOCUS), ui.focus)}<p class="hint">${ui.focus === 'balanced' ? 'Alle Bereiche verbessern sich gleichmäßig.' : `${FOCUS[ui.focus]} verbessert sich schnell, die anderen Bereiche deutlich langsamer.`}</p></section>`,
  `<button class="main" data-act="train">${off ? 'Monat trainieren' : 'Woche trainieren'}</button>`);
}

export function athleteScreen(career) {
  const p = getPlayer(career), s = career.stats;
  return shell(career, 'athlete', `<section><h2>Fähigkeiten verbessern</h2><p>Dein Entwicklungstempo: <b>${devLabel(devFactor(p.age, overall(p.skills)))}</b></p><p class="hint">Ein Punkt hebt eine Fähigkeit immer um 1, du kannst dich also frei spezialisieren. Je jünger du bist und je niedriger deine Gesamtstärke ist, desto schneller sammelst du Punkte.</p>${Object.entries(POOLS).map(([pool, name]) => `<h3>${name} <output>${n1(Math.floor(career.pools[pool] * 10) / 10)} Punkte</output></h3>${ATTRS.filter((a) => a.pool === pool).map((a) => {
    return meter(a.name, p.skills[a.key], p.skills[a.key], `<button data-up="${a.key}" ${career.pools[pool] < 1 || p.skills[a.key] >= MAX_RATING ? 'disabled' : ''} aria-label="${a.name} um 1 verbessern">+1</button>`);
  }).join('')}`).join('')}</section>
  <section><h2>Bilanz</h2><dl><div><dt>Rennen</dt><dd>${s.races}</dd></div><div><dt>Siege</dt><dd>${s.wins}</dd></div><div><dt>Podeste</dt><dd>${s.podiums}</dd></div><div><dt>Bestes Ergebnis</dt><dd>${s.best ? `${s.best}.` : '–'}</dd></div><div><dt>WM-Medaillen</dt><dd>${s.medals.join(' / ')}</dd></div><div><dt>Kugeln</dt><dd>${s.globes}</dd></div></dl>
  ${career.history.map((h) => `<p>${h.season}: Weltcup-Rang ${h.rank} mit ${h.points} Punkten</p>`).join('')}</section>`);
}

export function tableScreen(career, key) {
  const names = { total: 'Gesamt', sprint: 'Sprint', individual: 'Einzel', pursuit: 'Verfolgung', mass: 'Massenstart', team: 'Mein Team' };
  let rows;
  if (key === 'team') {
    const p = getPlayer(career), quota = NATIONS[p.nation].quota;
    rows = nationRanking(career, p.nation).map((a, i) => `<tr class="${a.isPlayer ? 'me' : ''} ${i === quota ? 'cut' : ''}"><td>${i + 1}</td><td>${esc(fullName(a))}</td><td>${n1(coachScore(a))}</td></tr>`).join('');
    rows = `<p class="hint">So sieht dich der Trainer: halb Können, halb die letzten fünf Ergebnisse. Die ersten ${quota} fahren zum Weltcup.</p><table>${rows}</table>`;
  } else {
    const all = standings(career, key), me = all.findIndex((a) => a.isPlayer);
    const show = all.map((a, i) => [a, i]).filter(([, i]) => i < 40 || i === me);
    rows = `<table>${show.map(([a, i]) => `<tr class="${a.isPlayer ? 'me' : ''}"><td>${i + 1}</td><td>${esc(fullName(a))}<small>${flag(a.nation)}</small></td><td>${a.points[key]}</td></tr>`).join('')}</table>`;
  }
  return shell(career, 'table', `<section class="tabs3">${seg('table', Object.entries(names), key)}${rows}</section>`);
}

export function moreScreen(career, assist) {
  return shell(career, 'more', `<section><h2>Einstellungen</h2><h3>Renndauer</h3>${seg('c-length', Object.entries(LENGTHS).map(([k, v]) => [k, v.name]), career.length)}
    <h3>Gegner</h3>${seg('c-difficulty', Object.entries(DIFFICULTY).map(([k, v]) => [k, v.name]), career.difficulty)}
    <h3>Lenkhilfe in Kurven</h3>${seg('assist', [['1', 'An'], ['0', 'Aus']], assist ? '1' : '0')}</section>
  <section>${HELP}</section>
  <section><h2>Spielstand</h2><p class="hint">Er liegt nur auf diesem Gerät.${document.documentElement.dataset.view ? ` Bildschirm: ${document.documentElement.dataset.view}` : ''}</p><div class="col"><button data-act="export">Spielstand sichern</button><label class="file">Spielstand laden<input type="file" accept="application/json,.json" data-import></label><button data-act="menu">Zum Hauptmenü</button></div></section>`);
}

export function resultScreen(career, s) {
  const relay = s.format === 'relay';
  const row = (r) => `<tr class="${r.me ? 'me' : ''}"><td>${r.rank}</td><td>${esc(r.name)}${relay ? '' : `<small>${flag(r.nation)}</small>`}</td><td class="nw">${relay ? `${r.misses}+${r.spares}` : r.shoots.join(' ')}</td><td>${r.rank === 1 ? formatTime(r.net) : formatGap(r.gap)}</td></tr>`;
  const rows = s.rows.filter((r) => r.rank <= 30 || r.me);
  const medal = s.champs && s.playerRank <= 3 && s.playerRank ? ` ${['Gold', 'Silber', 'Bronze'][s.playerRank - 1]} bei der WM!` : '';
  return `<header class="hero"><h1>${s.playerRank ? `Platz ${s.playerRank}` : FORMATS[s.format].name}</h1><p>${FORMATS[s.format].name} in ${VENUES[s.venue].name}.${medal}${s.points ? ` ${s.points} Weltcup-Punkte.` : ''}</p></header>
  <main><section><table class="res"><tr><th></th><th>${relay ? 'Team' : 'Name'}</th><th>${relay ? 'Runden + Nachlader' : 'Fehler'}</th><th>Zeit</th></tr>${rows.map(row).join('')}</table></section></main><footer class="bar"><button class="main" data-act="continue">Weiter</button></footer>`;
}

function seasonEnd(career) {
  const h = career.history.at(-1), names = { total: 'Gesamtweltcup', sprint: 'Sprint', individual: 'Einzel', pursuit: 'Verfolgung', mass: 'Massenstart' };
  return `<section class="next"><p>Saison ${h.season} beendet</p><h2>Weltcup-Rang ${h.rank}</h2><p>${h.points} Punkte. Den Gesamtweltcup gewinnt ${esc(h.winner)}.</p>${h.globes.length ? `<p class="news good">Kristallkugel: ${h.globes.map((g) => names[g]).join(', ')}</p>` : ''}</section>`;
}
