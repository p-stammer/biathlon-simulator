import { clamp } from './rng.js';

// Schießmodell. Die KI nutzt hitChance(), der Spieler das interaktive Modul in src/shooting/.
// Beide lesen dieselben Fähigkeiten, damit Punkte für alle gleich viel wert sind.

/** pressure 0..1: wie viel gerade auf dem Spiel steht. */
export function hitChance(athlete, position, { pulse = 150, pressure = 0, wind = 0 } = {}) {
  const r = athlete.skills[position] / 99;
  let p = position === 'prone' ? 0.66 + 0.29 * r : 0.54 + 0.38 * r;
  p -= Math.max(0, pulse - 155) * 0.0022;
  p -= pressure * 0.1 * (1 - athlete.skills.nerves / 99);
  p -= Math.abs(wind) * 0.05;
  return clamp(p, 0.2, 0.985);
}

/** Zeitplan einer KI-Serie: Anlegen, Schüsse, Aufstehen. */
export function shotTiming(athlete, position, rng) {
  const speed = athlete.skills.shootSpeed;
  return {
    setup: rng.range(10, 12) - speed * 0.03,
    interval: rng.range(2.6, 3.4) - (speed - 70) * 0.013,
    leave: 2,
  };
}

/** Trefferzone in Scheibenradien: Stehend zählt die ganze Scheibe, liegend nur die Mitte (45 von 115 mm). */
export const ZONE = { standing: 1, prone: 0.39 };

/**
 * Modell für das interaktive Schießen. Einheit: Scheibenradius = 1.
 * zone Trefferzone, amp Schwankung, settle Zeit bis zur Ruhe, win ruhiges Fenster, load Nachladezeit, breath Atemhub.
 */
export function aimProfile(athlete, position, { pulse, pressure = 0 }) {
  const k = athlete.skills;
  const s = k[position] / 99;
  const load = clamp((pulse - 110) / 72, 0, 1);
  const nerves = 1 + 0.45 * pressure * (1 - k.nerves / 99);
  return {
    zone: ZONE[position],
    amp: (position === 'standing' ? 2.1 : 0.72) * (1.7 - 1.2 * s) * (1 + 0.8 * load * (1 - 0.5 * s)) * nerves,
    settle: 0.35 + 0.45 * (1 - s),
    win: 1.6 + 2.2 * s - 0.9 * load,
    load: 1.5 - (0.6 * k.shootSpeed) / 99,
    setup: 4 - (1.6 * k.shootSpeed) / 99,
    breath: (position === 'standing' ? 1.2 : 0.6) * (0.7 + 0.5 * load),
    pulseKick: 0.3 * load,
    rate: 2 + 2 * load,
  };
}

/** Restschwankung beim Luftanhalten: erst Beruhigung, dann ruhiges Fenster, dann Zittern. */
export function steadiness(q, held) {
  if (held < 0) return 1;
  return Math.min(2.2, 0.34 + 0.66 * Math.exp(-held / q.settle) + Math.max(0, (held - q.win) / 1.2) ** 1.5);
}

/** Auslenkung des Visiers zum Zeitpunkt t. held = Sekunden mit angehaltenem Atem, sonst -1. beat 0..1 Herzschlagphase. */
export function sway(q, t, held, beat) {
  const h = steadiness(q, held), b = held < 0 ? 1 : Math.exp(-held / 0.22), a = q.amp;
  return [
    a * h * (0.65 * Math.sin(1.7 * t) + 0.3 * Math.sin(4.3 * t + 1)),
    a * h * (0.5 * Math.sin(2.1 * t + 2) + 0.3 * Math.sin(5.1 * t)) + b * q.breath * Math.sin(t * q.rate) - a * q.pulseKick * Math.exp(-beat * 7),
  ];
}

/** Windversatz in Scheibenradien; muss beim Zielen ausgeglichen werden. */
export const windShift = (wind, position) => wind * (position === 'prone' ? 0.22 : 0.4);
