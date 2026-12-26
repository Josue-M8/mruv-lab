import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ANGLES,
  EMPTY_EVENTS,
  MAX_RUNS,
  type AngleCode,
  type LogLine,
  type MotorLevel,
  type ParsedResults,
  type RunEvents,
  type RunPhase,
  type RunResult,
  type SensorState,
} from '../lib/constants';
import { parseLine } from '../lib/parser';
import { buildRun, simulateRun } from '../lib/physics';
import { useSerial } from './useSerial';

const PWM = [0, 120, 160, 210, 255];

// La web pública se compila con VITE_DEMO=1 y abre con la simulación activa.
const DEMO = import.meta.env.VITE_DEMO === '1';

export function useMruvLab() {
  const [simMode, setSimMode] = useState(DEMO);
  const [slowMo, setSlowMo] = useState(1); // delay multiplier in simulation
  const [angle, setAngle] = useState<AngleCode>('C');
  const [motor, setMotor] = useState<MotorLevel>(0);
  const [phase, setPhase] = useState<RunPhase>('esperando');
  const [sensors, setSensors] = useState<SensorState>({ ir1: false, ir2: false, ir3: false });
  const [events, setEvents] = useState<RunEvents>(EMPTY_EVENTS);
  const [ultrasonicCm, setUltrasonicCm] = useState<number | null>(null);
  const [runs, setRuns] = useState<RunResult[]>([]);
  const [log, setLog] = useState<LogLine[]>([]);
  const [reportOpen, setReportOpen] = useState(false);
  const [autoRunning, setAutoRunning] = useState(false);
  const [partial, setPartial] = useState<ParsedResults>({});

  const logId = useRef(0);
  const angleRef = useRef<AngleCode>('C');
  const motorRef = useRef<MotorLevel>(0);
  const runsRef = useRef<RunResult[]>([]);
  const pendingRef = useRef<ParsedResults>({});
  const finalizeTimer = useRef<number | null>(null);
  const simTimers = useRef<number[]>([]);
  const simModeRef = useRef(DEMO);
  const slowMoRef = useRef(1);
  const phaseRef = useRef<RunPhase>('esperando');
  const stopPosRef = useRef<number | null>(null);

  const pushLog = useCallback((dir: LogLine['dir'], text: string) => {
    setLog((l) => [...l.slice(-599), { id: ++logId.current, ts: Date.now(), dir, text }]);
  }, []);

  const updatePhase = useCallback((p: RunPhase) => {
    phaseRef.current = p;
    setPhase(p);
  }, []);

  const finalize = useCallback(() => {
    if (finalizeTimer.current) window.clearTimeout(finalizeTimer.current);
    finalizeTimer.current = null;
    const p = pendingRef.current;
    pendingRef.current = {};
    if (Object.keys(p).length < 2) return;
    const current = runsRef.current;
    const run = buildRun(p, ANGLES[angleRef.current].deg, current.length + 1);
    updatePhase('completada');
    if (!run) {
      pushLog('sys', 'Resultados incompletos: no se pudo registrar la prueba (faltan t12/t23 o a).');
      return;
    }
    if (current.length >= MAX_RUNS) {
      pushLog('sys', 'Serie de 3 pruebas completa. Pulsa "Nueva serie" para registrar más.');
      return;
    }
    const next = [...current, run];
    runsRef.current = next;
    setRuns(next);
    pushLog('sys', `Prueba ${run.id} registrada: a = ${run.aExp.toFixed(3)} m/s², v0 = ${run.v0.toFixed(3)} m/s`);
    if (next.length === MAX_RUNS) window.setTimeout(() => setReportOpen(true), 900);
  }, [pushLog, updatePhase]);

  const handleLine = useCallback(
    (line: string) => {
      pushLog('rx', line);
      const ev = parseLine(line);
      const now = performance.now();
      switch (ev.type) {
        case 'start':
          pendingRef.current = {};
          setPartial({});
          stopPosRef.current = null;
          updatePhase('ir1');
          setSensors({ ir1: true, ir2: false, ir3: false });
          setEvents({ ir1At: now, ir2At: null, ir3At: null, stopPosCm: null });
          break;
        case 'ir':
          if (ev.sensor === 2) {
            setSensors((s) => ({ ...s, ir1: true, ir2: true }));
            setEvents((e) => ({ ...e, ir1At: e.ir1At ?? now - 200, ir2At: now }));
            updatePhase('ir2');
          } else {
            setSensors((s) => ({ ...s, ir1: true, ir3: true }));
            setEvents((e) => ({
              ...e,
              ir1At: e.ir1At ?? now - 400,
              ir2At: e.ir2At ?? now - 200,
              ir3At: now,
            }));
            updatePhase('ir3');
          }
          break;
        case 'field':
          pendingRef.current[ev.key] = ev.value;
          setPartial((p) => ({ ...p, [ev.key]: ev.value }));
          if (phaseRef.current !== 'procesando') updatePhase('procesando');
          if (ev.key === 'stopDist') {
            setUltrasonicCm(ev.value);
            const stopPos = Math.min(49.2, Math.max(41, 50 - ev.value));
            stopPosRef.current = stopPos;
            setEvents((e) => ({ ...e, stopPosCm: stopPos }));
            finalize();
          } else {
            if (finalizeTimer.current) window.clearTimeout(finalizeTimer.current);
            finalizeTimer.current = window.setTimeout(finalize, 1500);
          }
          break;
        case 'irStatus':
          setSensors((s) => ({ ...s, [`ir${ev.sensor}`]: ev.detected }));
          break;
        case 'distance':
          setUltrasonicCm(ev.cm);
          break;
        default:
          break;
      }
    },
    [finalize, pushLog, updatePhase],
  );

  const handleLineRef = useRef(handleLine);
  useEffect(() => {
    handleLineRef.current = handleLine;
  }, [handleLine]);

  const serial = useSerial(
    (l) => handleLineRef.current(l),
    (msg) => pushLog('sys', msg),
  );

  /* ─────────── Simulation ─────────── */

  const clearSimTimers = useCallback(() => {
    simTimers.current.forEach((t) => window.clearTimeout(t));
    simTimers.current = [];
    setAutoRunning(false);
  }, []);

  const emit = useCallback((text: string, delay: number) => {
    const id = window.setTimeout(() => handleLineRef.current(text), delay);
    simTimers.current.push(id);
  }, []);

  const simRespond = useCallback(
    (cmd: string) => {
      const d = 60;
      if (/^[0-4]$/.test(cmd)) {
        const n = Number(cmd);
        emit(n === 0 ? 'Motores: STOP' : `Motores: velocidad ${n} (PWM ${PWM[n]})`, d);
      } else if (cmd in ANGLES) {
        const a = ANGLES[cmd as AngleCode];
        emit(`Rampa: ${a.deg} grados (${a.short})`, d);
      } else if (cmd === 'E') {
        const cartPos = stopPosRef.current ?? 4;
        emit('--- ESTADO DE SENSORES ---', d);
        emit('IR1: LIBRE', d + 30);
        emit('IR2: LIBRE', d + 60);
        emit('IR3: LIBRE', d + 90);
        emit(`Ultrasonico: ${(50 - cartPos + Math.random() * 0.4).toFixed(1)} cm`, d + 120);
      } else if (cmd === 'R') {
        emit('>>> Prueba reiniciada. Esperando paso por IR1...', d);
      } else {
        emit(`Comando no reconocido: ${cmd}`, d);
      }
    },
    [emit],
  );

  const launchSim = useCallback(() => {
    const script = simulateRun(ANGLES[angleRef.current].deg, motorRef.current);
    const k = slowMoRef.current;
    pushLog('sys', `[SIM] Lanzamiento a ${ANGLES[angleRef.current].deg}° · motores nivel ${motorRef.current || 2}`);
    script.lines.forEach((l) => emit(l.text, l.delay * k));
    return script.totalMs * k;
  }, [emit, pushLog]);

  const simLaunch = useCallback(() => {
    if (!simModeRef.current) return;
    if (['ir1', 'ir2', 'ir3', 'procesando'].includes(phaseRef.current)) return;
    launchSim();
  }, [launchSim]);

  const simAuto = useCallback(() => {
    if (!simModeRef.current) return;
    const remaining = MAX_RUNS - runsRef.current.length;
    if (remaining <= 0) return;
    setAutoRunning(true);
    const chain = (k: number) => {
      if (k >= remaining || !simModeRef.current) {
        setAutoRunning(false);
        return;
      }
      const total = launchSim();
      const id = window.setTimeout(() => chain(k + 1), total + 1600);
      simTimers.current.push(id);
    };
    chain(0);
  }, [launchSim]);

  /* ─────────── Commands ─────────── */

  const resetLocal = useCallback(() => {
    if (finalizeTimer.current) window.clearTimeout(finalizeTimer.current);
    pendingRef.current = {};
    setPartial({});
    stopPosRef.current = null;
    updatePhase('esperando');
    setSensors({ ir1: false, ir2: false, ir3: false });
    setEvents(EMPTY_EVENTS);
  }, [updatePhase]);

  const send = useCallback(
    async (cmd: string) => {
      if (simModeRef.current) {
        pushLog('tx', cmd);
        simRespond(cmd);
        return true;
      }
      if (!serial.connected) {
        pushLog('sys', `Sin conexión: no se envió "${cmd}". Conecta el Arduino o activa el Modo Simulación.`);
        return false;
      }
      pushLog('tx', cmd);
      return serial.write(cmd);
    },
    [pushLog, serial, simRespond],
  );

  const selectAngle = useCallback(
    (code: AngleCode) => {
      angleRef.current = code;
      setAngle(code);
      void send(code);
    },
    [send],
  );

  const selectMotor = useCallback(
    (lvl: MotorLevel) => {
      motorRef.current = lvl;
      setMotor(lvl);
      void send(String(lvl));
    },
    [send],
  );

  const checkSensors = useCallback(() => void send('E'), [send]);

  const resetTest = useCallback(() => {
    if (simModeRef.current) clearSimTimers();
    resetLocal();
    void send('R');
  }, [clearSimTimers, resetLocal, send]);

  const newSeries = useCallback(() => {
    if (simModeRef.current) clearSimTimers();
    runsRef.current = [];
    setRuns([]);
    setReportOpen(false);
    resetLocal();
    pushLog('sys', 'Nueva serie de 3 pruebas iniciada.');
  }, [clearSimTimers, pushLog, resetLocal]);

  const toggleSim = useCallback(async () => {
    const next = !simModeRef.current;
    if (next && serial.connected) await serial.disconnect();
    if (!next) clearSimTimers();
    simModeRef.current = next;
    setSimMode(next);
    resetLocal();
    pushLog(
      'sys',
      next
        ? 'Modo Simulación ACTIVADO: los comandos se responden con datos realistas sin Arduino.'
        : 'Modo Simulación desactivado.',
    );
  }, [clearSimTimers, pushLog, resetLocal, serial]);

  const changeSlowMo = useCallback((k: number) => {
    slowMoRef.current = k;
    setSlowMo(k);
  }, []);

  const sendRaw = useCallback((cmd: string) => void send(cmd.trim()), [send]);

  useEffect(() => () => simTimers.current.forEach((t) => window.clearTimeout(t)), []);

  return {
    serial,
    simMode,
    toggleSim,
    slowMo,
    changeSlowMo,
    angle,
    selectAngle,
    motor,
    selectMotor,
    checkSensors,
    resetTest,
    newSeries,
    phase,
    sensors,
    events,
    ultrasonicCm,
    partial,
    runs,
    log,
    clearLog: () => setLog([]),
    reportOpen,
    setReportOpen,
    simLaunch,
    simAuto,
    autoRunning,
    sendRaw,
  };
}

export type Lab = ReturnType<typeof useMruvLab>;
