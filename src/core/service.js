import { clamp, Rng } from './rng.js';

export const WAX = { cold: 'Kalt', all: 'Universal', warm: 'Warm' };
export const SKI_TYPES = { grip: 'Kontrolle', neutral: 'Balance', glide: 'Tempo' };
const temperatures = { kontiolahti: -7, hochfilzen: -4, legrandbornand: -2, pokljuka: -6, ruhpolding: -3, antholz: -8, novemesto: -4, otepaeae: -6, oberhof: -1, oestersund: -7, oslo: -1 };

// Eigener Zufallsstrom. Die Vorschau verändert weder die Startliste noch den Wind.
export function raceWeather(c, venue, ibu) {
  const rng = new Rng(c.seed + 9733 * c.year + 389 * c.eventIndex + 41 * c.raceIndex + (ibu ? 31 : 0));
  const forecast = temperatures[venue] + rng.int(-4, 4);
  const actual = forecast + rng.int(-2, 2);
  const snow = rng.chance(['oberhof', 'pokljuka'].includes(venue) ? 0.62 : 0.26);
  const sky = snow ? (actual > 0 ? 'Nassschnee' : 'Schneefall') : rng.chance(0.35) ? 'Bewölkt' : 'Klar';
  const wind = clamp(rng.gauss() * 0.4, -1, 1);
  return { forecast, actual, sky, snow, wind };
}

export function waxTip(temp) {
  return temp <= -7 ? 'cold' : temp >= -1 ? 'warm' : 'all';
}

export function prepareSkis(weather, choice, quality) {
  const wax = Object.hasOwn(WAX, choice?.wax) ? choice.wax : 'all';
  const ski = Object.hasOwn(SKI_TYPES, choice?.ski) ? choice.ski : 'neutral';
  // Spezialisierte Wachse sind bei passenden Temperaturen schneller, an der Grenze riskant.
  const suited = wax === 'cold' ? weather.actual <= -6 : weather.actual >= -2;
  const bonus = wax === 'all' ? 0 : suited ? 1.25 : -1.35;
  const speed = ski === 'glide' ? 1 : ski === 'grip' ? -1 : 0;
  return { wax, ski, quality: clamp(quality + bonus, -2, 2),
    resistance: (weather.snow ? 1.05 : 1) * (1 - 0.018 * speed), grip: 1 - 0.09 * speed };
}
