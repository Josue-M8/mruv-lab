import type { ResultKey } from './constants';

export type SerialEvent =
  | { type: 'start' }
  | { type: 'ir'; sensor: 2 | 3 }
  | { type: 'field'; key: ResultKey; value: number }
  | { type: 'irStatus'; sensor: 1 | 2 | 3; detected: boolean }
  | { type: 'distance'; cm: number }
  | { type: 'none' };

/** Lowercase, no accents, single spaces. */
export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

// Order matters: each line is matched with startsWith against these prefixes.
const FIELDS: { key: ResultKey; prefix: string }[] = [
  { key: 't12', prefix: 'intervalo tramo 1' },
  { key: 't23', prefix: 'intervalo tramo 2' },
  { key: 'vm1', prefix: 'velocidad media tramo 1' },
  { key: 'vm2', prefix: 'velocidad media tramo 2' },
  { key: 'v0', prefix: 'velocidad inicial en s1' },
  { key: 'v2', prefix: 'velocidad en s2' },
  { key: 'vf', prefix: 'velocidad final en s3' },
  { key: 'aExp', prefix: 'aceleracion experimental' },
  { key: 'aTeo', prefix: 'aceleracion teorica' },
  { key: 'friction', prefix: 'efecto de friccion' },
  { key: 'pctDiff', prefix: 'diferencia porcentual' },
  { key: 'stopDist', prefix: 'distancia de parada' },
];

const NUM_RE = /(-?\d+(?:[.,]\d+)?)\s*([a-zA-Z/%^²0-9]*)/;

function extractNumber(afterColon: string): { value: number; unit: string } | null {
  const m = afterColon.match(NUM_RE);
  if (!m) return null;
  const value = parseFloat(m[1].replace(',', '.'));
  if (!Number.isFinite(value)) return null;
  return { value, unit: (m[2] ?? '').toLowerCase() };
}

/** Converts every field to SI (s, m/s, m/s²) except stop distance (cm) and %. */
function toStandardUnits(key: ResultKey, value: number, unit: string): number {
  switch (key) {
    case 't12':
    case 't23':
      if (unit.startsWith('ms')) return value / 1000;
      if (unit.startsWith('us') || unit.startsWith('µs')) return value / 1e6;
      if (!unit && value > 20) return value / 1000; // bare millis()
      return value;
    case 'vm1':
    case 'vm2':
    case 'v0':
    case 'v2':
    case 'vf':
    case 'aExp':
    case 'aTeo':
    case 'friction':
      return unit.startsWith('cm') ? value / 100 : value;
    case 'stopDist':
      if (unit === 'm') return value * 100;
      if (unit.startsWith('mm')) return value / 10;
      return value;
    default:
      return value;
  }
}

/** Removes leading decorations such as ">", "-", "*", "|" before the text. */
function stripLead(s: string): string {
  return s.replace(/^[^a-z0-9]+/, '');
}

export function parseLine(raw: string): SerialEvent {
  const n = normalize(raw);
  if (!n) return { type: 'none' };

  if (n.includes('prueba iniciada')) return { type: 'start' };

  const ir = n.match(/sensor ir ?([23]) detectado/);
  if (ir) return { type: 'ir', sensor: ir[1] === '2' ? 2 : 3 };

  const body = stripLead(n);
  const colon = raw.indexOf(':');

  for (const f of FIELDS) {
    if (body.startsWith(f.prefix)) {
      if (colon < 0) return { type: 'none' };
      const num = extractNumber(raw.slice(colon + 1));
      if (!num) return { type: 'none' };
      return { type: 'field', key: f.key, value: toStandardUnits(f.key, num.value, num.unit) };
    }
  }

  // Sensor status (response to "E"), e.g. "IR1: LIBRE" / "IR 2 = DETECTADO"
  const st = body.match(/^(?:sensor )?ir ?([123])\s*[:=-]\s*(.*)$/);
  if (st) {
    const v = st[2];
    const negative = /libre|no detect|sin obst|inactivo|despejad|^0\b|high/.test(v);
    const positive = /detect|bloq|activ|ocup|obst|^1\b|low/.test(v);
    return { type: 'irStatus', sensor: Number(st[1]) as 1 | 2 | 3, detected: positive && !negative };
  }

  // Ultrasonic live reading, e.g. "Ultrasonico: 43.2 cm" / "Distancia: 12 cm"
  if ((body.startsWith('distancia') || body.includes('ultrason') || body.includes('hc-sr04')) && colon >= 0) {
    const num = extractNumber(raw.slice(colon + 1));
    if (num) return { type: 'distance', cm: toStandardUnits('stopDist', num.value, num.unit) };
  }

  return { type: 'none' };
}
