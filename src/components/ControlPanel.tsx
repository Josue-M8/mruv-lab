import { Gauge, OctagonX, Play, Radar, Repeat, RotateCcw, Triangle } from 'lucide-react';
import { ANGLES, type AngleCode, type MotorLevel } from '../lib/constants';
import type { Lab } from '../hooks/useMruvLab';

const ANGLE_CODES: AngleCode[] = ['A', 'B', 'C'];
const LEVELS: MotorLevel[] = [1, 2, 3, 4];

export function ControlPanel({ lab }: { lab: Lab }) {
  const busy = ['ir1', 'ir2', 'ir3', 'procesando'].includes(lab.phase);
  const live = lab.simMode || lab.serial.connected;

  return (
    <section className="card flex flex-col min-h-0 overflow-auto">
      <div className="px-4 py-3 border-b border-black/5 flex items-center justify-between">
        <h2 className="font-extrabold text-sm tracking-tight">Panel de Control</h2>
        {!live && <span className="text-[10px] font-bold text-rojo uppercase tracking-wider">Sin enlace</span>}
      </div>

      <div className="p-4 flex flex-col gap-5">
        {/* Angle */}
        <div>
          <p className="panel-title mb-2 flex items-center gap-1.5">
            <Triangle className="w-3 h-3" /> Ángulo de rampa
          </p>
          <div className="grid gap-1.5">
            {ANGLE_CODES.map((code) => {
              const active = lab.angle === code;
              return (
                <button
                  key={code}
                  onClick={() => lab.selectAngle(code)}
                  className={`flex items-center gap-3 text-left text-sm font-semibold transition-all ${
                    active ? 'bg-tinta text-white shadow-card' : 'bg-humo hover:bg-[#e0dfd9]'
                  }`}
                >
                  <span
                    className={`w-9 h-9 flex items-center justify-center font-extrabold ${
                      active ? 'bg-yema text-tinta' : 'bg-white text-tinta/70'
                    }`}
                  >
                    {code}
                  </span>
                  <span className="flex-1">{ANGLES[code].label}</span>
                  <span className="pr-3 num text-xs opacity-60">{ANGLES[code].deg}°</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Motors */}
        <div>
          <p className="panel-title mb-2 flex items-center gap-1.5">
            <Gauge className="w-3 h-3" /> Control manual de motores
          </p>
          <button
            onClick={() => lab.selectMotor(0)}
            className={`w-full flex items-center justify-center gap-2 py-3 font-extrabold text-white tracking-wide transition-all ${
              lab.motor === 0 ? 'bg-rojo ring-4 ring-rojo/25' : 'bg-rojo/85 hover:bg-rojo'
            }`}
          >
            <OctagonX className="w-5 h-5" /> 0 - STOP
          </button>
          <div className="grid grid-cols-4 gap-1.5 mt-1.5">
            {LEVELS.map((l) => {
              const active = lab.motor === l;
              return (
                <button
                  key={l}
                  onClick={() => lab.selectMotor(l)}
                  className={`py-2.5 flex flex-col items-center leading-none transition-all ${
                    active ? 'bg-lima text-tinta shadow-card ring-2 ring-lima-dark' : 'bg-humo hover:bg-[#e0dfd9]'
                  }`}
                >
                  <span className="text-lg font-extrabold num">{l}</span>
                  <span className="text-[9px] font-bold uppercase mt-1 opacity-60">{l === 4 ? 'Máxima' : 'Vel.'}</span>
                </button>
              );
            })}
          </div>
          <div className="flex gap-0.5 mt-2 h-1.5" aria-hidden>
            {LEVELS.map((l) => (
              <div key={l} className={`flex-1 transition-colors ${lab.motor >= l ? 'bg-lima-dark' : 'bg-black/10'}`} />
            ))}
          </div>
        </div>

        {/* Utilities */}
        <div>
          <p className="panel-title mb-2">Utilidades</p>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={lab.checkSensors}
              className="flex items-center justify-center gap-2 py-2.5 bg-grafito text-white text-xs font-bold hover:bg-tinta"
            >
              <Radar className="w-4 h-4 text-lima" /> Verificar Sensores (E)
            </button>
            <button
              onClick={lab.resetTest}
              className="flex items-center justify-center gap-2 py-2.5 bg-grafito text-white text-xs font-bold hover:bg-tinta"
            >
              <RotateCcw className="w-4 h-4 text-yema" /> Reiniciar Prueba (R)
            </button>
          </div>
        </div>

        {/* Simulation */}
        {lab.simMode && (
          <div className="border-2 border-dashed border-yema p-3 bg-yema/10">
            <p className="panel-title mb-2 text-yema-dark!">Simulación (sin Arduino)</p>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={lab.simLaunch}
                disabled={busy || lab.autoRunning}
                className="flex items-center justify-center gap-2 py-2.5 bg-yema text-tinta text-xs font-extrabold hover:bg-yema-dark disabled:opacity-40"
              >
                <Play className="w-4 h-4" /> Lanzar carrito
              </button>
              <button
                onClick={lab.simAuto}
                disabled={busy || lab.autoRunning || lab.runs.length >= 3}
                className="flex items-center justify-center gap-2 py-2.5 bg-tinta text-white text-xs font-extrabold hover:bg-grafito disabled:opacity-40"
              >
                <Repeat className="w-4 h-4 text-yema" /> {lab.autoRunning ? 'Ejecutando…' : 'Auto 3 pruebas'}
              </button>
            </div>
            <div className="flex items-center gap-2 mt-2 text-xs">
              <span className="font-semibold text-tinta/70">Velocidad de animación:</span>
              {[
                { k: 1, label: 'Real' },
                { k: 4, label: '¼×' },
                { k: 10, label: '⅒×' },
              ].map((o) => (
                <button
                  key={o.k}
                  onClick={() => lab.changeSlowMo(o.k)}
                  className={`px-2 py-1 font-bold ${lab.slowMo === o.k ? 'bg-tinta text-white' : 'bg-white'}`}
                >
                  {o.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-tinta/60 mt-2 leading-snug">
              El nivel de motor define v₀ (nivel 0 usa 2). Los tiempos impresos siempre son los reales.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
