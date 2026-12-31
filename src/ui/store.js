import { SAVE_VERSION } from '../core/season.js';
import { restoreChapter } from '../core/story.js';
const KEY = 'biathlon-karriere';

export function loadCareer() {
  try { return check(JSON.parse(localStorage.getItem(KEY))); } catch { return null; }
}
export function saveCareer(career) {
  try { localStorage.setItem(KEY, JSON.stringify(career)); return true; } catch { return false; }
}

export function check(data) {
  if (!data || data.version !== SAVE_VERSION || !Array.isArray(data.athletes) || !data.athletes.some((a) => a.isPlayer)) return null;
  return restoreChapter(data);
}
export function exportCareer(career) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(career)], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: 'biathlon-spielstand.json' });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
