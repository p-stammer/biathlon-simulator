// Stimmung und Landschaft je Weltcup-Ort: Licht, Himmel, Bäume, Berge, Wetter, Besonderheit.
const base = {
  top: '#2f7fd6', horizon: '#cfe6fa', fog: '#d3e6f8', near: 55, far: 150, sun: '#fff1d2', sunPower: 2.3, sunPos: [-14, 22, 8], ambient: 1.9, sky: '#e8f3ff', ground: '#8fa8cf',
  snow: '#f4f8ff', trees: { spruce: 0.6, snowy: 0.4 }, density: 0.55, hills: 1, crowd: 0.6,
  mountains: { height: 60, count: 22, rock: '#6d86ad', snow: '#f5f9ff', line: 0.45 }, clouds: 7, snowfall: 0, lamps: false, stars: false, huts: '#7a4a2a', special: null,
};
const t = (o) => ({ ...base, ...o });
export const THEMES = {
  // Finnischer Kiefernwald am späten Nachmittag, flaches Land
  kontiolahti: t({ top: '#2366ac', horizon: '#ffb78d', fog: '#b5cce6', near: 25, far: 112, sun: '#ffd1a1', sunPower: 2.45, sunPos: [-6, 10, 15], ambient: 2.1, sky: '#c4e3ff', snow: '#f7fbff', trees: { pine: 0.35, birch: 0.08, snowy: 0.37, spruce: 0.2 }, density: 0.7, hills: 0.5, mountains: { ...base.mountains, height: 16, rock: '#5d7296', snow: '#7f93b5', line: 0.9 }, clouds: 5, huts: '#a3342e' }),
  // Sonniges Tiroler Hochtal
  hochfilzen: t({ mountains: { ...base.mountains, height: 95, line: 0.35 }, density: 0.4, trees: { spruce: 0.7, snowy: 0.3 } }),
  // Savoyer Dorf unter steilen Gipfeln
  legrandbornand: t({ top: '#1d6fd0', horizon: '#d9edfb', mountains: { height: 125, count: 26, rock: '#7c86a0', snow: '#ffffff', line: 0.3 }, density: 0.35, crowd: 0.95, village: true, clouds: 4 }),
  // Dichter, verschneiter Hochwald
  pokljuka: t({ top: '#a9b9cc', horizon: '#dfe7ef', fog: '#dce5ee', near: 32, far: 115, sun: '#ffffff', sunPower: 0.9, ambient: 2.5, trees: { snowy: 0.85, spruce: 0.15 }, density: 0.95, snowfall: 0.6, clouds: 0, crowd: 0.4, mountains: { ...base.mountains, height: 30, rock: '#a3b2c4', snow: '#c3cfdc', line: 0.5 } }),
  // Bayerische Alpen, volle Ränge
  ruhpolding: t({ top: '#2a78d8', horizon: '#d8ecfb', mountains: { height: 78, count: 22, rock: '#5f7da8', snow: '#f5f9ff', line: 0.5 }, crowd: 1, density: 0.6, village: true }),
  // Südtiroler Höhenlage: tiefblauer Himmel, Lärchen, Dreitausender
  antholz: t({ top: '#0f4fb8', horizon: '#b5dcf8', sun: '#fff6e0', sunPower: 2.8, mountains: { height: 150, count: 24, rock: '#8a8f9f', snow: '#ffffff', line: 0.25 }, trees: { larch: 0.4, spruce: 0.6 }, density: 0.45, clouds: 2, crowd: 0.8 }),
  // Abendrennen unter Flutlicht
  novemesto: t({ top: '#131c44', horizon: '#6a4d86', fog: '#4b4a7d', near: 45, far: 135, sun: '#dfe8ff', sunPower: 1.8, sunPos: [-10, 24, 4], ambient: 1.25, sky: '#b9c6ff', ground: '#4a5690', snow: '#e6ecff', stars: true, lamps: true, clouds: 0, crowd: 1, trees: { spruce: 0.8, snowy: 0.2 }, density: 0.7, mountains: { ...base.mountains, height: 26, rock: '#39406f', snow: '#5a6296', line: 0.7 } }),
  // Estnische Hügel, WM-Stimmung im goldenen Licht
  otepaeae: t({ top: '#3a86d8', horizon: '#ffe8c4', fog: '#f0e6d8', sun: '#ffdf9e', sunPower: 2.4, sunPos: [-18, 14, 9], trees: { birch: 0.45, spruce: 0.35, pine: 0.2 }, density: 0.6, mountains: { ...base.mountains, height: 14, rock: '#6c86a6', snow: '#93a8c2', line: 0.9 }, crowd: 1, huts: '#c98a2e' }),
  // Thüringer Nebel, enge Waldstücke
  oberhof: t({ top: '#8fa0b3', horizon: '#ccd6df', fog: '#cbd5de', near: 20, far: 92, sun: '#ffffff', sunPower: 0.7, ambient: 2.4, snow: '#eef2f6', density: 0.9, snowfall: 0.25, clouds: 0, crowd: 1, mountains: { ...base.mountains, height: 0, count: 0 } }),
  // Nordische Nacht mit Polarlicht
  oestersund: t({ top: '#071033', horizon: '#1f4a70', fog: '#20406a', near: 42, far: 130, sun: '#cfe0ff', sunPower: 1.5, sunPos: [-8, 24, 6], ambient: 1.15, sky: '#a8c4ff', ground: '#3b4f86', snow: '#dfe9ff', stars: true, aurora: true, lamps: true, clouds: 0, trees: { pine: 0.5, spruce: 0.3, birch: 0.2 }, density: 0.65, mountains: { ...base.mountains, height: 22, rock: '#1d2f55', snow: '#35507f', line: 0.7 } }),
  // Holmenkollen: Morgensonne, Schanze über dem Stadion
  oslo: t({ top: '#3f8ae0', horizon: '#ffe3cf', fog: '#efe4e2', sun: '#ffe0b0', sunPower: 2.3, sunPos: [-18, 15, 10], crowd: 1, special: 'jump', density: 0.65, trees: { spruce: 0.75, birch: 0.25 }, mountains: { ...base.mountains, height: 24, rock: '#6f8fae', snow: '#a9c0d6', line: 0.8 }, huts: '#a3342e' }),
};

// Ortsfarben, Brückenbau und Landschaft entlang der Loipe.
export const SITES = {
  kontiolahti:    { ink: '#123d82', accent: '#e5f7ff', bridge: 'timber', feature: 'logs' },
  hochfilzen:     { ink: '#a51b32', accent: '#fff3ec', bridge: 'roof', feature: 'rock' },
  legrandbornand: { ink: '#163688', accent: '#ff5269', bridge: 'roof', feature: 'hut' },
  pokljuka:       { ink: '#12614f', accent: '#c4f98b', bridge: 'timber', feature: 'logs' },
  ruhpolding:     { ink: '#175b9e', accent: '#c7f1ff', bridge: 'roof', feature: 'hut' },
  antholz:        { ink: '#006554', accent: '#ff5652', bridge: 'truss', feature: 'rock' },
  novemesto:      { ink: '#382671', accent: '#ff71c8', bridge: 'truss', feature: 'lamp' },
  otepaeae:       { ink: '#0a396c', accent: '#58deff', bridge: 'truss', feature: 'flag' },
  oberhof:        { ink: '#15473b', accent: '#ffd024', bridge: 'roof', feature: 'logs' },
  oestersund:     { ink: '#132d75', accent: '#ffda42', bridge: 'truss', feature: 'lamp' },
  oslo:           { ink: '#922338', accent: '#eff3ff', bridge: 'timber', feature: 'flag' },
};
