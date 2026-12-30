import { ATTRS } from '../src/core/attributes.js';
import { Rng } from '../src/core/rng.js';
export const skills = (v) => Object.fromEntries(ATTRS.map((a) => [a.key, v]));
export const athlete = (over = {}) => ({ id: 'x' + Math.random(), first: 'Test', last: 'Person', nation: 'GER', gender: 'm', age: 25, height: 181, weight: 75, skills: skills(75), fatigue: 0, ...over });
export const rng = (s = 1) => new Rng(s);
