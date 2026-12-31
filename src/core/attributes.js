import { clamp } from './rng.js';

// Alle Fähigkeiten gehen von 0 bis 99. `pool` legt fest, welcher Trainingsschwerpunkt sie verbessert.
export const ATTRS = [
  { key: 'prone', name: 'Liegendschießen', short: 'LIE', pool: 'shooting', weight: 0.16, info: 'Ruhigeres Visier im Liegendanschlag' },
  { key: 'standing', name: 'Stehendschießen', short: 'STE', pool: 'shooting', weight: 0.16, info: 'Ruhigeres Visier im Stehendanschlag' },
  { key: 'endurance', name: 'Ausdauer', short: 'AUS', pool: 'fitness', weight: 0.29, info: 'Höheres Dauertempo, Energie hält länger' },
  { key: 'sprint', name: 'Sprint', short: 'SPR', pool: 'fitness', weight: 0.12, info: 'Mehr Spitzenleistung und größerer Energiespeicher' },
  { key: 'handling', name: 'Ski-Handling', short: 'SKI', pool: 'technique', weight: 0.09, info: 'Schnellere Kurven, sichere Abfahrten, etwas effizienter' },
  { key: 'shootSpeed', name: 'Schießtempo', short: 'TEM', pool: 'shooting', weight: 0.06, info: 'Schneller im Anschlag, schneller nachgeladen' },
  { key: 'recovery', name: 'Regeneration', short: 'REG', pool: 'technique', weight: 0.06, info: 'Puls sinkt schneller, Energie und Frische kommen eher zurück' },
  { key: 'nerves', name: 'Nervenstärke', short: 'NER', pool: 'shooting', weight: 0.06, info: 'Weniger Zittern, wenn es um viel geht' },
];

export const POOLS = {
  fitness: 'Kondition',
  shooting: 'Schießen',
  technique: 'Technik & Regeneration',
};

/** Alle Werte starten bei `base`, dazu kommen `free` Punkte. Wer einen Wert senkt, bekommt Punkte zurück. */
export const CLASSES = {
  talent: { name: 'Junges Talent', age: 20, base: 60, free: 15, cap: 90, info: 'Schnelle Entwicklung. Dein Weg in den Weltcup beginnt im IBU-Cup.' },
  pro: { name: 'Routinier', age: 25, base: 70, free: 20, cap: 93, info: 'Zwei sichere Weltcup-Wochenenden. Überzeuge den Trainer.' },
  star: { name: 'Weltstar', age: 28, base: 80, free: 25, cap: 97, info: 'Das Team erwartet Siege und eine WM-Medaille.' },
  comeback: { name: 'Comeback', age: 32, base: 76, free: 18, cap: 94, info: 'Viel Erfahrung, wenig Fitness. Nutze zwei sichere Weltcup-Wochenenden für deine Rückkehr.' },
};
export const MIN_RATING = 35;
export const pointsLeft = (klass, skills) => CLASSES[klass].free - ATTRS.reduce((s, a) => s + skills[a.key] - CLASSES[klass].base, 0);

export function overall(skills) {
  return ATTRS.reduce((sum, a) => sum + a.weight * skills[a.key], 0);
}

export const MAX_RATING = 99;

/**
 * Entwicklungstempo: Junge und noch schwächere Athleten sammeln schneller Punkte.
 * Jeder Punkt hebt eine Fähigkeit des Bereichs um genau 1, egal wie hoch sie schon ist.
 */
export function devFactor(age, strength) {
  const youth = clamp(1.5 - (age - 20) * 0.085, 0.3, 1.5);
  const room = clamp((97 - strength) / 22, 0.1, 1.5);
  return youth * room;
}
export const devLabel = (f) => (f > 1.5 ? 'sehr schnell' : f > 0.9 ? 'schnell' : f > 0.5 ? 'mittel' : f > 0.25 ? 'langsam' : 'sehr langsam');

/**
 * Übersetzt Fähigkeiten und Körperbau in physikalische Größen.
 * Schwer: mehr Gesamtleistung und besseres Gleiten. Leicht: mehr Leistung pro Kilo am Berg.
 */
export function derive(athlete, { fatigue = 0, wax = 0, cpFactor = 1 } = {}) {
  const k = athlete.skills;
  const m = athlete.weight;
  const h = athlete.height / 100;
  const ref = athlete.gender === 'f' ? 0.87 : 1;
  const rel = m / 75;
  const technique = 1 + 0.0004 * (k.handling - 75);
  const cp = 300 * ref * rel ** 0.82 * (1 + 0.0042 * (k.endurance - 80)) * (1 - 0.0007 * fatigue) * cpFactor;
  return {
    mass: m + 6, // Ski, Stöcke und Gewehr
    cp: cp * technique,
    maxRatio: 1.85 + 0.0055 * (k.sprint - 50) + 0.004 * (75 - m) * 0.5,
    maxForce: 185 * rel ** 0.6 * (1 + 0.004 * (k.sprint - 70)),
    tank: (9500 + 60 * (k.sprint - 50) + 30 * (k.endurance - 50)) * ref * rel ** 0.6 * (1 - 0.0015 * fatigue),
    recover: 0.5 + 0.0035 * k.recovery,
    cda: 0.56 * (h / 1.8) ** 0.7 * rel ** 0.35,
    mu: 0.03 * (1 - 0.018 * wax),
    grip: 3.9 + 0.026 * k.handling,
    steer: 1.9 + 0.011 * k.handling,
    wear: 1.25 - 0.006 * k.endurance,
  };
}

/** Körperprofil für die Anzeige: -1 = klarer Bergtyp, +1 = klarer Gleittyp. */
export function bodyProfile(weight, height, gender) {
  const mid = gender === 'f' ? 61 : 76;
  const bmi = weight / (height / 100) ** 2;
  return clamp((weight - mid) / 14 + (bmi - 22.8) * 0.06, -1, 1);
}
