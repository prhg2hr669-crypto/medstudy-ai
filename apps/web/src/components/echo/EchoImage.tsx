'use client';

import { useEffect, useMemo, useRef } from 'react';
import { layoutFor, renderBMode, type ImageChain, type SectionAnalysis, type Sector } from '@/lib/echo/image';
import { ECHO_ABBR, visibleStructures } from '@/lib/echo/labels';
import { cx } from '@/components/ui';

const W = 640;
const H = 470;

interface Label {
  id: string;
  text: string;
  x: number;
  y: number;
  w: number;
  schematic: boolean;
}

/** Places labels greedily, nudging one that would cover another. */
function placeLabels(list: Omit<Label, 'w'>[]): Label[] {
  const placed: Label[] = [];
  const overlaps = (a: Label, b: Label) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 2 && Math.abs(a.y - b.y) < 19;
  const nudges = [
    [0, 0],
    [0, -20],
    [0, 20],
    [-28, 0],
    [28, 0],
    [0, -40],
    [0, 40],
  ] as const;
  for (const l of list) {
    const w = l.text.length * 7.4 + 12;
    let best: Label = { ...l, w };
    for (const [dx, dy] of nudges) {
      const c = { ...l, w, x: l.x + dx, y: l.y + dy };
      if (!placed.some((p) => overlaps(c, p))) {
        best = c;
        break;
      }
    }
    placed.push(best);
  }
  return placed;
}

/**
 * The synthetic echo image: the B-mode picture of a section on a canvas, with
 * a vector overlay for the depth scale, the labels and the quiz arrow.
 */
export function EchoImage({
  chains,
  analysis,
  sector,
  labels,
  arrow = null,
  highlight = null,
  caption,
  ariaLabel,
  className,
}: {
  chains: ImageChain[] | null;
  analysis: SectionAnalysis | null;
  sector: Sector;
  labels: boolean;
  /** Structure the arrow points at. */
  arrow?: string | null;
  highlight?: string | null;
  /** Top-left legend, like the scanner's (view, depth). */
  caption?: string;
  ariaLabel: string;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const layout = useMemo(() => layoutFor(W, H, sector), [sector]);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    if (!chains) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      return;
    }
    // One frame per change at most, so dragging the probe stays smooth.
    const raf = requestAnimationFrame(() => {
      const img = renderBMode(chains, { width: W, height: H, sector });
      ctx.putImageData(new ImageData(img.data, W, H), 0, 0);
    });
    return () => cancelAnimationFrame(raf);
  }, [chains, sector]);

  const px = (p: [number, number]) =>
    [layout.originX + p[0] * layout.scale, layout.originY + p[1] * layout.scale] as const;

  const placed = useMemo(() => {
    if (!labels) return [];
    const list = visibleStructures(analysis, highlight).map((s) => {
      const [x, y] = [layout.originX + s.anchor![0] * layout.scale, layout.originY + s.anchor![1] * layout.scale];
      return { id: s.id, text: ECHO_ABBR[s.id]!, x, y, schematic: s.schematic };
    });
    return placeLabels(list);
  }, [analysis, labels, layout, highlight]);

  const target = arrow ? analysis?.structures.find((s) => s.id === arrow)?.anchor : null;
  const tip = target ? px(target) : null;
  // The arrow comes from the side with more room.
  const from = tip ? ([tip[0] + (tip[0] > W / 2 ? -70 : 70), tip[1] + (tip[1] > H / 2 ? -54 : 54)] as const) : null;

  const ticks = Array.from({ length: Math.floor(sector.depth) + 1 }, (_, cm) => cm);
  const scaleX = W - 22;

  return (
    <div className={cx('relative overflow-hidden rounded-xl bg-black', className)}>
      <canvas
        ref={canvas}
        width={W}
        height={H}
        role="img"
        aria-label={ariaLabel}
        className="block h-auto w-full"
        style={{ aspectRatio: `${W} / ${H}` }}
      />
      <svg viewBox={`0 0 ${W} ${H}`} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
        <defs>
          <marker
            id="echo-arrow"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M0,0 L10,5 L0,10 z" fill="#f5c451" />
          </marker>
        </defs>
        {caption ? (
          <text x={14} y={24} className="fill-pearl-2" fontSize={13} fontFamily="var(--font-geist-mono, monospace)">
            {caption}
          </text>
        ) : null}
        <text x={14} y={42} className="fill-pearl-3" fontSize={11} fontFamily="var(--font-geist-mono, monospace)">
          {`${sector.depth} cm`}
        </text>
        {/* The scanner's marker dot sits on the marker side, by the apex of the fan. */}
        <circle cx={layout.originX + 30} cy={layout.originY + 4} r={4} fill="#58d5e8" />
        <g>
          <line
            x1={scaleX}
            x2={scaleX}
            y1={layout.originY}
            y2={layout.originY + sector.depth * layout.scale}
            stroke="rgba(255,255,255,0.35)"
          />
          {ticks.map((cm) => (
            <g key={cm}>
              <line
                x1={scaleX - (cm % 5 === 0 ? 8 : 4)}
                x2={scaleX}
                y1={layout.originY + cm * layout.scale}
                y2={layout.originY + cm * layout.scale}
                stroke="rgba(255,255,255,0.5)"
              />
              {cm % 5 === 0 && cm > 0 ? (
                <text
                  x={scaleX + 4}
                  y={layout.originY + cm * layout.scale + 4}
                  fontSize={10}
                  className="fill-pearl-3"
                  fontFamily="var(--font-geist-mono, monospace)"
                >
                  {cm}
                </text>
              ) : null}
            </g>
          ))}
        </g>
        {placed.map((l) => {
          const on = highlight === l.id;
          return (
            <g key={l.id} transform={`translate(${l.x.toFixed(1)} ${l.y.toFixed(1)})`}>
              <rect
                x={-l.w / 2}
                y={-10}
                width={l.w}
                height={20}
                rx={10}
                fill={on ? 'rgba(88,213,232,0.9)' : 'rgba(6,10,18,0.72)'}
                stroke={l.schematic ? 'rgba(245,196,81,0.6)' : 'rgba(88,213,232,0.45)'}
                strokeDasharray={l.schematic ? '3 2' : undefined}
              />
              <text
                textAnchor="middle"
                y={4}
                fontSize={12}
                fontWeight={600}
                fill={on ? '#061018' : '#e9eef6'}
                fontFamily="var(--font-geist-sans, sans-serif)"
              >
                {l.text}
              </text>
            </g>
          );
        })}
        {tip && from ? (
          <g>
            <line
              x1={from[0]}
              y1={from[1]}
              x2={tip[0]}
              y2={tip[1]}
              stroke="#f5c451"
              strokeWidth={3}
              markerEnd="url(#echo-arrow)"
            />
            <circle cx={from[0]} cy={from[1]} r={4} fill="#f5c451" />
          </g>
        ) : null}
      </svg>
    </div>
  );
}
