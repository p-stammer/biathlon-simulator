import { RACE_PLANS } from './core/ai.js';
import { practice } from './ui/practice.js';
import { SKI_TYPES, WAX } from './core/service.js';
import { answerCoach } from './core/story.js';
import { setSound } from './ui/audio.js';
import { ATTRS, CLASSES, MIN_RATING, pointsLeft } from './core/attributes.js';
import { CALENDAR, applyRace, buildRace, createCareer, getPlayer, newSeason, playerStarts, rivalOf, standings, train, upgrade } from './core/season.js';
import { ceremony } from './render/podium.js';
import { AvatarPreview } from './render/preview.js';
import { RaceView } from './ui/raceView.js';
import { athleteScreen, comparisonRows, createScreen, draftFor, homeScreen, menuScreen, moreScreen, resultScreen, tableScreen } from './ui/screens.js';
import { check, exportCareer, loadCareer, saveCareer } from './ui/store.js';

const app = document.getElementById('app');
// iOS lässt bei Apps vom Startbildschirm teils unten einen Streifen in Höhe der Statusleiste frei (WebKit-Fehler 313800).
// Hintergrund dort immer dunkel, und die Rennszene reicht bis hinein, falls Safari es zulässt. Bedienelemente bleiben darüber.
const probe = Object.assign(document.createElement('div'), { style: 'position:fixed;inset:0;visibility:hidden;pointer-events:none' });
document.body.append(probe);
const measure = () => {
  const root = document.documentElement, app = !!navigator.standalone, page = probe.offsetHeight;
  const gap = app && innerHeight > innerWidth ? Math.max(0, window.screen.height - page) : 0, strip = gap > 20 && gap < 120;
  root.classList.toggle('installed', app);
  root.classList.toggle('letterbox', strip);
  root.style.setProperty('--strip', `${strip ? gap : 0}px`);
  root.dataset.view = app ? `${window.screen.height}/${innerHeight}/${page}/${Math.round(visualViewport?.height ?? 0)}` : '';
};
measure(); addEventListener('resize', measure); addEventListener('pageshow', measure);
let career = loadCareer(), closeCeremony;
let result = null, view = null, busy = false, preview = null;
let screen = 'menu', stage = 0, edit = null;
const ui = { home: 'today', athletePage: 'skills', tab: 'home', plan: 'light', focus: 'balanced', table: 'total', leg: 3, assist: localStorage.getItem('biathlon-lenkhilfe') !== '0' };
const draft = { first: '', last: '', gender: 'm', nation: 'GER', klass: 'pro', height: 181, weight: 75, skills: draftFor('pro'), length: 'medium', difficulty: 'normal', looks: { style: 'kurz', hair: 'braun', beard: 'ohne', headwear: 'stirnband', lens: 'orange', skin: 'rosig', skis: 'rot' } };

function render(keepScroll = true) {
  const y = scrollY;
  closeCeremony?.();
  closeCeremony = null;
  app.className = '';
  app.innerHTML = screen === 'menu' || screen === 'help' ? menuScreen(career, screen) : edit ? createScreen(edit, 1, true) : screen === 'create' ? createScreen(draft, stage)
    : result ? resultScreen(career, result)
    : ui.tab === 'athlete' ? athleteScreen(career, ui.athletePage) : ui.tab === 'table' ? tableScreen(career, ui.table) : ui.tab === 'more' ? moreScreen(career, ui.assist) : homeScreen(career, ui);
  if (edit || (screen === 'create' && stage === 1)) {
    preview ??= new AvatarPreview();
    preview.mount(app.querySelector('[data-preview]'), edit ?? draft);
  } else if (preview) { preview.dispose(); preview = null; }
  const podium = app.querySelector('[data-podium]');
  if (podium) closeCeremony = ceremony(podium, career, result);
  scrollTo(0, keepScroll ? y : 0);
}
const go = (to) => { screen = to; render(false); };
const commit = (scroll) => { if (career && !saveCareer(career)) console.warn('Spielstand konnte nicht gespeichert werden'); render(scroll); };

function finishRace(race, quiet = false) {
  view = null; busy = false;
  document.body.classList.remove('racing');
  result = applyRace(career, race);
  if (quiet) {
    result = null;
    if (career.phase === 'event' && !playerStarts(career)) return simulate(true); // bis zum nächsten eigenen Start oder Training
  }
  commit(false);
}

function startRace() {
  const race = buildRace(career, true, Number(ui.leg));
  const leader = standings(career)[0];
  document.body.classList.add('racing');
  view = new RaceView(app, race, { rivalId: race.ibu ? null : rivalOf(career).id, yellowId: !race.ibu && leader.points.total ? leader.id : null, assist: ui.assist, onDone: (race) => finishRace(race) });
  window.__view = view; // für automatische Tests
}

function simulate(quiet = false) {
  if (busy) return;
  busy = true;
  const race = buildRace(career, false, Number(ui.leg));
  app.innerHTML = `<div class="sim"><h2>${quiet ? 'Weltcup läuft ohne dich' : 'Rennen läuft'}</h2><div class="load"><i></i></div></div>`;
  const bar = app.querySelector('i');
  const tick = () => {
    try {
      if (race.fastForward(() => false, 40, 0.2)) return finishRace(race, quiet);
    } catch (err) {
      console.error(err);
      busy = false;
      return render(false);
    }
    const all = race.teams ? race.teams.length * 4 : race.skiers.length;
    bar.style.width = `${(100 * race.skiers.filter((s) => s.state === 'done').length) / all}%`;
    next.port2.postMessage(0);
  };
  const next = new MessageChannel(); // läuft auch in Hintergrund-Tabs ungebremst
  next.port1.onmessage = tick;
  requestAnimationFrame(() => next.port2.postMessage(0));
}

const actions = {
  menu() { go('menu'); },
  help() { go('help'); },
  practice(button) {
    practice(app, career && getPlayer(career), button.dataset.position ?? 'prone', () => render(false));
  },
  resume() { ui.tab = 'home'; ui.home = 'today'; go('career'); },
  create() { stage = 0; go('create'); },
  'edit-look'() {
    const p = getPlayer(career);
    edit = { ...draft, ...p, looks: { ...p.looks } };
    render(false);
  },
  'cancel-look'() { edit = null; render(false); },
  'save-look'() { getPlayer(career).looks = edit.looks; edit = null; commit(false); },
  next() { stage++; render(false); },
  prev() { if (stage === 0) return go('menu'); stage--; render(false); },
  reset() { draft.skills = draftFor(draft.klass); render(); },
  fill() {
    // Bereits verteilte Punkte bleiben erhalten. Am Limit einen Wert überspringen.
    let left = pointsLeft(draft.klass, draft.skills);
    while (left > 0) {
      const available = ATTRS.filter(({ key }) => draft.skills[key] < CLASSES[draft.klass].cap);
      if (!available.length) break;
      for (const { key } of available) {
        draft.skills[key]++;
        if (--left === 0) break;
      }
    }
    render();
  },
  start(button) {
    if (career && !button.dataset.sure) { button.dataset.sure = '1'; button.textContent = 'Alte Karriere überschreiben?'; return; }
    career = createCareer(draft); result = null; ui.tab = 'home'; ui.home = 'today'; screen = 'career'; commit(false);
  },
  train() { train(career, ui.plan, ui.focus); commit(false); },
  race: startRace,
  simulate: () => simulate(),
  skip: () => simulate(true),
  continue() {
    const ibu = result.ibu;
    result = null; ui.tab = 'home'; ui.home = 'today';
    if (ibu) return simulate(true);
    render(false);
  },
  'new-season'() { newSeason(career); commit(false); },
  export() { exportCareer(career); },
};

function step(key, by) {
  const next = draft.skills[key] + by;
  if (next < MIN_RATING || next > CLASSES[draft.klass].cap || (by > 0 && pointsLeft(draft.klass, draft.skills) <= 0)) return false;
  draft.skills[key] = next;
  render();
  return true;
}

app.addEventListener('click', (e) => {
  if (view) return;
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  const { act, tab, set, value, up } = b.dataset;
  if (act) actions[act]?.(b);
  else if (tab) { ui.tab = tab; render(false); }
  else if (b.dataset.answer) { if (answerCoach(career, b.dataset.answer)) commit(false); }
  else if (up) { upgrade(career, up); commit(); }
  else if (b.dataset.step && e.detail === 0) step(b.dataset.step, Number(b.dataset.by)); // Tastatur
  else if (set === 'wax' || set === 'ski') {
    if (!Object.hasOwn(set === 'wax' ? WAX : SKI_TYPES, value)) return;
    career.service = { ...career.service, [set]: value };
    commit();
  }
  else if (set === 'racePlan' && Object.hasOwn(RACE_PLANS, value)) { career.plan = value; commit(); }
  else if (set === 'c-length') { career.length = value; commit(); }
  else if (set === 'c-difficulty') { career.difficulty = value; commit(); }
  else if (set === 'sound') { setSound(value === '1'); render(); }
  else if (set === 'assist') { ui.assist = value === '1'; localStorage.setItem('biathlon-lenkhilfe', value); render(); }
  else if (b.dataset.look) { (edit ?? draft).looks[b.dataset.look] = value; render(); }
  else if (set === 'athletePage') { ui.athletePage = value; render(false); }
  else if (set && screen === 'career') { ui[set] = value; render(); }
  else if (set) {
    draft[set] = value;
    if (set === 'klass') draft.skills = draftFor(value);
    if (set === 'gender') { Object.assign(draft, value === 'f' ? { height: 169, weight: 61 } : { height: 181, weight: 75 }); draft.looks.style = value === 'f' ? 'zopf' : 'kurz'; }
    render();
  }
});

// Fähigkeiten: gedrückt halten zählt weiter
let hold = null;
const stopHold = () => { clearTimeout(hold); hold = null; };
app.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('[data-step]');
  if (view || !b || b.disabled) return;
  const { step: key, by } = b.dataset;
  const run = (wait) => { if (step(key, Number(by))) hold = setTimeout(() => run(55), wait); };
  stopHold(); run(380);
});
for (const ev of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(ev, stopHold);

app.addEventListener('input', (e) => {
  const f = e.target.dataset?.field;
  if (!f || screen !== 'create') return;
  draft[f] = e.target.type === 'range' ? Number(e.target.value) : e.target.value;
  if (e.target.type === 'text') {
    app.querySelector('[data-act=next]').disabled = !draft.first.trim() || !draft.last.trim();
  }
  if (e.target.type === 'range') e.target.previousElementSibling.textContent = `${draft[f]} ${f === 'height' ? 'cm' : 'kg'}`;
  if (e.target.type === 'range') preview?.show(draft);
});
app.addEventListener('change', async (e) => {
  if (e.target.matches?.('[data-compare]')) {
    const table = e.target.closest('.comparison').querySelector('tbody');
    table.innerHTML = comparisonRows(result ?? career.lastRace, Number(e.target.value));
  } else if (e.target.matches?.('[data-peak]') && career.phase === 'offseason') {
    const index = Number(e.target.value);
    career.story.peak = CALENDAR[index - 1] ? index : null;
    commit();
  } else if (e.target.matches?.('[data-rival]')) {
    career.rivalId = e.target.value;
    commit();
  } else if (e.target.matches?.('[data-import]')) {
    const file = e.target.files[0];
    const data = file && check(await file.text().then(JSON.parse).catch(() => null));
    if (data) { career = data; result = null; ui.tab = 'home'; ui.home = 'today'; screen = 'career'; commit(false); } else e.target.parentElement.firstChild.textContent = 'Datei passt nicht, andere wählen';
  } else if (e.target.dataset?.field && e.target.type !== 'text') render(); // Textfelder nicht neu zeichnen, sonst geht der Fokus verloren
});

document.addEventListener('gesturestart', (e) => e.preventDefault()); // kein Zoomen mitten im Rennen
render(false);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
