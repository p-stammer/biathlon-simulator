import { clamp } from './rng.js';

export const G = 9.81;
const RHO = 1.2;
export const BOX_LEN = 1.5; // knapper als Athlet samt Ski, damit es im Feld weniger klemmt
export const BOX_WIDTH = 0.5;
const TUCK_CDA = 0.34; // Anteil der Luftwiderstandsfläche in der Hocke
const DRAFT_RANGE = 11;
const BLOWN = 0.5; // Leistung, die nach dem Einbruch noch bleibt

/** Vortrieb lässt nach, je näher man an die Grenze kommt, bei der Schieben nichts mehr bringt. Bergab ist sie früher erreicht: Dann lohnt sich die Hocke. */
const pushEfficiency = (v, grade) => clamp((13.5 + 50 * Math.max(-0.12, Math.min(0, grade)) - v) / 4.5, 0, 1);
/** Ab diesem Tempo ist die Hocke schneller als Schieben. */
export const tuckSpeed = (grade) => 11 + 50 * Math.max(-0.12, Math.min(0, grade + 0.01));

/** Größte Kurvengeschwindigkeit, die der Athlet noch sicher hält. */
export function cornerLimit(track, s, grip) {
  const c = Math.abs(track.curveAt(s));
  return c < 1e-4 ? 99 : Math.sqrt(grip / c);
}

/**
 * Windschatten 0..~0.42: Anteil des Luftwiderstands, der wegfällt.
 * Dicht und genau dahinter wirkt am besten, seitlich versetzt kaum, größere Gruppen etwas stärker.
 * Weil Luftwiderstand mit v² wächst, bringt er bei hohem Tempo von selbst mehr.
 */
export function draftFactor(d, ahead) {
  let best = 0, extra = 0;
  for (const { gap, d: od } of ahead) {
    if (gap <= 0 || gap > DRAFT_RANGE) continue;
    const dist = Math.max(0, gap - BOX_LEN);
    const along = dist < 1.5 ? 1 : Math.max(0, 1 - (dist - 1.5) / (DRAFT_RANGE - BOX_LEN - 1.5));
    const side = Math.exp(-(((od - d) / 0.65) ** 2));
    const w = along * side;
    if (w > best) { extra += best; best = w; } else extra += w;
  }
  return 0.3 * best + 0.12 * Math.min(1, extra / 2) * best;
}

function resistance(p, v, grade, tuck, draft) {
  const cda = p.cda * (tuck ? TUCK_CDA : 1) * (1 - draft);
  return p.mass * G * (p.mu + grade) + 0.5 * RHO * cda * v * v;
}

/** Leistung (Anteil der Dauerleistung), um mit v und Beschleunigung a zu laufen. */
export function ratioFor(p, v, grade, draft = 0, a = 0) {
  const force = resistance(p, v, grade, false, draft) + p.mass * a;
  return (force * v) / Math.max(0.15, pushEfficiency(v, grade)) / p.cp;
}

/** Verfügbare Spitzenleistung; ein leerer Speicher begrenzt sie. */
export function availableRatio(sk) {
  const p = sk.phys;
  if (sk.blown) return BLOWN;
  return 1.2 + (p.maxRatio - 1.2) * clamp(sk.energy / 8, 0, 1); // bleibt über 1: Wer nicht rausnimmt, bricht ein
}

/**
 * Bewegt einen Athleten einen Zeitschritt weiter (ohne Kontakt zu anderen, den regelt race.js).
 * ctl: { ratio, brake 0..1, tuck, steer -1..1 }
 */
export function stepSkier(sk, ctl, track, draft, dt) {
  const p = sk.phys;
  let grade = track.gradeAt(sk.dist);
  if (grade < 0) grade *= track.plunge; // Abfahrten ziehen stärker, damit auch kurze Hügel schnell werden
  const curve = track.curveAt(sk.dist);
  const ratio = ctl.brake > 0 || ctl.tuck ? 0 : clamp(ctl.ratio, 0, availableRatio(sk));
  const power = ratio * p.cp;
  sk.tuck = ctl.tuck && !(ctl.brake > 0);
  sk.ratio = ratio;
  sk.draft = draft;

  let force = Math.min(p.maxForce, power * pushEfficiency(sk.v, grade) / Math.max(1, sk.v));
  force -= resistance(p, sk.v, grade, sk.tuck, draft);
  let a = force / p.mass;
  if (ctl.brake > 0) a -= 3.2 * ctl.brake;
  const demand = (Math.abs(curve) * sk.v * sk.v) / (sk.slip ? p.grip * 0.4 : p.grip);
  sk.demand = demand;
  if (demand > 1) a -= (demand - 1) * 0.6; // Rutschen kostet Tempo
  sk.v += a * dt;

  // Seitlich: Lenkung gegen die Fliehkraft
  // Über der Haftgrenze trägt es den Athleten immer stärker nach außen
  const drift = -Math.sign(curve) * (Math.min(demand, 1) * 1.5 + clamp(demand - 1, 0, 1) * 7);
  const rate = p.steer * clamp(sk.v / 3 + 0.25, 0, 1);
  const wantVd = ctl.steer * rate + drift;
  sk.vd += (wantVd - sk.vd) * Math.min(1, 6 * dt);
  const dBefore = sk.d;
  sk.d += sk.vd * dt;
  const hw = track.halfWidth + 0.45; // Bis zur blauen Linie ist alles Strecke, erst dahinter bremst der Tiefschnee
  let out = false;
  if (Math.abs(sk.d) > hw) {
    sk.d = Math.sign(sk.d) * hw;
    out = track.kind !== 'penalty' && demand > 1 && sk.d * curve < 0; // zu schnell über den Außenrand: aus der Kurve geflogen
    if (sk.vd * sk.d > 0 && !out) sk.vd = 0;
  }
  const deep = clamp((Math.abs(sk.d) - track.halfWidth) / 0.45, 0, 1);
  if (deep) sk.v -= Math.max(0, sk.v - 2.5) * 0.9 * deep * dt;

  // Rutschen (0..1) für die Anzeige. Gestürzt wird nur, wer wirklich von der Strecke fliegt.
  sk.risk = demand > 1 ? clamp((sk.d * -Math.sign(curve)) / hw, 0.05, 1) : 0;

  sk.v = Math.max(sk.v, 0.4);
  updateEnergy(sk, ratio, dt);
  return { dBefore, crash: out };
}

/** Energiespeicher: über der Dauerleistung leert er sich, darunter füllt er sich bis zur Tagesgrenze `cap`. */
export function updateEnergy(sk, ratio, dt) {
  const p = sk.phys;
  const delta = ((1 - ratio) * p.cp) / p.tank * 100 * dt;
  if (delta < 0) sk.energy += delta * (1 + 0.8 * Math.max(0, ratio - 1.2)); // voller Sprint kostet überproportional
  else sk.energy += delta * (sk.blown ? 0.55 : 1) * p.recover * (1.15 - 0.6 * (sk.energy / sk.cap));
  sk.cap = Math.max(35, sk.cap - p.wear * sk.wearRate * ratio * ratio * ratio * dt);
  sk.energy = clamp(sk.energy, 0, sk.cap);
  if (sk.energy <= 0.5) { if (!sk.blown) sk.cap = Math.max(35, sk.cap - 6); sk.blown = true; }
  else if (sk.energy > 20) sk.blown = false;
  const hrTarget = 95 + 78 * Math.min(1, ratio) + 27 * clamp((ratio - 1) / 0.6, 0, 1); // locker ~140, Renntempo 173, Sprint bis 200
  const tau = hrTarget > sk.pulse ? 14 : 44 - 0.25 * sk.athlete.skills.recovery;
  sk.pulse += ((hrTarget - sk.pulse) / tau) * dt;
  sk.work += ratio * ratio * dt;
}
