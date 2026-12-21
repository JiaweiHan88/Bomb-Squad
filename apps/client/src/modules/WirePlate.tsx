/**
 * Mid-grey backing plate behind a wire module's wires. The bay faceplate is
 * near-black, so a black wire vanishes against it; every wire colour reads on
 * this grey. No handlers: clicks fall through to the bay (click-to-focus).
 */
const PLATE = '#8E8A94';

export function WirePlate({ width, height, x = 0 }: { width: number; height: number; x?: number }) {
  return (
    // Front face sits just proud of the bay faceplate, behind the wires.
    <mesh position={[x, 0, -0.002]}>
      <boxGeometry args={[width, height, 0.01]} />
      <meshStandardMaterial color={PLATE} />
    </mesh>
  );
}
