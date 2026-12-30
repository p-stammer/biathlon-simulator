import { Rng, clamp } from '../core/rng.js';
import { overall } from '../core/attributes.js';
import { ROSTER } from './athletes.js';

// Startplätze pro Nation. Der Kader hat jeweils zwei Reserveathleten mehr.
export const NATIONS = {
  NOR: { name: 'Norwegen', quota: 6, level: 85, color: '#c8102e' },
  FRA: { name: 'Frankreich', quota: 6, level: 84, color: '#1f4fbf' },
  GER: { name: 'Deutschland', quota: 6, level: 81, color: '#e8b400' },
  SWE: { name: 'Schweden', quota: 6, level: 80, color: '#2a7de1' },
  ITA: { name: 'Italien', quota: 6, level: 80, color: '#1d9a57' },
  SUI: { name: 'Schweiz', quota: 4, level: 75, color: '#e0352b' },
  AUT: { name: 'Österreich', quota: 4, level: 74, color: '#d94a4a' },
  CZE: { name: 'Tschechien', quota: 4, level: 74, color: '#3557a5' },
  FIN: { name: 'Finnland', quota: 4, level: 73, color: '#5aa9e6' },
  UKR: { name: 'Ukraine', quota: 4, level: 72, color: '#f2cf1d' },
  SLO: { name: 'Slowenien', quota: 3, level: 70, color: '#3f8f5f' },
  USA: { name: 'USA', quota: 3, level: 70, color: '#34406f' },
  KAZ: { name: 'Kasachstan', quota: 2, level: 67, color: '#19a7b8' },
  POL: { name: 'Polen', quota: 3, level: 67, color: '#d9415d' },
  EST: { name: 'Estland', quota: 3, level: 67, color: '#4a90c2' },
  LAT: { name: 'Lettland', quota: 2, level: 67, color: '#8d2b3a' },
  LTU: { name: 'Litauen', quota: 3, level: 66, color: '#5d9b3b' },
  BUL: { name: 'Bulgarien', quota: 2, level: 66, color: '#2f9e6e' },
  SVK: { name: 'Slowakei', quota: 2, level: 65, color: '#4b6cb7' },
  CAN: { name: 'Kanada', quota: 3, level: 66, color: '#c93636' },
  BEL: { name: 'Belgien', quota: 3, level: 66, color: '#c9a227' },
  ROU: { name: 'Rumänien', quota: 2, level: 65, color: '#4059a8' },
};

// Erfundene Namen für Reserveplätze und Nachwuchs. Die echten Namen stehen nur in athletes.js.
// Aufbau: Vornamen Herren | Vornamen Damen | Nachnamen
const NAMES = {
  NOR: 'Eirik Sondre Havard Jonas Vebjørn Mats Trym Aksel|Ida Marte Silje Astrid Hedda Tuva Sunniva Frida|Bakkene Solheim Lunddal Haugstad Nesvold Myrland Fossheim Aasgard Kvernmo Dalseth',
  FRA: 'Bastien Rémi Théo Lucas Maxime Hugo Adrien Clément|Manon Camille Élise Chloé Margaux Léna Inès Clara|Garnerin Bonnavet Morel Chardonnet Rivoire Delachat Perrinel Vuillard Carlier Tissot',
  GER: 'Lukas Moritz Felix Jannik Tobias Simon Florian Niklas|Lena Hanna Sophia Marie Theresa Katharina Nele Paula|Brandhofer Steinlechner Wieser Kranzmaier Oberauer Lindgruber Seidlmann Rothkopf Hallinger Vogtner',
  SWE: 'Oskar Viktor Emil Anton Gustav Filip Linus Albin|Elin Moa Sanna Klara Tilda Ebba Wilma Maja|Lindqvall Bergstrand Nyholm Sandell Åkerdahl Forsgren Hedmark Wallström Norrby Sjölund',
  ITA: 'Matteo Luca Davide Alessio Simone Patrick Daniel Marco|Giulia Martina Chiara Elisa Anna Sara Beatrice Irene|Oberrauch Pichlerin Valcanover Demetz Ronchi Tschurtz Pellegrin Brentari Moroder Zanella',
  SUI: 'Joël Reto Nico Gian Severin Marco Jan|Lea Nina Selina Flavia Ladina Corinne Mia|Camenzind Bürgler Zumbrunn Caflisch Tresch Wyssen Arpagaus Furrer',
  AUT: 'Stefan Dominik Patrick Fabian Thomas Lorenz Michael|Julia Verena Magdalena Anja Tamara Kristina Lara|Hochleitner Gstrein Moosbrugger Pirchner Kaltenegger Schwaiger Rieser Thaler',
  CZE: 'Jakub Tomáš Ondřej Petr Vojtěch Marek Adam|Tereza Lucie Eliška Barbora Klára Veronika Aneta|Havlíček Dvorský Kolman Šimek Hrubeš Vaněček Polívka Blažek',
  FIN: 'Eero Mikko Antti Juho Ville Otto Lauri|Aino Helmi Venla Sini Noora Emmi Kaisa|Koskela Rantanen Heikkala Lahtinen Mäkipää Salonen Virtala Niskanen',
  UKR: 'Andrij Taras Bohdan Roman Oleh Maksym Denys|Oksana Iryna Daryna Olha Kateryna Sofija Nadija|Kovalenko Hrytsenko Melnytschuk Bondar Tkatschuk Lysenko Schewtschuk Marynenko',
  SLO: 'Matej Rok Luka Žan Anže Miha|Ana Eva Nika Tina Zala Maša|Kranjec Zupančič Hribar Kobal Oblak Vidmar',
  USA: 'Tyler Ethan Cody Mason Wyatt Logan|Emma Hailey Paige Madison Grace Chloe|Harlow Whitcomb Brooks Callahan Mercer Redding',
  KAZ: 'Timur Daniyar Ruslan Yerlan Nurlan|Aigerim Dana Kamila Alina Saule|Akhmetov Suleimen Bekov Karimov Omarov',
  POL: 'Kamil Mateusz Bartosz Szymon Jakub|Zuzanna Kinga Natalia Magda Oliwia|Wrona Zawadzki Gajda Sikora Majka Bielak',
  EST: 'Kristjan Markus Rasmus Siim Karl|Liis Kadri Triin Mari Helen|Tamme Kask Raudsepp Lepik Saarema Pärn',
  LAT: 'Janis Edgars Toms Rihards Kristaps|Laura Elina Sanita Ilze Marta|Kalnins Ozolins Berzins Liepins Krumins',
  LTU: 'Tomas Lukas Mantas Karolis Jonas|Gabija Ugne Lina Rasa Egle|Petrauskas Balciunas Zukas Navickas Urbonas',
  BUL: 'Georgi Dimitar Ivajlo Stefan Nikola|Maria Elena Desislava Radost Vesela|Petkow Dimitrow Stojanow Kolew Marinow',
  SVK: 'Martin Peter Michal Samuel Juraj|Zuzana Lenka Katarina Jana Petra|Horvath Balaz Kucera Hudak Slobodnik',
  CAN: 'Liam Noah Owen Carter Wesley|Megan Brooke Avery Kendra Leah|Fraserton Beaumont Tremblant MacKay Lindsey Dawson',
  BEL: 'Arthur Louis Jules Victor Simon|Lotte Louise Juliette Amélie Marie|Delvaux Janssens Lambrecht Mertens Claessens',
  ROU: 'Andrei Mihai Stefan Vlad Radu|Ioana Andreea Elena Daria Bianca|Popa Munteanu Ciobanu Lazar Rusu',
};

function skillsAround(level, rng, spread = 6) {
  const v = (off = 0, s = spread) => Math.round(clamp(level + off + rng.gauss() * s, 35, 97));
  const shoot = rng.gauss() * 4;
  return { prone: v(shoot), standing: v(shoot), endurance: v(0, 4.5), sprint: v(0, 8), handling: v(0, 7), shootSpeed: v(0, 8), recovery: v(0, 7), nerves: v(0, 9) };
}

let counter = 0;
export function makeAthlete(nation, gender, level, rng, taken, age) {
  const [m, f, l] = NAMES[nation].split('|').map((x) => x.split(' '));
  let first, last, tries = 0;
  do { first = rng.pick(gender === 'f' ? f : m); last = rng.pick(l); } while (taken.has(first + last) && tries++ < 60);
  taken.add(first + last);
  const height = Math.round((gender === 'f' ? 169 : 182) + rng.gauss() * 5);
  const bmi = (gender === 'f' ? 21.4 : 22.9) + rng.gauss() * 0.9;
  const skills = skillsAround(level, rng);
  return {
    id: `${nation}-${gender}-${counter++}-${rng.int(100, 999)}`, first, last, nation, gender,
    age: age ?? Math.round(clamp(26.5 + rng.gauss() * 4, 19, 37)),
    height, weight: Math.round(bmi * (height / 100) ** 2), skills, fatigue: rng.range(5, 20),
  };
}

/** Macht aus den groben Werten der Namensliste ein volles Profil. Je Name immer gleich. */
function fromRoster(a, year, taken) {
  const rng = new Rng([...(a.first + a.last)].reduce((h, c) => Math.imul(h, 31) + c.codePointAt(0) | 0, 7));
  const near = (v, s) => Math.round(clamp(v + rng.gauss() * s, 40, 98));
  taken.add(a.first + a.last);
  const base = makeAthlete(a.nation, a.gender, 70, rng, new Set());
  return {
    ...base, id: `${a.nation}-${a.gender}-${a.first}-${a.last}`, first: a.first, last: a.last,
    age: a.born ? year - a.born : base.age,
    skills: { prone: near(a.shoot + 1, 2), standing: near(a.shoot - 1, 2), endurance: near(a.ski, 1), sprint: near(a.ski - 1, 4), handling: near(a.ski - 2, 4), shootSpeed: near(a.shoot - 2, 5), recovery: near(a.ski - 3, 4), nerves: near((a.shoot + a.ski) / 2, 4) },
  };
}

export function buildField(gender, seed, year = 2026) {
  const rng = new Rng(seed);
  const taken = new Set();
  const out = [];
  for (const [code, n] of Object.entries(NATIONS)) {
    const fixed = ROSTER.filter((a) => a.nation === code && a.gender === gender);
    for (const a of fixed) out.push(fromRoster(a, year, taken));
    for (let i = fixed.length; i < Math.max(4, n.quota) + 2; i++) {
      out.push(makeAthlete(code, gender, n.level + 2 - i * 1.9, rng, taken));
    }
  }
  return out;
}

export const fullName = (a) => `${a.first} ${a.last}`;
export const strength = (a) => overall(a.skills);
