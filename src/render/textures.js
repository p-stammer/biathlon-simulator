import * as THREE from '../../vendor/three.module.min.js';
import { rnd } from './geo.js';

export function canvasTexture(w, h, draw) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
export function textTexture(text, ratio, bg, fg) {
  return canvasTexture(Math.round(128 * Math.min(ratio, 8)), 128, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = 96; do { g.font = `700 ${size}px "Barlow Semi Condensed",sans-serif`; size -= 4; } while (g.measureText(text).width > w * 0.9 && size > 12);
    g.fillText(text, w / 2, h * 0.54);
  });
}
/** Nummern der Schießbahnen, Bahn 1 liegt vorne. */
export function laneTexture(lanes) {
  return canvasTexture(2048, 64, (g, w, h) => {
    g.fillStyle = '#ffd60a'; g.fillRect(0, 0, w, h); g.fillStyle = '#10192b'; g.font = '700 54px "Barlow Semi Condensed",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < lanes; i++) g.fillText(lanes - i, (1 - (lanes - 1 - i + 0.5) / lanes) * w, h * 0.55);
  });
}
/** Feines Schneekorn, damit man auch neben der Bahn Bewegung sieht. */
export function snowTexture() {
  const t = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#f7f9fd'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { const x = rnd(i) * w, y = rnd(i + 500) * h, r = 4 + rnd(i + 900) * 22; for (const dx of [0, -w, w]) for (const dy of [0, -h, h]) { const q = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); q.addColorStop(0, i % 2 ? 'rgba(255,255,255,.5)' : 'rgba(170,195,230,.16)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r); } }
    for (let i = 0; i < 500; i++) { g.fillStyle = i % 3 ? 'rgba(255,255,255,.9)' : 'rgba(140,170,215,.28)'; g.fillRect(rnd(i + 40) * w, rnd(i + 77) * h, 1.5, 1.5); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
/** Präparierte Bahn: feine Rillen, links klassische Spur, Skating-Kratzer in der Mitte, blaue Randlinien. */
export function pisteTexture(snow, edges = true) {
  const t = canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#eef5ff'; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = snow; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
    for (let x = 0; x < w; x += 4) { g.fillStyle = 'rgba(120,155,210,.105)'; g.fillRect(x, 0, 1, h); g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x + 2, 0, 1, h); }
    // Verdichtete Doppelspur und unregelmäßiger, glitzernder Neuschnee
    for (const x of [38, 51]) {
      g.fillStyle = '#7798c344'; g.fillRect(x, 0, 5, h);
      g.fillStyle = '#ffffffab'; g.fillRect(x + 4, 0, 2, h);
    }
    for (let i = 0; i < 7200; i++) {
      g.fillStyle = i % 3 ? '#ffffff7a' : '#6795bd33';
      g.fillRect(rnd(i * 5) * w, rnd(i + 8) * h, 1, 2);
    }
    g.lineWidth = 1.5;
    for (let i = 0; i < 26; i++) { const y = (i / 26) * h, sd = i % 2 ? 1 : -1, x = w / 2 + sd * (10 + rnd(i) * 135); g.strokeStyle = i % 3 ? 'rgba(255,255,255,.4)' : 'rgba(130,160,210,.23)'; for (const o of [0, -h, h]) { g.beginPath(); g.moveTo(x, y + o); g.lineTo(x + sd * 34, y + o - 74); g.stroke(); } }
    // Verdichtete Schneeränder mit leicht ungleichmäßiger Fräskante.
    for (const side of [-1, 1]) {
      const x = side < 0 ? 0 : w, width = side * -60;
      const fringe = g.createLinearGradient(x, 0, x + width, 0);
      fringe.addColorStop(0, '#6791bd66'); fringe.addColorStop(0.36, '#b8d4ed40'); fringe.addColorStop(1, '#eaf6ff00');
      g.fillStyle = fringe; g.fillRect(x, 0, width, h);
      for (let i = 0; i < 750; i++) {
        g.fillStyle = i % 4 ? '#ffffffbb' : '#97b2cd55';
        g.fillRect(x + width * rnd(7*i) ** 2, h*rnd(i+61), 1+3*rnd(i+51), 1+6*rnd(i+27));
      }
    }
    if (edges) { g.fillStyle = '#217fb7'; g.fillRect(0, 0, 6, h); g.fillRect(w - 6, 0, 6, h); }
  });
  t.wrapT = THREE.RepeatWrapping;
  return t;
}
