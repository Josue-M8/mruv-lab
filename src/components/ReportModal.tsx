import { useMemo, useState } from 'react';
import { BarChart3, Calculator, Download, X } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { D12, D23, G, RUN_COLORS, type RunResult } from '../lib/constants';
import { curve, effectiveMu, fmt, kinematicsAt, reachDistance, sign, summarize, type Summary } from '../lib/physics';

type Tab = 'resultados' | 'predictor';

export function ReportModal({ runs, onClose }: { runs: RunResult[]; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('resultados');
  const s = useMemo(() => summarize(runs), [runs]);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-2 lg:p-4" onMouseDown={onClose}>
      <div
        className="modal-in bg-humo w-full max-w-[1400px] h-[94vh] flex flex-col shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="bg-tinta text-white flex flex-wrap lg:flex-nowrap items-center gap-x-4 gap-y-2 px-4 lg:px-5 py-3">
          <div className="flex-1 lg:flex-none min-w-0">
            <p className="text-[10px] uppercase tracking-[0.2em] text-yema font-bold">Reporte final · 3 pruebas</p>
            <h2 className="text-lg font-extrabold">
              Análisis MRUV — θ = {s.sameAngle ? `${s.angleDeg}°` : 'ángulos mixtos'}
            </h2>
          </div>
          <div className="flex order-last lg:order-none w-full lg:w-auto lg:ml-6 self-end -mb-3">
            {(
              [
                { id: 'resultados', label: 'Resultados y Análisis MRUV', icon: BarChart3 },
                { id: 'predictor', label: 'Predictor Cinemático y Fricción', icon: Calculator },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`flex flex-1 lg:flex-none items-center justify-center gap-2 px-3 lg:px-4 py-2.5 text-xs lg:text-sm font-bold transition-colors ${
                  tab === t.id ? 'bg-humo text-tinta' : 'text-white/60 hover:text-white hover:bg-white/5'
                }`}
              >
                <t.icon className="w-4 h-4 shrink-0" /> {t.label}
              </button>
            ))}
          </div>
          <button onClick={onClose} className="ml-auto shrink-0 p-2 hover:bg-white/10" aria-label="Cerrar">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-auto p-3 lg:p-5">
          {tab === 'resultados' ? <ResultsTab runs={runs} s={s} /> : <PredictorTab runs={runs} s={s} />}
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── Tab 1 ───────────────────────── */

function Kpi({
  label,
  value,
  unit,
  sub,
  accent,
}: {
  label: string;
  value: React.ReactNode;
  unit?: string;
  sub?: React.ReactNode;
  accent: string;
}) {
  return (
    <div className="card p-4 border-t-[5px]" style={{ borderTopColor: accent }}>
      <p className="panel-title">{label}</p>
      <p className="text-2xl font-extrabold num mt-1 leading-tight">
        {value}
        {unit && <span className="text-sm font-bold text-tinta/50"> {unit}</span>}
      </p>
      {sub && <p className="text-xs text-tinta/60 font-semibold mt-1">{sub}</p>}
    </div>
  );
}

function ResultsTab({ runs, s }: { runs: RunResult[]; s: Summary }) {
  const [kind, setKind] = useState<'x' | 'v'>('x');
  const tMax = Math.max(...runs.map((r) => r.ttotal)) * 1.02;

  const data = useMemo(() => {
    // One shared time grid: model curves p1..p3 + theory, plus sparse measured points m1..m3.
    const measured = runs.map((r) =>
      kind === 'x'
        ? [
            { t: 0, y: 0 },
            { t: r.t12, y: D12 },
            { t: r.ttotal, y: D12 + D23 },
          ]
        : [
            { t: 0, y: r.v0 },
            { t: r.t12, y: r.v2 },
            { t: r.ttotal, y: r.vf },
          ],
    );
    const times = new Set<number>(curve(0, 0, tMax, 'x', 60).map((p) => p.t));
    measured.flat().forEach((p) => times.add(+p.t.toFixed(4)));
    return [...times]
      .sort((a, b) => a - b)
      .map((t) => {
        const row: Record<string, number | undefined> = { t };
        runs.forEach((r, i) => {
          if (t <= r.ttotal + 1e-6) {
            const k = kinematicsAt(r.v0, r.aExp, t);
            row[`p${i}`] = +(kind === 'x' ? k.x : k.v).toFixed(4);
          }
          const m = measured[i].find((p) => Math.abs(p.t - t) < 1e-6);
          if (m) row[`m${i}`] = +m.y.toFixed(4);
        });
        const th = kinematicsAt(s.v0, s.aTeo, t);
        row.teo = +(kind === 'x' ? th.x : th.v).toFixed(4);
        return row;
      });
  }, [runs, kind, tMax, s.v0, s.aTeo]);

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <Kpi
          label="a experimental prom."
          value={
            <>
              {fmt(s.aExp)} <span className="text-base text-tinta/60">± {fmt(s.aExpStd)}</span>
            </>
          }
          unit="m/s²"
          sub={`CV = ${s.cv.toFixed(1)} %`}
          accent="#e0342b"
        />
        <Kpi
          label="a teórica (g·sin θ)"
          value={fmt(s.aTeo)}
          unit="m/s²"
          sub={`${G} · sin ${s.angleDeg.toFixed(0)}° · diferencia ${s.pctDiff.toFixed(1)} %`}
          accent="#121212"
        />
        <Kpi label="v₀ promedio (S1)" value={fmt(s.v0)} unit="m/s" sub={`σ = ${fmt(s.v0Std)} m/s`} accent="#f7b500" />
        <Kpi label="v_f promedio (S3)" value={fmt(s.vf)} unit="m/s" sub={`σ = ${fmt(s.vfStd)} m/s`} accent="#9ae62b" />
        <Kpi
          label="μ efectivo"
          value={fmt(s.mu, 3)}
          sub={
            <>
              μ = (g sin θ − a) / (g cos θ) · σ = {fmt(s.muStd)}
            </>
          }
          accent="#5e9c0a"
        />
        <div className="card p-4 border-t-[5px] border-t-grafito bg-tinta! text-white">
          <p className="text-[0.7rem] font-extrabold uppercase tracking-[0.12em] text-white/50">Ecuaciones promedio</p>
          <p className="font-mono text-sm mt-2 leading-relaxed">
            x(t) = {fmt(s.v0)}·t {sign(s.aExp / 2)}·t²
          </p>
          <p className="font-mono text-sm leading-relaxed">
            v(t) = {fmt(s.v0)} {sign(s.aExp)}·t
          </p>
          <p className="text-[10px] text-white/40 mt-1">x en m, v en m/s, t en s (origen en S1)</p>
        </div>
      </div>

      <div className="card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <h3 className="font-extrabold">
            {kind === 'x' ? 'Posición vs. Tiempo  x(t)' : 'Velocidad vs. Tiempo  v(t)'}
          </h3>
          <div className="flex bg-humo p-1">
            {(
              [
                { k: 'x', l: 'Posición x(t)' },
                { k: 'v', l: 'Velocidad v(t)' },
              ] as const
            ).map((o) => (
              <button
                key={o.k}
                onClick={() => setKind(o.k)}
                className={`px-4 py-1.5 text-sm font-bold ${kind === o.k ? 'bg-tinta text-white' : 'text-tinta/60'}`}
              >
                {o.l}
              </button>
            ))}
          </div>
        </div>
        <div className="h-[340px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 10, right: 24, bottom: 20, left: 8 }}>
              <CartesianGrid stroke="#e6e5e0" />
              <XAxis
                dataKey="t"
                type="number"
                domain={[0, +tMax.toFixed(3)]}
                tickFormatter={(v: number) => v.toFixed(2)}
                label={{ value: 't (s)', position: 'insideBottom', offset: -10, fontSize: 12, fontWeight: 700 }}
                fontSize={12}
              />
              <YAxis
                type="number"
                tickFormatter={(v: number) => v.toFixed(2)}
                label={{
                  value: kind === 'x' ? 'x (m)' : 'v (m/s)',
                  angle: -90,
                  position: 'insideLeft',
                  fontSize: 12,
                  fontWeight: 700,
                }}
                fontSize={12}
                domain={kind === 'x' ? [0, 'auto'] : ['auto', 'auto']}
              />
              <Tooltip
                formatter={(v) => (typeof v === 'number' ? v.toFixed(3) : String(v))}
                labelFormatter={(t) => `t = ${Number(t).toFixed(3)} s`}
                contentStyle={{ borderRadius: 0, border: 'none', boxShadow: '0 2px 8px rgba(0,0,0,.15)' }}
              />
              <Legend verticalAlign="top" height={30} />
              {runs.map((r, i) => (
                <Line
                  key={`l${r.id}`}
                  dataKey={`p${i}`}
                  name={`Prueba ${r.id}`}
                  type="monotone"
                  stroke={RUN_COLORS[i]}
                  strokeWidth={2.5}
                  dot={false}
                  connectNulls
                  isAnimationActive={false}
                />
              ))}
              {runs.map((r, i) => (
                <Scatter
                  key={`s${r.id}`}
                  dataKey={`m${i}`}
                  name={`Medición P${r.id}`}
                  fill={RUN_COLORS[i]}
                  legendType="none"
                  tooltipType="none"
                  isAnimationActive={false}
                />
              ))}
              <Line
                dataKey="teo"
                name="Curva Teórica sin fricción"
                type="monotone"
                stroke="#121212"
                strokeDasharray="7 5"
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
              {kind === 'x' && <ReferenceLine y={D12} stroke="#9a9a95" strokeDasharray="2 4" label={{ value: 'S2', fontSize: 10, position: 'right' }} />}
              {kind === 'x' && <ReferenceLine y={D12 + D23} stroke="#9a9a95" strokeDasharray="2 4" label={{ value: 'S3', fontSize: 10, position: 'right' }} />}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <p className="text-xs text-tinta/50 font-semibold">
          Puntos = mediciones en S1 (0 m), S2 (0.15 m) y S3 (0.30 m). La curva teórica usa v₀ promedio y a = g·sin θ.
        </p>
      </div>

      <RunsTable runs={runs} s={s} />
    </div>
  );
}

const COLS: { key: keyof RunResult; label: React.ReactNode; d: number }[] = [
  { key: 't12', label: <>t<sub>12</sub> (s)</>, d: 3 },
  { key: 't23', label: <>t<sub>23</sub> (s)</>, d: 3 },
  { key: 'ttotal', label: <>t<sub>total</sub> (s)</>, d: 3 },
  { key: 'v0', label: <>v<sub>0</sub> (m/s)</>, d: 3 },
  { key: 'v2', label: <>v<sub>2</sub> (m/s)</>, d: 3 },
  { key: 'vf', label: <>v<sub>f</sub> (m/s)</>, d: 3 },
  { key: 'vm1', label: <>v<sub>m1</sub> (m/s)</>, d: 3 },
  { key: 'vm2', label: <>v<sub>m2</sub> (m/s)</>, d: 3 },
  { key: 'aExp', label: <>a<sub>exp</sub> (m/s²)</>, d: 3 },
  { key: 'aTeo', label: <>a<sub>teo</sub> (m/s²)</>, d: 3 },
  { key: 'friction', label: <>Fricción (m/s²)</>, d: 3 },
  { key: 'pctDiff', label: <>% Dif.</>, d: 2 },
];

function RunsTable({ runs, s }: { runs: RunResult[]; s: Summary }) {
  const avg: Record<string, number> = {
    t12: s.t12,
    t23: s.t23,
    ttotal: s.ttotal,
    v0: s.v0,
    v2: s.v2,
    vf: s.vf,
    vm1: s.vm1,
    vm2: s.vm2,
    aExp: s.aExp,
    aTeo: s.aTeo,
    friction: s.friction,
    pctDiff: s.pctDiff,
  };

  return (
    <div className="card">
      <div className="flex items-center justify-between px-4 py-3">
        <h3 className="font-extrabold">Tabla detallada de pruebas</h3>
        <button
          onClick={() => exportCsv(runs, s)}
          className="flex items-center gap-2 bg-lima text-tinta px-4 py-2 text-sm font-extrabold hover:brightness-95"
        >
          <Download className="w-4 h-4" /> Exportar .CSV
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm num">
          <thead>
            <tr className="bg-tinta text-white text-xs">
              <th className="px-3 py-2 text-left">Prueba</th>
              <th className="px-3 py-2 text-right">θ</th>
              {COLS.map((c) => (
                <th key={c.key} className="px-3 py-2 text-right whitespace-nowrap font-bold">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {runs.map((r, i) => (
              <tr key={r.id} className="border-b border-black/5 even:bg-humo/50">
                <td className="px-3 py-2 font-bold">
                  <span className="inline-block w-2.5 h-2.5 mr-2" style={{ background: RUN_COLORS[i] }} />
                  Prueba {r.id}
                </td>
                <td className="px-3 py-2 text-right">{r.angleDeg}°</td>
                {COLS.map((c) => (
                  <td key={c.key} className="px-3 py-2 text-right">
                    {fmt(r[c.key] as number, c.d)}
                  </td>
                ))}
              </tr>
            ))}
            <tr className="bg-yema font-extrabold">
              <td className="px-3 py-2">Promedio</td>
              <td className="px-3 py-2 text-right">{s.sameAngle ? `${s.angleDeg}°` : '—'}</td>
              {COLS.map((c) => (
                <td key={c.key} className="px-3 py-2 text-right">
                  {fmt(avg[c.key], c.d)}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

function exportCsv(runs: RunResult[], s: Summary) {
  const header = [
    'Prueba',
    'Angulo (grados)',
    't12 (s)',
    't23 (s)',
    't_total (s)',
    'v0 (m/s)',
    'v2 (m/s)',
    'vf (m/s)',
    'vm1 (m/s)',
    'vm2 (m/s)',
    'a_exp (m/s2)',
    'a_teo (m/s2)',
    'Friccion a_exp-a_teo (m/s2)',
    'Diferencia (%)',
    'mu_ef',
    'Distancia parada (cm)',
  ];
  const row = (r: RunResult) => [
    `Prueba ${r.id}`,
    r.angleDeg,
    r.t12,
    r.t23,
    r.ttotal,
    r.v0,
    r.v2,
    r.vf,
    r.vm1,
    r.vm2,
    r.aExp,
    r.aTeo,
    r.friction,
    r.pctDiff,
    effectiveMu(r.aExp, r.angleDeg),
    r.stopDistCm ?? '',
  ];
  const n = (x: number | string) => (typeof x === 'number' ? x.toFixed(4) : x);
  const lines = [
    header,
    ...runs.map(row),
    [
      'Promedio',
      s.angleDeg,
      s.t12,
      s.t23,
      s.ttotal,
      s.v0,
      s.v2,
      s.vf,
      s.vm1,
      s.vm2,
      s.aExp,
      s.aTeo,
      s.friction,
      s.pctDiff,
      s.mu,
      '',
    ],
    ['Desv. estandar a_exp', '', '', '', '', '', '', '', '', '', s.aExpStd, '', '', '', s.muStd, ''],
  ].map((r) => r.map(n).join(','));
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `mruv_lab_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/* ───────────────────────── Tab 2 ───────────────────────── */

function PredictorTab({ runs, s }: { runs: RunResult[]; s: Summary }) {
  const [t, setT] = useState(0.5);
  const [X, setX] = useState(1.0);

  const exp = kinematicsAt(s.v0, s.aExp, t);
  const teo = kinematicsAt(s.v0, s.aTeo, t);
  const rExp = reachDistance(s.v0, s.aExp, X);
  const rTeo = reachDistance(s.v0, s.aTeo, X);

  const horizontal = Math.abs(s.aTeo) < 1e-3;
  const bars = [
    ...runs.map((r) => ({ name: `Prueba ${r.id}`, a: r.aExp, teo: r.aTeo })),
    { name: 'Promedio', a: s.aExp, teo: s.aTeo },
  ].map((b) => {
    const used = horizontal ? 0 : Math.max(0, Math.min(100, (b.a / b.teo) * 100));
    return { name: b.name, aprovechada: +used.toFixed(1), perdida: +(100 - used).toFixed(1) };
  });

  const diag = diagnose(s);

  return (
    <div className="grid lg:grid-cols-2 gap-5">
      <div className="flex flex-col gap-5">
        <div className="card p-5">
          <h3 className="font-extrabold mb-1">Predicción a los t segundos</h3>
          <p className="text-xs text-tinta/60 font-semibold mb-4">
            Usa v₀ = {fmt(s.v0)} m/s y a = {fmt(s.aExp)} m/s² promediados de las 3 pruebas.
          </p>
          <label className="flex items-center gap-4">
            <span className="text-sm font-bold w-20">t = {t.toFixed(2)} s</span>
            <input
              type="range"
              min={0}
              max={3}
              step={0.01}
              value={t}
              onChange={(e) => setT(+e.target.value)}
              className="flex-1"
            />
          </label>
          <div className="grid grid-cols-2 gap-3 mt-4">
            <Result label="Posición x(t)" value={fmt(exp.x)} unit="m" accent="#e0342b" />
            <Result label="Velocidad v(t)" value={fmt(exp.v)} unit="m/s" accent="#f7b500" />
            <Result label="x teórica sin fricción" value={fmt(teo.x)} unit="m" accent="#121212" muted />
            <Result label="v teórica sin fricción" value={fmt(teo.v)} unit="m/s" accent="#121212" muted />
          </div>
          {exp.stopped && (
            <p className="mt-3 text-sm font-bold text-rojo">
              El carrito ya se detuvo por fricción (a &lt; 0): permanece en x = {fmt(exp.x)} m.
            </p>
          )}
        </div>

        <div className="card p-5">
          <h3 className="font-extrabold mb-1">Si la rampa midiera X metros</h3>
          <p className="text-xs text-tinta/60 font-semibold mb-4">
            Resuelve ½·a·t² + v₀·t − X = 0 y v<sub>f</sub> = √(v₀² + 2aX), medido desde S1.
          </p>
          <label className="flex items-center gap-4">
            <span className="text-sm font-bold w-20">X = {X.toFixed(2)} m</span>
            <input
              type="range"
              min={0.05}
              max={2}
              step={0.01}
              value={X}
              onChange={(e) => setX(+e.target.value)}
              className="flex-1"
            />
          </label>
          <div className="relative h-3 bg-humo mt-4">
            <div className="absolute inset-y-0 left-0 bg-yema" style={{ width: `${(X / 2) * 100}%` }} />
            <div className="absolute -top-1 w-1 h-5 bg-tinta" style={{ left: `${(0.3 / 2) * 100}%` }} title="Rampa real 0.30 m" />
          </div>
          <p className="text-[10px] text-tinta/50 font-semibold mt-1">Marca negra = tramo real S1→S3 (0.30 m)</p>
          <div className="grid grid-cols-2 gap-3 mt-4">
            {'t' in rExp ? (
              <>
                <Result label="Tiempo en recorrer X" value={fmt(rExp.t)} unit="s" accent="#e0342b" />
                <Result label="Velocidad final" value={fmt(rExp.v)} unit="m/s" accent="#f7b500" />
              </>
            ) : (
              <div className="col-span-2 p-3 bg-rojo text-white text-sm font-bold">
                No llega: se detiene a {fmt(rExp.stopAt)} m tras {fmt(rExp.tStop)} s.
              </div>
            )}
            {'t' in rTeo ? (
              <>
                <Result label="Tiempo teórico" value={fmt(rTeo.t)} unit="s" accent="#121212" muted />
                <Result label="v_f teórica" value={fmt(rTeo.v)} unit="m/s" accent="#121212" muted />
              </>
            ) : (
              <div className="col-span-2 p-3 bg-humo text-sm font-bold">
                Teórico: se detiene a {fmt(rTeo.stopAt)} m.
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-5">
        <div className="card p-5">
          <h3 className="font-extrabold mb-1">Aceleración aprovechada vs. perdida por fricción</h3>
          <p className="text-xs text-tinta/60 font-semibold mb-3">
            % aprovechado = a<sub>exp</sub> / (g·sin θ) · 100
          </p>
          {horizontal ? (
            <div className="p-4 bg-humo text-sm font-semibold leading-relaxed">
              A 0° la aceleración teórica es 0: toda la aceleración medida ({fmt(s.aExp)} m/s²) es frenado por
              fricción, a = −μ·g → μ<sub>ef</sub> = {fmt(s.mu)}.
            </div>
          ) : (
            <div className="h-[290px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={bars} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke="#e6e5e0" vertical={false} />
                  <XAxis dataKey="name" fontSize={12} fontWeight={700} />
                  <YAxis domain={[0, 100]} unit="%" fontSize={12} />
                  <Tooltip
                    formatter={(v) => `${v} %`}
                    contentStyle={{ borderRadius: 0, border: 'none', boxShadow: '0 2px 8px rgba(0,0,0,.15)' }}
                  />
                  <Legend />
                  <Bar dataKey="aprovechada" name="Aprovechada" stackId="a" fill="#9ae62b" />
                  <Bar dataKey="perdida" name="Perdida por fricción" stackId="a" fill="#e0342b" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card p-5">
          <h3 className="font-extrabold mb-3">Diagnóstico automático</h3>
          <div className="flex items-center gap-3 mb-4">
            <span className="px-3 py-1.5 text-sm font-extrabold" style={{ background: diag.color, color: diag.fg }}>
              Repetibilidad {diag.level}
            </span>
            <span className="text-sm font-semibold text-tinta/70">CV de a = {s.cv.toFixed(1)} %</span>
          </div>
          <ul className="flex flex-col gap-2 text-sm leading-relaxed">
            {diag.notes.map((n, i) => (
              <li key={i} className="flex gap-2">
                <span className="w-1.5 h-1.5 bg-tinta mt-2 shrink-0" />
                <span>{n}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function Result({
  label,
  value,
  unit,
  accent,
  muted,
}: {
  label: string;
  value: string;
  unit: string;
  accent: string;
  muted?: boolean;
}) {
  return (
    <div className={`p-3 border-l-[5px] ${muted ? 'bg-humo/60' : 'bg-humo'}`} style={{ borderLeftColor: accent }}>
      <p className="text-[10px] font-bold uppercase tracking-wider text-tinta/50">{label}</p>
      <p className={`text-2xl font-extrabold num ${muted ? 'text-tinta/60' : ''}`}>
        {value} <span className="text-sm text-tinta/50">{unit}</span>
      </p>
    </div>
  );
}

function diagnose(s: Summary) {
  const cv = s.cv;
  const level =
    cv < 5 ? 'EXCELENTE' : cv < 10 ? 'BUENA' : cv < 20 ? 'ACEPTABLE' : 'BAJA';
  const color = cv < 5 ? '#9ae62b' : cv < 10 ? '#5e9c0a' : cv < 20 ? '#f7b500' : '#e0342b';
  const fg = cv < 5 || cv >= 10 ? '#121212' : '#fff';
  const notes: string[] = [];

  notes.push(
    cv < 10
      ? `Las 3 pruebas son consistentes: la aceleración varía ±${fmt(s.aExpStd)} m/s² alrededor de ${fmt(s.aExp)} m/s².`
      : `Hay dispersión notable entre pruebas (σ = ${fmt(s.aExpStd)} m/s²). Revisa la alineación de los sensores IR y que el carrito arranque siempre igual.`,
  );

  const v0cv = Math.abs(s.v0) > 1e-6 ? (s.v0Std / Math.abs(s.v0)) * 100 : 0;
  notes.push(
    v0cv < 5
      ? `El lanzamiento con motores es estable (v₀ varía ${v0cv.toFixed(1)} %).`
      : `La velocidad de entrada v₀ varía ${v0cv.toFixed(1)} %: mantén el mismo nivel de motor y la misma posición inicial.`,
  );

  if (Math.abs(s.aTeo) > 1e-3) {
    const used = (s.aExp / s.aTeo) * 100;
    notes.push(
      `Se aprovecha el ${used.toFixed(1)} % de g·sin θ; la fricción y el rozamiento de rodadura restan ${fmt(Math.abs(s.friction))} m/s² (${s.pctDiff.toFixed(1)} %).`,
    );
  } else {
    notes.push(`En horizontal el carrito desacelera ${fmt(Math.abs(s.aExp))} m/s² únicamente por fricción.`);
  }

  notes.push(
    s.mu < 0
      ? 'μ efectivo negativo: el carrito gana más velocidad de la esperada; puede haber empuje residual de los motores o un ángulo real mayor al configurado.'
      : s.mu < 0.05
        ? `μ_ef = ${fmt(s.mu)}: fricción muy baja, típica de ruedas con rodamientos.`
        : s.mu < 0.15
          ? `μ_ef = ${fmt(s.mu)}: fricción moderada, típica de rodadura sobre MDF/acrílico.`
          : `μ_ef = ${fmt(s.mu)}: fricción alta; revisa ejes, ruedas y que el carrito no roce con las guías.`,
  );

  return { level, color, fg, notes };
}
