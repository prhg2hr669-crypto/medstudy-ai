/**
 * Panels inside the scene are drawn on a 2D canvas and used as a texture:
 * three.js text needs a font file fetched from somewhere, and nothing in
 * this app is fetched from another origin. Drawing them ourselves also
 * keeps the panels in the app's own type and colours.
 */

export interface PanelLine {
  text: string;
  /** Larger, lighter: a title. */
  strong?: boolean;
  /** The ice accent, for a measurement or a name the reader is meant to catch. */
  accent?: boolean;
}

export const PANEL = {
  width: 512,
  height: 288,
  pad: 28,
  /** Metres per pixel: a panel 512 px wide is 32 cm wide in the room. */
  metresPerPixel: 0.000625,
} as const;

/** Measures with the given function and breaks `text` into lines that fit `width`. */
export function wrapText(text: string, width: number, measure: (s: string) => number): string[] {
  const out: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && measure(next) > width) {
        out.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    out.push(line);
  }
  return out;
}

const INK = { pearl: '#eaf3fa', pearl2: '#b8c6d4', ice: '#58d5e8' };

/** Draws a panel of lines on a dark glass card. Returns the height used, in pixels. */
export function drawPanel(ctx: CanvasRenderingContext2D, lines: readonly PanelLine[], width: number, height: number) {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = 'rgba(9, 14, 20, 0.88)';
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, 22);
  ctx.fill();
  ctx.strokeStyle = 'rgba(88, 213, 232, 0.28)';
  ctx.lineWidth = 2;
  ctx.stroke();

  let y = PANEL.pad + 8;
  const inner = width - PANEL.pad * 2;
  for (const line of lines) {
    const size = line.strong ? 34 : 24;
    ctx.font = `${line.strong ? 600 : 400} ${size}px ui-sans-serif, system-ui, sans-serif`;
    ctx.fillStyle = line.accent ? INK.ice : line.strong ? INK.pearl : INK.pearl2;
    for (const row of wrapText(line.text, inner, (s) => ctx.measureText(s).width)) {
      if (y > height - PANEL.pad) return y;
      ctx.fillText(row, PANEL.pad, y + size * 0.8);
      y += size * 1.35;
    }
    y += line.strong ? 8 : 4;
  }
  return y;
}
