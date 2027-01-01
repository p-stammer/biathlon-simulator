import { careerDuels, careerRecords, seasonStats } from '../core/history.js';
import { seasonShooting } from '../core/shooting.js';
import { shotPlot } from './practice.js';
import { RACE_PLANS, TACTICS, tacticOf } from '../core/ai.js';
import { WAX, SKI_TYPES, waxTip } from '../core/service.js';
import { coachMessage, condition, goals, stanceName } from '../core/story.js';
import { soundEnabled } from './audio.js';
import { ATTRS, CLASSES, MIN_RATING, POOLS, MAX_RATING, bodyProfile, devFactor, devLabel, overall, pointsLeft } from '../core/attributes.js';
import { DIFFICULTY, FORMATS, LENGTHS, formatGap, formatTime } from '../core/race.js';
import { eventWeather, startField, waxLabel, CALENDAR, FOCUS, OFFSEASON, PLANS, coachScore, currentEvent, currentFormat, getPlayer, ibuPending, selectionReason, nationRanking, playerStarts, rivalOf, seasonLabel, standings, trainingPreview } from '../core/season.js';
import { BEARDS, HAIR, HEADWEAR, KITS, LENS, SKIN, SKIS, STYLES } from '../render/looks.js';
import { NATIONS, fullName } from '../data/roster.js';
import { VENUES } from '../data/venues.js';
import { courseMap, elevation } from './courseMap.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const n1 = (x) => x.toFixed(1).replace('.', ',');
const seg = (name, options, value) => `<div class="seg" role="group">${options.map(([v, l]) => `<button type="button" data-set="${name}" data-value="${v}" aria-pressed="${String(v) === String(value)}">${l}</button>`).join('')}</div>`;
const meter = (label, value, text = Math.round(value), extra = '') => `<div class="meter"><span>${label}</span><u><i style="width:${Math.max(0, Math.min(100, value))}%"></i></u><em>${text}</em>${extra}</div>`;
const flag = (n) => `<i class="nat" style="background:${NATIONS[n].color}"></i>${n}`;

const swatches = (name, table, value) => `<div class="swatches" role="group">${Object.entries(table).map(([k, c]) => `<button type="button" data-look="${name}" data-value="${k}" aria-pressed="${k === value}" aria-label="${k}" style="background:${c ?? '#fff'}">${c ? '' : 'Ohne'}</button>`).join('')}</div>`;
const looks = (name, table, value) => `<div class="seg" role="group">${Object.entries(table).map(([k, l]) => `<button type="button" data-look="${name}" data-value="${k}" aria-pressed="${k === value}">${l}</button>`).join('')}</div>`;

export const draftFor = (klass) => Object.fromEntries(ATTRS.map((a) => [a.key, CLASSES[klass].base]));

const icon = (path) => `<svg class="symbol" viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
const arrow = icon('M4 12h16m-7-7 7 7-7 7');
const back = icon('M20 12H4m7-7-7 7 7 7');
const book = icon('M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14');
const folder = icon('M2 18V5h7l3 3h8v3M2 19l3-8h17l-3 8z');
const masthead = `<div class="brand"><div class="season"><i></i>Weltcup 2026/27</div><h1>Biathlon <span>Karriere</span></h1></div>`;

const HELP = `<h2>So läuft ein Rennen</h2><ul><li>Rechts stellst du das Tempo ein. Grün ist locker und lädt deine Energie, über der weißen Linie leert sie sich. Voller Sprint reicht nur für kurze Attacken: Ist die Energie leer, brichst du ein und musst dich erst erholen. Je kürzer die Renndauer, desto schneller leert und füllt sie sich.</li><li>Links lenkst du durch seitliches Ziehen. Bist du in einer Kurve zu schnell, trägt es dich nach außen. Fliegst du dabei von der Strecke, stürzt du.</li><li>Direkt hinter anderen sparst du Kraft, der Balken zeigt den Windschatten. In der Abfahrt erscheint beim Auflaufen „Anschieben“.</li><li>Zum Schießstand fährst du automatisch auf deine Matte. Nimm vorher Tempo raus, damit der Puls sinkt. Dann zielt ein Daumen und hält die Luft an, der andere drückt den Abzug. Der Wind trägt den Schuss in Pfeilrichtung, ziele also etwas dagegen.</li><li>Am Computer: Pfeiltasten und Leertaste.</li></ul>`;

export function menuScreen(career, page) {
  const p = career && getPlayer(career);
  if (page === 'help') return `<div class="splash guide"><div class="sheet"><button data-act="menu">${back} Zurück</button>${HELP}</div></div>`;
  return `<div class="splash"><div class="poster"></div>${masthead}
    <div class="menu">
      ${p ? `<button class="main" data-act="resume"><span>Karriere fortsetzen<small>${esc(fullName(p))} · Saison ${seasonLabel(career)}</small></span>${arrow}</button>` : ''}
      <button class="${p ? '' : 'main'}" data-act="create">Neue Karriere ${p ? icon('M5 12h14M12 5v14') : arrow}</button>
      <button data-act="practice">Freier Schießstand ${icon('M2 12h5m10 0h5M12 2v5m0 10v5M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M13 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0')}</button>
      <div class="options"><button data-act="help">${book}Anleitung</button>
        <label class="file"><span>${folder}Spielstand laden</span><input type="file" accept="application/json,.json" data-import></label></div>
    </div></div>`;
}

export function createScreen(d, step, editing = false) {
  const c = CLASSES[d.klass];
  const left = pointsLeft(d.klass, d.skills), k = d.looks;
  const body = bodyProfile(d.weight, d.height, d.gender);
  const n = NATIONS[d.nation];
  const stages = ['Profil', 'Aussehen', 'Fähigkeiten', 'Spiel'];
  const pages = [`
  <section><h2>Dein Profil</h2>
    <div class="two"><label>Vorname<input data-field="first" value="${esc(d.first)}" maxlength="18" autocomplete="off"></label><label>Nachname<input data-field="last" value="${esc(d.last)}" maxlength="22" autocomplete="off"></label></div>
    ${seg('gender', [['m', 'Herren-Weltcup'], ['f', 'Damen-Weltcup']], d.gender)}
    <label>Nation<select data-field="nation">${Object.entries(NATIONS).map(([k, v]) => `<option value="${k}" ${k === d.nation ? 'selected' : ''}>${v.name}</option>`).join('')}</select></label>
    <p class="hint">${n.level >= 78 ? 'Starkes Team: Der Kaderplatz ist hart umkämpft.' : n.level >= 70 ? 'Mittleres Team: Mit guten Ergebnissen bleibst du dabei.' : 'Kleines Team: Der Kaderplatz ist leichter zu halten.'}</p></section>
  <section><h2>Karrierestart</h2>${seg('klass', Object.entries(CLASSES).map(([k, v]) => [k, `${v.name}<small>${v.age} Jahre</small>`]), d.klass)}<p class="hint">${c.info}</p></section>
  `, `<section class="outfit"><div class="preview" data-preview><span>↔ Drehen</span><button type="button"></button></div>
    <h3>Rennanzug</h3>${looks('kit', KITS, k.kit ?? 'team')}
    <h3>Frisur</h3>${looks('style', STYLES, k.style)}
    ${k.style === 'glatze' && (d.gender === 'f' || k.beard === 'ohne') ? '' : `<h3>Haarfarbe</h3>${swatches('hair', HAIR, k.hair)}`}
    ${d.gender === 'm' ? `<h3>Bart</h3>${looks('beard', BEARDS, k.beard)}` : ''}
    <h3>Kopfbedeckung</h3>${looks('headwear', HEADWEAR, k.headwear)}
    <h3>Brille</h3>${swatches('lens', LENS, k.lens)}<h3>Hautton</h3>${swatches('skin', SKIN, k.skin)}<h3>Skifarbe</h3>${swatches('skis', SKIS, k.skis)}
    ${editing ? '' : `<h2 class="gap">Körperbau</h2>
    <label>Größe <output>${d.height} cm</output><input type="range" data-field="height" min="${d.gender === 'f' ? 155 : 165}" max="${d.gender === 'f' ? 186 : 200}" value="${d.height}"></label>
    <label>Gewicht <output>${d.weight} kg</output><input type="range" data-field="weight" min="${d.gender === 'f' ? 46 : 58}" max="${d.gender === 'f' ? 80 : 98}" value="${d.weight}"></label>
    ${meter('Anstieg, Antritt', 50 - body * 45, body < -0.25 ? 'stark' : body > 0.25 ? 'schwach' : 'mittel')}${meter('Ebene, Abfahrt', 50 + body * 45, body > 0.25 ? 'stark' : body < -0.25 ? 'schwach' : 'mittel')}`}</section>
  `, `<section><div class="sticky"><h2>Fähigkeiten</h2><strong class="${left ? '' : 'zero'}">${left} Punkte übrig</strong></div>
    <div class="allocation"><button data-act="fill" ${left ? '' : 'disabled'}>Rest verteilen</button><button data-act="reset">Zurücksetzen</button></div>
    ${ATTRS.map((a) => `<div class="attr"><div><b>${a.name}</b><small>${a.info}</small></div><div class="step"><button type="button" data-step="${a.key}" data-by="-1" ${d.skills[a.key] <= MIN_RATING ? 'disabled' : ''} aria-label="${a.name} senken">−</button><strong>${d.skills[a.key]}</strong><button type="button" data-step="${a.key}" data-by="1" ${left <= 0 || d.skills[a.key] >= c.cap ? 'disabled' : ''} aria-label="${a.name} erhöhen">+</button></div></div>`).join('')}
    <p class="hint">Alle Werte starten bei ${c.base}. Senkst du einen Wert, bekommst du die Punkte zurück. Möglich sind ${MIN_RATING} bis ${c.cap}. Gedrückt halten geht schneller.</p></section>
  `, `<section><h2>${esc(d.first)} ${esc(d.last)}</h2><p>${flag(d.nation)} · ${c.name} · ${Math.round(overall(d.skills))} Gesamt</p></section>
  <section><h2>Renneinstellungen</h2><h3>Renndauer</h3>${seg('length', Object.entries(LENGTHS).map(([k, v]) => [k, v.name]), d.length)}<p class="hint">Ein Sprint dauert etwa ${{ short: "gut drei", medium: "fünf", long: "neun" }[d.length]} Minuten, eine Verfolgung oder ein Massenstart knapp doppelt so lange. Später jederzeit änderbar.</p>
    <h3>Gegner</h3>${seg('difficulty', Object.entries(DIFFICULTY).map(([k, v]) => [k, v.name]), d.difficulty)}</section>
  `];
  if (editing) return `<header class="hero setup"><button class="back" data-act="cancel-look" aria-label="Abbrechen">${back}</button><h1>Aussehen</h1></header>
    <main>${pages[1]}</main><footer class="bar"><button class="main" data-act="save-look">Aussehen speichern</button></footer>`;
  const disabled = step === 0 && (!d.first.trim() || !d.last.trim()) || step === 2 && left > 0;
  return `<header class="hero setup"><button class="back" data-act="prev" aria-label="Zurück">${back}</button><h1>Neue Karriere</h1>
    <ol>${stages.map((name, i) => `<li ${i === step ? 'aria-current="step"' : ''} class="${i <= step ? 'active' : ''}">${name}</li>`).join('')}</ol></header>
    <main>${pages[step]}</main><footer class="bar"><button class="main" data-act="${step === 3 ? 'start' : 'next'}" ${disabled ? 'disabled' : ''}>${step === 3 ? 'Karriere starten' : step === 2 && left ? `Noch ${left} Punkte verteilen` : 'Weiter'} ${arrow}</button></footer>`;
}

const TABS = [['home', 'Karriere', 'M3 20 9 9l4 6 3-4 5 9zM16 5.500a1.500 1.500 0 1 0 .01 0'], ['athlete', 'Athlet', 'M12 11a4 4 0 1 0-.01 0M4 21c0-4 4-6 8-6s8 2 8 6'], ['table', 'Weltcup', 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 4 3 4M17 6h3c0 3-1 4-3 4M12 14v4M8 21h8'], ['more', 'Mehr', 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4']];
export function shell(career, tab, inner, action = '') {
  const p = getPlayer(career), available = availablePoints(career);
  return `<header class="head"><div><h1>${esc(fullName(p))}</h1><p>${flag(p.nation)} · ${p.age} Jahre · Saison ${seasonLabel(career)}</p></div><b class="ovr">${Math.round(overall(p.skills))}<small>Gesamt</small></b></header>
  <main>${inner}</main>${action ? `<footer class="bar over">${action}</footer>` : ''}
  <nav>${TABS.map(([k, l, d]) => `<button data-tab="${k}" ${k === tab ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>${l}${k === 'athlete' && available ? `<b class="badge" aria-label="${available} freie Punkte">${available}</b>` : ''}</button>`).join('')}</nav>`;
}

const promotion = (c) => c.story.tickets >= 3
  ? '3/3 Punkte · Nächster Start gesichert'
  : `Aufstieg ${esc(c.story.tickets)}/3 · Top 5 geben drei Punkte, Top 15 zwei, jeder weitere Platz einen.`;

function dashboard(c, ui) {
  const p = getPlayer(c), m = p.mind, { form, peak } = condition(c);
  const metrics = [['Form', form], ['Müdigkeit', p.fatigue], ['Vertrauen', m.trust]];
  return `<details class="vitals"><summary>${metrics.map(([label, v]) => `<span>${label}<b>${Math.round(v)}</b><i><u style="width:${v}%"></u></i></span>`).join('')}${icon('m6 9 6 6 6-6')}</summary>
    ${meter('Fitness', m.fitness)}${meter('Motivation', m.motivation)}${meter('Selbstvertrauen', m.confidence)}${meter('Erfahrung', m.experience)}
    <p class="hint">Fitness und Tagesform bestimmen dein Lauftempo. Müdigkeit kostet Energie. Motivation verbessert das Training. Erfahrung und Selbstvertrauen senken den Druck beim Schießen. Vertrauen zählt bei der Nominierung.</p></details>
    <div class="agenda">${seg('home', [['today', 'Heute'], ['goals', 'Ziele'], ['calendar', 'Kalender'], ['media', 'Presse']], ui.home)}</div>
    ${c.story.slump ? `<p class="news bad">Formkrise · −5 Form für höchstens ${c.story.slump === 1 ? 'einen weiteren Einzelstart' : esc(c.story.slump) + ' weitere Einzelstarts'}. Ein Podest oder 85 % Treffer beenden das Tief.</p>` : ''}
    ${peak ? '<p class="news good">Formhöhepunkt · +16 Form an diesem Wochenende</p>' : ''}`;
}

function objectives(c) {
  const list = goals(c), p = getPlayer(c), points = p.points.total;
  return `<section class="targets"><p class="eyebrow">${CLASSES[c.story.tier].name} · ${seasonLabel(c)}</p>
    <h2>Saisonziele <output>${list.filter(([, done]) => done).length} / 3</output></h2>
    ${list.map(([name, done]) => `<div class="${done ? 'achieved' : ''}">${icon(done ? 'M4 13l5 5L20 6' : 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0')}${name}</div>`).join('')}
    ${c.story.challenge ? `<p class="news">Revanche offen · ${esc(c.athletes.find((a) => a.id === c.story.challenge)?.last)}</p>` : ''}
    <p class="hint">Weltcup · ${points ? `Rang ${standings(c).indexOf(p) + 1} · ` : ''}${points} Punkte · ${esc(c.story.starts)} Einzelstarts</p></section>`;
}

function selection(c) {
  const p = getPlayer(c), rank = nationRanking(c, p.nation).indexOf(p) + 1;
  const debut = !c.seasonsDone && !c.eventIndex && c.story.path === 'talent';
  const fact = c.event?.protected ? 'Nächster Start gesichert · Top 40' : c.event ? c.event.reason : debut ? 'Debüt im IBU-Cup' : selectionReason(c);
  return `<section><p class="eyebrow">Nominierung · ${flag(p.nation)}</p><h2>Trainerrang ${rank} · ${NATIONS[p.nation].quota} Plätze</h2>
    ${fact ? `<p class="news good">${esc(fact)}</p>` : ''}
    <p class="hint">Eine Top-40-Platzierung im Weltcup oder bei der WM sichert das nächste Wochenende. Sonst zählen Können, letzte Ergebnisse und Vertrauen.</p>
    <h3>IBU-Cup</h3><p>${promotion(c)}</p><p class="hint">Mit drei Punkten hast du den nächsten Start sicher. Beim Aufstieg beginnt die Zählung von vorn.</p></section>`;
}

function coachPanel(msg) {
  return `<section class="coach"><p class="eyebrow">${icon('M3 4h18v13H9l-6 4zM7 9h10m-10 4h6')} Trainergespräch</p><h2>${esc(msg.text)}</h2>
    ${msg.choices.map((o) => `<button data-answer="${o.key}"><span>${o.label}<small>${o.info}</small></span>${arrow}</button>`).join('')}</section>`;
}

function targetPeak(c) {
  const peak = c.story.peak;
  if (c.phase !== 'offseason') return peak ? `<p class="hint">Formhöhepunkt · ${VENUES[CALENDAR[peak - 1].venue].name}</p>` : '';
  return `<details class="peak"><summary>Formhöhepunkt <b>${peak ? VENUES[CALENDAR[peak - 1].venue].name : 'Wählen'}</b></summary><select aria-label="Formhöhepunkt wählen" data-peak><option value="">Kein Schwerpunkt</option>${CALENDAR.map((e, i) => `<option value="${i+1}" ${peak === i + 1 ? 'selected' : ''}>${e.champs ? 'WM · ' : ''}${VENUES[e.venue].name} · ${e.date}</option>`).join('')}</select>
    <p class="hint">+16 Form am gewählten Wochenende. Änderbar bis Ende Oktober.</p></details>`;
}

function calendar(c) {
  const events = CALENDAR.map((e, i) => {
    const current = i === c.eventIndex, done = i < c.eventIndex;
    const races = c.story.results?.filter((r) => r.venue === e.venue) ?? [];
    const peak = c.story.peak === i + 1;
    const ibu = races.some((r) => r.ibu) || current && (c.phase === 'event' ? !c.onTeam : !i && !c.seasonsDone && c.story.path === 'talent');
    const items = ibu ? ['sprint'] : e.races;
    return `<details class="${current ? 'active' : done ? 'past' : ''}" ${current ? 'open' : ''}>
      <summary><b>${String(i + 1).padStart(2, '0')}</b><span>${VENUES[e.venue].name}
      <small>${e.date}${ibu ? ' · IBU-Cup' : e.champs ? ' · WM' : ''}${peak ? ' · Formhöhepunkt' : ''}</small></span>${icon('m6 9 6 6 6-6')}</summary>
      ${elevation(e.venue, LENGTHS[c.length].scale, true)}
      ${items.map((format, j) => {
        const r = races.find((x) => x.format === format);
        const label = done || current && j < c.raceIndex ? '–' : current && c.phase === 'event' && j === c.raceIndex ? 'Jetzt' : '';
        return `<div><span>${FORMATS[format].name}</span><b>${r ? `Platz ${esc(r.rank)}${r.points ? ` · ${esc(r.points)} Pkt.` : ''}` : label}</b></div>`;
      }).join('')}
    </details>`;
  }).join('');
  return `<section class="calendar"><p class="eyebrow">Saison ${seasonLabel(c)}</p><h2>Rennkalender</h2>${events}</section>`;
}

function personalBests(c) {
  const records = Object.entries(c.records ?? {});
  if (!records.length) return '';
  const rows = records.map(([key, net]) => {
    const [cup, venue, format, length, difficulty, version] = key.split('/');
    if (!VENUES[venue] || !FORMATS[format] || !LENGTHS[length] || !DIFFICULTY[difficulty] || !Number.isFinite(net)) return '';
    return `<div><span>${VENUES[venue].name} · ${FORMATS[format].name}
      <small>${cup === 'ibu' ? 'IBU-Cup' : 'Weltcup / WM'} · ${LENGTHS[length].name} · ${DIFFICULTY[difficulty].name}${length === 'short' && !version ? ' · Altes Profil' : ''}</small></span><b>${formatTime(net)}</b></div>`;
  }).join('');
  return `<details class="bests"><summary>Persönliche Bestzeiten · ${records.length}</summary>${rows}</details>`;
}

function strategy(c) {
  const plan = Object.hasOwn(RACE_PLANS, c.plan) ? c.plan : 'steady';
  return `<section class="strategy"><h2>Rennplan</h2>
    ${seg('racePlan', Object.entries(RACE_PLANS).map(([k, [title]]) => [k, title]), plan)}
    <p>${RACE_PLANS[plan][1]}</p>
    <p class="hint">Der gelbe Pfeil am Temporegler zeigt die Empfehlung. Bei der Simulation setzt die KI deinen Plan um.</p></section>`;
}

function serviceCard(c) {
  const w = eventWeather(c), wind = Math.round(Math.abs(w.wind) * 5);
  const ski = c.service?.ski ?? 'neutral', wax = c.service?.wax ?? 'all';
  const hints = { grip: 'Mehr Halt in Kurven, etwas weniger Tempo.', glide: 'Schneller auf der Geraden, früher bremsen.', neutral: 'Ausgewogenes Gleiten und Kurvenverhalten.' };
  const symbol = w.snow ? 'M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M4 10l4-1-1-4m10 14-1-4 4-1M4 14l4 1-1 4M17 5l-1 4 4 1'
    : w.sky === 'Klar' ? 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2'
    : 'M6 19a4 4 0 1 1 0-8 6.5 6.5 0 0 1 13-1 4.6 4.6 0 0 1-1 9z';
  return `<section class="service">
    <div class="forecast">${icon(symbol)}<strong>${w.forecast}°</strong><span>${w.sky}<small>${wind ? `Wind ${w.wind > 0 ? '→' : '←'} ${wind}/5` : 'Windstill'}</small></span>
    <svg viewBox="0 0 175 78" aria-hidden="true"><path fill="#40678a" d="M0 78 49 23 73 43 112 4 175 64V78Z"/><path fill="#b9ddf3" d="M28 47 49 23 64 36 52 33 46 41 45 34ZM72 44 112 4 147 37 112 19 116 32 102 24 95 39 96 30Z"/><path fill="#17344f" d="M5 78 69 44 98 57 155 22 175 32V78Z"/><path fill="#799fbc" d="M130 38 155 22 175 32 175 40 158 30 157 39 151 31Z"/><path fill="#0b243c" d="M0 76 63 60 108 70 175 42V78H0Z"/></svg></div>
    <h3>Skiwachs <small>Tipp · ${WAX[waxTip(w.forecast)]}</small></h3>
    ${seg('wax', Object.entries(WAX), wax)}
    <p class="hint">Kalt bis −6 °C, warm ab −2 °C. Zum Start sind ±2 °C möglich.</p>
    <h3>Ski</h3>${seg('ski', Object.entries(SKI_TYPES), ski)}<p class="hint">${hints[ski] ?? hints.neutral}</p>
  </section>`;
}

function trainingPlans(c, ui) {
  const t = trainingPreview(c, ui.plan, ui.focus);
  const fatigue = Math.round(getPlayer(c).fatigue);
  const options = Object.entries(PLANS).map(([k, v]) => {
    const after = trainingPreview(c, k).after;
    return `<button data-set="plan" data-value="${k}" aria-pressed="${k === ui.plan}"><i aria-hidden="true"></i>
      <b>${v.name}</b><span>${v.gain}</span><em>Müdigkeit<br>${fatigue} → ${Math.round(after)}</em></button>`;
  }).join('');
  const gains = [['fitness', 'Kondition'], ['shooting', 'Schießen'], ['technique', 'Technik']].map(([k, name]) =>
    `<div><small>${name}</small><b>+${t.gains[k].toFixed(2).replace('.', ',')}</b></div>`).join('');
  return `<div class="plans">${options}</div>
    ${t.halved ? '<p class="news bad">Über 65 Müdigkeit bringt dein Training nur halb so viele Punkte.</p>' : ''}
    <h3>Schwerpunkt</h3>${seg('focus', Object.entries(FOCUS), ui.focus)}
    <div class="gains" aria-label="Punkte aus diesem Training" aria-live="polite">${gains}</div>`;
}

function availablePoints(c) {
  const p = getPlayer(c);
  let count = 0;
  for (const pool in POOLS) {
    const room = ATTRS.filter((a) => a.pool === pool).reduce((sum, a) => sum + MAX_RATING - p.skills[a.key], 0);
    count += Math.min(room, Math.floor(c.pools[pool]));
  }
  return count;
}

export function homeScreen(career, ui) {
  if (career.phase === 'seasonEnd') return shell(career, 'home', seasonEnd(career) + objectives(career) + calendar(career), '<button class="main" data-act="new-season">Neue Saison beginnen</button>');
  const state = dashboard(career, ui);
  const s = career.story;
  const challenge = s.challenge && career.athletes.find((a) => a.id === s.challenge);
  if (ui.home === 'goals') return shell(career, 'home', state + objectives(career) + selection(career));
  if (ui.home === 'calendar') return shell(career, 'home', state + calendar(career));
  if (ui.home === 'media') return shell(career, 'home', `${state}<section class="press"><p class="eyebrow">Biathlon aktuell</p><h2>Schlagzeilen</h2>
    ${s.headlines.map((text) => `<p>${esc(text)}</p>`).join('') || '<p>Die ersten Berichte erscheinen nach dem Auftakt.</p>'}</section>
    <section><h2>Teamnachrichten</h2>${career.news.map((x) => `<p class="news ${x.tone}">${esc(x.text)}</p>`).join('')}</section>`);
  const msg = coachMessage(career);
  if (msg) return shell(career, 'home', state + coachPanel(msg));
  if (career.phase === 'event') {
    const ibu = ibuPending(career), e = currentEvent(career), fmt = currentFormat(career), f = FORMATS[fmt], starts = playerStarts(career);
    const start = fmt === 'pursuit' && starts && career.event.results.sprint.find((r) => r.id === 'player');
    const why = !career.onTeam ? 'Dein IBU-Cup ist abgeschlossen. Weiter simuliert die restlichen Rennen.' : fmt === 'pursuit' ? 'Nur die besten 60 aus dem Sprint starten.' : fmt === 'mass' ? 'Nur die besten 25 im Weltcup und fünf vom Wochenende starten.' : fmt === 'relay' ? 'Vier andere waren dem Trainer lieber, oder dein Team stellt keine Staffel.' : '';
    return shell(career, 'home', `${state}<section class="next"><p class="eyebrow">${ibu ? 'IBU-Cup' : e.champs ? 'Weltmeisterschaft' : 'Weltcup'} ${VENUES[e.venue].name}, ${e.date}</p><h2>${f.name}</h2>
      <p>${f.legs ? '4 × ' : ''}${f.laps} Runden, ${f.shoots.map((s) => (s === 'prone' ? 'liegend' : 'stehend')).join(', ')}. ${f.timePenalty ? `${LENGTHS[career.length].timePenalty} Strafsekunden je Fehler.` : 'Strafrunde je Fehler.'}${f.spares ? ' Drei Nachlader je Schießen.' : ''}</p>
      ${start ? `<p class="news">Startplatz ${start.rank} · ${start.rank === 1 ? 'Du eröffnest die Verfolgung' : n1(start.gap) + ' s Rückstand'}</p>` : ''}
      ${challenge && !ibu && starts && !f.legs && startField(career).some((e) => e.athlete.id === challenge.id) ? `<p class="news good">Heute · Revanche gegen ${esc(fullName(challenge))}</p>` : ''}
      ${s.rangeGoal && starts && !f.legs ? `<button class="range-goal" data-act="practice" data-position="${s.rangeGoal === 'prone' ? 'prone' : 'standing'}"><span>Schießziel · 4 von 5<small>Erste ${stanceName(s.rangeGoal)}serie</small></span>Üben ${arrow}</button>` : ''}
      ${s.promise ? '<p class="news">Dein Versprechen · Höchstens ein Fehler</p>' : ''}
      ${ibu ? `<p class="news good">${promotion(career)}</p>` : `<p class="hint">${career.onTeam ? esc(career.event.reason ?? 'Im Kader') : ''}</p>
      <ol class="days">${e.races.map((r, i) => `<li class="${i < career.raceIndex ? 'done' : i === career.raceIndex ? 'now' : ''}">${FORMATS[r].name}</li>`).join('')}</ol>`}
      ${starts && fmt === 'relay' ? `<h3>Deine Position</h3>${seg('leg', [[0, 'Start'], [1, '2.'], [2, '3.'], [3, 'Schluss']], ui.leg)}` : ''}
      ${starts ? '' : `<p class="news bad">Nicht am Start. ${why}</p>`}</section>${starts ? strategy(career) + serviceCard(career) : ''}<section><h2>Strecke</h2>${courseMap(e.venue, LENGTHS[career.length].scale, f.laps)}</section>`,
    starts ? '<button data-act="simulate">Simulieren</button><button class="main" data-act="race">Rennen starten</button>' : `<button data-act="simulate">Ergebnis ansehen</button><button class="main" data-act="skip">Weiter</button>`);
  }
  const off = career.phase === 'offseason';
  const title = off ? `Vorbereitung · ${OFFSEASON[career.block]}` : `Vor ${VENUES[CALENDAR[career.eventIndex].venue].name}`;
  const context = off ? CLASSES[s.tier].name : esc(s.response);
  return shell(career, 'home', `${state}<section class="training"><p class="eyebrow">${context} · Training</p><h2>${title}</h2>${targetPeak(career)}
    ${trainingPlans(career, ui)}</section>`,
  `<button class="main" data-act="train">${off ? 'Monat trainieren' : 'Woche trainieren'}</button>`);
}

function shootingCard(c) {
  const stats = seasonShooting(c.story.results);
  const rate = (s) => s.shots ? Math.round(100 * s.hits / s.shots) : 0;
  const weaker = rate(stats.standing) < rate(stats.prone) ? 'standing' : 'prone';
  const rings = [['prone', 'Liegend'], ['standing', 'Stehend']].map(([key, title]) => {
    const s = stats[key], pct = rate(s);
    return `<div><div class="accuracy" style="--pct:${pct}%"><b>${s.shots ? pct + ' %' : '–'}</b></div>
      <strong>${title}</strong><small>${s.hits} von ${s.shots}</small></div>`;
  }).join('');
  return `<section class="shooting-stats"><p class="eyebrow">Saison ${seasonLabel(c)} · ${stats.races} Rennen</p>
    <h2>Trefferquote</h2><div class="rings">${rings}</div>
    <p class="hint">${stats.races ? 'Alle erfassten Starts inklusive Simulationen und Nachladern.' : 'Ab deinem nächsten Rennen siehst du hier deine Trefferquoten.'}</p>
    <h3>Freies Training</h3>
    <p>${stats.races && rate(stats.standing) !== rate(stats.prone) ? `Im ${weaker === 'standing' ? 'Stehen' : 'Liegen'} triffst du seltener. Übe diesen Anschlag mit deinem Rennpuls.` : 'Fünf Schüsse mit frei wählbarem Wind und Puls. Deine Karriere bleibt unverändert.'}</p>
    <button class="main" data-act="practice" data-position="${weaker}">Am Schießstand üben ${arrow}</button></section>`;
}

function careerBook(c) {
  const b = careerRecords(c), player = getPlayer(c);
  const value = (h, key) => h ? `<b>${esc(h[key])}</b> <small>${esc(h.season)}</small>` : '–';
  const lines = Object.entries(b.disciplines).map(([format, d]) => `<tr><th>${FORMATS[format].name}</th>
      <td>${d.starts}</td><td>${d.wins}</td><td>${esc(d.best)}.</td></tr>`).join('');
  const archive = c.history.slice().reverse().map((h) => {
    const s = seasonStats(h.results);
    const title = `${esc(h.season)} · Rang ${esc(h.rank)} · ${esc(h.points)} Punkte`;
    const medals = [0, 0, 0];
    const races = (h.results ?? []).map((r) => {
      // Vor Einführung der WM-Markierung gilt der damalige Kalender.
      const champs = !r.ibu && (r.champs ?? CALENDAR.find((e) => e.venue === r.venue)?.champs);
      if (champs && r.rank <= 3) medals[r.rank - 1]++;
      const points = r.format === 'relay' || r.points == null ? '' : ` · ${esc(r.points)} Pkt.`;
      return `<div><span>${VENUES[r.venue]?.name} · ${FORMATS[r.format]?.name}
        <small>${r.ibu ? 'IBU-Cup' : champs ? 'WM' : 'Weltcup' + points}</small></span><b>${esc(r.rank)}.</b></div>`;
    }).join('');
    return `<details class="bests"><summary>${title}</summary>
      <p>Gesamtsieg · ${esc(h.winner)}</p>
      ${h.results ? `<p>Weltcup und WM · ${s.starts} Starts · ${s.wins} Siege · ${s.podiums} Podeste</p>` : '<p>Keine einzelnen Rennen aufgezeichnet.</p>'}
      ${s.ibu ? `<p>IBU-Cup · ${s.ibu} Starts</p>` : ''}
      ${medals.some(Boolean) ? `<p>WM · ${medals[0]} Gold · ${medals[1]} Silber · ${medals[2]} Bronze</p>` : ''}
      ${s.accuracy == null ? '' : `<p>Trefferquote · ${s.accuracy} %</p>`}
      ${h.goals ? `<p>${h.goals.filter(([, done]) => done).length}/3 Ziele erreicht · Stärke ${esc(h.overall)}</p>` : ''}
      ${h.globes?.length ? `<p class="news good">Kugeln · ${h.globes.map((g) => FORMATS[g]?.name ?? 'Gesamt').join(' · ')}</p>` : ''}${races}</details>`;
  }).join('');
  const years = c.history.slice(0, c.seasonsDone).slice(-4).concat({ season: seasonLabel(c), points: player.points.total });
  const max = Math.max(1, ...years.map((h) => h.points));
  return `<section class="book"><p class="eyebrow">Weltcup · ${seasonLabel(c)}</p><h2>${player.points.total} Punkte</h2>
    ${years.length > 1 ? `<div class="points-chart">${years.map((h) => `<div><b>${esc(h.points)}</b><i style="height:${Math.max(3, h.points/max*68)}px"></i><small>${esc(h.season)}</small></div>`).join('')}</div>` : ''}
    <p class="hint">Weltcup und WM · ${b.current.starts} Starts · ${b.current.wins} Siege · ${b.current.podiums} Podeste</p>
    <h3>Karriererekorde</h3>
    ${lines ? `<table><thead><tr><th>Disziplin</th><th>Starts</th><th>Siege</th><th>Bestplatz</th></tr></thead><tbody>${lines}</tbody></table>
      <p class="hint">${b.clean} fehlerfreie Rennen · Längste Podestserie ${b.streak} <br>Einzelstarts in Weltcup und WM seit Beginn der Aufzeichnung.</p>` : '<p class="hint">Disziplinrekorde erscheinen nach deinem ersten Einzelstart im Weltcup oder bei der WM.</p>'}
    ${archive ? `<h3>Beste Saisonleistungen</h3>
      <div class="record">Gesamtweltcup <span>${value(b.overall, 'rank')}</span></div>
      <div class="record">Punkte <span>${value(b.points, 'points')}</span></div>
      <div class="record">Siege <span>${value(b.wins, 'wins')}</span></div>
      <div class="record">Podeste <span>${value(b.podiums, 'podiums')}</span></div>` : ''}
    </section>${archive ? `<section><h2>Saisonarchiv</h2>${archive}</section>` : ''}`;
}

export function athleteScreen(career, page = 'skills') {
  const p = getPlayer(career), s = career.stats;
  const tabs = `<div class="agenda athlete-tabs">${seg('athletePage', [['skills', 'Fähigkeiten'], ['shooting', 'Schießen'], ['analysis', 'Analyse'], ['history', 'Bilanz']], page)}</div>`;
  const show = (body) => shell(career, 'athlete', tabs + body);
  if (page === 'shooting') return show(shootingCard(career));
  if (page === 'analysis') return show(career.lastRace?.analysis
    ? raceReport(career.lastRace)
    : '<section><h2>Rennanalyse</h2><p>Nach deinem ersten Rennen findest du hier deine Schießserien und den Zeitvergleich.</p></section>');
  if (page === 'skills') return show(`<button class="edit-look" data-act="edit-look">Aussehen ändern ${arrow}</button><section><h2>Fähigkeiten verbessern</h2><p>Entwicklungstempo · <b>${devLabel(devFactor(p.age, overall(p.skills)))}</b></p><p class="hint">Ein Punkt hebt eine Fähigkeit immer um 1, du kannst dich also frei spezialisieren. Je jünger du bist und je niedriger deine Gesamtstärke ist, desto schneller sammelst du Punkte.</p>${Object.entries(POOLS).map(([pool, name]) => `<h3>${name} <output>${n1(Math.floor(career.pools[pool] * 10) / 10)} Punkte</output></h3>${ATTRS.filter((a) => a.pool === pool).map((a) => {
    return meter(a.name, p.skills[a.key], p.skills[a.key], `<button data-up="${a.key}" ${career.pools[pool] < 1 || p.skills[a.key] >= MAX_RATING ? 'disabled' : ''} aria-label="${a.name} um 1 verbessern">+1</button>`);
  }).join('')}`).join('')}</section>`);
  return show(`<section><h2>Bilanz · Weltcup und WM</h2><dl><div><dt>Rennen</dt><dd>${s.races}</dd></div><div><dt>Siege</dt><dd>${s.wins}</dd></div><div><dt>Podeste</dt><dd>${s.podiums}</dd></div><div><dt>Bestes Ergebnis</dt><dd>${s.best ? `${s.best}.` : '–'}</dd></div><div><dt>WM-Medaillen</dt><dd>${s.medals.join(' / ')}</dd></div><div><dt>Kugeln</dt><dd>${s.globes}</dd></div></dl>
  ${personalBests(career)}
  </section>${careerBook(career)}`);
}

function duelCard(career) {
  const a = rivalOf(career), me = getPlayer(career);
  const d = career.duels?.[a.id], all = careerDuels(career, a.id);
  const [style, description] = TACTICS[tacticOf(a)];
  const options = career.athletes.filter((x) => !x.isPlayer).sort((a, b) => a.last.localeCompare(b.last, 'de'));
  return `<section class="duel">
    <p class="eyebrow">Saisonduell · ${seasonLabel(career)}</p>
    <select aria-label="Rivalen wählen" data-rival>${options.map((x) => `<option value="${esc(x.id)}" ${x === a ? 'selected' : ''}>${esc(fullName(x))} · ${x.nation}</option>`).join('')}</select>
    <p class="hint"><b>${style}</b> · ${description}</p>
    <div class="score"><b>Du</b><strong>${d?.wins ?? 0} : ${d?.losses ?? 0}</strong><b>${esc(a.last)}</b></div>
    ${all.past.length ? `<details class="bests"><summary>Karriereduell · ${all.wins} : ${all.losses}</summary>
      ${all.past.map((h) => `<div>${esc(h.season)}<b>${esc(h.wins)} : ${esc(h.losses)}</b></div>`).join('')}</details>` : ''}
    <div class="score">${me.points.total}<span>Weltcup-Punkte</span>${a.points.total}</div>
    ${d?.recent ? `<div class="recent"><span>Letzte Duelle</span>${d.recent.map((win) => `<b class="${win ? 'won' : ''}" aria-label="${win ? 'Sieg' : 'Niederlage'}">${win ? 'S' : 'N'}</b>`).join('')}</div>` : ''}
    ${d ? `<div class="score">${d.misses}<span>Schießfehler</span>${d.otherMisses}</div>
      <p class="hint">Im Schnitt bist du ${n1(Math.abs(d.gap) / (d.wins + d.losses))} s ${d.gap <= 0 ? 'schneller' : 'langsamer'}.</p>`
      : '<p class="hint">Jeder gemeinsame Start zählt als Duell, außer Staffeln.</p>'}
  </section>`;
}

export function tableScreen(career, key) {
  const names = { total: 'Gesamt', sprint: 'Sprint', individual: 'Einzel', pursuit: 'Verfolgung', mass: 'Massenstart', team: 'Mein Team' };
  let rows;
  if (key === 'team') {
    const p = getPlayer(career), quota = NATIONS[p.nation].quota;
    rows = nationRanking(career, p.nation).map((a, i) => `<tr class="${a.isPlayer ? 'me' : ''} ${i === quota ? 'cut' : ''}"><td>${i + 1}</td><td>${esc(fullName(a))}</td><td>${n1(coachScore(a))}</td></tr>`).join('');
    rows = `<p class="hint">Können und die letzten fünf Ergebnisse zählen je zur Hälfte. Dazu kommt Vertrauen. Es gibt ${quota} Plätze. Startgarantien und Pausen können die Auswahl ändern.</p><table>${rows}</table>`;
  } else {
    const all = standings(career, key), me = all.findIndex((a) => a.isPlayer);
    const show = all.map((a, i) => [a, i]).filter(([, i]) => i < 40 || i === me);
    rows = `<table>${show.map(([a, i]) => `<tr class="${a.isPlayer ? 'me' : ''}"><td>${i + 1}</td><td>${esc(fullName(a))}<small>${flag(a.nation)}</small></td><td>${a.points[key]}</td></tr>`).join('')}</table>`;
  }
  return shell(career, 'table', `${duelCard(career)}<section class="tabs3">${seg('table', Object.entries(names), key)}${rows}</section>`);
}

export function moreScreen(career, assist) {
  return shell(career, 'more', `<section><h2>Einstellungen</h2><h3>Renndauer</h3>${seg('c-length', Object.entries(LENGTHS).map(([k, v]) => [k, v.name]), career.length)}
    <h3>Gegner</h3>${seg('c-difficulty', Object.entries(DIFFICULTY).map(([k, v]) => [k, v.name]), career.difficulty)}
    <h3>Renngeräusche</h3>${seg('sound', [['1', 'An'], ['0', 'Aus']], soundEnabled() ? '1' : '0')}
    <h3>Lenkhilfe in Kurven</h3>${seg('assist', [['1', 'An'], ['0', 'Aus']], assist ? '1' : '0')}</section>
  <section>${HELP}</section>
  <section><h2>Spielstand</h2><p class="hint">Er liegt nur auf diesem Gerät.${document.documentElement.dataset.view ? ` Bildschirm: ${document.documentElement.dataset.view}` : ''}</p><div class="col"><button data-act="export">Spielstand sichern</button><label class="file">Spielstand laden<input type="file" accept="application/json,.json" data-import></label><button data-act="menu">Zum Hauptmenü</button></div></section>`);
}

export function comparisonRows(s, index) {
  const mine = s.rows.find((row) => row.me).times, other = s.rows[index].times;
  const total = (t) => t.ski + t.shooting + t.penalty + (t.start ?? 0);
  const line = (label, a, b) => {
    const diff = Math.round((a - b) * 10) / 10;
    const sign = diff < 0 ? '−' : diff > 0 ? '+' : '';
    return `<tr><th scope="row">${label}</th><td>${formatTime(a)}</td><td>${formatTime(b)}</td>
      <td class="${diff < 0 ? 'ahead' : diff > 0 ? 'behind' : ''}">${sign}${n1(Math.abs(diff))} s</td></tr>`;
  };
  return (s.format === 'pursuit' ? line('Startabstand', mine.start, other.start) : '')
    + line('Laufzeit', mine.ski, other.ski)
    + line('Schießzeit', mine.shooting, other.shooting)
    + line(s.format === 'individual' ? 'Strafzeit' : 'Strafrunden', mine.penalty, other.penalty)
    + line(s.format === 'relay' ? 'Abschnitt' : 'Gesamt', total(mine), total(other));
}

function timeComparison(s) {
  if (!s.rows?.some((row) => row.me && row.times) || s.rows.length < 2) return '';
  const mine = s.rows.findIndex((row) => row.me);
  const index = mine === 0 ? 1 : mine - 1;
  const options = s.rows.map((row, i) => row.me ? '' :
    `<option value="${i}" ${i === index ? 'selected' : ''}>${esc(row.rank)}. ${esc(row.name)}</option>`).join('');
  return `<div class="comparison">
    <h3>Zeitvergleich${s.analysis.leg ? ` · ${esc(s.analysis.leg)}. Staffelabschnitt` : ''}</h3>
    <select aria-label="Vergleichen mit" data-compare>${options}</select>
    <table><thead><tr><th>Zeit</th><th>Du</th><th>Vergleich</th><th>Differenz</th></tr></thead>
      <tbody aria-live="polite">${comparisonRows(s, index)}</tbody></table>
    <small>− schneller · + langsamer<br>Die Schießstandgasse zählt zur Laufzeit.</small>
  </div>`;
}

function raceReport(s) {
  const a = s.analysis;
  if (!a) return '';
  const service = s.service;
  const details = a.shots.map((shot) => `<div class="series">
    <strong>${shot.position === 'prone' ? 'Liegend' : 'Stehend'}</strong>
    <span class="targets5" aria-label="${shot.hits.filter(Boolean).length} von 5 getroffen">${shot.hits.map((hit) => `<i class="${hit ? 'hit' : ''}"></i>`).join('')}</span>
    <span>${shot.pulse} bpm</span><b>${n1(shot.matTime)} s</b>
  </div>`).join('');
  const plots = a.shots.map((shot, i) => shot.impacts?.length
    ? `<h3>${i + 1}. Serie · ${shot.position === 'prone' ? 'Liegend' : 'Stehend'}</h3>${shotPlot(shot.position, shot.impacts)}`
    : '').join('');
  const trend = a.splits.map((split) => `<div class="splitline"><span>${esc(split.label.replace(', Zwischenzeit ', ' · Z'))}</span><b>${split.rank}.</b><span>${formatGap(split.gap)}</span></div>`).join('');
  const delta = a.delta == null ? '' : a.delta < -0.05 ? `Persönliche Bestzeit · ${n1(-a.delta)} s schneller` : Math.abs(a.delta) < 0.05 ? 'Bestzeit eingestellt' : `${n1(a.delta)} s über deiner Bestzeit`;
  return `<section class="analysis"><p class="eyebrow">${s.ibu ? 'IBU-Cup' : s.champs ? 'WM' : 'Weltcup'} · ${FORMATS[s.format].name} · ${esc(VENUES[s.venue].name)}</p>
    <h2>Am Schießstand</h2>${details}
    <p class="hint">Puls bei Ankunft und Zeit auf der Matte. ${a.penalty ? `${a.penalty} Strafsekunden.` : ''}${a.crashes ? ` Stürze · ${a.crashes}` : ''}</p>
    ${plots ? `<details class="shot-detail"><summary>Trefferbilder und Atemrhythmus</summary>${plots}<p class="hint">Nur eigene Schüsse. Weißer Ring = Trefferzone, Pfeil = außerhalb des Bildes.</p></details>` : ''}
    ${delta ? `<p class="news ${a.delta < 0 ? 'good' : ''}">${delta}</p>` : ''}
    ${timeComparison(s)}
    ${RACE_PLANS[s.plan] ? `<h3>Rennplan <output>${RACE_PLANS[s.plan][0]}</output></h3>` : ''}
    ${service ? `<h3>Skiservice <small>${esc(service.actual)} °C · ${esc(service.sky)}</small></h3>
      <p>${SKI_TYPES[service.ski]} · Wachs ${WAX[service.wax]} · ${waxLabel(service.quality)}</p>` : ''}
    ${trend ? `<details><summary>Zwischenzeiten und Platzierungen</summary>${trend}</details>` : a.leg ? '' : `<p>Deine Staffelzeit · ${formatTime(a.net)}</p>`}
  </section>`;
}

export function resultScreen(career, s) {
  const relay = s.format === 'relay';
  const row = (r) => `<tr class="${r.me ? 'me' : ''}"><td>${r.rank}</td><td>${esc(r.name)}${relay ? '' : `<small>${flag(r.nation)}</small>`}</td><td class="nw">${relay ? `${r.misses}+${r.spares}` : r.shoots.join(' ')}</td><td>${r.rank === 1 ? formatTime(r.net) : formatGap(r.gap)}</td></tr>`;
  const rows = s.rows.filter((r) => r.rank <= 30 || r.me);
  const me = rows.find((r) => r.me);
  const stats = me ? `<section class="summary"><dl>
    <div><dt>${relay ? 'Teamzeit' : 'Deine Zeit'}</dt><dd>${formatTime(me.net)}</dd></div>
    <div><dt>Rückstand</dt><dd>${me.rank === 1 ? '–' : formatGap(me.gap)}</dd></div>
    <div><dt>${relay ? 'Strafrunden' : 'Treffer'}</dt><dd>${relay ? me.misses : `${me.shoots.length * 5 - me.misses} / ${me.shoots.length * 5}`}</dd></div>
  </dl></section>` : '';
  const rival = !s.ibu && !relay && me && s.rows.find((r) => r.id === career.rivalId);
  const duel = rival ? `<p class="news ${me.rank < rival.rank ? 'good' : ''}">Duell mit ${esc(rival.name)} · ${n1(Math.abs(me.net - rival.net))} s ${me.rank < rival.rank ? 'vorne' : 'zurück'}</p>` : '';
  const celebration = !me || me.rank > 3 ? 'Siegerehrung' : me.rank === 1
    ? s.champs ? 'Weltmeistertitel!' : s.ibu ? 'Sieg im IBU-Cup!' : 'Weltcupsieg!'
    : s.champs ? (me.rank === 2 ? 'WM-Silber!' : 'WM-Bronze!') : 'Auf dem Podest!';
  const podium = s.rows.length < 3 ? '' : `<section class="podium" data-podium>
    <p class="eyebrow">${celebration}</p><canvas aria-hidden="true"></canvas>
    <ol>${[1, 0, 2].map((i) => {
      const row = s.rows[i];
      return `<li class="${row.me ? 'own' : ''}"><strong>${i + 1}</strong>${esc(row.name)}<small>${formatTime(row.net)}</small></li>`;
    }).join('')}</ol>
  </section>`;
  const goal = s.rangeGoal;
  const goalResult = goal ? `<p class="news ${goal.won ? 'good' : 'bad'}">Schießziel ${goal.won ? 'erreicht' : 'verpasst'} · ${esc(goal.hits)} von 5 im ersten ${stanceName(goal.position)}anschlag${goal.change ? ` · ${goal.change > 0 ? '+' : ''}${esc(goal.change)} Selbstvertrauen` : ''}</p>` : '';
  const medal = s.champs && s.playerRank <= 3 && s.playerRank ? ` ${['Gold', 'Silber', 'Bronze'][s.playerRank - 1]} bei der WM!` : '';
  return `<header class="hero"><h1>${s.playerRank ? `Platz ${s.playerRank}` : FORMATS[s.format].name}</h1><p>${s.ibu ? 'IBU-Cup · ' : ''}${FORMATS[s.format].name} in ${VENUES[s.venue].name}.${medal}${s.points ? ` ${s.points} Weltcup-Punkte.` : ''}</p></header>
  <main>${stats}${s.formEvent ? `<p class="news ${career.story.slump ? 'bad' : 'good'}">${esc(s.formEvent)}</p>` : ''}${goalResult}${s.challenge ? `<p class="news ${s.challenge.won ? 'good' : 'bad'}">Revanche gegen ${esc(s.challenge.name)} · ${s.challenge.won ? 'Sieg · +8' : 'Niederlage · −3'} Vertrauen</p>` : ''}${s.promise ? `<p class="news">${esc(s.promise)}</p>` : ''}${s.ibu ? `<p class="news good">${promotion(career)}</p>` : ''}${(s.achieved ?? []).map((name) => `<p class="news good">Ziel erreicht · ${esc(name)} · +5 Motivation</p>`).join('')}${duel}${podium}${raceReport(s)}<section><table class="res"><tr><th></th><th>${relay ? 'Team' : 'Name'}</th><th>${relay ? 'Runden + Nachlader' : 'Fehler'}</th><th>Zeit</th></tr>${rows.map(row).join('')}</table></section></main><footer class="bar"><button class="main" data-act="continue">${s.ibu ? 'Weltcup simulieren' : 'Weiter'}</button></footer>`;
}

function seasonEnd(career) {
  const h = career.history.at(-1), names = { total: 'Gesamtweltcup', sprint: 'Sprint', individual: 'Einzel', pursuit: 'Verfolgung', mass: 'Massenstart' };
  return `<section class="next"><p>Saison ${h.season} beendet</p><h2>Weltcup-Rang ${h.rank}</h2><p>${h.points} Punkte. Den Gesamtweltcup gewinnt ${esc(h.winner)}.</p>${h.globes.length ? `<p class="news good">Kristallkugel: ${h.globes.map((g) => names[g]).join(', ')}</p>` : ''}</section>`;
}
