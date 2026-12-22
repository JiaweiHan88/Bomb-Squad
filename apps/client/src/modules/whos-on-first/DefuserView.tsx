import { dispatchModuleAction } from '../dispatch.js';
import type { ModuleDefuserViewProps } from '../registry.js';
import { WHOS_ON_FIRST_MODULE_ID, WOF_STAGE_COUNT, type WhosOnFirstState } from './types.js';
import { G, LCD_INK, M, hdr } from '../../scenes/materials.js';
import { GlowLabel, Label, Push, Screen, StageLamps } from '../../scenes/parts.js';
import { useModuleState } from '../moduleParts.js';

/**
 * Who's on First DefuserView — R3F rendering + dispatch only, zero game logic.
 * Drawn for the square module bay: ModuleBay mounts this group on the recessed
 * face, and the body stays inside ±0.38 (the status LED owns the top-right
 * corner). Mesh names are the e2e projection targets.
 */

const WOF_BTN: [number, number] = [0.3, 0.15];
const WOF_GRID: ReadonlyArray<readonly [number, number]> = [
  [-0.235, 0.085],
  [0.085, 0.085],
  [-0.235, -0.09],
  [0.085, -0.09],
  [-0.235, -0.265],
  [0.085, -0.265],
];

export function WhosOnFirstDefuserView({ moduleIndex }: ModuleDefuserViewProps) {
  const mod = useModuleState<WhosOnFirstState>(moduleIndex, WHOS_ON_FIRST_MODULE_ID);
  const board = mod?.data.boards?.[mod.data.stage - 1];
  if (!mod || !board) return null;
  const completed = mod.status === 'solved' ? WOF_STAGE_COUNT : mod.data.stage - 1;
  return (
    <group>
      <Screen position={[-0.075, 0.285, 0]} size={[0.5, 0.13]}>
        <GlowLabel size={0.072} color={LCD_INK} spacing={0.06}>
          {board.display}
        </GlowLabel>
      </Screen>
      <StageLamps
        count={WOF_STAGE_COUNT}
        lit={completed}
        position={[0.33, -0.09, 0]}
        step={0.11}
        name={(stage) => `m${moduleIndex}-wof-stage-${stage}`}
      />
      {board.labels.map((label, buttonIndex) => {
        const [x, y] = WOF_GRID[buttonIndex] ?? [0, 0];
        return (
          <Push
            key={buttonIndex}
            name={`m${moduleIndex}-wof-button-${buttonIndex}`}
            position={[x, y, 0]}
            onPress={() => dispatchModuleAction(moduleIndex, { type: 'PRESS', buttonIndex })}
          >
            <mesh geometry={G.box} material={M.keyCream} scale={[WOF_BTN[0], WOF_BTN[1], 0.04]} position={[0, 0, 0.02]} />
            <Label size={0.052} position={[0, 0, 0.0415]} maxWidth={WOF_BTN[0] - 0.02}>
              {label}
            </Label>
          </Push>
        );
      })}
    </group>
  );
}
