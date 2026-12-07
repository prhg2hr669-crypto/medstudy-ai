'use client';

import { useId, useMemo } from 'react';
import { QRS_DURATION, ecgSchedule, type EcgSchedule, type EcgSpec, type Morphology } from '@medstudy/sim/ecg12';
import { SITE_LABELS, type ConductionSite } from '@medstudy/sim/ecg-lab';
import { cx } from '@/components/ui';
import { specKey } from './Ecg12Paper';

/**
 * The conduction system as a schematic (not anatomy to scale): sinus node,
 * atria, AV node, His bundle, bundle branches and ventricles. The site of the
 * disturbance is marked in red; with a sweep time, the structures light up
 * as the impulses of the same schedule as the strip go through them, so the
 * map, the ladder diagram and the tracing tell one story.
 */

const CH = {
  ra: 'M58,48 C34,52 28,84 36,104 C44,120 70,124 98,116 L104,64 C98,50 80,44 58,48 Z',
  la: 'M156,52 C182,46 210,58 214,80 C218,100 200,114 166,110 L146,104 L150,60 Z',
  rv: 'M40,126 C38,170 70,222 124,254 L126,136 C106,126 66,122 40,126 Z',
  lv: 'M134,134 C172,124 222,130 230,162 C238,202 192,246 130,256 Z',
};
const SA = { x: 72, y: 52 };
const AV = { x: 118, y: 116 };
const HIS = 'M118,120 L130,140';
const RBB = 'M129,141 C122,172 114,205 100,234';
const LBB = 'M131,141 L142,158 M142,158 C160,150 178,148 194,152 M142,158 C152,184 164,206 176,224';
const PURKINJE_R = 'M100,234 L82,214 M100,234 L72,196 M100,234 L112,246';
const PURKINJE_L = 'M194,152 L210,170 M194,152 L204,140 M176,224 L198,214 M176,224 L160,240';
const INTERNODAL = 'M72,52 C86,70 100,90 118,116 M72,52 C96,52 128,56 162,70';
const FLUTTER = { cx: 66, cy: 90, rx: 20, ry: 13 };
const FOCI: Partial<Record<Morphology, { x: number; y: number }>> = { pvc: { x: 108, y: 140 }, vt: { x: 178, y: 226 } };
const FIB_SPOTS = [
  [48, 74],
  [70, 66],
  [86, 98],
  [54, 100],
  [92, 76],
  [164, 66],
  [188, 72],
  [176, 96],
  [200, 88],
  [158, 92],
];

interface Activation {
  sa: number;
  atria: number;
  av: number;
  his: number;
  rbb: number;
  lbb: number;
  rv: number;
  lv: number;
  block: 'av' | 'his' | null;
  focus: { x: number; y: number; r: number } | null;
  flutter: number | null;
  fib: number | null;
}

/** 1 inside [start, end] (s after an event), fading over 60 ms afterwards. */
const win = (dt: number, start: number, end: number) =>
  dt < start ? 0 : dt <= end ? 1 : dt <= end + 0.06 ? 1 - (dt - end) / 0.06 : 0;

function activationAt(
  t: number,
  s: EcgSchedule,
  conduction: 'normal' | 'rbbb' | 'lbbb',
  site: ConductionSite,
): Activation {
  const act: Activation = {
    sa: 0,
    atria: 0,
    av: 0,
    his: 0,
    rbb: 0,
    lbb: 0,
    rv: 0,
    lv: 0,
    block: null,
    focus: null,
    flutter: null,
    fib: null,
  };
  const up = (k: 'sa' | 'atria' | 'av' | 'his' | 'rbb' | 'lbb' | 'rv' | 'lv', v: number) =>
    (act[k] = Math.max(act[k], v));
  const conductedBy = new Map(s.ventricular.filter((v) => v.from !== undefined).map((v) => [v.from!, v]));

  if (s.mode === 'flutter' && s.flutterCycle) {
    const t0 = s.atrial[0]?.at ?? 0;
    act.flutter = ((((t - t0) / s.flutterCycle) % 1) + 1) % 1;
    up('atria', 0.35);
  }
  if (s.mode === 'fibrillation') {
    act.fib = Math.floor(t * 14);
    up('atria', 0.3);
  }
  s.atrial.forEach((a, i) => {
    const dt = t - a.at;
    if (dt < -0.05 || dt > 2) return;
    if (s.mode === 'p') {
      up('sa', win(dt, -0.02, 0.03));
      up('atria', win(dt, 0, 0.1));
    }
    const v = conductedBy.get(i);
    if (v) up('av', win(dt, 0.05, v.at - a.at - 0.01));
    else if (s.mode !== 'fibrillation') {
      up('av', win(dt, 0.05, 0.12));
      if (dt >= 0.12 && dt <= 0.42) act.block = site === 'infranodal' ? 'his' : 'av';
    }
  });
  for (const v of s.ventricular) {
    const dt = t - v.at;
    if (dt < -0.05 || dt > 0.4) continue;
    const dur = QRS_DURATION[v.morph];
    if (v.origin === 'ventricular') {
      const f = FOCI[v.morph] ?? FOCI.pvc!;
      if (dt >= 0 && dt <= dur + 0.04) act.focus = { ...f, r: 8 + (Math.min(dt, dur) / dur) * 130 };
      const rvFirst = f.x < 130;
      up(rvFirst ? 'rv' : 'lv', win(dt, 0, dur * 0.55));
      up(rvFirst ? 'lv' : 'rv', win(dt, dur * 0.4, dur));
      continue;
    }
    up('his', win(dt, -0.03, 0.01));
    if (v.origin === 'junctional') up('av', win(dt, -0.05, 0));
    const morph = conduction === 'normal' ? 'normal' : conduction;
    if (morph !== 'rbbb') up('rbb', win(dt, 0, 0.04));
    if (morph !== 'lbbb') up('lbb', win(dt, 0, 0.04));
    if (morph === 'rbbb') {
      up('lv', win(dt, 0.01, 0.07));
      up('rv', win(dt, 0.05, 0.13));
    } else if (morph === 'lbbb') {
      up('rv', win(dt, 0.01, 0.07));
      up('lv', win(dt, 0.06, 0.16));
    } else {
      up('rv', win(dt, 0.01, 0.08));
      up('lv', win(dt, 0.01, 0.09));
    }
  }
  return act;
}

const fill = (v: number) => `rgb(88 213 232 / ${(0.05 + 0.5 * v).toFixed(3)})`;
const track = (v: number) => ({
  stroke: v > 0.05 ? 'var(--color-ice)' : 'var(--color-pearl-3)',
  strokeWidth: 2 + 2.5 * v,
  opacity: 0.55 + 0.45 * v,
});

export function ConductionMap({
  spec,
  site,
  time = null,
  className,
}: {
  spec: EcgSpec;
  site: ConductionSite;
  time?: number | null;
  className?: string;
}) {
  const id = useId().replace(/:/g, '');
  const key = specKey(spec);
  const sched = useMemo(() => ecgSchedule({ ...spec, seconds: 10 }), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const conduction = spec.conduction ?? 'normal';
  const ectopic = sched.ventricular.find((v) => v.origin === 'ventricular');
  const focus = ectopic ? (FOCI[ectopic.morph] ?? FOCI.pvc!) : null;
  const a = time === null ? null : activationAt(time, sched, conduction, site);
  const red = 'var(--color-critical)';

  return (
    <figure className={cx('flex flex-col gap-2', className)}>
      <svg
        viewBox="0 0 260 270"
        className="mx-auto block w-full max-w-[360px]"
        role="img"
        aria-label={`Schema del sistema di conduzione. Sede del disturbo: ${SITE_LABELS[site]}.`}
      >
        <defs>
          <clipPath id={`${id}-v`}>
            <path d={CH.rv} />
            <path d={CH.lv} />
          </clipPath>
          <radialGradient id={`${id}-focus`}>
            <stop offset="0%" stopColor="rgb(255 200 120 / 0.55)" />
            <stop offset="70%" stopColor="rgb(255 200 120 / 0.18)" />
            <stop offset="100%" stopColor="rgb(255 200 120 / 0)" />
          </radialGradient>
        </defs>
        <path d="M62,4 V50 M80,4 V46" stroke="var(--color-hairline-strong)" strokeWidth="1.2" fill="none" />
        <g stroke="var(--color-hairline-strong)" strokeWidth="1.2">
          <path d={CH.ra} fill={fill(a?.atria ?? 0)} />
          <path d={CH.la} fill={fill(a?.atria ?? 0)} />
          <path d={CH.rv} fill={fill(a?.rv ?? 0)} />
          <path d={CH.lv} fill={fill(a?.lv ?? 0)} />
        </g>
        {site === 'atria' ? (
          <g fill="none" stroke={red} strokeWidth="1.6" strokeDasharray="4 3">
            <path d={CH.ra} />
            <path d={CH.la} />
          </g>
        ) : null}
        {site === 'myocardium' ? (
          <path d={CH.lv} fill="rgb(255 120 100 / 0.12)" stroke={red} strokeWidth="1.8" strokeDasharray="5 3" />
        ) : null}

        {a?.focus ? (
          <circle cx={a.focus.x} cy={a.focus.y} r={a.focus.r} fill={`url(#${id}-focus)`} clipPath={`url(#${id}-v)`} />
        ) : null}

        <path
          d={INTERNODAL}
          fill="none"
          stroke="var(--color-pearl-3)"
          strokeWidth="1"
          strokeDasharray="2 3"
          opacity="0.6"
        />
        <g fill="none" strokeLinecap="round">
          <path d={HIS} {...track(a?.his ?? 0)} />
          <path d={RBB} {...track(a?.rbb ?? 0)} />
          <path d={LBB} {...track(a?.lbb ?? 0)} />
          <path d={PURKINJE_R} {...track(Math.max(a?.rbb ?? 0, (a?.rv ?? 0) * 0.6))} strokeWidth={1.2} />
          <path d={PURKINJE_L} {...track(Math.max(a?.lbb ?? 0, (a?.lv ?? 0) * 0.6))} strokeWidth={1.2} />
          {site === 'right_bundle' || conduction === 'rbbb' ? (
            <path d={RBB} stroke={red} strokeWidth="3" strokeDasharray="5 4" />
          ) : null}
          {site === 'left_bundle' || conduction === 'lbbb' ? (
            <path d={LBB} stroke={red} strokeWidth="3" strokeDasharray="5 4" />
          ) : null}
        </g>

        {a?.flutter !== null && a?.flutter !== undefined ? (
          <g>
            <ellipse
              {...FLUTTER}
              fill="none"
              stroke="var(--color-ice)"
              strokeWidth="1"
              strokeDasharray="2 3"
              opacity="0.6"
            />
            <circle
              cx={FLUTTER.cx + FLUTTER.rx * Math.cos(-2 * Math.PI * a.flutter)}
              cy={FLUTTER.cy + FLUTTER.ry * Math.sin(-2 * Math.PI * a.flutter)}
              r="4"
              fill="var(--color-ice)"
            />
          </g>
        ) : site === 'atria' && sched.mode === 'flutter' ? (
          <ellipse
            {...FLUTTER}
            fill="none"
            stroke="var(--color-ice)"
            strokeWidth="1"
            strokeDasharray="2 3"
            opacity="0.6"
          />
        ) : null}
        {a?.fib !== null && a?.fib !== undefined
          ? FIB_SPOTS.map(([fx, fy], i) => (
              <circle
                key={i}
                cx={fx}
                cy={fy}
                r={2.6}
                fill="var(--color-ice)"
                opacity={((a.fib! * 7 + i * 13) % 10) / 10 > 0.55 ? 0.9 : 0.12}
              />
            ))
          : null}

        <ellipse
          cx={SA.x}
          cy={SA.y}
          rx="7"
          ry="4.5"
          fill={a && a.sa > 0.05 ? 'var(--color-ice)' : 'var(--color-surface-3)'}
          stroke="var(--color-pearl-2)"
          strokeWidth="1"
        />
        <ellipse
          cx={AV.x}
          cy={AV.y}
          rx="7"
          ry="4.5"
          fill={a && a.av > 0.05 ? `rgb(88 213 232 / ${(0.35 + 0.65 * a.av).toFixed(2)})` : 'var(--color-surface-3)'}
          stroke="var(--color-pearl-2)"
          strokeWidth="1"
        />

        {site === 'av_complete' ? (
          <path d="M104,124 L134,110" stroke={red} strokeWidth="4" strokeLinecap="round" />
        ) : null}
        {(['sa', 'av_node', 'av_uncertain', 'infranodal', 'av_complete'] as ConductionSite[]).includes(site) ? (
          <circle
            cx={site === 'sa' ? SA.x : site === 'infranodal' ? 126 : AV.x}
            cy={site === 'sa' ? SA.y : site === 'infranodal' ? 134 : site === 'av_uncertain' ? 124 : AV.y}
            r={site === 'av_uncertain' ? 16 : 12}
            fill="none"
            stroke={red}
            strokeWidth="1.6"
            className="motion-safe:animate-pulse"
          />
        ) : null}
        {site === 'ventricle' && focus ? (
          <g>
            <circle
              cx={focus.x}
              cy={focus.y}
              r="11"
              fill="none"
              stroke={red}
              strokeWidth="1.6"
              className="motion-safe:animate-pulse"
            />
            <circle cx={focus.x} cy={focus.y} r="3" fill="var(--color-warn)" />
          </g>
        ) : null}
        {a?.block ? (
          <g stroke={red} strokeWidth="2.6" strokeLinecap="round">
            {(() => {
              const c = a.block === 'his' ? { x: 126, y: 134 } : AV;
              return (
                <path d={`M${c.x - 5},${c.y - 5}L${c.x + 5},${c.y + 5}M${c.x + 5},${c.y - 5}L${c.x - 5},${c.y + 5}`} />
              );
            })()}
          </g>
        ) : null}

        <g fill="var(--color-pearl-2)" fontSize="9" fontFamily="ui-sans-serif, system-ui, sans-serif">
          <text x={SA.x + 10} y={SA.y - 6}>
            Nodo SA
          </text>
          <text x={AV.x - 52} y={AV.y + 2}>
            Nodo AV
          </text>
          <text x={136} y={136}>
            His
          </text>
          <text x={40} y={150} fill="var(--color-pearl-3)">
            VD
          </text>
          <text x={204} y={200} fill="var(--color-pearl-3)">
            VS
          </text>
          <text x={34} y={42} fill="var(--color-pearl-3)">
            AD
          </text>
          <text x={204} y={46} fill="var(--color-pearl-3)">
            AS
          </text>
        </g>
      </svg>
      <figcaption className="flex flex-col gap-1 text-xs leading-relaxed text-pearl-3">
        <span>
          <span className="mr-1.5 inline-block size-2 rounded-full bg-critical align-middle" aria-hidden />
          Sede: <span className="text-pearl-2">{SITE_LABELS[site]}</span>
        </span>
        <span>Schema didattico, non in scala. In azzurro l’attivazione mentre il cursore scorre sulla striscia.</span>
      </figcaption>
    </figure>
  );
}
