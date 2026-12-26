export const G = 9.81; // m/s²
export const RAMP_CM = 50;
export const SENSORS_CM = [10, 25, 40] as const;
export const D12 = (SENSORS_CM[1] - SENSORS_CM[0]) / 100; // m
export const D23 = (SENSORS_CM[2] - SENSORS_CM[1]) / 100; // m
export const MAX_RUNS = 3;

export type AngleCode = 'A' | 'B' | 'C';
export const ANGLES: Record<AngleCode, { deg: number; label: string; short: string }> = {
  A: { deg: 0, label: '0° (A - Horizontal)', short: 'Horizontal' },
  B: { deg: 10, label: '10° (B - Bajada)', short: 'Bajada' },
  C: { deg: 20, label: '20° (C - Bajada)', short: 'Bajada' },
};

export type MotorLevel = 0 | 1 | 2 | 3 | 4;

export type ResultKey =
  | 't12' | 't23' | 'vm1' | 'vm2' | 'v0' | 'v2' | 'vf'
  | 'aExp' | 'aTeo' | 'friction' | 'pctDiff' | 'stopDist';

export type ParsedResults = Partial<Record<ResultKey, number>>;

export interface RunResult {
  id: number;
  angleDeg: number;
  t12: number;
  t23: number;
  ttotal: number;
  vm1: number;
  vm2: number;
  v0: number;
  v2: number;
  vf: number;
  aExp: number;
  aTeo: number;
  friction: number;
  pctDiff: number;
  stopDistCm: number | null;
  timestamp: number;
}

export type RunPhase = 'esperando' | 'ir1' | 'ir2' | 'ir3' | 'procesando' | 'completada';

export const PHASE_LABEL: Record<RunPhase, string> = {
  esperando: 'Esperando IR1',
  ir1: 'En curso · Tramo 1',
  ir2: 'En curso · Tramo 2',
  ir3: 'Frenando · tras IR3',
  procesando: 'Procesando resultados',
  completada: 'Prueba completada',
};

export interface SensorState {
  ir1: boolean;
  ir2: boolean;
  ir3: boolean;
}

/** Timestamps (performance.now) of the current run, used by the animation. */
export interface RunEvents {
  ir1At: number | null;
  ir2At: number | null;
  ir3At: number | null;
  stopPosCm: number | null;
}

export const EMPTY_EVENTS: RunEvents = { ir1At: null, ir2At: null, ir3At: null, stopPosCm: null };

export interface LogLine {
  id: number;
  ts: number;
  dir: 'rx' | 'tx' | 'sys';
  text: string;
}

/** Series colors (rojo, yema, lima) + theoretical in black. */
export const RUN_COLORS = ['#e0342b', '#d19700', '#5e9c0a'] as const;
