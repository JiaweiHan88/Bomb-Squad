import { DoubleSide } from 'three';
import { dispatchModuleAction } from '../dispatch.js';
import type { ModuleDefuserViewProps } from '../registry.js';
import { KEYPADS_MODULE_ID, KEYPAD_SYMBOL_ART, type KeypadsState } from './types.js';
import { symbolGeometry } from './symbolGeometry.js';
import { G, M } from '../../scenes/materials.js';
import { Glow, Push } from '../../scenes/parts.js';
import { useModuleState } from '../moduleParts.js';

/**
 * Keypads DefuserView — R3F rendering + dispatch only, zero game logic.
 * Drawn for the square module bay: ModuleBay mounts this group on the recessed
 * face, and the body stays inside ±0.38 (the status LED owns the top-right
 * corner). Mesh names are the e2e projection targets.
 */

const KEY = 0.29;
const KEY_STEP = 0.32;
const KEYPAD_XY: [number, number] = [-0.045, -0.055];
/** 0=TL, 1=TR, 2=BL, 3=BR. */
const KEYPAD_GRID: ReadonlyArray<readonly [number, number]> = [
  [-1, 1],
  [1, 1],
  [-1, -1],
  [1, -1],
];

export function KeypadsDefuserView({ moduleIndex }: ModuleDefuserViewProps) {
  const mod = useModuleState<KeypadsState>(moduleIndex, KEYPADS_MODULE_ID);
  if (!mod) return null;
  const data = mod.data;
  return (
    <group position={[KEYPAD_XY[0], KEYPAD_XY[1], 0]}>
      <mesh geometry={G.box} material={M.darkSteel} scale={[KEY_STEP * 2 + 0.02, KEY_STEP * 2 + 0.02, 0.012]} position={[0, 0, 0.006]} />
      {data.keys.map((symbol, keyIndex) => {
        const [gx, gy] = KEYPAD_GRID[keyIndex] ?? [0, 0];
        const lit = data.pressed.includes(keyIndex);
        const known = Object.prototype.hasOwnProperty.call(KEYPAD_SYMBOL_ART, symbol);
        return (
          <Push
            key={keyIndex}
            name={`m${moduleIndex}-key-${keyIndex}`}
            position={[(gx * KEY_STEP) / 2, (gy * KEY_STEP) / 2, 0.012]}
            onPress={() => dispatchModuleAction(moduleIndex, { type: 'PRESS', keyIndex })}
            held={lit}
            travel={0.016}
          >
            <mesh geometry={G.box} material={M.keyCream} scale={[KEY, KEY, 0.05]} position={[0, 0, 0.025]} />
            {/* Confirmation light bar across the top of the key. */}
            <mesh geometry={G.box} scale={[0.12, 0.026, 0.006]} position={[0, KEY / 2 - 0.034, 0.052]}>
              <meshStandardMaterial
                color={lit ? '#5BFF8A' : '#2A2C2A'}
                emissive="#35FF6E"
                emissiveIntensity={lit ? 3 : 0.02}
                roughness={0.3}
              />
            </mesh>
            {lit ? <Glow color="#35FF6E" size={0.26} opacity={0.45} position={[0, KEY / 2 - 0.034, 0.09]} /> : null}
            {known ? (
              <mesh geometry={symbolGeometry(symbol)} scale={0.185} position={[0, -0.022, 0.0515]} userData={{ fx: true }}>
                <meshBasicMaterial color="#17161B" side={DoubleSide} />
              </mesh>
            ) : null}
          </Push>
        );
      })}
    </group>
  );
}
