import { memo, useMemo } from 'react';
import { CanvasTexture, ExtrudeGeometry, Path, Shape, SRGBColorSpace, type BufferGeometry } from 'three';
import type { BombContext, IndicatorLabel, PortType } from '@bomb-squad/shared';
import { HALF_H, HALF_W, hash01 } from './dims.js';
import { G, M, insulationMaterial, TINT } from './materials.js';
import { Label, Led, Screw, Tube } from './parts.js';
import { DSUB, PORT_H, PORT_W, PS2_R, RCA_R, RCA_X, RING, RJ_H, RJ_OPENING, RJ_W, portCanvas, trapezoid } from './portArt.js';

/**
 * Bomb casing details ("edgework"), modelled as real hardware:
 *   - batteries → AA cells in spring holders on the LEFT end
 *   - serial number sticker + ports → the RIGHT end
 *   - indicators → label housings with an LED on the TOP face, beside the handle
 * Ports are identified by SHAPE only (no printed name) — the manual carries a
 * port identification reference, like the original game.
 */

type Vec3 = [number, number, number];

// ─── Batteries ───────────────────────────────────────────────────────────────

const CELL_R = 0.068;
const CELL_PITCH = 0.185;
const HOLDER_W = 0.72;
const HOLDER_GAP = 0.035;
const holderHeight = (cells: number) => cells * CELL_PITCH + 0.05;

const SPRING: Vec3[] = Array.from({ length: 49 }, (_, i) => {
  const t = i / 48;
  const angle = t * Math.PI * 2 * 4.5;
  const radius = 0.05 - t * 0.018;
  return [t * 0.062, Math.cos(angle) * radius, Math.sin(angle) * radius];
});

/** One AA cell lying along x, + terminal toward +x. */
function Cell() {
  return (
    <group rotation={[0, Math.PI / 2, 0]}>
      {/* Gold wrap, dark band at the positive end, steel caps, the + nub. */}
      <mesh geometry={G.cyl} material={M.cellWrap} scale={[CELL_R, CELL_R, 0.4]} position={[0, 0, -0.07]} />
      <mesh geometry={G.cyl} material={M.plastic} scale={[CELL_R + 0.001, CELL_R + 0.001, 0.14]} position={[0, 0, 0.2]} />
      <mesh geometry={G.cyl} material={M.rubber} scale={[CELL_R + 0.0015, CELL_R + 0.0015, 0.018]} position={[0, 0, -0.14]} />
      <mesh geometry={G.cyl} material={M.steel} scale={[CELL_R - 0.006, CELL_R - 0.006, 0.014]} position={[0, 0, 0.276]} />
      <mesh geometry={G.cyl} material={M.steel} scale={[CELL_R - 0.004, CELL_R - 0.004, 0.012]} position={[0, 0, -0.276]} />
      <mesh geometry={G.cyl} material={M.steel} scale={[0.024, 0.024, 0.03]} position={[0, 0, 0.297]} />
    </group>
  );
}

function BatteryHolder({ position, cells }: { position: Vec3; cells: number }) {
  const h = holderHeight(cells);
  return (
    <group position={position}>
      <mesh geometry={G.box} material={M.plastic} scale={[HOLDER_W, h, 0.05]} position={[0, 0, 0.025]} />
      {[-1, 1].map((side) => (
        <mesh key={side} geometry={G.box} material={M.plastic} scale={[0.03, h, 0.15]} position={[side * (HOLDER_W / 2 - 0.015), 0, 0.075]} />
      ))}
      {/* Divider rails so each cell sits in its own cradle. */}
      {Array.from({ length: cells + 1 }, (_, i) => (
        <mesh key={i} geometry={G.box} material={M.plastic} scale={[HOLDER_W - 0.06, 0.012, 0.075]} position={[0, (i - cells / 2) * CELL_PITCH, 0.06]} />
      ))}
      {Array.from({ length: cells }, (_, i) => {
        const y = (i - (cells - 1) / 2) * CELL_PITCH;
        // Cells alternate direction, like a real series holder.
        const dir = i % 2 === 0 ? 1 : -1;
        return (
          <group key={i} position={[0, y, 0.095]}>
            <group position={[dir * 0.017, 0, 0]} rotation={[0, dir === 1 ? 0 : Math.PI, 0]}>
              <Cell />
            </group>
            {/* Spring at the negative end, contact tab at the positive end. */}
            <group position={[-dir * (HOLDER_W / 2 - 0.03), 0, 0]} scale={[dir, 1, 1]}>
              <Tube points={SPRING} radius={0.0065} material={M.steel} segments={96} radial={6} />
            </group>
            <mesh geometry={G.box} material={M.brass} scale={[0.012, 0.07, 0.09]} position={[dir * (HOLDER_W / 2 - 0.036), 0, 0]} />
            <Label size={0.05} color="#1A1408" position={[dir * 0.075, 0, CELL_R + 0.002]}>
              +
            </Label>
          </group>
        );
      })}
      {/* Leads disappearing into the case. */}
      <Tube
        points={[
          [HOLDER_W / 2 - 0.02, h / 2 - 0.05, 0.1],
          [HOLDER_W / 2 + 0.03, h / 2 - 0.03, 0.11],
          [HOLDER_W / 2 + 0.06, h / 2 + 0.0, 0.06],
          [HOLDER_W / 2 + 0.065, h / 2 + 0.01, -0.01],
        ]}
        radius={0.011}
        material={insulationMaterial(TINT.red)}
        segments={16}
        radial={8}
      />
      <Tube
        points={[
          [-HOLDER_W / 2 + 0.02, -h / 2 + 0.05, 0.1],
          [-HOLDER_W / 2 - 0.03, -h / 2 + 0.03, 0.11],
          [-HOLDER_W / 2 - 0.06, -h / 2 + 0.0, 0.06],
          [-HOLDER_W / 2 - 0.065, -h / 2 - 0.01, -0.01],
        ]}
        radius={0.011}
        material={insulationMaterial(TINT.black)}
        segments={16}
        radial={8}
      />
    </group>
  );
}

function Batteries({ count }: { count: number }) {
  const holders = useMemo(() => {
    const sizes: number[] = [];
    for (let left = Math.max(0, Math.floor(count)); left > 0; left -= 2) sizes.push(Math.min(2, left));
    const total = sizes.reduce((sum, n) => sum + holderHeight(n), 0) + HOLDER_GAP * Math.max(0, sizes.length - 1);
    let y = total / 2;
    return sizes.map((cells) => {
      const h = holderHeight(cells);
      const centre = y - h / 2;
      y -= h + HOLDER_GAP;
      return { cells, y: centre };
    });
  }, [count]);
  return (
    <group>
      {holders.map((holder, i) => (
        <BatteryHolder key={i} cells={holder.cells} position={[0, holder.y, 0]} />
      ))}
    </group>
  );
}

// ─── Ports ───────────────────────────────────────────────────────────────────

const portTextures = new Map<PortType, CanvasTexture>();
function portTexture(type: PortType): CanvasTexture {
  let texture = portTextures.get(type);
  if (!texture) {
    texture = new CanvasTexture(portCanvas(type));
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    portTextures.set(type, texture);
  }
  return texture;
}

const SHELL_DEPTH = 0.042;
const extrude = (shape: Shape, depth: number) =>
  new ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 1 });

const shellGeometries = new Map<PortType, BufferGeometry>();
/** The raised metal shell around a port's insert. */
function shellGeometry(type: PortType): BufferGeometry | null {
  const cached = shellGeometries.get(type);
  if (cached) return cached;
  const shape = new Shape();
  const hole = new Path();
  const dsub = DSUB[type];
  if (dsub) {
    trapezoid(shape, dsub.w, dsub.h, dsub.slant);
    trapezoid(hole, dsub.w, dsub.h, dsub.slant, RING);
  } else if (type === 'PS/2') {
    shape.absarc(0, 0, PS2_R, 0, Math.PI * 2, false);
    hole.absarc(0, 0, PS2_R - RING, 0, Math.PI * 2, true);
  } else if (type === 'RJ-45') {
    shape.moveTo(-RJ_W / 2, -RJ_H / 2);
    shape.lineTo(RJ_W / 2, -RJ_H / 2);
    shape.lineTo(RJ_W / 2, RJ_H / 2);
    shape.lineTo(-RJ_W / 2, RJ_H / 2);
    shape.closePath();
    RJ_OPENING.forEach(([x, y], i) => (i === 0 ? hole.moveTo(x, y) : hole.lineTo(x, y)));
    hole.closePath();
  } else {
    return null;
  }
  shape.holes.push(hole);
  const geometry = extrude(shape, SHELL_DEPTH);
  shellGeometries.set(type, geometry);
  return geometry;
}

const rcaSleeve = (() => {
  const shape = new Shape();
  shape.absarc(0, 0, 0.036, 0, Math.PI * 2, false);
  const hole = new Path();
  hole.absarc(0, 0, 0.019, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  return extrude(shape, 0.07);
})();

const PortPlate = memo(function PortPlate({ type, position }: { type: PortType; position: Vec3 }) {
  const shell = shellGeometry(type);
  const dsub = DSUB[type];
  return (
    <group position={position}>
      <mesh geometry={G.box} material={M.bezel} scale={[PORT_W, PORT_H, 0.018]} position={[0, 0, 0.009]} />
      <Screw position={[-PORT_W / 2 + 0.035, PORT_H / 2 - 0.035, 0.022]} r={0.016} turn={0.6} />
      <Screw position={[PORT_W / 2 - 0.035, -PORT_H / 2 + 0.035, 0.022]} r={0.016} turn={2.1} />
      {/* Detailed insert (pins, holes, contacts), slightly recessed in the shell. */}
      <mesh position={[0, 0, 0.02]} userData={{ fx: true }}>
        <planeGeometry args={[PORT_W, PORT_H]} />
        <meshStandardMaterial map={portTexture(type)} transparent alphaTest={0.5} roughness={0.5} metalness={0.2} />
      </mesh>
      {shell ? <mesh geometry={shell} material={M.steel} position={[0, 0, 0.018]} /> : null}
      {dsub
        ? [-1, 1].map((side) => (
            <group key={side} position={[side * (dsub.w / 2 + 0.036), 0, 0.018]}>
              <mesh geometry={G.hex} material={M.steel} scale={[0.022, 0.022, 0.05]} position={[0, 0, 0.025]} />
              <mesh geometry={G.cyl} material={M.darkSteel} scale={[0.009, 0.009, 0.052]} position={[0, 0, 0.026]} />
            </group>
          ))
        : null}
      {type === 'RJ-45' ? (
        <>
          {/* Link / activity lights. */}
          <mesh geometry={G.box} scale={[0.026, 0.016, 0.008]} position={[-0.06, RJ_H / 2 - 0.014, 0.018 + SHELL_DEPTH + 0.006]}>
            <meshStandardMaterial color="#5BFF8A" emissive="#35FF6E" emissiveIntensity={2.2} />
          </mesh>
          <mesh geometry={G.box} scale={[0.026, 0.016, 0.008]} position={[0.06, RJ_H / 2 - 0.014, 0.018 + SHELL_DEPTH + 0.006]}>
            <meshStandardMaterial color="#FFB02E" emissive="#FF9A1A" emissiveIntensity={1.4} />
          </mesh>
        </>
      ) : null}
      {type === 'Stereo RCA'
        ? ([
            [-1, TINT.white],
            [1, TINT.red],
          ] as const).map(([side, tint]) => (
            <group key={side} position={[side * RCA_X, 0, 0.018]}>
              <mesh geometry={G.cyl} material={insulationMaterial(tint)} scale={[RCA_R, RCA_R, 0.03]} position={[0, 0, 0.015]} />
              <mesh geometry={rcaSleeve} material={M.steel} />
              <mesh geometry={G.cyl} material={M.rubber} scale={[0.02, 0.02, 0.05]} position={[0, 0, 0.025]} />
            </group>
          ))
        : null}
    </group>
  );
});

// ─── Serial sticker ──────────────────────────────────────────────────────────

function SerialSticker({ serial, position }: { serial: string; position: Vec3 }) {
  const bars = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => ({
        x: -0.28 + i * 0.0225,
        w: 0.005 + hash01(i, serial.charCodeAt(i % serial.length)) * 0.011,
      })),
    [serial],
  );
  return (
    <group position={position} rotation={[0, 0, -0.018]}>
      <mesh geometry={G.box} material={M.cream} scale={[0.7, 0.3, 0.006]} position={[0, 0, 0.003]} />
      <Label size={0.034} color="#8A7A5E" position={[0, 0.108, 0.0075]} spacing={0.24}>
        SERIAL NO.
      </Label>
      <Label size={0.118} color="#211A12" position={[0, 0.015, 0.0075]} spacing={0.14}>
        {serial}
      </Label>
      {bars.map((bar) => (
        <mesh key={bar.x} geometry={G.box} material={M.ink} scale={[bar.w, 0.036, 0.001]} position={[bar.x, -0.105, 0.0068]} userData={{ fx: true }} />
      ))}
    </group>
  );
}

// ─── Indicators ──────────────────────────────────────────────────────────────

const Indicator = memo(function Indicator({ label, lit, position }: { label: IndicatorLabel; lit: boolean; position: Vec3 }) {
  return (
    <group position={position}>
      <mesh geometry={G.box} material={M.plastic} scale={[0.5, 0.19, 0.07]} position={[0, 0, 0.035]} />
      <mesh geometry={G.box} material={M.darkSteel} scale={[0.3, 0.13, 0.008]} position={[0.07, 0, 0.074]} />
      <Label size={0.085} color="#F1ECDD" position={[0.07, 0, 0.079]} spacing={0.08}>
        {label}
      </Label>
      <Led position={[-0.17, 0, 0.07]} color="#FFE7A8" on={lit} r={0.034} gain={2.3} halo={3.6} />
      <Screw position={[0.225, 0.07, 0.074]} r={0.011} turn={1.1} />
      <Screw position={[0.225, -0.07, 0.074]} r={0.011} turn={0.3} />
    </group>
  );
});

// ─── Assembly ────────────────────────────────────────────────────────────────

const INDICATOR_X = 1.23;
const INDICATOR_ROWS = [-0.245, 0, 0.245];
const PORT_COLS = [-0.25, 0.25];
const PORT_ROWS = [0.42, 0.04, -0.34];

export const Edgework = memo(function Edgework({ context }: { context: BombContext }) {
  return (
    <group>
      {/* LEFT end (−x): batteries. Local +x = world +z, local +z = outward. */}
      <group position={[-HALF_W, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <Batteries count={context.batteryCount} />
      </group>

      {/* RIGHT end (+x): serial sticker above the port plates. */}
      <group position={[HALF_W, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <SerialSticker serial={context.serialNumber} position={[0, 0.84, 0]} />
        {context.ports.map((type, i) => (
          <PortPlate key={type} type={type} position={[PORT_COLS[i % 2], PORT_ROWS[Math.floor(i / 2) % 3], 0]} />
        ))}
      </group>

      {/* TOP face: indicators either side of the handle. Local +z = world +y,
          local +y = world −z, so labels read upright from the front. */}
      <group position={[0, HALF_H, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        {context.indicators.map((indicator, i) => {
          const side = i % 2 === 0 ? -1 : 1;
          const row = INDICATOR_ROWS[Math.floor(i / 2) % 3];
          return <Indicator key={indicator.label} label={indicator.label} lit={indicator.lit} position={[side * INDICATOR_X, -row, 0]} />;
        })}
      </group>
    </group>
  );
});
