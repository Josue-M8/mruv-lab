import { useEffect, useState } from 'react';
import { Sigma } from 'lucide-react';
import { ANGLES, D12, D23, G } from '../lib/constants';
import { rad } from '../lib/physics';
import type { Lab } from '../hooks/useMruvLab';

type Num = number | null;

/** Number for a substitution: 3 decimals, negatives in parentheses. */
const n = (x: Num, d = 3) => (x === null ? '?' : x < 0 ? `(${x.toFixed(d)})` : x.toFixed(d));
const out = (x: Num, d = 3) => (x === null ? '—' : x.toFixed(d));

interface Tile {
  title: string;
  formula: string;
  sub: string;
  result: Num;
  unit: string;
  measuring?: boolean;
  decimals?: number;
  estimated?: boolean;
}

export function LiveFormulas({ lab }: { lab: Lab }) {
  const { events, partial, phase, runs } = lab;
  const measuring = phase === 'ir1' || phase === 'ir2';
  const [now, setNow] = useState(() => performance.now());

  useEffect(() => {
    if (!measuring) return;
    const id = window.setInterval(() => setNow(performance.now()), 40);
    return () => window.clearInterval(id);
  }, [measuring]);

  const k = lab.simMode ? lab.slowMo : 1;
  const live = events.ir1At !== null || Object.keys(partial).length > 0;
  const last = runs[runs.length - 1];
  const source: 'live' | 'last' | 'none' = live ? 'live' : last ? 'last' : 'none';

  let angleDeg = ANGLES[lab.angle].deg;
  let t12: Num = null;
  let t23: Num = null;
  let t12Run: Num = null;
  let t23Run: Num = null;
  let vm1: Num = null;
  let vm2: Num = null;
  let a: Num = null;
  let v0: Num = null;
  let v2: Num = null;
  let vf: Num = null;

  if (source === 'last' && last) {
    angleDeg = last.angleDeg;
    ({ t12, t23, vm1, vm2, v0, v2, vf } = last);
    a = last.aExp;
  } else if (source === 'live') {
    const { ir1At, ir2At, ir3At } = events;
    t12 = partial.t12 ?? (ir1At !== null && ir2At !== null ? (ir2At - ir1At) / 1000 / k : null);
    t23 = partial.t23 ?? (ir2At !== null && ir3At !== null ? (ir3At - ir2At) / 1000 / k : null);
    if (t12 === null && ir1At !== null) t12Run = Math.max(0, (now - ir1At) / 1000 / k);
    if (t23 === null && ir2At !== null) t23Run = Math.max(0, (now - ir2At) / 1000 / k);
    vm1 = partial.vm1 ?? (t12 ? D12 / t12 : null);
    vm2 = partial.vm2 ?? (t23 ? D23 / t23 : null);
    a = partial.aExp ?? (vm1 !== null && vm2 !== null && t12 !== null && t23 !== null ? (vm2 - vm1) / ((t12 + t23) / 2) : null);
    v0 = partial.v0 ?? (vm1 !== null && a !== null && t12 !== null ? vm1 - (a * t12) / 2 : null);
    v2 = partial.v2 ?? (vm1 !== null && a !== null && t12 !== null ? vm1 + (a * t12) / 2 : null);
    vf = partial.vf ?? (vm2 !== null && a !== null && t23 !== null ? vm2 + (a * t23) / 2 : null);
  }

  const est = (key: keyof typeof partial) => source === 'live' && partial[key] === undefined;

  const th = rad(angleDeg);
  const aTeo = G * Math.sin(th);
  const fric = a !== null ? a - aTeo : null;
  const pct = a !== null && aTeo > 1e-6 ? (Math.abs(a - aTeo) / aTeo) * 100 : null;
  const mu = a !== null ? (G * Math.sin(th) - a) / (G * Math.cos(th)) : null;
  const ttot = t12 !== null && t23 !== null ? t12 + t23 : null;

  const tiles: Tile[] = [
    {
      title: 'Tiempo tramo 1 (IR1 → IR2)',
      estimated: est('t12'),
      formula: 't₁₂ = t(IR2) − t(IR1)',
      sub: t12Run !== null ? 'midiendo…' : t12 !== null ? (est('t12') ? 'reloj de la PC' : 'reloj del Arduino') : 'esperando IR2',
      result: t12 ?? t12Run,
      unit: 's',
      measuring: t12Run !== null,
    },
    {
      title: 'Tiempo tramo 2 (IR2 → IR3)',
      estimated: est('t23'),
      formula: 't₂₃ = t(IR3) − t(IR2)',
      sub: t23Run !== null ? 'midiendo…' : t23 !== null ? (est('t23') ? 'reloj de la PC' : 'reloj del Arduino') : 'esperando IR3',
      result: t23 ?? t23Run,
      unit: 's',
      measuring: t23Run !== null,
    },
    {
      title: 'Velocidad media tramo 1',
      estimated: est('vm1'),
      formula: 'vₘ₁ = Δx₁₂ / t₁₂',
      sub: `= ${D12.toFixed(2)} / ${n(t12)}`,
      result: vm1,
      unit: 'm/s',
    },
    {
      title: 'Velocidad media tramo 2',
      estimated: est('vm2'),
      formula: 'vₘ₂ = Δx₂₃ / t₂₃',
      sub: `= ${D23.toFixed(2)} / ${n(t23)}`,
      result: vm2,
      unit: 'm/s',
    },
    {
      title: 'Aceleración experimental',
      estimated: est('aExp'),
      formula: 'a = (vₘ₂ − vₘ₁) / ((t₁₂ + t₂₃) / 2)',
      sub: `= (${n(vm2)} − ${n(vm1)}) / ((${n(t12)} + ${n(t23)}) / 2)`,
      result: a,
      unit: 'm/s²',
    },
    {
      title: 'Velocidad inicial en S1',
      estimated: est('v0'),
      formula: 'v₀ = vₘ₁ − a·t₁₂ / 2',
      sub: `= ${n(vm1)} − ${n(a)}·${n(t12)} / 2`,
      result: v0,
      unit: 'm/s',
    },
    {
      title: 'Velocidad en S2',
      estimated: est('v2'),
      formula: 'v₂ = vₘ₁ + a·t₁₂ / 2',
      sub: `= ${n(vm1)} + ${n(a)}·${n(t12)} / 2`,
      result: v2,
      unit: 'm/s',
    },
    {
      title: 'Velocidad final en S3',
      estimated: est('vf'),
      formula: 'v_f = vₘ₂ + a·t₂₃ / 2',
      sub: `= ${n(vm2)} + ${n(a)}·${n(t23)} / 2`,
      result: vf,
      unit: 'm/s',
    },
    {
      title: 'Aceleración teórica (sin fricción)',
      formula: 'a_teo = g · sin θ',
      sub: `= ${G} · sin ${angleDeg}°`,
      result: aTeo,
      unit: 'm/s²',
    },
    {
      title: 'Efecto de la fricción',
      formula: 'Δa = a − a_teo',
      sub: `= ${n(a)} − ${n(aTeo)}`,
      result: fric,
      unit: 'm/s²',
    },
    {
      title: 'Diferencia porcentual',
      formula: '% = |a − a_teo| / a_teo · 100',
      sub: aTeo > 1e-6 ? `= |${n(a)} − ${n(aTeo)}| / ${n(aTeo)} · 100` : 'a 0° la a teórica es 0',
      result: pct,
      unit: '%',
      decimals: 2,
    },
    {
      title: 'Coeficiente de fricción efectivo',
      formula: 'μ = (g·sin θ − a) / (g·cos θ)',
      sub: `= (${n(aTeo)} − ${n(a)}) / (${G}·cos ${angleDeg}°)`,
      result: mu,
      unit: '',
    },
  ];

  const badge =
    source === 'live'
      ? { text: measuring ? 'Prueba en curso' : phase === 'completada' ? 'Prueba terminada' : 'Calculando', cls: 'bg-yema' }
      : source === 'last'
        ? { text: `Mostrando la Prueba ${last?.id}`, cls: 'bg-lima' }
        : { text: 'Esperando una prueba', cls: 'bg-humo' };

  return (
    <section className="card">
      <div className="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-black/5">
        <h2 className="font-extrabold text-sm tracking-tight flex items-center gap-2">
          <Sigma className="w-4 h-4" /> Fórmulas en vivo
        </h2>
        <span className={`px-2 py-0.5 text-[11px] font-extrabold ${badge.cls} ${measuring ? 'led-pulse' : ''}`}>
          {badge.text}
        </span>
        <span className="text-xs font-semibold text-tinta/50">
          θ = {angleDeg}° · g = {G} m/s² · Δx₁₂ = Δx₂₃ = 0.15 m (sensores a 10, 25 y 40 cm) · “≈ estimado” se
          reemplaza por el valor exacto del Arduino al terminar
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-black/5">
        {tiles.map((t) => {
          const done = t.result !== null && !t.measuring;
          return (
            <div
              key={t.title}
              className={`bg-white p-3 border-l-4 transition-colors ${
                t.measuring ? 'border-yema bg-yema/5' : done ? 'border-lima-dark' : 'border-transparent'
              }`}
            >
              <p className="text-[10px] font-bold uppercase tracking-wider text-tinta/50 flex items-center gap-2">
                {t.title}
                {done && t.estimated && (
                  <span className="normal-case tracking-normal px-1 bg-yema/25 text-yema-dark" title="Calculado con la hora en que llegaron los mensajes a la PC. Se reemplaza por el valor exacto del Arduino al terminar.">
                    ≈ estimado
                  </span>
                )}
              </p>
              <p className="font-formula text-[13px] font-bold mt-1">{t.formula}</p>
              <p className={`font-formula text-xs mt-0.5 truncate ${done || t.measuring ? 'text-tinta/70' : 'text-tinta/35'}`} title={t.sub}>
                {t.sub}
              </p>
              <p className={`num mt-1 font-extrabold text-xl leading-tight ${done ? '' : t.measuring ? 'text-yema-dark' : 'text-tinta/25'}`}>
                <span key={out(t.result, t.decimals)} className={done ? 'flash-num' : ''}>
                  = {out(t.result, t.decimals)}
                </span>
                {t.unit && <span className="text-xs font-bold text-tinta/45"> {t.unit}</span>}
              </p>
            </div>
          );
        })}
      </div>

      <div className="px-4 py-3 border-t border-black/5 flex flex-wrap gap-x-10 gap-y-1 font-formula text-sm">
        <span className="font-sans text-[10px] font-bold uppercase tracking-wider text-tinta/50 self-center">
          Ecuaciones del movimiento
        </span>
        <span>
          x(t) = v₀·t + ½·a·t² = <b>{n(v0)}</b>·t + <b>{n(a !== null ? a / 2 : null)}</b>·t²
        </span>
        <span>
          v(t) = v₀ + a·t = <b>{n(v0)}</b> + <b>{n(a)}</b>·t
        </span>
        <span>
          t_total = t₁₂ + t₂₃ = <b>{out(ttot)}</b> s
        </span>
      </div>
    </section>
  );
}
