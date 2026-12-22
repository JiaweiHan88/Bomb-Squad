import {
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoColorSpace,
  RepeatWrapping,
  SphereGeometry,
  SRGBColorSpace,
  type Texture,
} from 'three';

/**
 * Shared look of the bomb: procedural textures (worn paint, brushed
 * steel, hazard tape, glow), the material palette, and unit geometries.
 *
 * Everything is created ONCE at module load and shared — hundreds of small
 * parts reuse a dozen materials, so the scene stays cheap to draw. Textures are
 * drawn on 2D canvases from a seeded PRNG: no image downloads, same look every
 * load.
 */

function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;

function canvasTexture(w: number, h: number, draw: Draw, srgb: boolean, repeat = 1): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  if (g) draw(g, w, h);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  texture.anisotropy = 8;
  return texture;
}

interface WearPalette {
  base: string;
  blotchLight: string;
  blotchDark: string;
  speck: string;
  scratchLight: string;
  scratchDark: string;
  chipEdge: string;
  chip: string;
}

/** Painted-metal wear. Called with the same seed for the colour map and the
 *  roughness/metalness map so chips and scratches line up between them. */
function drawWear(seed: number, p: WearPalette): Draw {
  return (g, w, h) => {
    const r = prng(seed);
    g.fillStyle = p.base;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) {
      const x = r() * w;
      const y = r() * h;
      const rad = 50 + r() * 190;
      const grad = g.createRadialGradient(x, y, 0, x, y, rad);
      grad.addColorStop(0, i % 2 ? p.blotchLight : p.blotchDark);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    g.fillStyle = p.speck;
    for (let i = 0; i < 5200; i++) {
      const s = r() < 0.85 ? 1 : 2;
      g.fillRect(r() * w, r() * h, s, s);
    }
    for (let i = 0; i < 150; i++) {
      const x = r() * w;
      const y = r() * h;
      const a = r() * Math.PI;
      const len = 8 + r() * r() * 130;
      g.strokeStyle = r() < 0.55 ? p.scratchLight : p.scratchDark;
      g.lineWidth = 0.5 + r() * 1.2;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      g.stroke();
    }
    for (let i = 0; i < 60; i++) {
      const cx = r() * w;
      const cy = r() * h;
      const blobs = 2 + Math.floor(r() * 5);
      const parts: Array<[number, number, number]> = [];
      for (let b = 0; b < blobs; b++) {
        parts.push([cx + (r() - 0.5) * 22, cy + (r() - 0.5) * 22, 1.5 + r() * r() * 9]);
      }
      for (const [x, y, rad] of parts) {
        g.fillStyle = p.chipEdge;
        g.beginPath();
        g.arc(x, y, rad + 1.4, 0, Math.PI * 2);
        g.fill();
      }
      for (const [x, y, rad] of parts) {
        g.fillStyle = p.chip;
        g.beginPath();
        g.arc(x, y, rad, 0, Math.PI * 2);
        g.fill();
      }
    }
  };
}

/** Brushed metal: long faint horizontal streaks + a little grit. */
function drawBrushed(seed: number, base: string, light: string, dark: string): Draw {
  return (g, w, h) => {
    const r = prng(seed);
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      g.strokeStyle = r() < 0.5 ? light : dark;
      g.lineWidth = 0.6 + r();
      const x = r() * w;
      const y = r() * h;
      const len = 30 + r() * 280;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + len, y + (r() - 0.5) * 3);
      g.stroke();
    }
    g.fillStyle = dark;
    for (let i = 0; i < 1500; i++) g.fillRect(r() * w, r() * h, 1, 1);
  };
}

const PAINT_SEED = 7;
/** World-space UVs (ExtrudeGeometry): one tile every 1/0.45 ≈ 2.2 units. */
const PAINT_REPEAT = 0.45;

const paintMap = canvasTexture(
  1024,
  1024,
  drawWear(PAINT_SEED, {
    base: '#D9981A',
    blotchLight: 'rgba(255,205,96,0.10)',
    blotchDark: 'rgba(120,64,0,0.10)',
    speck: 'rgba(70,40,5,0.22)',
    scratchLight: 'rgba(255,232,170,0.38)',
    scratchDark: 'rgba(80,48,10,0.4)',
    chipEdge: '#8F6212',
    chip: '#35332F',
  }),
  true,
  PAINT_REPEAT,
);

/** G = roughness, B = metalness (three.js reads those channels). */
const paintOrm = canvasTexture(
  1024,
  1024,
  drawWear(PAINT_SEED, {
    base: 'rgb(0,150,30)',
    blotchLight: 'rgba(0,200,30,0.12)',
    blotchDark: 'rgba(0,90,30,0.12)',
    speck: 'rgba(0,190,30,0.3)',
    scratchLight: 'rgba(0,95,120,0.5)',
    scratchDark: 'rgba(0,200,30,0.4)',
    chipEdge: 'rgb(0,175,80)',
    chip: 'rgb(0,105,235)',
  }),
  false,
  PAINT_REPEAT,
);

const paintBump = canvasTexture(
  1024,
  1024,
  drawWear(PAINT_SEED, {
    base: '#B0B0B0',
    blotchLight: 'rgba(255,255,255,0.04)',
    blotchDark: 'rgba(0,0,0,0.04)',
    speck: 'rgba(60,60,60,0.25)',
    scratchLight: 'rgba(70,70,70,0.6)',
    scratchDark: 'rgba(70,70,70,0.6)',
    chipEdge: '#8A8A8A',
    chip: '#4A4A4A',
  }),
  false,
  PAINT_REPEAT,
);

const steelMap = canvasTexture(512, 512, drawBrushed(11, '#8E9299', 'rgba(255,255,255,0.07)', 'rgba(0,0,0,0.09)'), true);
const steelOrm = canvasTexture(512, 512, drawBrushed(11, 'rgb(0,118,235)', 'rgba(0,70,235,0.10)', 'rgba(0,175,235,0.10)'), false);

/** Black/yellow hazard tape, scuffed. */
export const hazardMap = canvasTexture(
  512,
  128,
  (g, w, h) => {
    const r = prng(23);
    g.fillStyle = '#E0A21C';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#17171A';
    const band = 64;
    for (let x = -h; x < w + h; x += band * 2) {
      g.beginPath();
      g.moveTo(x, h);
      g.lineTo(x + band, h);
      g.lineTo(x + band + h, 0);
      g.lineTo(x + h, 0);
      g.closePath();
      g.fill();
    }
    for (let i = 0; i < 900; i++) {
      g.fillStyle = r() < 0.5 ? 'rgba(224,162,28,0.5)' : 'rgba(40,36,30,0.45)';
      const s = 1 + r() * 2.5;
      g.fillRect(r() * w, r() * h, s, s);
    }
  },
  true,
);

/** Soft radial falloff — LED halos, sparks, shockwave. */
export const glowMap = canvasTexture(
  128,
  128,
  (g, w, h) => {
    const grad = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.18, 'rgba(255,255,255,0.55)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.14)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  },
  true,
);

/** Lumpy cloud — fireball and smoke billboards. */
export const puffMap = canvasTexture(
  256,
  256,
  (g, w, h) => {
    const r = prng(41);
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      const a = r() * Math.PI * 2;
      const d = r() * w * 0.2;
      const x = w / 2 + Math.cos(a) * d;
      const y = h / 2 + Math.sin(a) * d;
      const rad = w * (0.12 + r() * 0.17);
      const grad = g.createRadialGradient(x, y, 0, x, y, rad);
      grad.addColorStop(0, 'rgba(255,255,255,0.34)');
      grad.addColorStop(0.6, 'rgba(255,255,255,0.12)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
    }
  },
  true,
);

/**
 * Barber-pole stripes for a striped wire: bands of `base`, `a`, `base`, `b`
 * across the tile at 45° so they spiral around a tube (u = along, v = around).
 */
export function stripeTexture(base: string, a: string, b: string, turns: number): Texture {
  const texture = canvasTexture(
    64,
    64,
    (g, w, h) => {
      const colours = [base, a, base, b];
      const band = w / colours.length;
      for (let k = -colours.length; k < colours.length * 2; k++) {
        g.fillStyle = colours[((k % colours.length) + colours.length) % colours.length];
        g.beginPath();
        g.moveTo(k * band, 0);
        g.lineTo((k + 1) * band, 0);
        g.lineTo((k + 1) * band + h, h);
        g.lineTo(k * band + h, h);
        g.closePath();
        g.fill();
      }
    },
    true,
  );
  texture.repeat.set(turns, 1);
  return texture;
}

const standard = (params: ConstructorParameters<typeof MeshStandardMaterial>[0]) =>
  new MeshStandardMaterial(params);

/** Shared materials. Never mutate these per instance — clone if a part animates. */
export const M = {
  /** Worn yellow paint over steel — the case body and frame (world-space UVs). */
  paint: standard({
    map: paintMap,
    roughnessMap: paintOrm,
    metalnessMap: paintOrm,
    bumpMap: paintBump,
    bumpScale: 0.6,
    roughness: 1,
    metalness: 1,
  }),
  /** Dark angular armour: corner guards, handle, clamps. */
  armour: standard({ color: '#34373E', roughness: 0.6, metalness: 0.3 }),
  /** The face panel the bays sit on. */
  facePanel: standard({ color: '#141518', roughness: 0.8, metalness: 0.3 }),
  /** Bay bezels and module plates. */
  bezel: standard({ color: '#727780', roughnessMap: steelOrm, roughness: 1.05, metalness: 0.6 }),
  /** Recessed module face. */
  panel: standard({ color: '#272A30', roughness: 0.7, metalness: 0.2 }),
  /** Mid-grey backing so black wires still read. */
  wirePlate: standard({ color: '#E2E5EA', map: steelMap, roughnessMap: steelOrm, metalnessMap: steelOrm, roughness: 1.4, metalness: 0.3 }),
  steel: standard({ color: '#B9BDC4', roughness: 0.32, metalness: 1 }),
  darkSteel: standard({ color: '#40444C', roughness: 0.5, metalness: 0.6 }),
  brass: standard({ color: '#C9A04A', roughness: 0.34, metalness: 1 }),
  copper: standard({ color: '#D07B3C', roughness: 0.36, metalness: 1 }),
  gold: standard({ color: '#E3B64A', roughness: 0.28, metalness: 1 }),
  /** Printed battery wrap — satin, not mirror-like, so it never blows out. */
  cellWrap: standard({ color: '#C8962A', roughness: 0.5, metalness: 0.25 }),
  rubber: standard({ color: '#131315', roughness: 0.95, metalness: 0 }),
  plastic: standard({ color: '#1C1D22', roughness: 0.55, metalness: 0.05 }),
  /** Glossy black glass over displays. */
  glass: standard({ color: '#050608', roughness: 0.12, metalness: 0.7 }),
  keyCream: standard({ color: '#CDC5AE', roughness: 0.55, metalness: 0 }),
  keyDark: standard({ color: '#2B2D34', roughness: 0.5, metalness: 0.15 }),
  ink: new MeshBasicMaterial({ color: '#16151A' }),
  /** Greyed-out print (a key that does nothing right now). */
  inkDim: new MeshBasicMaterial({ color: '#B9B19C' }),
  cream: standard({ color: '#D9CDB2', roughness: 0.85, metalness: 0 }),
  hazard: standard({ map: hazardMap, roughness: 0.7, metalness: 0.1 }),
} as const;

/** Wire insulation / plastic tints shared by every wire and button module. */
export const TINT = {
  red: '#D8301F',
  blue: '#2F6FE4',
  green: '#2FB455',
  yellow: '#F0BE2A',
  white: '#ECE6D6',
  black: '#1C1B20',
} as const;

const insulation = new Map<string, MeshStandardMaterial>();
/** Glossy wire insulation in a given colour (one shared material per colour). */
export function insulationMaterial(color: string): MeshStandardMaterial {
  let material = insulation.get(color);
  if (!material) {
    material = standard({ color, roughness: 0.34, metalness: 0.02 });
    insulation.set(color, material);
  }
  return material;
}

/** A colour pushed past 1.0 so it blooms (HDR). */
export function hdr(color: string, gain: number): Color {
  return new Color(color).multiplyScalar(gain);
}

/** Unit geometries — scale the mesh instead of allocating a geometry per part.
 *  Cylinders here run along Z (the bay normal), not three's default Y. */
export const G = {
  box: new BoxGeometry(1, 1, 1),
  cyl: new CylinderGeometry(1, 1, 1, 28).rotateX(Math.PI / 2),
  hex: new CylinderGeometry(1, 1, 1, 6).rotateX(Math.PI / 2),
  sphere: new SphereGeometry(1, 24, 16),
  /** Half sphere bulging toward +z. */
  dome: new SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2),
} as const;

/** Pale green ink of the backlit LCDs (Who's on First, Memory), bright enough to bloom. */
export const LCD_INK = hdr('#D6FFE6', 1.7);

export const FONT_MONO = '/fonts/jetbrains-mono-700.ttf';
export const FONT_SEG = '/fonts/DSEG7Classic-Regular.ttf';
