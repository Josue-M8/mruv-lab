import { useEffect, useRef, useState } from 'react';
import { Activity, ChevronDown, ChevronUp, Send, Terminal, Trash2, Waves } from 'lucide-react';
import { ANGLES, MAX_RUNS, PHASE_LABEL, RUN_COLORS, SENSORS_CM, type RunResult } from '../lib/constants';
import { fmt } from '../lib/physics';
import type { Lab } from '../hooks/useMruvLab';
import { LiveFormulas } from './LiveFormulas';

export function DataMonitor({ lab }: { lab: Lab }) {
  const [consoleOpen, setConsoleOpen] = useState(false);
  const { sensors, events, phase, runs } = lab;
  const k = lab.simMode ? lab.slowMo : 1;
  const rel = (t: number | null) =>
    t === null || events.ir1At === null ? null : (t - events.ir1At) / 1000 / k;

  const irCards = [
    { on: sensors.ir1, t: rel(events.ir1At) },
    { on: sensors.ir2, t: rel(events.ir2At) },
    { on: sensors.ir3, t: rel(events.ir3At) },
  ];

  return (
    <section className="flex flex-col gap-3 min-h-0 h-full">
      {/* Live cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {irCards.map((c, i) => (
          <div key={i} className={`card p-3 flex items-center gap-3 border-l-[6px] ${c.on ? 'border-lima-dark' : 'border-black/10'}`}>
            <span
              className={`w-9 h-9 rounded-full shrink-0 transition-all ${
                c.on ? 'bg-lima shadow-[0_0_14px_#9ae62b]' : 'bg-[#d4d3ce]'
              }`}
            />
            <div className="min-w-0">
              <p className="panel-title">
                IR{i + 1} · {SENSORS_CM[i]} cm
              </p>
              <p className={`text-lg font-extrabold leading-tight ${c.on ? 'text-lima-dark' : 'text-tinta/40'}`}>
                {c.on ? 'DETECTADO' : 'LIBRE'}
              </p>
              <p className="text-[11px] text-tinta/50 num font-semibold">
                {c.on && c.t !== null ? `t = ${c.t.toFixed(3)} s` : 'sin paso'}
              </p>
            </div>
          </div>
        ))}
        <div className="card p-3 flex items-center gap-3 border-l-[6px] border-grafito">
          <Waves className="w-8 h-8 text-grafito shrink-0" />
          <div>
            <p className="panel-title">Ultrasónico HC-SR04</p>
            <p className="text-2xl font-extrabold num leading-tight">
              {lab.ultrasonicCm === null ? '—' : lab.ultrasonicCm.toFixed(1)}
              <span className="text-sm font-bold text-tinta/50"> cm</span>
            </p>
            <p className="text-[11px] text-tinta/50 font-semibold">distancia al carrito</p>
          </div>
        </div>
        <div
          className={`p-3 flex items-center gap-3 shadow-card col-span-2 md:col-span-1 ${
            phase === 'completada' ? 'bg-lima' : phase === 'esperando' ? 'bg-tinta text-white' : 'bg-yema'
          }`}
        >
          <Activity className={`w-8 h-8 shrink-0 ${phase !== 'esperando' && phase !== 'completada' ? 'led-pulse' : ''}`} />
          <div>
            <p className="text-[0.7rem] font-extrabold uppercase tracking-[0.12em] opacity-60">Estado de la prueba</p>
            <p className="text-base font-extrabold leading-tight">{PHASE_LABEL[phase]}</p>
            <p className="text-[11px] font-semibold opacity-70">
              Prueba {Math.min(runs.length + (phase === 'completada' ? 0 : 1), MAX_RUNS)}/{MAX_RUNS} ·{' '}
              {ANGLES[lab.angle].deg}°
            </p>
          </div>
        </div>
      </div>

      {/* Runs */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {Array.from({ length: MAX_RUNS }, (_, i) => (
          <RunCard key={i} index={i} run={runs[i]} current={i === runs.length} />
        ))}
      </div>

      {/* Live formulas */}
      <LiveFormulas lab={lab} />

      {/* Serial console */}
      <SerialConsole lab={lab} open={consoleOpen} onToggle={() => setConsoleOpen((o) => !o)} />
    </section>
  );
}

function RunCard({ index, run, current }: { index: number; run?: RunResult; current: boolean }) {
  if (!run) {
    return (
      <div
        className={`p-4 flex items-center justify-center text-center border-2 border-dashed min-h-[112px] ${
          current ? 'border-yema bg-yema/10' : 'border-black/15'
        }`}
      >
        <div>
          <p className="font-extrabold text-tinta/70">Prueba {index + 1}</p>
          <p className="text-xs text-tinta/50 font-semibold mt-1">
            {current ? 'Esperando lanzamiento…' : 'Pendiente'}
          </p>
        </div>
      </div>
    );
  }
  const items = [
    { k: 'v₀', v: fmt(run.v0), u: 'm/s' },
    { k: 'v_f', v: fmt(run.vf), u: 'm/s' },
    { k: 'a', v: fmt(run.aExp), u: 'm/s²' },
    { k: 't total', v: fmt(run.ttotal), u: 's' },
  ];
  return (
    <div className="card overflow-hidden modal-in">
      <div className="flex items-center justify-between px-4 py-2 text-white" style={{ background: RUN_COLORS[index] }}>
        <p className="font-extrabold text-sm">Prueba {run.id}</p>
        <p className="text-xs font-bold opacity-90">
          θ = {run.angleDeg}° · {new Date(run.timestamp).toLocaleTimeString()}
        </p>
      </div>
      <div className="grid grid-cols-4 divide-x divide-black/5">
        {items.map((it) => (
          <div key={it.k} className="px-3 py-3">
            <p className="text-[10px] font-bold text-tinta/50 uppercase">{it.k}</p>
            <p className="text-lg font-extrabold num leading-tight">{it.v}</p>
            <p className="text-[10px] font-semibold text-tinta/40">{it.u}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function SerialConsole({ lab, open, onToggle }: { lab: Lab; open: boolean; onToggle: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [cmd, setCmd] = useState('');
  useEffect(() => {
    if (open && ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [lab.log, open]);

  const last = lab.log[lab.log.length - 1];

  return (
    <div className="bg-tinta text-white shadow-card flex flex-col min-h-0">
      <button onClick={onToggle} className="flex items-center gap-3 px-4 py-2.5 text-left hover:bg-white/5">
        <Terminal className="w-4 h-4 text-lima" />
        <span className="font-bold text-sm">Consola Serial</span>
        <span className="text-[11px] text-white/40 font-mono">{lab.log.length} líneas</span>
        {!open && last && (
          <span className="flex-1 truncate font-mono text-xs text-white/50">
            {last.dir === 'tx' ? '→ ' : last.dir === 'rx' ? '← ' : '· '}
            {last.text}
          </span>
        )}
        <span className="ml-auto">{open ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}</span>
      </button>
      {open && (
        <>
          <div ref={ref} className="h-56 overflow-auto px-4 py-2 font-mono text-xs leading-relaxed border-t border-white/10">
            {lab.log.length === 0 && <p className="text-white/30">Sin datos todavía.</p>}
            {lab.log.map((l) => (
              <div key={l.id} className="flex gap-3 whitespace-pre-wrap">
                <span className="text-white/25 shrink-0">{new Date(l.ts).toLocaleTimeString()}</span>
                <span
                  className={
                    l.dir === 'rx' ? 'text-lima' : l.dir === 'tx' ? 'text-yema font-bold' : 'text-white/50 italic'
                  }
                >
                  {l.dir === 'tx' ? `→ ${l.text}` : l.dir === 'rx' ? l.text : `· ${l.text}`}
                </span>
              </div>
            ))}
          </div>
          <form
            className="flex border-t border-white/10"
            onSubmit={(e) => {
              e.preventDefault();
              if (!cmd.trim()) return;
              lab.sendRaw(cmd);
              setCmd('');
            }}
          >
            <input
              value={cmd}
              onChange={(e) => setCmd(e.target.value)}
              placeholder="Enviar comando manual (0-4, A, B, C, E, R)…"
              className="flex-1 bg-transparent px-4 py-2 font-mono text-xs outline-none placeholder:text-white/30"
            />
            <button type="submit" className="px-4 bg-yema text-tinta text-xs font-bold flex items-center gap-1.5">
              <Send className="w-3.5 h-3.5" /> Enviar
            </button>
            <button type="button" onClick={lab.clearLog} className="px-3 text-white/60 hover:text-white" title="Limpiar">
              <Trash2 className="w-4 h-4" />
            </button>
          </form>
        </>
      )}
    </div>
  );
}
