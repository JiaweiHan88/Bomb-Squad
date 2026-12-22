import { dispatchModuleAction } from '../dispatch.js';
import type { ModuleDefuserViewProps } from '../registry.js';
import { MEMORY_MODULE_ID, MEMORY_STAGE_COUNT, type MemoryState } from './types.js';
import { FONT_SEG, G, LCD_INK, M } from '../../scenes/materials.js';
import { GlowLabel, Label, Push, Screen, StageLamps } from '../../scenes/parts.js';
import { isSolved, useModuleState } from '../moduleParts.js';

/**
 * Memory DefuserView — R3F rendering + dispatch only, zero game logic.
 * Drawn for the square module bay: ModuleBay mounts this group on the recessed
 * face, and the body stays inside ±0.38 (the status LED owns the top-right
 * corner). Mesh names are the e2e projection targets.
 */

const MEMORY_X = [-0.29, -0.135, 0.02, 0.175];

export function MemoryDefuserView({ moduleIndex }: ModuleDefuserViewProps) {
  const mod = useModuleState<MemoryState>(moduleIndex, MEMORY_MODULE_ID);
  const stage = mod?.data.stages?.[mod.data.stage - 1];
  if (!mod || !stage) return null;
  const completed = mod.status === 'solved' ? MEMORY_STAGE_COUNT : mod.data.stage - 1;
  return (
    <group>
      <Screen position={[-0.07, 0.19, 0]} size={[0.44, 0.3]}>
        <GlowLabel size={0.2} color={LCD_INK} font={FONT_SEG}>
          {String(stage.display)}
        </GlowLabel>
      </Screen>
      {/* Progress only — which buttons were pressed is never shown. */}
      <StageLamps count={MEMORY_STAGE_COUNT} lit={completed} position={[0.33, -0.08, 0]} step={0.082} />
      {stage.labels.map((label, i) => {
        const position = i + 1;
        return (
          <Push
            key={i}
            name={`m${moduleIndex}-mem-btn-${position}`}
            position={[MEMORY_X[i] ?? 0, -0.2, 0]}
            onPress={() => {
              if (!isSolved(moduleIndex)) dispatchModuleAction(moduleIndex, { type: 'PRESS', position });
            }}
            travel={0.016}
          >
            <mesh geometry={G.box} material={M.keyCream} scale={[0.14, 0.26, 0.045]} position={[0, 0, 0.0225]} />
            <Label size={0.125} position={[0, 0, 0.0465]}>
              {String(label)}
            </Label>
          </Push>
        );
      })}
    </group>
  );
}
