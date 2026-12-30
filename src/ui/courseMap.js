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

export const slopeColor = (g) => (g > 0.045 ? '#d6173a' : g < -0.045 ? '#0a47c2' : '#10192b');

/** Karte mit Höhenprofil für die Rennvorschau. */
export function courseMap(key, scale = 1) {
  const t = courseTrack(VENUES[key], scale), W = 340, H = 210, pts = outline(t, W, H, 30), f = (n) => n.toFixed(1);
  const pieces = (at) => { // gleiche Farbe zusammenfassen
    let out = '', from = 0;
    for (let i = 1; i <= t.n; i++) if (i === t.n || slopeColor(t.grade[i]) !== slopeColor(t.grade[from])) {
      const line = []; for (let k = from; k <= i; k++) line.push(at(k).map(f).join(','));
      out += `<polyline points="${line.join(' ')}" stroke="${slopeColor(t.grade[from])}"/>`; from = i;
    }
    return out;
  };
  const p = (s) => pts[Math.round(t.wrap(s) / t.step) % t.n], away = (s, r, wide) => { // neben die Strecke, nach außen
    const [x, y] = p(s), cx = W / 2, cy = H / 2, l = Math.hypot(x - cx, y - cy) || 1; return [x + ((x - cx) / l) * wide, y + ((y - cy) / l) * r];
  };
  const mark = (s, label) => { const [x, y] = p(s), [a, b] = away(s, 18, label.length * 4 + 14); return `<circle cx="${f(x)}" cy="${f(y)}" r="5" fill="#ffd60a" stroke="#10192b" stroke-width="2"/><text x="${f(Math.min(W - 30, Math.max(30, a)))}" y="${f(Math.min(H - 4, Math.max(12, b + 4)))}">${label}</text>`; };
  const lo = Math.min(...t.y), hi = Math.max(...t.y), pt = (i) => [6 + (i / t.n) * (W - 12), 54 - ((t.y[i % t.n] - lo) / (hi - lo)) * 42];
  const arrow = p(t.length * 0.12), ahead = p(t.length * 0.12 + 6), rot = (Math.atan2(ahead[1] - arrow[1], ahead[0] - arrow[0]) * 180) / Math.PI;
  return `<figure class="course"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Streckenkarte ${VENUES[key].name}"><polyline points="${[...pts, pts[0]].map((q) => q.map(f).join(',')).join(' ')}" class="bed"/><g class="way">${pieces((k) => pts[k % t.n])}</g>
    <path d="M-6,-6L7,0L-6,6Z" fill="#ffd60a" stroke="#10192b" stroke-width="1.5" transform="translate(${f(arrow[0])},${f(arrow[1])}) rotate(${f(rot)})"/>${mark(0, 'Stadion')}${mark(t.length / 3, 'Zeit 1')}${mark((2 * t.length) / 3, 'Zeit 2')}</svg>
    <svg viewBox="0 0 ${W} 60" aria-hidden="true"><g class="way">${pieces(pt)}</g></svg>
    <figcaption><i style="background:#d6173a"></i>Anstieg <i style="background:#0a47c2"></i>Abfahrt <i style="background:#10192b"></i>flach. Höhenunterschied ${Math.round(hi - lo)} m, ${(t.length / 1000).toFixed(2).replace('.', ',')} km je Runde.</figcaption></figure>`;
}
