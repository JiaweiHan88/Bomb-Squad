import { dispatchModuleAction } from '../dispatch.js';
import {
  WIRE_SEQUENCES_MODULE_ID,
  WIRE_SEQ_LETTERS,
  WIRE_SEQ_SLOTS,
  type WireSeqColor,
  type WireSequencesState,
} from './types.js';
import type { ModuleDefuserViewProps } from '../registry.js';
import { G, M, TINT, insulationMaterial } from '../../scenes/materials.js';
import { Arrow, Label, Push, StageLamps } from '../../scenes/parts.js';
import { CuttableWire, Terminal, useModuleState } from '../moduleParts.js';

/**
 * Wire Sequences DefuserView — R3F rendering + dispatch only, zero game logic.
 * Drawn for the square module bay: ModuleBay mounts this group on the recessed
 * face, and the body stays inside ±0.38 (the status LED owns the top-right
 * corner). Mesh names are the e2e projection targets.
 */

const SEQ_TINT: Readonly<Record<WireSeqColor, string>> = { red: TINT.red, blue: TINT.blue, black: TINT.black };
const SEQ_LEFT = -0.215;
const SEQ_RIGHT = 0.195;
const SEQ_Y = -0.015;
const SEQ_SPAN = 0.32;
const seqRow = (row: number) => SEQ_Y + SEQ_SPAN / 2 - (row * SEQ_SPAN) / (WIRE_SEQ_SLOTS - 1);

export function WireSequencesDefuserView({ moduleIndex }: ModuleDefuserViewProps) {
  const mod = useModuleState<WireSequencesState>(moduleIndex, WIRE_SEQUENCES_MODULE_ID);
  if (!mod || mod.data.panels.length === 0) return null;
  const data = mod.data;
  const panelCount = data.panels.length;
  const current = Math.min(Math.max(data.currentPanel, 0), panelCount - 1);
  const panel = data.panels[current];
  const globalOffset = data.panels.slice(0, current).reduce((n, p) => n + p.wires.length, 0);
  const canNav = (direction: 'up' | 'down') => (direction === 'down' ? current < panelCount - 1 : current > 0);

  return (
    <group>
      <mesh
        geometry={G.box}
        material={M.wirePlate}
        scale={[SEQ_RIGHT - SEQ_LEFT - 0.07, SEQ_SPAN + 0.13, 0.008]}
        position={[(SEQ_LEFT + SEQ_RIGHT) / 2, SEQ_Y, 0.004]}
      />
      {/* Panel position: one more lamp lights for every panel reached. */}
      <StageLamps count={panelCount} lit={current + 1} position={[-0.08, 0.325, 0]} step={0.085} vertical={false} />

      {/* Fixed terminals — always all six, so an empty one gives nothing away. */}
      {WIRE_SEQ_LETTERS.map((letter, row) => (
        <group key={letter}>
          <Terminal position={[SEQ_LEFT, seqRow(row), 0]} />
          <Terminal position={[SEQ_RIGHT, seqRow(row), 0]} />
          <Label size={0.078} color="#EDE7D6" position={[SEQ_LEFT - 0.105, seqRow(row), 0.002]}>
            {String(row + 1)}
          </Label>
          <Label size={0.078} color="#EDE7D6" position={[SEQ_RIGHT + 0.105, seqRow(row), 0.002]}>
            {letter}
          </Label>
        </group>
      ))}

      {panel.wires.map((wire, indexInPanel) => {
        const globalIndex = globalOffset + indexInPanel;
        return (
          <CuttableWire
            // Remount per panel so a wire that arrives already cut just rests.
            key={`${current}-${wire.slot}`}
            name={`m${moduleIndex}-wseq-wire-${globalIndex}`}
            from={[SEQ_LEFT + 0.03, seqRow(wire.slot), 0.028]}
            to={[SEQ_RIGHT - 0.03, seqRow(WIRE_SEQ_LETTERS.indexOf(wire.letter)), 0.028]}
            seed={moduleIndex * 71 + globalIndex}
            material={insulationMaterial(SEQ_TINT[wire.color])}
            severed={wire.cut}
            // Each slot arcs at its own height, so crossing wires pass over/under.
            lift={0.03 + wire.slot * 0.032}
            radius={0.015}
            onCut={() => dispatchModuleAction(moduleIndex, { type: 'CUT', wireIndex: globalIndex })}
          />
        );
      })}

      {(
        [
          ['up', -0.09],
          ['down', 0.05],
        ] as const
      ).map(([direction, x]) => (
        <Push
          key={direction}
          name={`m${moduleIndex}-wseq-nav-${direction}`}
          position={[x, -0.33, 0]}
          onPress={() => {
            if (canNav(direction)) dispatchModuleAction(moduleIndex, { type: 'NAV', direction });
          }}
        >
          <mesh geometry={G.box} material={M.keyCream} scale={[0.12, 0.085, 0.034]} position={[0, 0, 0.017]} />
          <Arrow direction={direction} size={0.048} position={[0, 0, 0.0355]} material={canNav(direction) ? M.ink : M.inkDim} />
        </Push>
      ))}
    </group>
  );
}
