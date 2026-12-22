import { dispatchModuleAction } from '../dispatch.js';
import type { ModuleDefuserViewProps } from '../registry.js';
import { PASSWORDS_MODULE_ID, type PasswordsState } from './types.js';
import { G, M, hdr } from '../../scenes/materials.js';
import { Arrow, GlowLabel, Label, Push, Screen } from '../../scenes/parts.js';
import { useModuleState } from '../moduleParts.js';

/**
 * Passwords DefuserView — R3F rendering + dispatch only, zero game logic.
 * Drawn for the square module bay: ModuleBay mounts this group on the recessed
 * face, and the body stays inside ±0.38 (the status LED owns the top-right
 * corner). Mesh names are the e2e projection targets.
 */

const PASS_X = -0.035;
const PASS_STEP = 0.125;
const PASS_INK = hdr('#8DFF9E', 1.9);

export function PasswordsDefuserView({ moduleIndex }: ModuleDefuserViewProps) {
  const mod = useModuleState<PasswordsState>(moduleIndex, PASSWORDS_MODULE_ID);
  if (!mod) return null;
  const data = mod.data;
  const count = data.columns.length;
  return (
    <group>
      <Screen position={[PASS_X, 0.03, 0]} size={[PASS_STEP * count + 0.02, 0.19]} tint="#06140A">
        {data.columns.map((letters, columnIndex) => (
          <group key={columnIndex} position={[(columnIndex - (count - 1) / 2) * PASS_STEP, 0, 0]}>
            <GlowLabel size={0.115} color={PASS_INK}>
              {(letters[data.positions[columnIndex]] ?? '').toUpperCase()}
            </GlowLabel>
            {columnIndex > 0 ? (
              <mesh geometry={G.box} material={M.darkSteel} scale={[0.006, 0.19, 0.002]} position={[-PASS_STEP / 2, 0, -0.003]} />
            ) : null}
          </group>
        ))}
      </Screen>
      {data.columns.map((_, columnIndex) => {
        const x = PASS_X + (columnIndex - (count - 1) / 2) * PASS_STEP;
        return (['up', 'down'] as const).map((direction) => (
          <Push
            key={`${columnIndex}${direction}`}
            name={`m${moduleIndex}-pass-${direction}-${columnIndex}`}
            position={[x, direction === 'up' ? 0.205 : -0.145, 0]}
            onPress={() => dispatchModuleAction(moduleIndex, { type: 'CYCLE', columnIndex, direction })}
          >
            <mesh geometry={G.box} material={M.keyCream} scale={[0.1, 0.075, 0.034]} position={[0, 0, 0.017]} />
            <Arrow direction={direction} size={0.044} position={[0, 0, 0.0355]} />
          </Push>
        ));
      })}
      <Push
        name={`m${moduleIndex}-pass-submit`}
        position={[PASS_X, -0.305, 0]}
        onPress={() => dispatchModuleAction(moduleIndex, { type: 'SUBMIT' })}
      >
        <mesh geometry={G.box} material={M.keyCream} scale={[0.36, 0.1, 0.04]} position={[0, 0, 0.02]} />
        <Label size={0.056} position={[0, 0, 0.0415]} spacing={0.14}>
          SUBMIT
        </Label>
      </Push>
    </group>
  );
}
