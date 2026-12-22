import type { PortType } from '@bomb-squad/shared';

/**
 * Front views of the casing's ports, drawn on a canvas (pure 2D — no three.js,
 * no React). One drawing per port type serves both as the detailed insert
 * texture under the 3D shell (Edgework.tsx) and as the manual's port
 * identification picture (manual/PortChart.tsx), so the bomb and the manual
 * cannot drift apart. The outline dimensions are shared with the 3D shells.
 */

/** What `trapezoid` needs of a path: a canvas context and a three.js Path both fit. */
interface PathLike {
  moveTo(x: number, y: number): unknown;
  lineTo(x: number, y: number): unknown;
  closePath(): unknown;
}

/** Port plate footprint and the icon canvas that maps onto it. */
export const PORT_W = 0.48;
export const PORT_H = 0.34;
const PX = 800; // canvas pixels per world unit

interface DSub {
  w: number;
  h: number;
  slant: number;
}
export const DSUB: Partial<Record<PortType, DSub>> = {
  Parallel: { w: 0.36, h: 0.105, slant: 0.026 },
  Serial: { w: 0.19, h: 0.105, slant: 0.026 },
  'DVI-D': { w: 0.3, h: 0.112, slant: 0.006 },
};
export const PS2_R = 0.074;
export const RJ_W = 0.18;
export const RJ_H = 0.16;
export const RCA_X = 0.088;
export const RCA_R = 0.056;
export const RING = 0.014;

export function trapezoid(path: PathLike, w: number, h: number, slant: number, inset = 0): void {
  const hw = w / 2 - inset;
  const hh = h / 2 - inset;
  const s = slant * (1 - inset / (h / 2));
  path.moveTo(-hw, hh);
  path.lineTo(hw, hh);
  path.lineTo(hw - s, -hh);
  path.lineTo(-hw + s, -hh);
  path.closePath();
}

/** RJ-45 opening: a socket with the stepped latch notch at the bottom. */
export const RJ_OPENING: ReadonlyArray<[number, number]> = [
  [-0.066, 0.058],
  [0.066, 0.058],
  [0.066, -0.026],
  [0.034, -0.026],
  [0.034, -0.046],
  [0.018, -0.046],
  [0.018, -0.06],
  [-0.018, -0.06],
  [-0.018, -0.046],
  [-0.034, -0.046],
  [-0.034, -0.026],
  [-0.066, -0.026],
];

/**
 * Front view of a port, drawn once per type. The same drawing is (a) the
 * detailed insert texture under the 3D shell and (b) the manual's port
 * identification picture, so the two cannot drift apart.
 */
function drawPort(type: PortType): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = PORT_W * PX;
  canvas.height = PORT_H * PX;
  const g = canvas.getContext('2d');
  if (!g) return canvas;
  // World units, origin at the plate centre, y up.
  g.translate(canvas.width / 2, canvas.height / 2);
  g.scale(PX, -PX);
  const STEEL = '#A9AEB6';
  const EDGE = '#3A3D43';
  const dot = (x: number, y: number, r: number, fill: string) => {
    g.fillStyle = fill;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  };
  const outline = (draw: () => void, fill: string) => {
    g.beginPath();
    draw();
    g.fillStyle = fill;
    g.fill();
    g.lineWidth = 0.004;
    g.strokeStyle = EDGE;
    g.stroke();
  };
  const dsub = DSUB[type];
  if (dsub) {
    const body = type === 'Parallel' ? '#C02E7C' : type === 'Serial' ? '#138A90' : '#ECE9DF';
    outline(() => trapezoid(g, dsub.w, dsub.h, dsub.slant), STEEL);
    outline(() => trapezoid(g, dsub.w, dsub.h, dsub.slant, RING), body);
    if (type === 'Parallel') {
      for (let i = 0; i < 13; i++) dot((i - 6) * 0.0235, 0.017, 0.0058, '#2A0B1C');
      for (let i = 0; i < 12; i++) dot((i - 5.5) * 0.0235, -0.017, 0.0058, '#2A0B1C');
    } else if (type === 'Serial') {
      for (let i = 0; i < 5; i++) dot((i - 2) * 0.027, 0.017, 0.0075, '#E8C25A');
      for (let i = 0; i < 4; i++) dot((i - 1.5) * 0.027, -0.017, 0.0075, '#E8C25A');
    } else {
      g.fillStyle = '#26262B';
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 8; col++) {
          g.fillRect(-0.066 + col * 0.0235 - 0.0055, (1 - row) * 0.023 - 0.0055, 0.011, 0.011);
        }
      }
      // The flat blade of a digital-only DVI connector.
      g.fillRect(-0.127, -0.006, 0.042, 0.012);
    }
    // Hex jack-screws either side of the shell.
    for (const side of [-1, 1]) {
      const x = side * (dsub.w / 2 + 0.036);
      g.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        if (k === 0) g.moveTo(x + Math.cos(a) * 0.022, Math.sin(a) * 0.022);
        else g.lineTo(x + Math.cos(a) * 0.022, Math.sin(a) * 0.022);
      }
      g.closePath();
      g.fillStyle = STEEL;
      g.fill();
      g.lineWidth = 0.004;
      g.strokeStyle = EDGE;
      g.stroke();
      dot(x, 0, 0.009, EDGE);
    }
  } else if (type === 'PS/2') {
    outline(() => g.arc(0, 0, PS2_R, 0, Math.PI * 2), STEEL);
    outline(() => g.arc(0, 0, PS2_R - RING, 0, Math.PI * 2), '#6B49A8');
    for (const [x, y] of [
      [-0.027, 0.03],
      [0.027, 0.03],
      [-0.04, 0.0],
      [0.04, 0.0],
      [-0.017, -0.034],
      [0.017, -0.034],
    ]) {
      dot(x, y, 0.0068, '#17101F');
    }
    g.fillStyle = '#17101F';
    g.fillRect(-0.011, -0.012, 0.022, 0.03);
  } else if (type === 'RJ-45') {
    outline(() => g.rect(-RJ_W / 2, -RJ_H / 2, RJ_W, RJ_H), STEEL);
    outline(() => {
      RJ_OPENING.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
      g.closePath();
    }, '#0E0E11');
    g.fillStyle = '#E8C25A';
    for (let i = 0; i < 8; i++) g.fillRect((i - 3.5) * 0.0135 - 0.0035, 0.02, 0.007, 0.034);
  } else {
    for (const [side, fill] of [
      [-1, '#EEEBE1'],
      [1, '#D8301F'],
    ] as const) {
      const x = side * RCA_X;
      outline(() => g.arc(x, 0, RCA_R, 0, Math.PI * 2), fill);
      outline(() => g.arc(x, 0, 0.036, 0, Math.PI * 2), STEEL);
      dot(x, 0, 0.017, '#0E0E11');
    }
  }
  return canvas;
}

const portCanvases = new Map<PortType, HTMLCanvasElement>();
export function portCanvas(type: PortType): HTMLCanvasElement {
  let canvas = portCanvases.get(type);
  if (!canvas) {
    canvas = drawPort(type);
    portCanvases.set(type, canvas);
  }
  return canvas;
}

/**
 * PNG of a port's front view — the manual's port identification picture.
 * Empty where there is no 2D canvas (jsdom in tests): the card then shows the
 * name and description only.
 */
export function portIconUrl(type: PortType): string {
  const canvas = portCanvas(type);
  return canvas.getContext('2d') ? canvas.toDataURL('image/png') : '';
}
