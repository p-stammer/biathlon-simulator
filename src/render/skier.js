import * as THREE from '../../vendor/three.module.min.js';
import { ball, box, lathe, merge, paint, part, tube } from './geo.js';
import { looksOf } from './looks.js';

/**
 * Low-Poly-Athlet mit echten Gelenken. Jede Haltung beschreibt nur, wo Becken, Hände und Füße sind,
 * Knie und Ellbogen ergeben sich daraus (Zwei-Knochen-IK). So lassen sich Haltungen weich überblenden.
 * Koordinaten: vorne ist -z, rechts +x, Füße bei y = 0.
 */
const material = new THREE.MeshPhongMaterial({ vertexColors: true, specular: '#20262f', shininess: 22 }); // weiche Flächen, leichter Glanz wie Rennanzug
const THIGH = 0.44, SHIN = 0.43, UPPER = 0.29, FORE = 0.27, SPINE = 0.5, DARK = '#1b1f2a';

const outer = (x, z) => x > 0.78 * Math.hypot(x, z); // Streifen an der Außenseite

function torsoGeo(l) {
  const suit = (x, y, z) => {
    if (y > 0.545) return DARK; // Kragen
    if (y > 0.45 && y < 0.505) return l.trim; // Schulterpasse
    if (outer(Math.abs(x), z)) return l.trim; // Seitenstreifen
    if (y < 0.06) return l.legs;
    return l.suit;
  };
  return merge([
    part(lathe([[0.001, -0.04], [0.09, -0.035], [0.146, -0.01], [0.15, 0.03], [0.145, 0.06], [0.139, 0.12], [0.148, 0.19], [0.164, 0.26], [0.182, 0.33], [0.19, 0.39], [0.186, 0.45], [0.168, 0.485], [0.13, 0.515], [0.08, 0.535], [0.062, 0.545], [0.058, 0.6]], 28), suit, [0, 0, 0], [0, 0, 0], [1.12, 1, 0.72]),
    // Tragegurte über den Schultern, Schnallen und hoher Stehkragen
    ...[-1, 1].flatMap((side) => [
      part(new THREE.TorusGeometry(0.115, 0.016, 6, 12, Math.PI), '#111f32', [side * 0.117, 0.408, 0], [0, Math.PI / 2, 0], [1, 1, 1.28]),
      ...[-1, 1].map((sign) => part(box(0.036, 0.21, 0.024), '#17243a', [side * 0.13, 0.33, sign * 0.115], [sign * -0.07, 0, side * 0.1])),
      part(box(0.043, 0.032, 0.027), '#92a4b9', [side * 0.127, 0.392, -0.118]),
    ]),
    part(tube(0.077, 0.092, 0.086, 20), l.suit, [0, 0.55, 0]),
    part(tube(0.078, 0.078, 0.012, 20), l.trim, [0, 0.59, 0]),
    part(tube(0.152, 0.152, 0.035, 28), DARK, [0, 0.07, 0], [0, 0, 0], [1.12, 1, 0.73]),
  ]);
}
const pelvisGeo = (l) => merge([part(ball(0.142, 3), l.legs, [0, -0.01, 0], [0, 0, 0], [1.1, 0.8, 0.82])]);
const thighGeo = (l) => merge([part(lathe([[0.001, 0.05], [0.082, 0.04], [0.094, -0.06], [0.092, -0.13], [0.081, -0.23], [0.066, -0.33], [0.058, -0.4], [0.056, -THIGH], [0.001, -THIGH - 0.045]], 20), (x, y, z) => (y < -0.38 + z ? DARK : outer(Math.abs(x), z) && y < -0.06 ? l.trim : y < -0.27 + z ? l.suit : l.legs))]);
const shinGeo = (l) => merge([part(lathe([[0.001, 0.05], [0.04, 0.042], [0.056, 0.02], [0.057, -0.04], [0.063, -0.11], [0.058, -0.19], [0.046, -0.28], [0.038, -0.36], [0.036, -0.4], [0.001, -0.41]], 20), (x, y, z) => (y < -0.30 || y > -0.025 ? DARK : y < -0.19 ? l.trim : l.legs))]);
const skiGeo = (l) => merge([
  part(ball(0.052, 2), l.skis === '#ffffff' ? DARK : '#eef2f8', [0, 0.07, -0.085], [0, 0, 0], [0.95, 0.82, 1.35]), part(ball(0.054, 2), l.skis === '#ffffff' ? DARK : '#eef2f8', [0, 0.08, 0.025], [0, 0, 0], [0.9, 0.95, 1.3]),
  part(tube(0.05, 0.053, 0.15, 14), DARK, [0, 0.155, 0.035], [0.06, 0, 0]), part(tube(0.053, 0.053, 0.03, 14), l.trim, [0, 0.2, 0.035], [0.06, 0, 0]),
  part(box(0.103, 0.021, 0.105), DARK, [0, 0.105, -0.045], [-0.28, 0, 0]),
  part(box(0.099, 0.014, 0.023), l.trim, [0, 0.117, -0.052], [-0.28, 0, 0]),
  part(box(0.094, 0.018, 0.27), l.trim, [0, 0.03, -0.02]),
  part(box(0.048, 0.016, 1.62), (x, y, z) => (z < -0.45 || z > 0.55 ? '#ffffff' : l.skis), [0, 0.012, -0.08]),
  ...[-1, 1].flatMap((side) => [0, 1, 2].map((i) => part(box(0.048, 0.002, 0.035), i === 1 ? DARK : '#ffffff', [0, 0.021, side * (0.54 + 0.06 * i)]))),
  part(box(0.044, 0.014, 0.15), l.skis, [0, 0.032, -0.96], [0.33, 0, 0]),
]);
const upperGeo = (l) => merge([part(lathe([[0.001, 0.059], [0.043, 0.046], [0.062, 0.021], [0.069, -0.03], [0.062, -0.11], [0.05, -0.2], [0.045, -UPPER], [0.001, -UPPER - 0.035]], 16), (x, y, z) => (y < -0.2 ? DARK : y > -0.035 ? l.suit : outer(Math.abs(x), z) ? l.trim : l.suit))]);
const foreGeo = (l) => merge([
  part(lathe([[0.001, 0.035], [0.042, 0.015], [0.047, -0.04], [0.042, -0.12], [0.033, -FORE + 0.05], [0.001, -FORE + 0.03]], 16), (x, y) => (y < -0.17 ? l.trim : l.suit)),
  part(tube(0.038, 0.034, 0.05, 14), l.trim === '#ffffff' ? l.suit : l.trim, [0, -FORE + 0.06, 0]),
  part(ball(0.045, 2), DARK, [0, -FORE + 0.005, 0], [0, 0, 0], [0.85, 1.2, 1]), part(ball(0.02, 1), DARK, [0, -FORE + 0.01, -0.04], [0, 0, 0], [0.9, 1.5, 0.9]),
]);
const poleGeo = (l) => merge([
  part(tube(0.018, 0.018, 0.13, 6), DARK, [0, 0, 0]), part(tube(0.0095, 0.008, 1.55, 7), (x, y) => (y > 0.3 ? DARK : l.poles), [0, -0.79, 0]), part(tube(0.012, 0.035, 0.03, 6), DARK, [0, -POLE + 0.01, 0]),
]);
/** Kleinkaliber, Lauf nach -z. */
const rifleGeo = () => merge([
  part(tube(0.011, 0.012, 0.52, 6), '#2a2e38', [0, 0.02, -0.42], [Math.PI / 2, 0, 0]), part(box(0.045, 0.055, 0.44), '#8a5630', [0, -0.012, -0.12]),
  part(box(0.04, 0.12, 0.05), '#8a5630', [0, -0.07, 0.07], [0.35, 0, 0]), part(box(0.042, 0.1, 0.2), '#8a5630', [0, -0.03, 0.22]), part(box(0.046, 0.125, 0.025), DARK, [0, -0.035, 0.33]),
  part(tube(0.016, 0.016, 0.05, 6), DARK, [0, 0.055, 0.0], [Math.PI / 2, 0, 0]), part(tube(0.017, 0.017, 0.04, 6), DARK, [0, 0.045, -0.66], [Math.PI / 2, 0, 0]),
  part(box(0.054, 0.034, 0.23), '#344259', [0, 0.018, -0.1]),
  part(box(0.05, 0.03, 0.14), '#1f2938', [0, 0.036, 0.225]),
  part(box(0.046, 0.014, 0.27), '#e4ad62', [0, -0.016, -0.19]),
  part(box(0.03, 0.07, 0.16), '#d8dce4', [0, -0.055, -0.13]),
]);

/** Zu ähnliche Farben: Ein blondes Haar mit gelbem Band sähe aus wie ein Helm. */
const near = (a, b) => { const p = new THREE.Color(a), q = new THREE.Color(b); return Math.hypot(p.r - q.r, p.g - q.g, p.b - q.b) < 0.5; };

function headGeo(l) {
  const hy = 0.155, hz = -0.025;
  // Das Kinn bleibt beim schmaler werdenden Unterkiefer vorn.
  const face = lathe([[0.001, -0.15], [0.042, -0.143], [0.077, -0.112], [0.106, -0.047], [0.115, -0.01], [0.12, 0.043], [0.114, 0.085], [0.091, 0.122], [0.055, 0.148], [0.001, 0.16]], 24);
  const a = face.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const z = a.getZ(i), y = a.getY(i);
    a.setZ(i, z - Math.max(0, -y - 0.024) ** 2 * 4.7 - (z < 0 ? Math.abs(a.getX(i)) * 0.14 : 0));
  }
  face.computeVertexNormals();
  const parts = [
    part(face, l.skin, [0, hy, hz], [0, 0, 0], [0.96, 1, 1.07]),
    part(lathe([[0.001,-0.02],[0.021,-0.012],[0.017,0.008],[0.01,0.055]], 8), l.skin, [0, hy - 0.03, hz - 0.14], [0.38, 0, 0]),
    part(ball(0.026), l.skin, [-0.118, hy, hz + 0.01]), part(ball(0.026), l.skin, [0.118, hy, hz + 0.01]),
  ];
  const hair = (geo, at, rot, scale) => parts.push(part(geo, l.hair, [at[0], hy + at[1], hz + at[2]], rot, scale));
  const bald = l.style === 'glatze', hat = l.headwear === 'muetze' || l.headwear === 'kappe';
  // Augen, Brauen
  if (!l.lens) for (const side of [-1, 1]) {
    const x = side * 0.047;
    parts.push(
      part(ball(0.021), '#f1efdf', [x, hy + 0.008, hz - 0.122], [0, -side * 0.32, 0], [1.12, 0.51, 0.46]),
      part(ball(0.01), '#283748', [x, hy + 0.008, hz - 0.13], [0, 0, 0], [0.94, 1, 0.55]),
      part(ball(0.003), '#ffffff', [x - 0.003, hy + 0.011, hz - 0.135]),
      part(box(0.052, 0.01, 0.011), '#453027', [x, hy + 0.033, hz - 0.125], [0, -side * 0.31, side * 0.14]));
  }
  if (!bald) {
    if (hat) hair(ball(0.135, 3), [0, -0.02, 0.045], [0, 0, 0], [0.98, 0.9, 0.95]);
    else hair(ball(0.141, 3), [0, 0.03, 0.042], [0, 0, 0], [0.98, 1.06, 0.98]);
  }
  if (!bald && !hat) hair(ball(0.128, 2), [0, 0.09, -0.01], [0.16, 0, 0], [1.01, 0.79, 1.07]);
  if (l.style === 'kurz' && !hat) {
    for (let i = -2; i <= 2; i++) hair(ball(0.055, 0), [i * 0.043, 0.162 - i * i * 0.008, -0.025], [0.2, 0.4, -0.35], [0.86, 1, 1.65]);
  } else if (l.style === 'locken') {
    const spots = [[-0.12, 0.02, 0.03], [0.12, 0.02, 0.03], [-0.08, -0.03, 0.11], [0.08, -0.03, 0.11], [0, 0, 0.14]];
    if (!hat) spots.push([-0.07, 0.13, -0.05], [0.07, 0.13, -0.05], [0, 0.16, 0.03], [-0.1, 0.1, 0.06], [0.1, 0.1, 0.06], [0, 0.1, 0.12]);
    for (const at of spots) hair(ball(0.06), at);
  } else if (l.style === 'lang') {
    hair(tube(0.135, 0.115, 0.34, 8), [0, -0.14, 0.075], [-0.1, 0, 0], [1, 1, 0.55]);
  } else if (l.style === 'zopf') {
    hair(ball(0.05), [0, 0.03, 0.17]); hair(tube(0.05, 0.02, 0.34, 5), [0, -0.12, 0.21], [-0.25, 0, 0]);
  } else if (l.style === 'dutt') {
    hair(ball(0.072), [0, hat ? -0.05 : 0.11, 0.16]);
  } else if (l.style === 'zoepfe') {
    for (const x of [-1, 1]) { hair(tube(0.036, 0.03, 0.32, 5), [x * 0.125, -0.19, 0.03], [0, 0, x * 0.12]); hair(ball(0.034), [x * 0.145, -0.36, 0.03]); }
  }
  if (l.headwear === 'muetze') {
    parts.push(part(lathe([[0.155, 0], [0.156, 0.05], [0.142, 0.1], [0.108, 0.145], [0.06, 0.17], [0.001, 0.178]], 28), (x, y) => (Math.abs(y - 0.075) < 0.014 ? l.trim : l.suit), [0, hy + 0.05, hz + 0.01]), part(tube(0.16, 0.16, 0.05, 28), l.trim, [0, hy + 0.062, hz + 0.01]), part(ball(0.045), l.trim, [0, hy + 0.215, hz + 0.01]));
  } else if (l.headwear === 'stirnband') {
    parts.push(part(tube(0.149, 0.152, 0.062, 28), near(l.trim, l.hair) || l.trim === '#ffffff' ? (near(l.suit, l.hair) ? '#ffffff' : l.suit) : l.trim, [0, hy + 0.082, hz + 0.004]));
    for (let i = -1; i <= 1; i++) parts.push(part(box(0.011, 0.032, 0.005), near(l.trim, '#ffffff') ? l.trim : DARK, [i * 0.018, hy + 0.083, hz - 0.148], [0, 0, 0.33]));
  } else if (l.headwear === 'kappe') {
    parts.push(part(ball(0.153, 3), l.suit, [0, hy + 0.07, hz + 0.01], [0, 0, 0], [1, 0.72, 1]), part(box(0.2, 0.02, 0.13), l.trim, [0, hy + 0.06, hz - 0.18]));
  }
  if (l.beard === 'kurz' || l.beard === 'lang') hair(ball(0.102), [0, -0.085, -0.045], [0, 0, 0], [1, 0.62, 0.98]);
  if (l.beard === 'lang') hair(tube(0.085, 0.03, 0.2, 6), [0, -0.19, -0.075], [0.12, 0, 0], [1, 1, 0.6]);
  if (l.beard === 'schnauzer') { hair(box(0.065, 0.028, 0.04), [-0.03, -0.062, -0.125], [0, 0, 0.25]); hair(box(0.065, 0.028, 0.04), [0.03, -0.062, -0.125], [0, 0, -0.25]); }
  if (l.beard === 'kinn') hair(ball(0.045), [0, -0.135, -0.085], [0, 0, 0], [0.9, 1.1, 0.9]);
  if (l.beard !== 'schnauzer') parts.push(part(ball(0.03), '#83453f', [0, hy - 0.076, hz - (l.beard === 'lang' || l.beard === 'kurz' ? 0.144 : 0.127)], [0, 0, 0], [1, 0.134, 0.25]));
  if (l.lens) {
    // Facettierte Spiegelscheibe mit Nasenausschnitt und hellem Horizont.
    const tint = new THREE.Color(l.lens), snow = new THREE.Color('#fff7e2');
    const glass = new THREE.CylinderGeometry(0.15, 0.143, 0.084, 22, 6, true, Math.PI - 1.15, 2.3);
    const v = glass.attributes.position;
    for (let i = 0; i < v.count; i++) {
      const x = Math.abs(v.getX(i)), y = v.getY(i);
      const notch = Math.max(0, 1 - x / 0.034) * 0.024 + Math.max(0, x - 0.085) * 0.52;
      v.setY(i, y + notch * (0.5 - y / 0.084));
    }
    const colors = new Float32Array(v.count * 3);
    for (let i = 0; i < v.count; i++) {
      const row = Math.floor(i / 23);
      const shine = Math.exp(-(((v.getX(i) + 0.064 - v.getY(i) * 0.65) / 0.016) ** 2));
      const color = tint.clone().multiplyScalar([0.06, 0.19, 0.52, 1.3, 0.88, 0.61, 0.23][row]);
      color.lerp(snow, (row === 3 ? 0.36 : 0) + shine * 0.58).toArray(colors, i * 3);
    }
    glass.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(part(glass, '#fff', [0, hy + 0.006, hz], [0, 0, 0], [1, 1, 1.105]));
    for (const side of [-1, 1]) parts.push(part(box(0.015, 0.025, 0.144), DARK, [side * 0.137, hy + 0.03, hz - 0.004]));
  }
  return merge(parts);
}

const numberCache = new Map();
/** Startnummer als kleine Textur, hinten und vorne auf dem Leibchen. */
function numberMaterial(n, color) {
  const key = `${n}${color}`;
  if (!numberCache.has(key)) {
    const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), g = c.getContext('2d');
    g.fillStyle = color; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#0a2947'; g.fillRect(0, 0, 128, 15); g.fillStyle = '#11c8bc'; g.fillRect(0, 113, 128, 15);
    g.fillStyle = '#ffffff'; g.font = '700 13px "Barlow Semi Condensed",sans-serif'; g.textAlign = 'center';
    g.fillText('B I A T H L O N', 64, 12);
    g.fillStyle = '#10192b'; g.font = '700 80px "Barlow Semi Condensed",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(n, 64, 70);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    numberCache.set(key, new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide }));
  }
  return numberCache.get(key);
}

const figures = new Map();
const figureKey = (a) => `${a.id}|${a.nation}|${a.gender}|${a.height}|${a.weight}|${JSON.stringify(a.looks ?? '')}`;
/** Jedes Aussehen nur einmal bauen. */
function figure(athlete) {
  const key = figureKey(athlete);
  if (!figures.has(key)) {
    const l = looksOf(athlete);
    figures.set(key, { l, geo: { torso: torsoGeo(l), pelvis: pelvisGeo(l), head: headGeo(l), thigh: thighGeo(l), shin: shinGeo(l), ski: skiGeo(l), upper: upperGeo(l), fore: foreGeo(l), pole: poleGeo(l) } });
  }
  return figures.get(key);
}
/** Grafikspeicher freigeben, wenn die Vorschau ein Aussehen verwirft. */
export function forgetFigure(athlete) {
  const f = figures.get(figureKey(athlete));
  if (f) { Object.values(f.geo).forEach((g) => g.dispose()); figures.delete(figureKey(athlete)); }
}
let rifle = null, vest = null;
const vestGeo = () => new THREE.LatheGeometry([[0.147, 0.15], [0.158, 0.21], [0.171, 0.27], [0.187, 0.33], [0.195, 0.39], [0.19, 0.45], [0.176, 0.48]].map(([r, y]) => new THREE.Vector2(r, y)), 14, -0.82, 1.64);

// ---------- Haltungen ----------
// Skating nach dem Technikmanual des Deutschen Skiverbands: Rumpf, Knie, Stock- und Beinabdruck in der richtigen Reihenfolge.
const SAMPLES = 128;
/** Geschlossene Kurve durch Stützpunkte [Phase, Wert], weich verrundet: keine Rucke, wie bei echten Gliedmaßen. */
function cycle(...keys) {
  const n = keys.length, X = (i) => keys[((i % n) + n) % n][0] + Math.floor(i / n), Y = (i) => keys[((i % n) + n) % n][1];
  const line = Array.from({ length: SAMPLES }, (_, q) => {
    let u = q / SAMPLES; if (u < keys[0][0]) u += 1;
    let i = n - 1; while (keys[i][0] > u) i--;
    return Y(i) + ((Y(i + 1) - Y(i)) * (u - X(i))) / (X(i + 1) - X(i));
  });
  const soft = line.map((_, q) => { let sum = 0, all = 0; for (let k = -20; k <= 20; k++) { const g = Math.exp(-((k / 5.6) ** 2) / 2); sum += line[(q + k + SAMPLES) % SAMPLES] * g; all += g; } return sum / all; });
  return (u) => { const f = (u - Math.floor(u)) * SAMPLES, i = f | 0, t = f - i, a = soft[i % SAMPLES], b = soft[(i + 1) % SAMPLES]; return a + (b - a) * t; };
}
// Bein: 0 = Ski setzt flach unter der Hüfte auf, gleitet, wird ab 0.3 aufgekantet und drückt bis 0.55 seitlich ab, schwingt dann locker zurück
const FOOT = {
  x: cycle([0, 0.1], [0.15, 0.15], [0.3, 0.23], [0.45, 0.4], [0.55, 0.52], [0.66, 0.45], [0.82, 0.2], [0.94, 0.09]),
  y: cycle([0, 0], [0.55, 0], [0.67, 0.13], [0.8, 0.08], [0.92, 0]),
  z: cycle([0, -0.1], [0.15, -0.04], [0.3, 0], [0.45, 0.07], [0.56, 0.19], [0.68, 0.3], [0.82, 0.14], [0.94, -0.08]),
  edge: cycle([0, 0], [0.28, 0.02], [0.45, 0.25], [0.55, 0.42], [0.7, 0.18], [0.9, 0]),
};
// Arme: 0 = Stockeinsatz mit gebeugten Ellbogen vor dem Gesicht, 0.42 = Stöcke lösen sich hinter der Hüfte, danach nach vorn oben holen.
// Hand relativ zur Schulter (nach vorn, nach oben, seitlich), Neigung des Stocks gegen die Senkrechte
const ARM = {
  f: cycle([0, 0.37], [0.12, 0.27], [0.24, 0.1], [0.34, -0.2], [0.42, -0.42], [0.51, -0.53], [0.67, -0.16], [0.8, 0.2], [0.93, 0.36]),
  u: cycle([0, 0.06], [0.12, -0.16], [0.24, -0.41], [0.34, -0.46], [0.42, -0.34], [0.51, -0.27], [0.67, -0.42], [0.8, -0.3], [0.93, 0.07]),
  x: cycle([0, 0.02], [0.24, 0.07], [0.42, 0.08], [0.66, 0.09], [0.9, 0.02]),
  pole: cycle([0, 0.22], [0.12, 0.3], [0.42, 0.85], [0.53, 1.25], [0.68, 1.24], [0.82, 0.78], [0.94, 0.36]),
};
const BODY = { // Rumpfbeuge arbeitet mit dem Stockschub, tiefster Punkt beim Lösen der Stöcke
  lean: cycle([0, 0.5], [0.2, 0.7], [0.4, 0.82], [0.56, 0.72], [0.76, 0.47], [0.92, 0.38]),
  y: cycle([0, 1.02], [0.2, 0.97], [0.4, 0.93], [0.6, 0.945], [0.8, 0.99], [0.94, 1.025]),
};
const LEAD = 0.28; // Stockeinsatz kurz bevor der andere Ski aufsetzt
/** Stockschub im ersten Viertel, danach schwingen die Arme in Ruhe aus und nach vorn. */
const stretch = (x) => x + 0.1 * Math.sin(x * Math.PI * 2) + 0.085 * (1 - Math.cos(x * Math.PI * 2));
const right = (t) => t / (Math.PI * 2);

/** Ein Bild der Skatingbewegung. style: Armphase w, Skiwinkel, Weite des Abdrucks, Rumpf, Führarm (lead: Seite oder 0). */
function skating(k, t, { w, open, wide, shift, crouch, calm = 1, lead = 0 }) {
  const u = right(t) + (k > 0 ? 0 : 0.5), px = shift * Math.cos((right(t) - 0.2) * Math.PI * 2);
  const lean = crouch + (BODY.lean(w) - 0.6) * calm, py = 0.975 + (BODY.y(w) - 0.975) * calm - (crouch - 0.6) * 0.12, pz = 0.05 + lean * 0.06;
  const sy = py + 0.03 + 0.445 * Math.cos(lean), sz = pz - 0.445 * Math.sin(lean);
  const planted = Math.max(0, Math.cos(w * Math.PI * 2)), low = lead && lead !== k ? planted : 0; // die zweite Hand setzt tiefer und näher am Körper ein
  const tilt = ARM.pole(w) + low * 0.12, out = 0.06 + low * 0.3;
  return [
    px, py, pz, lean,
    0.2 + ARM.x(w) + k * px - low * 0.1, sy + ARM.u(w) - low * 0.16, sz - ARM.f(w) - low * 0.03,
    FOOT.x(u) * wide + 0.02, FOOT.y(u), FOOT.z(u) - (wide < 1 ? 0.03 : 0), -open * (1 - 1.1 * FOOT.y(u)),
    out, -Math.cos(tilt), Math.sin(tilt), FOOT.edge(u),
  ];
}
// [Becken x, y, z, Vorlage, Hand x, y, z, Fuß x, y, z, Skiwinkel, Stock x, y, z, Kantwinkel] je Seite k (-1 links, 1 rechts)
const POSES = {
  stand: () => [0, 1.02, 0.02, 0.16, 0.3, 1.02, -0.28, 0.13, 0, 0, -0.06, 0.05, -1, 0.12, 0],
  // 1-1: Doppelstockschub zu jedem Beinabdruck
  one: (k, t) => skating(k, t, { w: 2 * (right(t) - LEAD), open: 0.17, wide: 1, shift: 0.14, crouch: 0.6 }),
  // 2-1 mit Armschwung: ein Stockschub auf zwei Beinabdrücke, im Flachen bei ruhigem Tempo
  two: (k, t, lead) => skating(k, t, { w: stretch(right(t) + (lead > 0 ? 0 : 0.5) - LEAD), open: 0.15, wide: 1, shift: 0.15, crouch: 0.58, calm: 0.9 }),
  // 2-1 Führarm am Berg: Stöcke und Ski der Führungsseite setzen gemeinsam auf
  climb: (k, t, lead) => skating(k, t, { w: right(t) + (lead > 0 ? 0 : 0.5) + 0.02, open: 0.4, wide: 0.82, shift: 0.08, crouch: 0.68, calm: 0.62, lead }),
  tuck: () => [0, 0.74, 0.2, 1.24, 0.085, 0.86, -0.56, 0.12, 0, 0, 0, 0.1, 0.1, 1, 0],
  push: (k) => (k > 0 ? [0, 0.76, 0.18, 1.08, 0.12, 1.0, -0.72, 0.12, 0, 0, 0, 0.1, 0.1, 1, 0] : [0, 0.76, 0.18, 1.08, 0.16, 0.84, -0.46, 0.12, 0, 0, 0, 0.1, 0.1, 1, 0]),
  plow: () => [0, 0.86, 0.12, 0.6, 0.42, 1.0, -0.3, 0.32, 0, 0, 0.3, 0.5, -0.45, 0.7, 0.2],
  standing: (k) => [0, 1.02, 0.03, -0.06, k > 0 ? 0.1 : 0.02, k > 0 ? 1.44 : 1.41, k > 0 ? -0.15 : -0.4, 0.16, 0, 0, -0.12, 0, -1, 0.1, 0],
  prone: (k) => [0, 0.17, 0.42, 1.27, k > 0 ? 0.1 : 0.02, k > 0 ? 0.36 : 0.33, k > 0 ? -0.33 : -0.56, 0.26, 0.05, 1.18, -1.0, 0, -1, 0.1, 0],
  wave: (k, t, lead) => [0, 1.02, 0, 0.04, k === lead ? 0.41 + 0.12 * Math.sin(2.8 * t) : 0.31,
    k === lead ? 1.92 : 1.02, -0.12, 0.14, 0, 0, -0.03, 0, 1, 0, 0],
  salute: (k, t) => [0, 1.02, 0, 0.09, 0.23 + 0.08 * Math.cos(t), 1.59 + 0.14 * Math.sin(t * 2.6), -0.39,
    0.14, 0, 0, -0.04, 0, 1, 0, 0],
  cheer: () => [0, 1.03, 0, -0.08, 0.42, 1.97, -0.1, 0.15, 0, 0, -0.08, 0.2, 0.9, 0.3, 0],
};
const GAITS = ['one', 'two', 'climb'], POLE = 1.55;
const V = () => new THREE.Vector3();
const a = V(), b = V(), dir = V(), side = V(), front = V(), knee = V(), hint = V(), shoulder = V();
const basis = new THREE.Matrix4(), turn = new THREE.Quaternion();

/** Richtet ein Teil, das nach -y zeigt, von `from` in Richtung `to` aus. */
function along(mesh, from, to, forward) {
  mesh.position.copy(from);
  dir.subVectors(from, to).normalize();
  side.crossVectors(dir, forward).normalize();
  front.crossVectors(side, dir);
  mesh.quaternion.setFromRotationMatrix(basis.makeBasis(side, dir, front));
}
/** Zwei-Knochen-Kette: setzt beide Teile und liefert das wirklich erreichte Ende. */
function limb(m1, m2, from, to, l1, l2, bend, forward) {
  dir.subVectors(to, from);
  const all = l1 + l2, raw = dir.length(), len = raw < all * 0.93 ? raw : all * (0.93 + 0.062 * (1 - Math.exp(-(raw / all - 0.93) / 0.062))); // Gelenke schnappen nie ganz durch
  dir.normalize();
  b.copy(from).addScaledVector(dir, len);
  const x = (l1 * l1 - l2 * l2 + len * len) / (2 * len), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  hint.copy(bend).addScaledVector(dir, -bend.dot(dir)).normalize();
  knee.copy(from).addScaledVector(dir, x).addScaledVector(hint, h);
  along(m1, from, knee, forward);
  along(m2, knee, b, forward);
  return b;
}

export class SkierModel {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.rotation.order = 'YXZ';
    this.pivot = new THREE.Group();
    this.group.add(this.pivot);
    const mesh = (parent = this.pivot) => { const m = new THREE.Mesh(undefined, material); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; parent.add(m); return m; };
    this.pelvis = mesh(); this.torso = mesh(); this.head = mesh(); this.rifle = mesh();
    this.rifle.geometry = rifle ??= rifleGeo();
    this.sides = [-1, 1].map((k) => ({ k, thigh: mesh(), shin: mesh(), ski: mesh(), upper: mesh(), fore: mesh(), pole: mesh() }));
    // Startleibchen: liegt gewölbt auf Rücken und Brust
    this.bib = new THREE.Mesh(vest ??= vestGeo()); this.chest = new THREE.Mesh(vest); this.chest.rotation.y = Math.PI;
    for (const m of [this.bib, this.chest]) m.scale.set(1.15, 1, 0.76);
    this.torso.add(this.bib, this.chest);
    this.w = { stand: 1 }; this.goal = { stand: 1 }; this.stride = 0; this.lie = 0; this.effort = 0.8; this.vd = 0;
    scene.add(this.group);
  }

  dress(sk, bibColor) {
    const key = figureKey(sk.athlete) + bibColor + sk.bib;
    if (this.look === key) return;
    this.look = key;
    const { l, geo } = figure(sk.athlete);
    for (const n of ['pelvis', 'torso', 'head']) this[n].geometry = geo[n];
    for (const s of this.sides) for (const n of ['thigh', 'shin', 'ski', 'upper', 'fore', 'pole']) s[n].geometry = geo[n];
    this.bib.material = this.chest.material = numberMaterial(sk.bib, bibColor);
    this.broad = l.broad * (sk.athlete.gender === 'f' ? 0.93 : 1);
    this.head.scale.setScalar(0.91);
    this.pelvis.scale.set(this.broad, 1, this.broad);
    this.pivot.scale.setScalar(l.tall * 1.02);
  }

  shadows(on) {
    if (this.shadowed === on) return;
    this.shadowed = on;
    for (const m of [this.pelvis, this.torso, this.head, this.rifle, ...this.sides.flatMap((s) => [s.thigh, s.shin, s.ski, s.upper, s.fore])]) m.castShadow = on;
  }

  /** Technik wählen: am Berg 2-1 mit Führarm, sonst 1-1, bei lockerem Tempo im Flachen 2-1 mit Armschwung. */
  #gait(sk) {
    const grade = sk.state === 'ski' && sk.track ? sk.track.gradeAt(sk.dist) : 0, g = this.gait;
    if (grade > (g === 'climb' ? 0.035 : 0.06)) this.gait = 'climb';
    else this.gait = this.effort < (g === 'two' ? 0.92 : 0.8) ? 'two' : 'one';
    return this.gait;
  }

  /** Haltung aus dem Rennzustand. `force` erzwingt eine Haltung, z. B. am Schießstand oder im Ziel. */
  pose(sk, dt, force) {
    let want = force ?? (sk.state === 'fallen' || sk.state === 'waiting' ? 'stand' : sk.braking || sk.ctl?.brake > 0.2 ? 'plow' : sk.pushing ? 'push' : sk.tuck || sk.ratio < 0.05 ? 'tuck' : 'skate');
    // Kurze Wechsel der Haltung ignorieren, sonst zucken Arme und Beine
    if (dt > 0 && !force && want !== this.want && sk.state === 'ski') { this.since = (this.since ?? 0) + dt; if (this.since < 0.22) want = this.want ?? want; else this.since = 0; } else this.since = 0;
    this.want = want;
    if (want === 'skate') want = this.#gait(sk);
    const rate = dt > 0 ? 1 - Math.exp(-dt * (GAITS.includes(want) && GAITS.some((g) => g !== want && this.w[g]) ? 7 : 12)) : 1;
    this.w[want] ??= 0; this.goal[want] ??= 0;
    for (const n in this.w) { // zweistufig geglättet, damit auch der Beginn des Wechsels weich ist
      this.goal[n] += ((n === want ? 1 : 0) - this.goal[n]) * rate;
      this.w[n] += (this.goal[n] - this.w[n]) * rate;
      if (this.w[n] < 0.002 && n !== want) { delete this.w[n]; delete this.goal[n]; }
    }
    this.lie += ((sk.state === 'fallen' ? 1 : 0) - this.lie) * Math.min(1, dt * 9);
    this.effort = dt > 0 ? this.effort + (Math.min(sk.ratio, 2) - this.effort) * Math.min(1, dt * 2.5) : sk.ratio;
    const running = sk.state === 'ski' && sk.track;
    const curve = running ? sk.track.curveAt(sk.dist + sk.v * 0.18) : 0;
    const bank = Math.atan((sk.v ?? 0) ** 2 * curve / 9.81);
    const fatigue = running ? THREE.MathUtils.smoothstep(35 - sk.energy, 0, 35) : 0;
    const blend = dt ? 1 - Math.exp(-dt * 6) : 1;
    this.bank = THREE.MathUtils.lerp(this.bank ?? 0, THREE.MathUtils.clamp(bank, -0.32, 0.32), blend);
    this.tired = THREE.MathUtils.lerp(this.tired ?? 0, fatigue, blend);
    const cadence = 0.39 + 0.27 * this.effort + Math.min(9, sk.v ?? 6) * 0.014 + 0.13 * (this.w.climb ?? 0);
    this.stride += dt * Math.PI * 2 * cadence * (1 - 0.09 * this.tired);
    const t = this.stride + sk.phase, broad = this.broad ?? 1, lead = sk.bib % 2 ? 1 : -1;
    const sum = Object.values(this.w).reduce((x, y) => x + y, 0);
    const mix = this.sides.map(({ k }) => {
      const out = new Array(15).fill(0);
      for (const n in this.w) { const p = POSES[n](k, t, lead); for (let i = 0; i < 15; i++) out[i] += (p[i] * this.w[n]) / sum; }
      return out;
    });
    const load = GAITS.reduce((v, g) => v + (this.w[g] ?? 0), 0) / sum;
    const drive = load * THREE.MathUtils.smoothstep(this.effort, 1.05, 1.85);
    const [hip, height, pz, bend] = mix[0];
    const px = hip * (1 + drive * 0.17) + this.bank * 0.35;
    const py = height - 0.025 * drive - 0.14 * Math.abs(this.bank);
    const lean = bend + 0.13 * this.tired * load + drive * 0.065;
    this.vd += (sk.vd - this.vd) * (dt > 0 ? Math.min(1, dt * 5) : 1);
    const lying = (this.w.prone ?? 0) / sum;
    const sway = -hip * 0.65 - this.vd * 0.05 - this.bank * 0.85;
    const twist = -hip * 0.65 - this.bank * 0.5 + Math.sin(t - 0.65) * 0.035 * load; // Schultern zeigen zum Gleitski
    this.pelvis.position.set(px, py, pz); this.pelvis.rotation.set(-lean * 0.35, -twist * 0.45, sway * 0.4);
    this.torso.position.set(px, py + 0.03, pz); this.torso.rotation.set(-lean, twist, sway, 'YXZ');
    this.torso.scale.set(broad, 1, broad);
    this.torso.updateMatrix();
    this.head.position.set(0, SPINE + 0.045, 0).applyMatrix4(this.torso.matrix);
    this.head.rotation.set(-lean * 0.16 - this.tired * 0.1, twist * 0.3 - this.bank * 0.45, sway * 0.3);
    const shooting = (this.w.standing ?? 0) + (this.w.prone ?? 0) > sum * 0.5;
    for (const [i, s] of this.sides.entries()) {
      const { k } = s, p = mix[i];
      // Bein
      a.set(px + k * 0.092 * broad, py - 0.04, pz);
      const foot = shoulder.set(p[7] * k * (1 + 0.1 * drive), p[8] + 0.17, p[9] * (1 + drive * 0.18) + 0.03);
      const end = limb(s.thigh, s.shin, a, foot, THIGH, SHIN, V0.set(k * 0.18, 0, -1), FORWARD);
      s.thigh.scale.set(broad, 1, broad); s.shin.scale.set(broad, 1, broad);
      s.ski.position.set(end.x, end.y - 0.17, end.z - 0.03);
      // Beim Zurückholen wird der Ski parallel gestellt. Seine Ferse bleibt auf der eigenen Seite.
      const clear = Math.max(0, k * end.x - 0.04);
      const angle = Math.max(p[10], -Math.asin(Math.min(1, clear / 0.74)));
      s.ski.rotation.set(-p[8] * 0.6, k * angle, lying * k * 1.2 + k * p[14] - this.bank * 0.42);
      // Arm und Stock
      a.set(k * 0.195, SPINE - 0.055, 0).applyMatrix4(this.torso.matrix);
      shoulder.set(p[4] * k + this.bank * 0.6, p[5] - this.tired * load * 0.065, p[6] + (p[6] + 0.28) * 0.16 * drive);
      // Der Ellbogen zeigt immer senkrecht zum Arm nach hinten unten, so springt er nie um
      dir.subVectors(shoulder, a).normalize();
      const hand = limb(s.upper, s.fore, a, shoulder, UPPER, FORE, V0.set(k * 0.4, dir.z, -dir.y), FORWARD);
      s.pole.visible = !shooting;
      if (!shooting) { // Stockspitze bleibt auf dem Schnee, statt darin zu verschwinden
        const v = V2.set(p[11] * k, p[12], p[13]).normalize(), least = -(hand.y - 0.01) / POLE;
        if (v.y < least) { const f = Math.sqrt(Math.max(0, 1 - least * least) / Math.max(1e-6, v.x * v.x + v.z * v.z)); v.set(v.x * f, least, v.z * f); }
        along(s.pole, V1.copy(hand), v.add(hand), FORWARD);
      }
    }
    // Gewehr: auf dem Rücken oder im Anschlag
    if (shooting) {
      const lying = (this.w.prone ?? 0) > (this.w.standing ?? 0);
      this.rifle.position.set(0.06, lying ? 0.39 : 1.47, lying ? -0.3 : -0.13); this.rifle.quaternion.identity();
    } else {
      this.rifle.position.set(0.03, 0.3, 0.2).applyMatrix4(this.torso.matrix);
      this.rifle.quaternion.copy(this.torso.quaternion).multiply(turn.setFromEuler(BACK));
    }
  }
}
const FORWARD = new THREE.Vector3(0, 0, 1), V0 = V(), V1 = V(), V2 = V(), BACK = new THREE.Euler(Math.PI / 2 - 0.05, 0.42, 0, 'ZXY');
