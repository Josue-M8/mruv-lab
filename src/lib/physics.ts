import { D12, D23, G, type ParsedResults, type RunResult } from './constants';

export const rad = (deg: number) => (deg * Math.PI) / 180;

export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** Sample standard deviation (n − 1). */
export function std(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((acc, x) => acc + (x - m) ** 2, 0) / (xs.length - 1));
}

export const theoreticalAccel = (angleDeg: number) => G * Math.sin(rad(angleDeg));

/** Effective friction coefficient from a = g(sinθ − μ cosθ). */
export const effectiveMu = (aExp: number, angleDeg: number) =>
  (G * Math.sin(rad(angleDeg)) - aExp) / (G * Math.cos(rad(angleDeg)));

const isNum = (x: number | undefined): x is number => typeof x === 'number' && Number.isFinite(x);

/**
 * Builds a complete run from the values printed by the Arduino.
 * Missing values are derived from the sensor geometry (10, 25, 40 cm).
 */
export function buildRun(p: ParsedResults, angleDeg: number, id: number): RunResult | null {
  const t12 = p.t12;
  const t23 = p.t23;
  let vm1 = p.vm1;
  let vm2 = p.vm2;
  if (!isNum(vm1) && isNum(t12) && t12 > 0) vm1 = D12 / t12;
  if (!isNum(vm2) && isNum(t23) && t23 > 0) vm2 = D23 / t23;

  let aExp = p.aExp;
  if (!isNum(aExp) && isNum(vm1) && isNum(vm2) && isNum(t12) && isNum(t23)) {
    aExp = (vm2 - vm1) / ((t12 + t23) / 2);
  }
  if (!isNum(aExp) || !isNum(t12) || !isNum(t23)) return null;

  const v0 = isNum(p.v0) ? p.v0 : (vm1 ?? 0) - (aExp * t12) / 2;
  const v2 = isNum(p.v2) ? p.v2 : v0 + aExp * t12;
  const vf = isNum(p.vf) ? p.vf : v2 + aExp * t23;
  const aTeo = isNum(p.aTeo) ? p.aTeo : theoreticalAccel(angleDeg);
  const friction = isNum(p.friction) ? p.friction : aExp - aTeo;
  const pctDiff = isNum(p.pctDiff)
    ? p.pctDiff
    : Math.abs(aTeo) > 1e-6
      ? (Math.abs(aExp - aTeo) / Math.abs(aTeo)) * 100
      : 0;

  return {
    id,
    angleDeg,
    t12,
    t23,
    ttotal: t12 + t23,
    vm1: vm1 ?? D12 / t12,
    vm2: vm2 ?? D23 / t23,
    v0,
    v2,
    vf,
    aExp,
    aTeo,
    friction,
    pctDiff,
    stopDistCm: isNum(p.stopDist) ? p.stopDist : null,
    timestamp: Date.now(),
  };
}

export interface Summary {
  n: number;
  angleDeg: number;
  sameAngle: boolean;
  t12: number;
  t23: number;
  ttotal: number;
  v0: number;
  v0Std: number;
  v2: number;
  vf: number;
  vfStd: number;
  vm1: number;
  vm2: number;
  aExp: number;
  aExpStd: number;
  aTeo: number;
  friction: number;
  pctDiff: number;
  mu: number;
  muStd: number;
  cv: number; // % coefficient of variation of a_exp
}

export function summarize(runs: RunResult[]): Summary {
  const pick = (k: keyof RunResult) => runs.map((r) => r[k] as number);
  const aExps = pick('aExp');
  const mus = runs.map((r) => effectiveMu(r.aExp, r.angleDeg));
  const angles = pick('angleDeg');
  const aExp = mean(aExps);
  const aExpStd = std(aExps);
  return {
    n: runs.length,
    angleDeg: mean(angles),
    sameAngle: angles.every((a) => a === angles[0]),
    t12: mean(pick('t12')),
    t23: mean(pick('t23')),
    ttotal: mean(pick('ttotal')),
    v0: mean(pick('v0')),
    v0Std: std(pick('v0')),
    v2: mean(pick('v2')),
    vf: mean(pick('vf')),
    vfStd: std(pick('vf')),
    vm1: mean(pick('vm1')),
    vm2: mean(pick('vm2')),
    aExp,
    aExpStd,
    aTeo: mean(pick('aTeo')),
    friction: mean(pick('friction')),
    pctDiff: mean(pick('pctDiff')),
    mu: mean(mus),
    muStd: std(mus),
    cv: Math.abs(aExp) > 1e-9 ? (aExpStd / Math.abs(aExp)) * 100 : 0,
  };
}

/** x(t) = v0·t + ½·a·t², respecting that a decelerating cart stops (no reversing). */
export function kinematicsAt(v0: number, a: number, t: number): { x: number; v: number; stopped: boolean } {
  if (a < 0 && v0 > 0) {
    const tStop = -v0 / a;
    if (t >= tStop) return { x: v0 * tStop + 0.5 * a * tStop * tStop, v: 0, stopped: true };
  }
  return { x: v0 * t + 0.5 * a * t * t, v: v0 + a * t, stopped: false };
}

/** Time and velocity when reaching distance X (m). Returns null if the cart stops before. */
export function reachDistance(
  v0: number,
  a: number,
  X: number,
): { t: number; v: number } | { stopAt: number; tStop: number } {
  if (Math.abs(a) < 1e-9) return v0 > 0 ? { t: X / v0, v: v0 } : { stopAt: 0, tStop: 0 };
  const disc = v0 * v0 + 2 * a * X;
  if (disc < 0) {
    return { stopAt: -(v0 * v0) / (2 * a), tStop: -v0 / a };
  }
  const v = Math.sqrt(disc);
  return { t: (v - v0) / a, v };
}

export function curve(v0: number, a: number, tMax: number, kind: 'x' | 'v', steps = 40) {
  const pts: { t: number; y: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (tMax * i) / steps;
    const k = kinematicsAt(v0, a, t);
    pts.push({ t: +t.toFixed(4), y: +(kind === 'x' ? k.x : k.v).toFixed(4) });
  }
  return pts;
}

/* ───────────────────────── Simulation ───────────────────────── */

function gauss(): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Time to reach x for x = v0 t + ½ a t² */
function timeAt(x: number, v0: number, a: number): number {
  if (Math.abs(a) < 1e-9) return x / v0;
  return (-v0 + Math.sqrt(v0 * v0 + 2 * a * x)) / a;
}

export interface SimScript {
  lines: { delay: number; text: string }[];
  totalMs: number;
}

/**
 * Generates the exact Serial lines an Arduino run would print.
 * μ ≈ 0.088 gives a ≈ 2.54 m/s² at 20° (a_teo = 3.36 m/s²).
 */
export function simulateRun(angleDeg: number, motorLevel: number): SimScript {
  const th = rad(angleDeg);
  const mu = 0.088 + gauss() * 0.003;
  const aTrue = G * (Math.sin(th) - mu * Math.cos(th)) + gauss() * 0.05;
  const lvl = motorLevel > 0 ? motorLevel : 2;
  let v0True = 0.55 + 0.17 * lvl + gauss() * 0.025;
  const minV3 = 0.15;
  if (v0True * v0True + 2 * aTrue * (D12 + D23) < minV3 * minV3) {
    v0True = Math.sqrt(minV3 * minV3 - 2 * aTrue * (D12 + D23));
  }

  // The Arduino measures with millis(): round to whole ms.
  const t2 = Math.round(timeAt(D12, v0True, aTrue) * 1000) / 1000;
  const t3 = Math.round(timeAt(D12 + D23, v0True, aTrue) * 1000) / 1000;
  const t12 = t2;
  const t23 = +(t3 - t2).toFixed(3);

  const vm1 = D12 / t12;
  const vm2 = D23 / t23;
  const a = (vm2 - vm1) / ((t12 + t23) / 2);
  const v0 = vm1 - (a * t12) / 2;
  const v2 = vm1 + (a * t12) / 2;
  const vf = vm2 + (a * t23) / 2;
  const aTeo = G * Math.sin(th);
  const fr = a - aTeo;
  const pct = Math.abs(aTeo) > 1e-6 ? (Math.abs(fr) / aTeo) * 100 : 0;
  const stop = 2.5 + Math.random() * 4.5;

  const t3ms = t3 * 1000;
  const res = [
    '',
    '========== RESULTADOS ==========',
    `Intervalo Tramo 1 (t12) : ${t12.toFixed(3)} s`,
    `Intervalo Tramo 2 (t23) : ${t23.toFixed(3)} s`,
    `Velocidad media Tramo 1 (vm1) : ${vm1.toFixed(3)} m/s`,
    `Velocidad media Tramo 2 (vm2) : ${vm2.toFixed(3)} m/s`,
    `Velocidad inicial en S1 (v0)  : ${v0.toFixed(3)} m/s`,
    `Velocidad en S2         (v2)  : ${v2.toFixed(3)} m/s`,
    `Velocidad final en S3   (vf)  : ${vf.toFixed(3)} m/s`,
    `Aceleracion experimental (a)  : ${a.toFixed(3)} m/s2`,
    `Aceleracion teorica sin friccion : ${aTeo.toFixed(3)} m/s2`,
    `Efecto de friccion (a_exp-a_teo) : ${fr.toFixed(3)} m/s2`,
    `Diferencia porcentual            : ${pct.toFixed(2)} %`,
    `Distancia de parada       : ${stop.toFixed(1)} cm`,
    '================================',
  ];

  const lines = [
    { delay: 0, text: '>>> PRUEBA INICIADA' },
    { delay: t2 * 1000, text: 'Sensor IR 2 detectado' },
    { delay: t3ms, text: 'Sensor IR 3 detectado' },
    ...res.filter(Boolean).map((text, i) => ({ delay: t3ms + 650 + i * 35, text })),
  ];
  return { lines, totalMs: t3ms + 650 + res.length * 35 };
}

/* ───────────────────────── Formatting ───────────────────────── */

export const fmt = (x: number | null | undefined, d = 3) =>
  x === null || x === undefined || !Number.isFinite(x) ? '—' : x.toFixed(d);

export function sign(x: number, d = 3) {
  return `${x < 0 ? '−' : '+'} ${Math.abs(x).toFixed(d)}`;
}
