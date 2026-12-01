import { runToSteadyState } from '@medstudy/physio';

/**
 * Server-rendered traces from the real cardiovascular model (no stock art):
 * the pressure–volume loop and the synthetic ECG of one steady-state beat.
 */
export function ModelTraces({ className }: { className?: string }) {
  const { beatSamples, metrics } = runToSteadyState({}, { dt: 0.001, sampleEvery: 0.004 });
  const W = 420;
  const H = 300;
  // PV loop
  const vMin = 40;
  const vMax = 140;
  const pMax = 140;
  const px = (v: number) => 40 + ((v - vMin) / (vMax - vMin)) * (W * 0.55 - 50);
  const py = (p: number) => H - 30 - (p / pMax) * (H - 60);
  const loop = beatSamples.map((s, i) => `${i ? 'L' : 'M'}${px(s.vlv).toFixed(1)},${py(s.plv).toFixed(1)}`).join('') + 'Z';
  // ECG strip, two beats
  const ex0 = W * 0.58;
  const ew = W - ex0 - 10;
  const n = beatSamples.length;
  const ecg = [...beatSamples, ...beatSamples]
    .map((s, i) => `${i ? 'L' : 'M'}${(ex0 + (i / (2 * n - 1)) * ew).toFixed(1)},${(H * 0.42 - s.ecg * 55).toFixed(1)}`)
    .join('');
  const ao = [...beatSamples, ...beatSamples]
    .map((s, i) => `${i ? 'L' : 'M'}${(ex0 + (i / (2 * n - 1)) * ew).toFixed(1)},${(H * 0.95 - (s.pao / pMax) * H * 0.4).toFixed(1)}`)
    .join('');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} role="img" aria-label="Loop pressione-volume ed ECG calcolati dal modello fisiologico">
      <defs>
        <linearGradient id="mt-loop" x1="0" x2="1">
          <stop offset="0" stopColor="#58d5e8" />
          <stop offset="1" stopColor="#9d8cff" />
        </linearGradient>
      </defs>
      <g stroke="rgb(234 243 250 / 0.08)">
        {[0, 1, 2, 3, 4].map((i) => (
          <line key={i} x1="40" x2={W * 0.55 - 10} y1={30 + i * ((H - 60) / 4)} y2={30 + i * ((H - 60) / 4)} />
        ))}
      </g>
      <path d={loop} fill="rgb(88 213 232 / 0.06)" stroke="url(#mt-loop)" strokeWidth="2" className="trace-draw" />
      <text x="40" y="20" fill="#8193a7" fontSize="10" fontFamily="var(--font-mono)" letterSpacing="1.5">
        LOOP P–V · VENTRICOLO SINISTRO
      </text>
      <text x="40" y={H - 10} fill="#8193a7" fontSize="9" fontFamily="var(--font-mono)">
        VTD {Math.round(metrics.edv)} mL · VTS {Math.round(metrics.esv)} mL · FE {Math.round(metrics.ef * 100)}%
      </text>
      <text x={ex0} y="20" fill="#8193a7" fontSize="10" fontFamily="var(--font-mono)" letterSpacing="1.5">
        ECG · PRESSIONE AORTICA
      </text>
      <path d={ecg} fill="none" stroke="#58d5e8" strokeWidth="1.6" className="trace-draw" />
      <path d={ao} fill="none" stroke="#d9483b" strokeOpacity="0.85" strokeWidth="1.6" className="trace-draw" />
      <text x={ex0} y={H - 10} fill="#8193a7" fontSize="9" fontFamily="var(--font-mono)">
        PA {Math.round(metrics.aorticSystolic)}/{Math.round(metrics.aorticDiastolic)} mmHg · GC {metrics.co.toFixed(1)} L/min
      </text>
    </svg>
  );
}
