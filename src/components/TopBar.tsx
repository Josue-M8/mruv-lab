import { ChevronRight, FileBarChart2, FlaskConical, Plug, PlugZap, RotateCcw, Unplug } from 'lucide-react';
import { MAX_RUNS } from '../lib/constants';
import type { Lab } from '../hooks/useMruvLab';

export function TopBar({ lab }: { lab: Lab }) {
  const { serial, simMode, runs, phase } = lab;
  const status = simMode
    ? { color: 'bg-yema', glow: 'shadow-[0_0_10px_#f7b500]', text: 'Simulación' }
    : serial.connected
      ? { color: 'bg-lima', glow: 'shadow-[0_0_10px_#9ae62b]', text: 'Conectado · 9600' }
      : { color: 'bg-rojo', glow: '', text: 'Desconectado' };

  const inProgress = ['ir1', 'ir2', 'ir3', 'procesando'].includes(phase);

  return (
    <header className="bg-tinta text-white flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3 shadow-md">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-9 h-9 bg-yema flex items-center justify-center shrink-0">
          <svg viewBox="0 0 32 32" className="w-6 h-6">
            <path d="M3 9 L29 23 L29 27 L3 27 Z" fill="#121212" />
            <circle cx="11" cy="11" r="3" fill="#e0342b" />
          </svg>
        </div>
        <div className="leading-tight">
          <h1 className="text-lg font-extrabold tracking-tight whitespace-nowrap">
            MRUV Lab <span className="text-yema">—</span> Monitor Cinemático
          </h1>
          <p className="text-[11px] text-white/50 font-medium">Rampa 50 cm · 3 sensores IR · HC-SR04 · Arduino Uno</p>
        </div>
      </div>

      {/* Progress */}
      <nav className="flex items-center gap-1.5 mx-auto" aria-label="Progreso de pruebas">
        {Array.from({ length: MAX_RUNS }, (_, i) => {
          const done = i < runs.length;
          const current = i === runs.length && runs.length < MAX_RUNS;
          return (
            <div key={i} className="flex items-center gap-1.5">
              <div
                className={`px-3 py-1.5 text-xs font-bold flex items-center gap-2 transition-colors ${
                  done
                    ? 'bg-lima text-tinta'
                    : current
                      ? 'bg-yema text-tinta'
                      : 'bg-white/10 text-white/50'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 ${done ? 'bg-tinta' : current ? 'bg-tinta' : 'bg-white/40'} ${
                    current && inProgress ? 'led-pulse' : ''
                  }`}
                />
                Prueba {i + 1}
              </div>
              {i < MAX_RUNS - 1 && <ChevronRight className="w-4 h-4 text-white/40" />}
            </div>
          );
        })}
      </nav>

      <div className="flex items-center gap-3 flex-wrap">
        {runs.length === MAX_RUNS && (
          <button
            onClick={() => lab.setReportOpen(true)}
            className="flex items-center gap-2 bg-lima text-tinta px-3 py-2 text-sm font-bold hover:brightness-95"
          >
            <FileBarChart2 className="w-4 h-4" /> Ver Reporte Final
          </button>
        )}
        {runs.length > 0 && (
          <button
            onClick={lab.newSeries}
            className="flex items-center gap-2 bg-white/10 px-3 py-2 text-sm font-semibold hover:bg-white/20"
            title="Borra las pruebas registradas"
          >
            <RotateCcw className="w-4 h-4" /> Nueva serie
          </button>
        )}

        {/* Simulation toggle */}
        <button
          onClick={() => void lab.toggleSim()}
          className="flex items-center gap-2 text-sm font-semibold group"
          role="switch"
          aria-checked={simMode}
        >
          <FlaskConical className={`w-4 h-4 ${simMode ? 'text-yema' : 'text-white/60'}`} />
          <span className={simMode ? 'text-yema' : 'text-white/80'}>Modo Simulación</span>
          <span className={`relative w-11 h-6 transition-colors ${simMode ? 'bg-yema' : 'bg-white/20'}`}>
            <span
              className={`absolute top-1 w-4 h-4 bg-white shadow transition-all ${simMode ? 'left-6' : 'left-1'}`}
            />
          </span>
        </button>

        {/* Status LED */}
        <div className="flex items-center gap-2 bg-white/5 px-3 py-2">
          <span className={`w-3 h-3 rounded-full ${status.color} ${status.glow}`} />
          <span className="text-xs font-semibold text-white/80 whitespace-nowrap">{status.text}</span>
        </div>

        {serial.connected ? (
          <button
            onClick={() => void serial.disconnect()}
            className="flex items-center gap-2 bg-rojo px-4 py-2 text-sm font-bold hover:bg-rojo-dark"
          >
            <Unplug className="w-4 h-4" /> Desconectar
          </button>
        ) : (
          <button
            onClick={() => void serial.connect()}
            disabled={simMode || serial.connecting}
            title={
              !serial.supported
                ? 'Web Serial requiere Chrome o Edge'
                : simMode
                  ? 'Desactiva el Modo Simulación para conectar'
                  : 'Elegir el puerto del Arduino'
            }
            className="flex items-center gap-2 bg-yema text-tinta px-4 py-2 text-sm font-bold hover:bg-yema-dark disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {serial.connecting ? <PlugZap className="w-4 h-4 led-pulse" /> : <Plug className="w-4 h-4" />}
            {serial.connecting ? 'Conectando…' : 'Conectar Arduino'}
          </button>
        )}
      </div>
    </header>
  );
}
