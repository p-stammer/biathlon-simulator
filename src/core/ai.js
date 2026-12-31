import { clamp } from './rng.js';
import { BOX_LEN, BOX_WIDTH, availableRatio, cornerLimit, ratioFor, tuckSpeed } from './physics.js';

// Das Profil bleibt über mehrere Rennen erkennbar, die Tagesverfassung variiert.
export const TACTICS = {
  mountain: ['Bergspezialist', 'Verschärft das Tempo in längeren Anstiegen.'],
  sprint: ['Schlusssprinter', 'Bleibt lange im Windschatten und sprintet spät.'],
  range: ['Schießspezialist', 'Nimmt vor der Matte früher Tempo heraus.'],
  steady: ['Allrounder', 'Hält ein gleichmäßiges Tempo und nutzt Lücken im Feld.'],
};

export function tacticOf(athlete) {
  const k = athlete.skills, shooting = (k.prone + k.standing) / 2;
  if (shooting >= Math.max(k.sprint, k.endurance) + 2) return 'range';
  if (k.sprint > k.endurance + 2) return 'sprint';
  if (k.endurance > k.sprint + 2) return 'mountain';
  return 'steady';
}

/** Persönlichkeit: bestimmt Renneinteilung, Angriffslust und Geduld. */
export function makeBrain(rng) {
  return {
    aggression: rng.next(), // Lust auf Attacken und Tempoverschärfungen
    patience: rng.range(2, 6), // Sekunden, bevor überholt wird
    risk: rng.range(0.88, 0.985), // Anteil der sicheren Kurvengeschwindigkeit
    pace: rng.gauss() * 0.012,
    lane: rng.range(-0.6, 0.6),
    behind: 0, attackUntil: 0, nextThink: 0, wantPass: false, passSide: 0, pushing: false,
  };
}

/** Anteil der Restenergie, der zu diesem Zeitpunkt im Tank sein soll. */
const energyPlan = (progress) => (progress < 0.8 ? 0.66 - 0.3 * progress + 0.3 * Math.exp(-progress * 18) : 0.42 - 2.2 * (progress - 0.8));

/**
 * Entscheidet Tempo und Linie. view: { ahead[], behind[] (gap, d, sk), progress 0..1, remaining m, toRange m, massed }
 */
export function think(sk, view, race, dt) {
  const { track } = sk;
  const p = sk.phys, b = sk.brain, now = race.time;
  const grade = track.gradeAt(sk.dist);
  const ctl = { ratio: 1, brake: 0, tuck: false, steer: 0, push: false };

  // 1. Solo-Tempo: am Berg investieren, bergab erholen, Energieplan einhalten
  const err = sk.energy / 100 - energyPlan(view.progress) * (sk.cap / 100);
  let solo = 1.1 + b.pace + clamp(grade, -0.02, 0.1) * 2.6 + clamp(err, -0.35, 0.35) * (1.1 + 8 * Math.max(0, view.progress - 0.8));
  const mountain = b.tactic === 'mountain', sprinter = b.tactic === 'sprint';
  if (mountain && grade > 0.035 && err > -0.08) solo += 0.07;
  if (sprinter && view.progress < 0.8 && view.massed) solo -= 0.025;
  const approach = b.tactic === 'range' ? 120 : 85;
  if (view.toRange < approach) solo *= sk.pulse > 165 ? 0.82 : 0.93; // Puls vor dem Schießstand senken
  if (track.kind === 'penalty') solo = 1.02;

  // 2. Rennsituation
  const sprintFrom = (sprinter ? 45 : 110) + sk.athlete.skills.sprint * 1.3;
  const finishing = view.last && view.remaining < sprintFrom;
  const lead = view.ahead.find((o) => o.gap < 16 && (o.gap > BOX_LEN || Math.abs(o.d - sk.d) < BOX_WIDTH)); // wer daneben läuft, zählt nicht
  const tail = view.behind.find((o) => o.gap < 5);
  let ratio = solo;
  let target = b.lane - Math.sign(track.curveAt(sk.dist + 6)) * -0.9 * clamp(Math.abs(track.curveAt(sk.dist + 6)) * 40, 0, 1);

  if (finishing) {
    ratio = 1 + 1.15 * (sk.energy / 100) * p.tank / p.cp / Math.max(3, view.remaining / Math.max(4, sk.v));
    ratio = Math.max(ratio, 1.05);
  } else if (view.massed && track.kind !== 'penalty' && now > b.nextThink && now > b.attackUntil) {
    b.nextThink = now + 4;
    const reserve = err > -0.08 && sk.energy > 28;
    const climbing = grade > 0.03;
    const p0 = (view.last ? 0.11 : 0.018) * (0.4 + 1.2 * b.aggression) * (climbing ? 1.6 : 0.5);
    // Nur ein echter Sichtkontakt in derselben Runde löst eine Reaktion aus.
    const duel = b.opponent && [lead, tail].some((o) => o?.sk.athlete.id === b.opponent && o.sk.lap === sk.lap);
    const counter = duel && view.last && view.remaining < 480 && !b.countered;
    if (reserve && (tail || lead) && view.toRange > 150 && (counter || race.rng.chance(p0 * (mountain && climbing ? 2 : 1)))) {
      b.attackUntil = now + race.rng.range(9, 16);
      if (counter) { b.countered = true; race.emit('counter', sk); }
    }
  }
  const attacking = now < b.attackUntil && sk.energy > 14 && !finishing && view.toRange > approach && track.kind !== 'penalty';
  if (attacking) ratio = Math.max(ratio, 1.32);

  // 3. Gruppe: dranbleiben, solange es vertretbar ist, nicht wegen Kleinigkeiten überholen
  if (lead && !finishing && track.kind !== 'penalty') {
    const lf = lead.sk;
    const gapFree = lead.gap - BOX_LEN;
    const hold = ratioFor(p, Math.max(2, lf.v), grade, sk.draft, clamp((gapFree - 0.7) * 0.35, -1, 0.8));
    const maxExtra = view.massed || view.last ? 0.06 + 0.2 * view.progress ** 2 : 0.07;
    const canHold = hold <= solo + maxExtra + (sk.energy > 35 ? 0.05 : 0) && sk.energy > 12;
    // So viel Leistung bliebe hinter dem Vordermann ungenutzt. Bergab zählt stattdessen das Tempo beim Auflaufen.
    const downhill = grade < -0.025;
    const surplus = downhill ? (sk.v - lf.v - 0.8) * 0.4 : solo - hold;
    // Früh im Rennen Mann gegen Mann ist man im Windschatten zufrieden, später weniger
    const content = view.massed ? (sprinter ? 0.42 : 0.3) * (1 - view.progress) : 0;
    const slow = lf.v < 1.5 || surplus > 0.32 + content;
    if (attacking || slow || (surplus > 0.12 + content && gapFree < 3)) b.behind += dt * (slow || attacking ? 5 : 1);
    else b.behind = Math.max(0, b.behind - dt * 2);
    b.behind = Math.min(b.behind, b.patience + 2);
    b.wantPass = b.behind > b.patience && !(view.massed && view.progress < 0.02);
    if (!b.wantPass) {
      if (gapFree < 9 && canHold) ratio = Math.min(hold, availableRatio(sk));
      else if (gapFree >= 9 && canHold) ratio = Math.min(solo + maxExtra, 1.25);
      if (gapFree < 7) target = lead.d;
    } else {
      ratio = Math.max(ratio, Math.min(hold, 1.1) + 0.12);
      target = passLane(sk, view, b);
    }
  } else {
    b.behind = 0; b.wantPass = false; b.passSide = 0;
    if (!attacking && !finishing && view.massed && tail && view.progress < 0.6) ratio *= 0.9 + 0.16 * view.progress; // vorne im Wind nicht überziehen
    if (finishing && lead) target = passLane(sk, view, b);
  }

  // 4. Abfahrt und Kurven
  if ((grade < -0.025 && sk.v > tuckSpeed(grade) - (sk.energy < 25 ? 1.5 : 0)) || sk.v > 11) ctl.tuck = true;
  const look = Math.max(6, sk.v * 2.2);
  for (let x = 0; x <= look; x += 4) {
    const lim = cornerLimit(track, sk.dist + x, p.grip) * b.risk;
    const allowed = Math.sqrt(lim * lim + 2 * 2.4 * x);
    if (sk.v > allowed) { ctl.brake = clamp((sk.v - allowed) * 0.9, 0.15, 1); break; }
    if (sk.v > allowed - 0.4) { ctl.tuck = false; ratio = 0; }
  }

  // 5. In der Hocke anschieben: Teamkollegen immer, andere nur, wenn man ohnehin folgen will
  if (ctl.tuck && lead && !b.wantPass && lead.gap < BOX_LEN + 0.5) {
    ctl.push = lead.sk.athlete.nation === sk.athlete.nation || (view.massed && b.aggression < 0.5);
  }

  ctl.ratio = clamp(ratio, 0.3, p.maxRatio);
  const curve = track.curveAt(sk.dist);
  const counter = (Math.sign(curve) * Math.min(sk.demand, 2) * 1.5) / p.steer;
  ctl.steer = clamp((target - sk.d) * 1.1 + counter, -1, 1);
  return ctl;
}

/** Freie Spur neben dem Vordermann suchen; einmal gewählte Seite beibehalten. */
function passLane(sk, view, b) {
  const lead = view.ahead[0];
  if (!lead) return sk.d;
  const hw = sk.track.halfWidth - 0.6;
  let best = sk.d, cost = Infinity;
  for (let lane = -hw; lane <= hw; lane += 0.45) {
    let c = Math.abs(lane - sk.d) + (Math.sign(lane - lead.d) === b.passSide ? 0 : 0.5);
    for (const o of view.ahead) {
      if (o.gap < 9 && Math.abs(o.d - lane) < BOX_WIDTH + 0.15 && o.sk.v < sk.v + 0.6) c += 6 - o.gap * 0.4;
    }
    if (c < cost) { cost = c; best = lane; }
  }
  b.passSide = Math.sign(best - lead.d);
  return best;
}
