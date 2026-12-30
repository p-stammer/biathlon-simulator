// Aussehen eines Athleten. Zufällig, aber je Athlet immer gleich. Es bildet echte Personen nicht nach.
export const HAIR = { blond: '#e3c07a', hellbraun: '#a9764a', braun: '#5e3b26', schwarz: '#231b1a', rot: '#b4532a' };
export const HEADWEAR = { muetze: 'Mütze', stirnband: 'Stirnband', kappe: 'Kappe' };
const SKIN = ['#f3cfae', '#eec09b', '#f7d9bf', '#dba783', '#c48a62'];
const LENS = ['#ff8a1f', '#2b2f3f', '#2fb7d6', '#d63a8a', '#f2cf1d'];
const SKIS = ['#ffffff', '#d6173a', '#f2cf1d', '#17a35b', '#0a47c2', '#ff7a1a', '#16181f'];

// Hauptfarbe, Zweitfarbe, Hose
const SUITS = {
  NOR: ['#c8102e', '#ffffff', '#14213f'], FRA: ['#1f4fbf', '#ffffff', '#c92a3a'], GER: ['#22252e', '#e8b400', '#c8202f'], SWE: ['#f2c400', '#1f6fd0', '#1f4f9a'],
  ITA: ['#2a6fdb', '#ffffff', '#12305f'], SUI: ['#e0262b', '#ffffff', '#2a2d36'], AUT: ['#ffffff', '#d92b3a', '#d92b3a'], CZE: ['#2f55b0', '#d92b3a', '#f2f4f8'],
  FIN: ['#ffffff', '#2f6fd0', '#2f6fd0'], UKR: ['#f5d21d', '#2a74d4', '#2a74d4'], SLO: ['#2f9e55', '#ffffff', '#1f4f8a'], USA: ['#28386e', '#d92b3a', '#e9edf5'],
  KAZ: ['#19a7b8', '#f2cf1d', '#0e5f6e'], POL: ['#ffffff', '#d9415d', '#8f1f35'], EST: ['#3f8fd0', '#16181f', '#e9edf5'], LAT: ['#8d2b3a', '#ffffff', '#4d1620'],
  LTU: ['#f0b91a', '#2d8a4a', '#a52a34'], BUL: ['#ffffff', '#2f9e6e', '#b8313c'], SVK: ['#4b6cb7', '#ffffff', '#b8313c'], CAN: ['#d92b3a', '#16181f', '#16181f'],
  BEL: ['#16181f', '#f2cf1d', '#c9303c'], ROU: ['#f2cf1d', '#2f55b0', '#b8313c'],
};

export function looksOf(a) {
  let h = 2166136261;
  for (const c of a.id) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  const pick = (list, salt) => list[(Math.imul(h ^ (salt * 2654435761), 1597334677) >>> 8) % list.length];
  const [suit, trim, legs] = SUITS[a.nation];
  const own = a.looks ?? {};
  return {
    suit, trim, legs,
    skin: pick(SKIN, 1), hair: HAIR[own.hair] ?? pick(Object.values(HAIR), 2),
    headwear: own.headwear ?? pick(Object.keys(HEADWEAR), 3),
    long: own.long ?? (a.gender === 'f' ? pick([true, true, true, false], 4) : pick([false, false, false, false, true], 4)),
    beard: a.gender === 'm' && (own.beard ?? pick([true, false, false], 5)),
    lens: pick([...LENS, null], 6), skis: pick(SKIS, 7), poles: pick(['#333c4d', '#d6173a', '#eef2f8', '#0a47c2'], 8),
    tall: a.height / 180, broad: Math.sqrt(a.weight / (a.height / 100) ** 2 / 22.5),
  };
}
