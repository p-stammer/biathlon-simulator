import { courseTrack } from '../core/track.js';
import { VENUES } from '../data/venues.js';

/** Grundriss der Runde, eingepasst in w × h. Liefert [x, y] je Stützpunkt. */
export function outline(track, w, h, pad) {
  const xs = [...track.x], ys = [...track.z].map((z) => -z);
  // Längere Seite waagerecht legen, damit die Karte gut ins Format passt
  const range = (a) => Math.max(...a) - Math.min(...a);
  let X = xs, Y = ys;
  if ((range(ys) > range(xs)) !== (h > w)) { X = ys.map((y) => -y); Y = xs; }
  const k = Math.min((w - 2 * pad) / range(X), (h - 2 * pad) / range(Y)), x0 = Math.min(...X), y0 = Math.min(...Y);
  const dx = (w - range(X) * k) / 2, dy = (h - range(Y) * k) / 2;
  return X.map((x, i) => [dx + (x - x0) * k, dy + (Y[i] - y0) * k]);
}

export const slopeColor = (g) => (g > 0.045 ? '#ff7583' : g < -0.045 ? '#53bfff' : '#e2edfa');

const f = (n) => n.toFixed(1);
const percent = (grade) => (grade * 100).toFixed(1).replace('.', ',') + ' %';
const km = (distance) => (distance / 1000).toFixed(2).replace('.', ',');

function pieces(t, at) {
  let out = '', from = 0;
  for (let i = 1; i <= t.n; i++) if (i === t.n || slopeColor(t.grade[i]) !== slopeColor(t.grade[from])) {
    const line = [];
    for (let k = from; k <= i; k++) line.push(at(k).map(f).join(','));
    out += `<polyline points="${line.join(' ')}" stroke="${slopeColor(t.grade[from])}"/>`; from = i;
  }
  return out;
}

// Gleicher vertikaler Maßstab auf den kurzen Strecken, auch auf der Minikarte.
export function elevationScale(t) {
  const lo = Math.min(...t.y), hi = Math.max(...t.y);
  return { lo, span: Math.max(hi - lo, t.shortProfile ? 14 : 1) };
}

export function elevation(key, scale, compact = false) {
  const t = courseTrack(VENUES[key], scale), { lo, span } = elevationScale(t);
  const { climbs, gain, steepest } = t.terrain;
  const count = climbs.length === 1 ? '1 Anstieg' : `${climbs.length} Anstiege`;
  const pt = (i) => [8 + (i / t.n) * 324, 94 - ((t.y[i % t.n] - lo) / span) * 64];
  const points = Array.from({ length: t.n + 1 }, (_, i) => pt(i).map(f).join(',')).join(' ');
  const flags = climbs.map((hill, i) => {
    const [x, y] = pt(Math.round(hill.end / t.step));
    return `<g transform="translate(${f(x)} ${f(y)})"><path d="M0 -3V-17" stroke="#ff8995" stroke-width="2"/>
      <circle cy="-18" r="10" fill="#ff8995"/><text y="-13">${i + 1}</text></g>`;
  }).join('');
  return `<figure class="elevation">
    <figcaption><b>${count}</b><span>↗ ${Math.round(gain)} hm</span><span>max. ${percent(steepest)}</span></figcaption>
    <svg viewBox="0 0 340 104" role="img" aria-label="Höhenprofil pro Runde in ${VENUES[key].name}">
      <path d="M8 32H332 M8 64H332 M8 96H332" stroke="#314761" stroke-dasharray="3 4"/>
      <polygon fill="#53bfff29" points="8,99 ${points} 332,99"/>${pieces(t, pt)}${flags}</svg>
    ${compact ? '' : climbs.map(({ start, end, rise, max }, i) => `<p><b>${i + 1}</b><span>${Math.round(end - start)} m lang</span><span>+${f(rise).replace('.', ',')} hm</span><strong>${percent(max)}</strong></p>`).join('')}
  </figure>`;
}

/** Karte mit Höhenprofil für die Rennvorschau. */
export function courseMap(key, scale = 1, laps = 1) {
  const t = courseTrack(VENUES[key], scale), W = 340, H = 210, pts = outline(t, W, H, 30);
  const p = (s) => pts[Math.round(t.wrap(s) / t.step) % t.n], away = (s, r, wide) => { // neben die Strecke, nach außen
    const [x, y] = p(s), cx = W / 2, cy = H / 2, l = Math.hypot(x - cx, y - cy) || 1; return [x + ((x - cx) / l) * wide, y + ((y - cy) / l) * r];
  };
  const mark = (s, label) => { const [x, y] = p(s), [a, b] = away(s, 18, label.length * 4 + 14); return `<circle cx="${f(x)}" cy="${f(y)}" r="5" fill="#53f2d3" stroke="#051b32" stroke-width="2"/><text x="${f(Math.min(W - 30, Math.max(30, a)))}" y="${f(Math.min(H - 4, Math.max(12, b + 4)))}">${label}</text>`; };
  const arrow = p(t.length * 0.12), ahead = p(t.length * 0.12 + 6), rot = (Math.atan2(ahead[1] - arrow[1], ahead[0] - arrow[0]) * 180) / Math.PI;
  return `<figure class="course"><dl>
    <div><dt>Pro Runde</dt><dd>${km(t.length)} km</dd></div>
    <div><dt>${laps} Runden</dt><dd>${km(t.length * laps)} km</dd></div>
    <div><dt>Gesamtanstieg</dt><dd>${Math.round(t.terrain.gain * laps)} hm</dd></div>
    </dl><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Streckenkarte ${VENUES[key].name}"><polyline points="${[...pts, pts[0]].map((q) => q.map(f).join(',')).join(' ')}" class="bed"/><g class="way">${pieces(t, (k) => pts[k % t.n])}</g>
    <path d="M-6,-6L7,0L-6,6Z" fill="#53f2d3" stroke="#051b32" stroke-width="1.5" transform="translate(${f(arrow[0])},${f(arrow[1])}) rotate(${f(rot)})"/>${mark(0, 'Stadion')}${mark(t.length / 3, 'Zeit 1')}${mark((2 * t.length) / 3, 'Zeit 2')}</svg>
    <figcaption><i style="background:#ff7583"></i>Anstieg <i style="background:#53bfff"></i>Abfahrt <i style="background:#e2edfa"></i>Flach</figcaption></figure><h3>Höhenprofil pro Runde</h3>${elevation(key, scale)}`;
}
