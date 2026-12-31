import { markShot, ZONE } from '../core/shooting.js';
import { RangeGame } from '../shooting/range.js';
import { RaceAudio } from './audio.js';

const positions = { prone: 'Liegend', standing: 'Stehend' };
const timing = { early: 'Früh', late: 'Spät', free: 'Ohne Halt', calm: 'Ruhig' };
const seconds = (t) => t.toFixed(1).replace('.', ',') + ' s';

// Ein Schuss je Bild, auch bei Nachladern. Weite Fehlschüsse zeigen am Rand die Richtung.
export function shotPlot(position, impacts) {
  const radius = 30 * ZONE[position];
  return `<div class="impacts">${impacts.map(({ x, y, hit, timing: phase, target }) => {
    const distance = Math.hypot(x, y);
    const color = hit ? 'var(--blue)' : 'var(--red)';
    const marker = distance > 1.4
      ? `<path d="M47 0 36 -8V8Z" transform="rotate(${Math.atan2(y, x) * 180 / Math.PI})" fill="${color}"/>`
      : `<circle cx="${x * 30}" cy="${y * 30}" r="6" stroke="#081a2e" stroke-width="2" fill="${color}"/>`;
    return `<div><svg viewBox="-50 -50 100 100" role="img" aria-label="Scheibe ${Number(target) + 1}, ${hit ? 'Treffer' : 'Fehler'}">
      <circle r="49" fill="#c6d6e5"/><circle r="30" fill="#081a2e"/>
      <circle r="${radius}" fill="none" stroke="#fff" stroke-width="2"/>${marker}</svg>
      <small>${timing[phase] ?? ''}</small></div>`;
  }).join('')}</div>`;
}

function feedback(impacts, wind) {
  const misses = impacts.filter((s) => !s.hit);
  if (!misses.length) return 'Alle fünf Scheiben getroffen. Probiere die Serie mit höherem Puls oder stärkerem Wind.';
  const most = (test) => misses.filter(test).length > misses.length / 2;
  if (most((s) => s.timing === 'free')) return 'Halte zum Zielen den Finger auf dem Bild. So hältst du auch die Luft an.';
  if (most((s) => s.timing === 'late')) return 'Du hältst oft zu lange die Luft an. Lass kurz los und setze neu an.';
  if (most((s) => s.timing === 'early')) return 'Warte nach dem Auflegen, bis der Atembalken grün wird.';
  if (wind && most((s) => s.x * wind > 0 && Math.abs(s.x) > Math.abs(s.y))) return 'Die meisten Fehler liegen in Windrichtung. Halte etwas weiter gegen den Wind.';
  return 'Der weiße Ring markiert die Trefferzone. Ziehe den gelben Punkt zur Mitte und löse im ruhigen Moment aus.';
}

export function practice(root, athlete, position, onExit) {
  const config = { position, pulse: 120, wind: 0 };
  const labels = () => `${positions[config.position]} · Puls ${config.pulse} · ${config.wind ? 'Wind ' + (config.wind > 0 ? '→ ' : '← ') + Math.abs(config.wind) + '/5' : 'Windstill'}`;
  const header = (title) => `<header class="hero setup"><button class="back" data-exit aria-label="Zurück">←</button><h1>${title}</h1></header>`;
  const setup = () => {
    const choices = (key, values) => `<div class="seg">${values.map(([value, name]) =>
      `<button data-config="${key}" value="${value}" aria-pressed="${config[key] === value}">${name}</button>`).join('')}</div>`;
    root.innerHTML = header('Schießstand') + `<section class="drill">
      <p class="eyebrow">Freies Training · 5 Schuss</p>
      <h2>${athlete ? 'Mit deinen Fähigkeiten' : 'Trainingsprofil · Routinier'}</h2>
      <p class="hint">Du kannst beliebig oft üben. Das Training hat keinen Einfluss auf deine Karriere.</p>
      <h3>Anschlag</h3>${choices('position', Object.entries(positions))}
      <h3>Puls <small>bleibt konstant</small></h3>${choices('pulse', [[120,'120'],[155,'155'],[185,'185']])}
      <h3>Seitenwind</h3>${choices('wind', [[-5,'← 5'],[-2,'← 2'],[0,'Still'],[2,'2 →'],[5,'5 →']])}
      </section><section class="drill-help"><h2>So zielst du</h2>
        <p>Ziehe das Visier mit einem Finger. Halte den Finger auf dem Bild, bis der Atembalken grün ist. Drücke mit dem anderen Daumen den Abzug.</p>
        <p class="hint">Am Computer mit gedrückter Maustaste zielen und mit der Leertaste schießen.</p>
      </section><footer class="bar"><button class="main" data-start>Serie starten</button></footer>`;
    for (const b of root.querySelectorAll('[data-config]')) b.onclick = () => {
      const key = b.dataset.config;
      config[key] = key === 'position' ? b.value : Number(b.value);
      for (const option of b.parentElement.children) option.setAttribute('aria-pressed', option === b);
    };
    root.querySelector('[data-start]').onclick = start;
    root.querySelector('[data-exit]').onclick = onExit;
    scrollTo(0, 0);
  };
  const finish = (series) => {
    const hits = series.hits.filter(Boolean).length;
    root.innerHTML = header('Trefferbild') + `<section class="drill">
      <p class="eyebrow">${labels()}</p><h2>${hits} von 5 getroffen · ${seconds(series.leaveAt)}</h2>
      ${shotPlot(config.position, series.impacts)}
      <p class="hint">Der weiße Ring zeigt die Trefferzone. Ein Pfeil markiert einen Schuss außerhalb des Bildes.</p>
      <h3>Dein Rhythmus</h3>
      <p>${series.impacts.filter((s) => s.timing === 'calm').length} von 5 Schüssen im ruhigen Atemfenster.</p>
      <p class="news">${feedback(series.impacts, config.wind)}</p></section>
      <footer class="bar"><button data-setup>Anpassen</button><button class="main" data-start>Nochmal</button></footer>`;
    root.querySelector('[data-setup]').onclick = setup;
    root.querySelector('[data-start]').onclick = start;
    root.querySelector('[data-exit]').onclick = onExit;
  };
  const start = () => {
    scrollTo(0, 0);
    document.body.classList.add('racing');
    root.className = 'race practice';
    root.innerHTML = `<div class="shoot"><canvas></canvas><button class="trigger" disabled>Abzug</button>
      <div class="ticker">${positions[config.position]} · <span></span></div></div>
      <button class="stop-drill">Abbrechen</button>`;
    const series = { position: config.position, pressure: 0, wind: config.wind / 5,
      shots: [], hits: Array(5).fill(false), spares: 0, leaveAt: null };
    const skier = { athlete: athlete ?? { skills: { prone: 70, standing: 70, shootSpeed: 70, nerves: 70 } }, pulse: config.pulse, series };
    const audio = new RaceAudio();
    let elapsed = 0, last = performance.now(), raf;
    const session = {
      fire(sk, target, hit) {
        if (markShot(sk.series, target, hit)) series.leaveAt = elapsed;
        audio.event('shot', hit);
      },
    };
    const game = new RangeGame({ canvas: root.querySelector('canvas'), trigger: root.querySelector('.trigger'), race: session, skier });
    const css = getComputedStyle(root);
    game.inset = 54 + (parseFloat(css.getPropertyValue('--sat')) || 0);
    game.insetBottom = parseFloat(css.getPropertyValue('--sab')) || 0;
    const timer = root.querySelector('.ticker span');
    const stop = () => {
      cancelAnimationFrame(raf);
      game.destroy();
      audio.dispose();
      document.body.classList.remove('racing');
      root.className = '';
    };
    root.querySelector('.stop-drill').onclick = () => { stop(); setup(); };
    const frame = (now) => {
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
      elapsed += dt;
      last = now;
      game.update(dt);
      timer.textContent = seconds(series.leaveAt ?? elapsed);
      if (series.leaveAt != null && elapsed >= series.leaveAt + 0.8) { stop(); finish(series); return; }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  };
  setup();
}
