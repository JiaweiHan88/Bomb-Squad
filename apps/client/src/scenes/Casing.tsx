import { memo } from 'react';
import { ExtrudeGeometry, Path, Shape } from 'three';
import { CELL, CHAMFER, COLS, DEPTH, FRAME, FRAME_T, HALF_H, HALF_W, PANEL_Z, ROWS } from './dims.js';
import { G, M } from './materials.js';
import { Bolt } from './parts.js';

/**
 * The carry-case body: worn yellow shell with 45° cut
 * edges, a raised painted frame around each bay grid, dark armour guards on
 * every corner, a ribbed handle, hazard tape and bolts. Static — built once.
 */

const T = Math.tan(Math.PI / 8);

/** Case cross-section: rectangle with the four corners cut at 45°. */
function casePath<P extends Path>(path: P, hw: number, hh: number, c: number): P {
  path.moveTo(-hw + c, -hh);
  path.lineTo(hw - c, -hh);
  path.lineTo(hw, -hh + c);
  path.lineTo(hw, hh - c);
  path.lineTo(hw - c, hh);
  path.lineTo(-hw + c, hh);
  path.lineTo(-hw, hh - c);
  path.lineTo(-hw, -hh + c);
  path.closePath();
  return path;
}

const BEVEL = 0.014;

/** Shell between the two face panels. */
const shellGeometry = new ExtrudeGeometry(casePath(new Shape(), HALF_W - BEVEL, HALF_H - BEVEL, CHAMFER), {
  depth: PANEL_Z * 2 - BEVEL * 2,
  bevelEnabled: true,
  bevelThickness: BEVEL,
  bevelSize: BEVEL,
  bevelSegments: 2,
}).translate(0, 0, -PANEL_Z + BEVEL);

/** Raised frame ring around a bay grid (one per face). */
const GRID_W = COLS * CELL + 0.05;
const GRID_H = ROWS * CELL + 0.05;
const frameGeometry = (() => {
  const shape = casePath(new Shape(), HALF_W - BEVEL, HALF_H - BEVEL, CHAMFER);
  const hole = new Path();
  hole.moveTo(-GRID_W / 2, -GRID_H / 2);
  hole.lineTo(-GRID_W / 2, GRID_H / 2);
  hole.lineTo(GRID_W / 2, GRID_H / 2);
  hole.lineTo(GRID_W / 2, -GRID_H / 2);
  hole.closePath();
  shape.holes.push(hole);
  return new ExtrudeGeometry(shape, {
    depth: FRAME_T - BEVEL,
    bevelEnabled: true,
    bevelThickness: BEVEL,
    bevelSize: BEVEL,
    bevelSegments: 2,
  });
})();

/** Corner guard (top-right corner; mirrored by scale for the other three). */
const GUARD_OUT = 0.032;
const GUARD_THICK = 0.15;
const GUARD_ARM = 0.34;
const GUARD_DEPTH = 0.27;
const guardGeometry = (() => {
  const hw = HALF_W;
  const hh = HALF_H;
  const c = CHAMFER;
  const shape = new Shape();
  shape.moveTo(hw - c - GUARD_ARM, hh + GUARD_OUT);
  shape.lineTo(hw - c + GUARD_OUT * T, hh + GUARD_OUT);
  shape.lineTo(hw + GUARD_OUT, hh - c + GUARD_OUT * T);
  shape.lineTo(hw + GUARD_OUT, hh - c - GUARD_ARM);
  shape.lineTo(hw - GUARD_THICK, hh - c - GUARD_ARM + 0.06);
  shape.lineTo(hw - GUARD_THICK, hh - c - GUARD_THICK * T);
  shape.lineTo(hw - c - GUARD_THICK * T, hh - GUARD_THICK);
  shape.lineTo(hw - c - GUARD_ARM + 0.06, hh - GUARD_THICK);
  shape.closePath();
  return new ExtrudeGeometry(shape, {
    depth: GUARD_DEPTH,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.018,
    bevelSegments: 1,
  });
})();

/** Handle silhouette (front view), extruded through its thickness. */
const HANDLE_W = 0.74;
const HANDLE_H = 0.4;
const HANDLE_T = 0.2;
const handleGeometry = (() => {
  const shape = new Shape();
  shape.moveTo(-HANDLE_W - 0.1, 0);
  shape.lineTo(-HANDLE_W + 0.06, HANDLE_H);
  shape.lineTo(HANDLE_W - 0.06, HANDLE_H);
  shape.lineTo(HANDLE_W + 0.1, 0);
  shape.lineTo(HANDLE_W - 0.1, 0);
  shape.lineTo(HANDLE_W - 0.2, HANDLE_H - 0.15);
  shape.lineTo(-HANDLE_W + 0.2, HANDLE_H - 0.15);
  shape.lineTo(-HANDLE_W + 0.1, 0);
  shape.closePath();
  return new ExtrudeGeometry(shape, {
    depth: HANDLE_T,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 2,
  }).translate(0, 0, -HANDLE_T / 2);
})();

const SIGNS = [1, -1] as const;
const GRIP_RIBS = Array.from({ length: 11 }, (_, i) => (i - 5) * 0.085);
/** Bolt x positions along the top/bottom frame rails, y along the side rails. */
const RAIL_BOLTS_X = [-0.95, 0, 0.95];
const RAIL_BOLTS_Y = [-0.5, 0.5];
const RAIL_Y = HALF_H - FRAME / 2;
const RAIL_X = HALF_W - FRAME / 2;

function FaceTrim() {
  return (
    <group>
      {/* Dark face panel under the bays. */}
      <mesh geometry={G.box} material={M.facePanel} scale={[GRID_W + 0.04, GRID_H + 0.04, 0.012]} position={[0, 0, PANEL_Z + 0.004]} />
      <mesh geometry={frameGeometry} material={M.paint} position={[0, 0, PANEL_Z]} />
      {/* Hazard tape on the lower rail. */}
      {SIGNS.map((sx) => (
        <mesh key={sx} geometry={G.box} material={M.hazard} scale={[0.52, 0.085, 0.006]} position={[sx * 0.47, -RAIL_Y, DEPTH / 2 + 0.002]} />
      ))}
      {RAIL_BOLTS_X.flatMap((x) => SIGNS.map((sy) => <Bolt key={`h${x}${sy}`} position={[x, sy * RAIL_Y, DEPTH / 2 + 0.012]} r={0.028} />))}
      {RAIL_BOLTS_Y.flatMap((y) => SIGNS.map((sx) => <Bolt key={`v${y}${sx}`} position={[sx * RAIL_X, y, DEPTH / 2 + 0.012]} r={0.028} />))}
      {/* Armour guards on the four corners of this face. */}
      {SIGNS.flatMap((sx) =>
        SIGNS.map((sy) => (
          <group key={`g${sx}${sy}`} scale={[sx, sy, 1]}>
            <mesh geometry={guardGeometry} material={M.armour} position={[0, 0, DEPTH / 2 + 0.03 - GUARD_DEPTH]} />
            <Bolt position={[HALF_W - 0.143, HALF_H - 0.143, DEPTH / 2 + 0.05]} r={0.034} material={M.steel} />
          </group>
        )),
      )}
    </group>
  );
}

export const Casing = memo(function Casing() {
  return (
    <group>
      <mesh geometry={shellGeometry} material={M.paint} />
      <FaceTrim />
      <group rotation={[0, Math.PI, 0]}>
        <FaceTrim />
      </group>

      {/* Handle: two bolted feet, the arch, rubber grip ribs. */}
      <group position={[0, HALF_H, 0]}>
        {SIGNS.map((sx) => (
          <group key={sx} position={[sx * HANDLE_W, 0.02, 0]}>
            <mesh geometry={G.box} material={M.armour} scale={[0.34, 0.07, 0.36]} />
            <mesh geometry={G.hex} material={M.steel} scale={[0.03, 0.03, 0.03]} rotation={[Math.PI / 2, 0, 0]} position={[0.1, 0.04, 0.12]} />
            <mesh geometry={G.hex} material={M.steel} scale={[0.03, 0.03, 0.03]} rotation={[Math.PI / 2, 0, 0]} position={[-0.1, 0.04, -0.12]} />
          </group>
        ))}
        <mesh geometry={handleGeometry} material={M.armour} position={[0, 0.03, 0]} />
        {GRIP_RIBS.map((x) => (
          <mesh key={x} geometry={G.box} material={M.rubber} scale={[0.05, 0.19, HANDLE_T + 0.07]} position={[x, 0.03 + HANDLE_H - 0.075, 0]} />
        ))}
      </group>

      {/* Dark seam rail around the middle of the shell (top + ends). */}
      <mesh geometry={G.box} material={M.armour} scale={[HALF_W * 2 - CHAMFER * 2 - 0.04, 0.02, 0.07]} position={[0, -HALF_H - 0.002, 0]} />
      {/* Rubber feet. */}
      {SIGNS.flatMap((sx) =>
        SIGNS.map((sz) => (
          <mesh key={`f${sx}${sz}`} geometry={G.box} material={M.rubber} scale={[0.3, 0.06, 0.16]} position={[sx * 1.05, -HALF_H - 0.03, sz * 0.36]} />
        )),
      )}
    </group>
  );
});
