// Aussehen eines Athleten. Zufällig, aber je Athlet immer gleich. Es bildet echte Personen nicht nach.
export const HAIR = { blond: '#e3c07a', hellbraun: '#a9764a', braun: '#5e3b26', schwarz: '#231b1a', rot: '#b4532a', grau: '#a9adb5' };
export const STYLES = { kurz: 'Kurz', glatze: 'Glatze', locken: 'Locken', lang: 'Lang offen', zopf: 'Pferdeschwanz', dutt: 'Dutt', zoepfe: 'Zwei Zöpfe' };
export const BEARDS = { ohne: 'Kein Bart', kurz: 'Kurz', lang: 'Lang', schnauzer: 'Schnauzer', kinn: 'Kinnbart' };
export const HEADWEAR = { muetze: 'Mütze', stirnband: 'Stirnband', kappe: 'Kappe', ohne: 'Ohne' };
export const SKIN = { hell: '#f7d9bf', rosig: '#f3cfae', mittel: '#eec09b', gebraeunt: '#dba783', dunkel: '#8d5b3e' };
export const LENS = { ohne: null, orange: '#ff8a1f', schwarz: '#2b2f3f', blau: '#2fb7d6', pink: '#d63a8a', gelb: '#f2cf1d' };
export const KITS = { team: 'Nationalteam', polar: 'Polarlicht', lava: 'Abendrot' };
export const SKIS = { weiss: '#ffffff', rot: '#d6173a', gelb: '#f2cf1d', gruen: '#17a35b', blau: '#0a47c2', orange: '#ff7a1a', schwarz: '#16181f' };

// Hauptfarbe, Zweitfarbe, Hose
const SUITS = {
  NOR: ['#c8102e', '#ffffff', '#14213f'], FRA: ['#1f4fbf', '#ffffff', '#c92a3a'], GER: ['#22252e', '#e8b400', '#c8202f'], SWE: ['#f2c400', '#1f6fd0', '#1f4f9a'],
  ITA: ['#2a6fdb', '#ffffff', '#12305f'], SUI: ['#e0262b', '#ffffff', '#2a2d36'], AUT: ['#ffffff', '#d92b3a', '#d92b3a'], CZE: ['#2f55b0', '#d92b3a', '#f2f4f8'],
  FIN: ['#ffffff', '#2f6fd0', '#2f6fd0'], UKR: ['#f5d21d', '#2a74d4', '#2a74d4'], SLO: ['#2f9e55', '#ffffff', '#1f4f8a'], USA: ['#28386e', '#d92b3a', '#e9edf5'],
  KAZ: ['#19a7b8', '#f2cf1d', '#0e5f6e'], POL: ['#ffffff', '#d9415d', '#8f1f35'], EST: ['#3f8fd0', '#16181f', '#e9edf5'], LAT: ['#8d2b3a', '#ffffff', '#4d1620'],
  LTU: ['#f0b91a', '#2d8a4a', '#a52a34'], BUL: ['#f4f6fa', '#2f9e6e', '#b8313c'], SVK: ['#4b6cb7', '#ffffff', '#b8313c'], CAN: ['#d92b3a', '#16181f', '#16181f'],
  BEL: ['#16181f', '#f2cf1d', '#c9303c'], ROU: ['#f2cf1d', '#2f55b0', '#b8313c'],
};

export function looksOf(a) {
  let h = 2166136261;
  for (const c of a.id) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  const pick = (list, salt) => list[(Math.imul(h ^ (salt * 2654435761), 1597334677) >>> 8) % list.length];
  const own = a.looks ?? {};
  const [suit, trim, legs] = own.kit === 'polar' ? ['#103252', '#28e6ca', '#0a1a34']
    : own.kit === 'lava' ? ['#6b1748', '#ff8152', '#291638'] : SUITS[a.nation];
  return {
    suit, trim, legs,
    skin: SKIN[own.skin] ?? pick(Object.values(SKIN).slice(0, 4), 1),
    hair: HAIR[own.hair] ?? pick(Object.values(HAIR).slice(0, 5), 2),
    style: own.style ?? (own.long ? 'zopf' : pick(a.gender === 'f' ? ['zopf', 'zopf', 'zoepfe', 'dutt', 'lang', 'kurz'] : ['kurz', 'kurz', 'kurz', 'locken', 'glatze', 'lang'], 4)),
    beard: a.gender === 'f' ? 'ohne' : own.beard || (a.looks ? 'ohne' : pick(['ohne', 'ohne', 'ohne', 'kurz', 'kurz', 'lang', 'schnauzer', 'kinn'], 5)),
    headwear: own.headwear ?? pick(['muetze', 'stirnband', 'kappe'], 3),
    lens: own.lens ? LENS[own.lens] : pick(Object.values(LENS), 6),
    skis: SKIS[own.skis] ?? pick(Object.values(SKIS), 7), poles: pick(['#333c4d', '#d6173a', '#eef2f8', '#0a47c2'], 8),
    tall: a.height / 181, broad: Math.sqrt(a.weight / (a.height / 100) ** 2 / 22.5),
  };
}
