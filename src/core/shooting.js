import { clamp } from './rng.js';

// Schießmodell. Die KI nutzt hitChance(), der Spieler das interaktive Modul in src/shooting/.
// Beide lesen dieselben Fähigkeiten für den jeweiligen Anschlag.

/** pressure 0..1: wie viel gerade auf dem Spiel steht. */
export function hitChance(athlete, position, { pulse = 150, pressure = 0, wind = 0 } = {}) {
  const r = athlete.skills[position] / 99;
  let p = position === 'prone' ? 0.595 + 0.36 * r : 0.455 + 0.46 * r;
  p -= Math.max(0, pulse - 140) * 0.0052;
  p -= pressure * 0.1 * (1 - athlete.skills.nerves / 99);
  p -= Math.abs(wind) * 0.05;
  return clamp(p, 0.2, 0.985);
}

/** Schießtempo wirkt auf alle Handgriffe: 99 ist blitzschnell, Anfänger brauchen ein Mehrfaches. */
const slow = (speed) => (99 - speed) / 99;
const setupTime = (speed) => 1.4 + 6 * slow(speed) ** 1.2; // Ankunft auf der Matte bis zum ersten Zielen
const loadTime = (speed) => 0.5 + 3.2 * slow(speed) ** 1.25; // Nachladen und Schwenk zur nächsten Scheibe

/** Zeitplan einer KI-Serie: Anlegen, Schüsse, Aufstehen. */
export function shotTiming(athlete, position, rng) {
  const speed = athlete.skills.shootSpeed;
  return {
    setup: setupTime(speed) + rng.range(1.2, 2.3),
    interval: loadTime(speed) + rng.range(1.25, 2),
    leave: 0.6 + 0.6 * slow(speed),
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
  const load = clamp((pulse - 115) / 85, 0, 1); // 1 beim Maximalpuls von 200
  // Ab 75 wächst die zusätzliche Zielruhe bis zur Weltklasse. Bei hohem
  // Puls (155 bis 185) geht der Bonus fließend zurück.
  const skill = clamp((k[position] - 75) / 20, 0, 1);
  const exertion = clamp((pulse - 155) / 30, 0, 1);
  const control = skill ** 1.5 * (1 - 0.9 * exertion ** 2 * (3 - 2 * exertion));
  // Schwankung relativ zum Trefferradius. Aufgestützte Ellbogen dämpfen
  // liegend auch Atembewegung und Pulsschlag.
  const stability = ZONE[position] * (position === 'prone' ? 0.62 : 1);
  const nerves = 1 + 0.45 * pressure * (1 - k.nerves / 99);
  return {
    zone: ZONE[position],
    amp: 2.45 * stability * (2.05 - 1.52 * s) * (0.85 + 1.9 * load ** 1.5 * (1 - 0.4 * s)) * nerves * (1 - 0.57 * control),
    offset: (position === 'prone' ? 0.5 : 1) * (1 - 0.35 * control), // Restabweichung beim Anschlag und Scheibenwechsel
    floor: 0.36 + 0.2 * (1 - s), // was selbst mit angehaltenem Atem bleibt
    settle: (0.45 + 0.5 * (1 - s)) * (1 - 0.5 * control),
    win: 1.6 + 1.5 * s - 1.2 * load + 0.85 * control,
    load: loadTime(k.shootSpeed),
    setup: setupTime(k.shootSpeed),
    breath: 1.2 * stability * (0.6 + 0.9 * load) * (1 - 0.6 * control),
    pulseKick: 0.06 + 0.4 * load,
    rate: 2 + 2 * load,
  };
}

/** Restschwankung beim Luftanhalten: erst Beruhigung, dann ruhiges Fenster, dann Zittern. */
export function steadiness(q, held) {
  if (held < 0) return 1;
  return Math.min(2.2, q.floor + (1 - q.floor) * Math.exp(-held / q.settle) + Math.max(0, (held - q.win) / 1.2) ** 1.5);
}

/**
 * Auslenkung des Visiers zum Zeitpunkt t. Alle Eingaben müssen sich stetig ändern, sonst springt das Visier:
 * h Unruhe (geglättete steadiness), b Anteil des Atems 0..1, breath Atemphase, beat 0..1 Herzschlagphase.
 */
export function sway(q, t, h, b, breath, beat) {
  const a = q.amp;
  return [
    a * h * (0.6 * Math.sin(1.9 * t) + 0.3 * Math.sin(4.6 * t + 1) + 0.06 * Math.sin(11.3 * t)),
    a * h * (0.5 * Math.sin(2.3 * t + 2) + 0.3 * Math.sin(5.4 * t) + 0.06 * Math.sin(12.7 * t + 1)) + b * q.breath * Math.sin(breath) - a * q.pulseKick * Math.sin(Math.PI * beat) ** 2,
  ];
}

/** Windversatz in Scheibenradien; muss beim Zielen ausgeglichen werden. */
export const windShift = (wind, position) => wind * 0.4 * ZONE[position];

// Für Rennen und freien Schießstand. Nachlader dürfen nur offene Scheiben schließen.
export function markShot(series, target, hit) {
  if (hit && target >= 0) series.hits[target] = true;
  series.shots.push(!!hit);
  return series.hits.every(Boolean) || series.shots.length >= 5 + series.spares;
}

export function shootingStats(series) {
  const stats = { prone: { hits: 0, shots: 0 }, standing: { hits: 0, shots: 0 } };
  for (const s of series) {
    stats[s.position].hits += s.hits.filter(Boolean).length;
    stats[s.position].shots += 5 + (s.spares ?? 0);
  }
  return stats;
}

export function seasonShooting(results = []) {
  const totals = shootingStats([]);
  let races = 0;
  for (const r of results) {
    if (!r.shooting) continue;
    races++;
    for (const pos of ['prone', 'standing']) {
      totals[pos].hits += r.shooting[pos].hits;
      totals[pos].shots += r.shooting[pos].shots;
    }
  }
  return { ...totals, races };
}
