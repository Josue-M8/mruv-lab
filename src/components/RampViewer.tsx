import { useEffect, useRef, useState } from 'react';
import { Box } from 'lucide-react';
import { PHASE_LABEL, RAMP_CM, SENSORS_CM, type RunEvents, type RunPhase, type SensorState } from '../lib/constants';

interface Props {
  angleDeg: number;
  phase: RunPhase;
  events: RunEvents;
  sensors: SensorState;
  motorLevel: number;
  ultrasonicCm: number | null;
}

type V = { x: number; y: number };

// Scene geometry (SVG units)
const K = 11.6; // px per cm along the ramp
const E: V = { x: 690, y: 292 }; // front-top edge of the low end (pivot)
const D: V = { x: 50, y: -36 }; // oblique depth vector (track width)
const T = 16; // ramp thickness
const FLOOR_Y = E.y + T + 2;
const START_POS = 4; // cm, cart resting in front of the motors

const add = (a: V, b: V): V => ({ x: a.x + b.x, y: a.y + b.y });
const mul = (a: V, k: number): V => ({ x: a.x * k, y: a.y * k });
const pts = (...vs: V[]) => vs.map((v) => `${v.x.toFixed(1)},${v.y.toFixed(1)}`).join(' ');

/** Target cart position (cm) from the timestamps of the current run. */
function cartTarget(ev: RunEvents, phase: RunPhase, now: number): number {
  const [s1, s2, s3] = SENSORS_CM;
  if (ev.ir1At === null) return START_POS;
  if (ev.ir2At === null) {
    const v = 0.07; // cm/ms estimate until IR2 arrives
    return Math.min(s1 + v * (now - ev.ir1At), s2 - 0.6);
  }
  if (ev.ir3At === null) {
    const v12 = (s2 - s1) / Math.max(1, ev.ir2At - ev.ir1At);
    return Math.min(s2 + v12 * 1.04 * (now - ev.ir2At), s3 - 0.6);
  }
  const v23 = (s3 - s2) / Math.max(1, ev.ir3At - ev.ir2At);
  const stop = ev.stopPosCm ?? (phase === 'completada' ? 46 : 46.5);
  const span = Math.max(0.5, stop - s3);
  return s3 + span * (1 - Math.exp((-(now - ev.ir3At) * v23) / span));
}

export function RampViewer({ angleDeg, phase, events, sensors, motorLevel, ultrasonicCm }: Props) {
  const [frame, setFrame] = useState({ angle: angleDeg, pos: START_POS, spin: 0, t: 0 });
  const propsRef = useRef({ angleDeg, phase, events, motorLevel });
  useEffect(() => {
    propsRef.current = { angleDeg, phase, events, motorLevel };
  });

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const p = propsRef.current;
      setFrame((f) => {
        const target = cartTarget(p.events, p.phase, now);
        const angle = f.angle + (p.angleDeg - f.angle) * Math.min(1, dt * 3.2);
        const pos = f.pos + (target - f.pos) * Math.min(1, dt * 16);
        return { angle, pos, spin: (f.spin + dt * p.motorLevel * 620) % 360, t: f.t + dt };
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const th = (frame.angle * Math.PI) / 180;
  const u: V = { x: Math.cos(th), y: Math.sin(th) };
  const n: V = { x: Math.sin(th), y: -Math.cos(th) }; // surface normal (up)
  const P = (s: number): V => add(E, mul(u, -(RAMP_CM - s) * K));
  const F = (s: number): V => add(P(s), D); // far edge
  const down = mul(n, -T);
  // depth vector expressed in the ramp's local frame (for rotated groups)
  const dl: V = { x: D.x * u.x + D.y * u.y, y: -D.x * u.y + D.y * u.x };

  const sensorOn = [sensors.ir1, sensors.ir2, sensors.ir3];
  const cartC = add(P(frame.pos), mul(D, 0.5));
  const deg = frame.angle;
  const POST = 50;

  const supportS = 1.2;
  const supTop = add(P(supportS), down);
  const supH = Math.max(0, FLOOR_Y - supTop.y);

  const usPos = add(P(RAMP_CM + 1.2), mul(D, 0.5));
  const usReading = ultrasonicCm ?? RAMP_CM - frame.pos;

  return (
    <section className="card relative flex flex-col min-h-0 overflow-hidden">
      <div className="px-4 py-3 border-b border-black/5 flex items-center justify-between gap-3">
        <h2 className="font-extrabold text-sm tracking-tight flex items-center gap-2">
          <Box className="w-4 h-4" /> Animación 3D en Tiempo Real
        </h2>
        <div className="flex items-center gap-3 text-[11px] font-semibold text-tinta/60">
          <span className="flex items-center gap-1">
            <i className="w-2.5 h-2.5 bg-lima inline-block" /> IR detectado
          </span>
          <span className="flex items-center gap-1">
            <i className="w-2.5 h-2.5 bg-yema inline-block" /> Carrito
          </span>
          <span className="flex items-center gap-1">
            <i className="w-2.5 h-2.5 bg-grafito inline-block" /> HC-SR04
          </span>
        </div>
      </div>

      <div className="relative flex-1 min-h-[260px] bg-[#f6f5f1]">
        {/* HUD */}
        <div className="absolute top-3 left-3 z-10 flex gap-2">
          <div className="bg-tinta text-white px-3 py-2">
            <p className="text-[9px] uppercase tracking-widest text-white/50 font-bold">Inclinación</p>
            <p className="text-xl font-extrabold num leading-none mt-0.5">
              θ = {frame.angle.toFixed(1)}°
            </p>
          </div>
          <div className="bg-white shadow-card px-3 py-2">
            <p className="text-[9px] uppercase tracking-widest text-tinta/50 font-bold">Posición carrito</p>
            <p className="text-xl font-extrabold num leading-none mt-0.5">{frame.pos.toFixed(1)} cm</p>
          </div>
          <div
            className={`px-3 py-2 shadow-card ${
              phase === 'completada' ? 'bg-lima' : phase === 'esperando' ? 'bg-white' : 'bg-yema'
            }`}
          >
            <p className="text-[9px] uppercase tracking-widest text-tinta/50 font-bold">Estado</p>
            <p className="text-sm font-extrabold leading-tight mt-0.5">{PHASE_LABEL[phase]}</p>
          </div>
        </div>

        <div className="absolute inset-0" style={{ perspective: '1400px' }}>
          <div
            className="w-full h-full"
            style={{ transform: 'rotateX(9deg) rotateY(-7deg)', transformOrigin: '50% 60%' }}
          >
            <svg viewBox="-10 -75 850 465" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
              <defs>
                <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
                  <path d="M24 0 L0 0 0 24" fill="none" stroke="#d9d8d2" strokeWidth="1" />
                </pattern>
                <filter id="glow" x="-100%" y="-100%" width="300%" height="300%">
                  <feGaussianBlur stdDeviation="3.5" result="b" />
                  <feMerge>
                    <feMergeNode in="b" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
                <linearGradient id="rampTop" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#d9d9d4" />
                  <stop offset="1" stopColor="#c7c7c1" />
                </linearGradient>
              </defs>

              {/* Floor / table */}
              <polygon
                points={pts(
                  { x: 30, y: FLOOR_Y },
                  { x: 790, y: FLOOR_Y },
                  { x: 790 + D.x * 1.9, y: FLOOR_Y + D.y * 1.9 },
                  { x: 30 + D.x * 1.9, y: FLOOR_Y + D.y * 1.9 },
                )}
                fill="url(#grid)"
                stroke="#cfcec8"
              />
              <polygon
                points={pts({ x: 30, y: FLOOR_Y }, { x: 790, y: FLOOR_Y }, { x: 790, y: FLOOR_Y + 12 }, { x: 30, y: FLOOR_Y + 12 })}
                fill="#3a3a3a"
              />
              {/* Shadow of the ramp */}
              <polygon
                points={pts(
                  { x: P(0).x, y: FLOOR_Y },
                  { x: P(RAMP_CM).x, y: FLOOR_Y },
                  { x: P(RAMP_CM).x + D.x, y: FLOOR_Y + D.y },
                  { x: P(0).x + D.x, y: FLOOR_Y + D.y },
                )}
                fill="rgba(0,0,0,0.08)"
              />

              {/* Supports at the high end */}
              {[add(supTop, D), supTop].map((top, i) => (
                <rect
                  key={i}
                  x={top.x - 7}
                  y={top.y}
                  width={14}
                  height={supH}
                  fill={i === 0 ? '#5a5a5a' : '#2a2a2a'}
                  style={{ transition: 'none' }}
                />
              ))}

              {/* Far-side sensor posts */}
              {SENSORS_CM.map((s, i) => {
                const b = F(s);
                const t = add(b, mul(n, POST));
                return <line key={i} x1={b.x} y1={b.y} x2={t.x} y2={t.y} stroke="#4a4a4a" strokeWidth={5} />;
              })}

              {/* Far motor */}
              <Motor c={add(F(1.6), mul(n, 12))} spin={frame.spin} label="M2" on={motorLevel > 0} />

              {/* Ramp top surface */}
              <polygon points={pts(P(0), P(RAMP_CM), F(RAMP_CM), F(0))} fill="url(#rampTop)" stroke="#a9a9a3" />
              {/* Lane guides */}
              <line {...seg(add(P(0), mul(D, 0.18)), add(P(RAMP_CM), mul(D, 0.18)))} stroke="#b4b4ae" strokeWidth={1.5} />
              <line {...seg(add(P(0), mul(D, 0.82)), add(P(RAMP_CM), mul(D, 0.82)))} stroke="#b4b4ae" strokeWidth={1.5} />
              {/* Sensor lines on the surface */}
              {SENSORS_CM.map((s, i) => (
                <line
                  key={i}
                  {...seg(P(s), F(s))}
                  stroke={sensorOn[i] ? '#5e9c0a' : '#8f8f8a'}
                  strokeWidth={sensorOn[i] ? 3 : 1.5}
                  strokeDasharray={sensorOn[i] ? undefined : '4 3'}
                />
              ))}

              {/* Cart */}
              <g transform={`translate(${cartC.x.toFixed(1)},${cartC.y.toFixed(1)}) rotate(${deg.toFixed(2)})`}>
                <Cart dl={dl} />
              </g>

              {/* IR beams */}
              {SENSORS_CM.map((s, i) => {
                const a = add(P(s), mul(n, 20));
                const b = add(F(s), mul(n, 20));
                return (
                  <line
                    key={i}
                    {...seg(a, b)}
                    stroke={sensorOn[i] ? '#e0342b' : 'rgba(224,52,43,0.18)'}
                    strokeWidth={sensorOn[i] ? 2.5 : 1.5}
                    strokeDasharray="5 3"
                    filter={sensorOn[i] ? 'url(#glow)' : undefined}
                  />
                );
              })}

              {/* Front face of the ramp */}
              <polygon points={pts(P(0), P(RAMP_CM), add(P(RAMP_CM), down), add(P(0), down))} fill="#3b3b3b" />
              <polygon
                points={pts(P(RAMP_CM), F(RAMP_CM), add(F(RAMP_CM), down), add(P(RAMP_CM), down))}
                fill="#262626"
              />
              {/* Ruler */}
              {Array.from({ length: 11 }, (_, k) => k * 5).map((s) => {
                const a = P(s);
                const b = add(a, mul(n, s % 10 === 0 ? -8 : -5));
                const lab = add(a, mul(n, -T - 11));
                return (
                  <g key={s}>
                    <line {...seg(a, b)} stroke="#f7b500" strokeWidth={1.5} />
                    {s % 10 === 0 && (
                      <text x={lab.x} y={lab.y} fontSize={10} fontWeight={700} fill="#6b6b6b" textAnchor="middle">
                        {s} cm
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Near motor */}
              <Motor c={add(P(1.6), mul(n, 12))} spin={frame.spin} label="M1" on={motorLevel > 0} />

              {/* Near-side sensor posts + LEDs + crossbar */}
              {SENSORS_CM.map((s, i) => {
                const b = P(s);
                const t = add(b, mul(n, POST));
                const ft = add(F(s), mul(n, POST));
                const lbl = add(t, mul(n, 16));
                return (
                  <g key={i}>
                    <line {...seg(t, ft)} stroke="#2a2a2a" strokeWidth={4} />
                    <line {...seg(b, t)} stroke="#121212" strokeWidth={6} />
                    <rect x={t.x - 9} y={t.y - 7} width={18} height={11} fill="#121212" />
                    <circle
                      cx={t.x}
                      cy={t.y - 1.5}
                      r={sensorOn[i] ? 5 : 3.5}
                      fill={sensorOn[i] ? '#9ae62b' : '#4a4a4a'}
                      filter={sensorOn[i] ? 'url(#glow)' : undefined}
                    />
                    <text x={lbl.x} y={lbl.y} fontSize={11} fontWeight={800} textAnchor="middle" fill="#121212">
                      IR{i + 1}
                    </text>
                    <text x={lbl.x} y={lbl.y + 11} fontSize={9} fontWeight={600} textAnchor="middle" fill="#6b6b6b">
                      {s} cm
                    </text>
                  </g>
                );
              })}

              {/* Ultrasonic HC-SR04 at the end, facing up the ramp */}
              <g transform={`translate(${usPos.x.toFixed(1)},${usPos.y.toFixed(1)}) rotate(${deg.toFixed(2)})`}>
                {[0, 1, 2].map((k) => {
                  const r = 14 + (((frame.t * 26 + k * 12) % 36) | 0);
                  const op = 1 - (r - 14) / 36;
                  const a = 0.75;
                  return (
                    <path
                      key={k}
                      d={`M ${-r * Math.cos(a)} ${-25 - r * Math.sin(a)} A ${r} ${r} 0 0 0 ${-r * Math.cos(a)} ${-25 + r * Math.sin(a)}`}
                      fill="none"
                      stroke="#5e9c0a"
                      strokeWidth={2}
                      opacity={op * 0.8}
                    />
                  );
                })}
                <rect x={0} y={-48} width={10} height={44} fill="#2a2a2a" />
                <rect x={10} y={-48} width={4} height={44} fill="#121212" />
                <circle cx={-1} cy={-36} r={8} fill="#d6d6d2" stroke="#8a8a85" strokeWidth={1.5} />
                <circle cx={-1} cy={-36} r={3.5} fill="#5b5b58" />
                <circle cx={-1} cy={-14} r={8} fill="#d6d6d2" stroke="#8a8a85" strokeWidth={1.5} />
                <circle cx={-1} cy={-14} r={3.5} fill="#5b5b58" />
                <rect x={2} y={-4} width={6} height={6} fill="#121212" />
              </g>
              <g>
                <rect x={usPos.x - 38} y={usPos.y - 96} width={84} height={34} fill="#121212" />
                <text x={usPos.x + 4} y={usPos.y - 83} fontSize={8.5} fontWeight={700} fill="#9ae62b" textAnchor="middle">
                  HC-SR04
                </text>
                <text x={usPos.x + 4} y={usPos.y - 68} fontSize={13} fontWeight={800} fill="#fff" textAnchor="middle">
                  {usReading.toFixed(1)} cm
                </text>
              </g>
            </svg>
          </div>
        </div>
      </div>
    </section>
  );
}

function seg(a: V, b: V) {
  return { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
}

function Motor({ c, spin, label, on }: { c: V; spin: number; label: string; on: boolean }) {
  return (
    <g transform={`translate(${c.x.toFixed(1)},${c.y.toFixed(1)})`}>
      <rect x={-9} y={4} width={18} height={14} fill="#2a2a2a" />
      <circle r={13} fill={on ? '#e0342b' : '#5a5a5a'} stroke="#121212" strokeWidth={2.5} />
      <g transform={`rotate(${spin.toFixed(1)})`}>
        {[0, 120, 240].map((a) => (
          <line
            key={a}
            x1={0}
            y1={0}
            x2={11 * Math.cos((a * Math.PI) / 180)}
            y2={11 * Math.sin((a * Math.PI) / 180)}
            stroke="#fff"
            strokeWidth={2.2}
          />
        ))}
      </g>
      <circle r={3} fill="#121212" />
      <text y={-18} fontSize={9} fontWeight={800} textAnchor="middle" fill="#121212">
        {label}
      </text>
    </g>
  );
}

/** Stylised cart drawn in the ramp's local frame (x along the ramp, y up = negative). */
function Cart({ dl }: { dl: V }) {
  const w = 0.3; // half depth of the cart as fraction of the track width
  const back = mul(dl, w);
  const front = mul(dl, -w);
  const L = 34;
  const top = -25;
  const bot = -8;
  const fp = (x: number, y: number) => add(front, { x, y });
  const bp = (x: number, y: number) => add(back, { x, y });
  return (
    <g>
      {/* back wheels */}
      <circle cx={bp(-20, -5).x} cy={bp(-20, -5).y} r={7} fill="#121212" />
      <circle cx={bp(20, -5).x} cy={bp(20, -5).y} r={7} fill="#121212" />
      {/* top face */}
      <polygon points={pts(fp(-L, top), fp(L, top), bp(L, top), bp(-L, top))} fill="#ffd34d" stroke="#d19700" />
      {/* nose face */}
      <polygon points={pts(fp(L, top), bp(L, top), bp(L, bot), fp(L, bot))} fill="#d19700" />
      {/* front face */}
      <polygon points={pts(fp(-L, top), fp(L, top), fp(L, bot), fp(-L, bot))} fill="#f7b500" stroke="#d19700" />
      <rect x={fp(-L, top).x + 6} y={fp(0, top).y + 4} width={20} height={5} fill="#121212" />
      <rect x={fp(L, top).x - 12} y={fp(0, top).y + 4} width={8} height={9} fill="#e0342b" />
      {/* front wheels */}
      {[-20, 20].map((x) => (
        <g key={x}>
          <circle cx={fp(x, -5).x} cy={fp(x, -5).y} r={7.5} fill="#121212" />
          <circle cx={fp(x, -5).x} cy={fp(x, -5).y} r={2.8} fill="#9ae62b" />
        </g>
      ))}
    </g>
  );
}
