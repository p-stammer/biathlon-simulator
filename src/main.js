import { ATTRS, BASE_RATING, CLASSES } from './core/attributes.js';
import { applyRace, buildRace, createCareer, newSeason, standings, train, upgrade } from './core/season.js';
import { RaceView } from './ui/raceView.js';
import { athleteScreen, createScreen, draftFor, homeScreen, moreScreen, resultScreen, tableScreen } from './ui/screens.js';
import { check, clearCareer, exportCareer, loadCareer, saveCareer } from './ui/store.js';

const app = document.getElementById('app');
let career = loadCareer();
let result = null, view = null, busy = false;
const ui = { tab: 'home', plan: 'light', pool: 'fitness', table: 'total', leg: 3, assist: localStorage.getItem('biathlon-lenkhilfe') !== '0' };
const draft = { first: '', last: '', gender: 'm', nation: 'GER', klass: 'pro', height: 181, weight: 75, skills: draftFor('pro'), length: 'medium', difficulty: 'normal', looks: { hair: 'braun', headwear: 'muetze', long: false, beard: false } };

function render(keepScroll = true) {
  const y = scrollY;
  app.className = '';
  app.innerHTML = result ? resultScreen(career, result) : !career ? createScreen(draft)
    : ui.tab === 'athlete' ? athleteScreen(career) : ui.tab === 'table' ? tableScreen(career, ui.table) : ui.tab === 'more' ? moreScreen(career, ui.assist) : homeScreen(career, ui);
  scrollTo(0, keepScroll ? y : 0);
}
const commit = (scroll) => { if (career && !saveCareer(career)) console.warn('Spielstand konnte nicht gespeichert werden'); render(scroll); };

function finishRace(race) {
  view = null; busy = false;
  document.body.classList.remove('racing');
  result = applyRace(career, race);
  commit(false);
}

function startRace() {
  const race = buildRace(career, true, Number(ui.leg));
  const leader = standings(career)[0];
  document.body.classList.add('racing');
  view = new RaceView(app, race, { yellowId: leader.points.total ? leader.id : null, assist: ui.assist, onDone: finishRace });
  window.__view = view; // für automatische Tests
}

function simulate() {
  if (busy) return;
  busy = true;
  const race = buildRace(career, false, Number(ui.leg));
  app.innerHTML = '<div class="sim"><h2>Rennen läuft</h2><div class="load"><i></i></div></div>';
  const bar = app.querySelector('i');
  const tick = () => {
    if (race.fastForward(() => false, 24)) return finishRace(race);
    const all = race.teams ? race.teams.length * 4 : race.skiers.length;
    bar.style.width = `${(100 * race.skiers.filter((s) => s.state === 'done').length) / all}%`;
    setTimeout(tick, 0);
  };
  tick();
}

const actions = {
  start() { career = createCareer(draft); ui.tab = 'home'; commit(false); },
  train() { train(career, ui.plan, ui.pool); commit(false); },
  race: startRace,
  simulate,
  continue() { result = null; ui.tab = 'home'; render(false); },
  'new-season'() { newSeason(career); commit(false); },
  export() { exportCareer(career); },
  reset(button) {
    if (!button.dataset.sure) { button.dataset.sure = '1'; button.textContent = 'Wirklich? Alter Spielstand wird gelöscht'; return; }
    clearCareer(); career = null; render(false);
  },
};

function step(key, by) {
  const left = CLASSES[draft.klass].points - ATTRS.reduce((s, a) => s + draft.skills[a.key] - BASE_RATING, 0);
  const next = draft.skills[key] + by;
  if (next < BASE_RATING || next > CLASSES[draft.klass].cap || (by > 0 && left <= 0)) return false;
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
  else if (up) { upgrade(career, up); commit(); }
  else if (b.dataset.step && e.detail === 0) step(b.dataset.step, Number(b.dataset.by)); // Tastatur
  else if (set === 'c-length') { career.length = value; commit(); }
  else if (set === 'c-difficulty') { career.difficulty = value; commit(); }
  else if (set === 'assist') { ui.assist = value === '1'; localStorage.setItem('biathlon-lenkhilfe', value); render(); }
  else if (set && career) { ui[set] = value; render(); }
  else if (set === 'hair' || set === 'headwear' || set === 'long') { draft.looks[set] = set === 'long' ? value === '1' : value; render(); }
  else if (set) {
    draft[set] = value;
    if (set === 'klass') draft.skills = draftFor(value);
    if (set === 'gender') { Object.assign(draft, value === 'f' ? { height: 169, weight: 61 } : { height: 181, weight: 75 }); draft.looks.long = value === 'f'; }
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
  if (!f || career) return;
  draft[f] = e.target.type === 'range' ? Number(e.target.value) : e.target.value;
  if (e.target.type === 'text') {
    const left = CLASSES[draft.klass].points - ATTRS.reduce((s, a) => s + draft.skills[a.key] - BASE_RATING, 0);
    app.querySelector('[data-act=start]').disabled = left > 0 || !draft.first.trim() || !draft.last.trim();
  }
  if (e.target.type === 'range') e.target.previousElementSibling.textContent = `${draft[f]} ${f === 'height' ? 'cm' : 'kg'}`;
});
app.addEventListener('change', async (e) => {
  if (e.target.matches?.('[data-import]')) {
    const file = e.target.files[0];
    const data = file && check(await file.text().then(JSON.parse).catch(() => null));
    if (data) { career = data; ui.tab = 'home'; commit(false); } else e.target.parentElement.firstChild.textContent = 'Datei passt nicht, andere wählen';
  } else if (e.target.dataset?.field && e.target.type !== 'text') render(); // Textfelder nicht neu zeichnen, sonst geht der Fokus verloren
});

document.addEventListener('gesturestart', (e) => e.preventDefault()); // kein Zoomen mitten im Rennen
render(false);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
