import { useMemo } from 'react';
import type { ManualPortChart } from '@bomb-squad/shared';
import { portIconUrl } from '../scenes/portArt.js';

/**
 * Renders a ManualPortChart (the casing appendix's port identification) as a
 * grid of cards: the port's front view, its name, and a description. The
 * picture is the same drawing the 3D port is textured with. Rendering only.
 * On-cream inks match the paper manual palette.
 */
export function PortChart({ chart }: { chart: ManualPortChart }) {
  const pictures = useMemo(() => chart.entries.map((entry) => portIconUrl(entry.port)), [chart]);
  return (
    <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-3" data-testid="port-chart">
      {chart.entries.map((entry, i) => (
        <figure key={entry.port} className="flex flex-col rounded border p-2" style={{ borderColor: '#D8CBAC' }}>
          {/* Steel-grey plate behind the picture, like the port's plate on the bomb. */}
          <div
            className="mb-2 flex h-24 items-center justify-center overflow-hidden rounded"
            style={{ backgroundColor: '#B9BDC4' }}
          >
            {/* The drawing leaves room for the plate's screws; zoom in on the connector. */}
            {pictures[i] ? <img src={pictures[i]} alt="" className="h-full w-full scale-150 object-contain" /> : null}
          </div>
          <figcaption>
            <p className="font-mono text-[13px] font-bold" style={{ color: '#211A12' }}>
              {entry.port}
            </p>
            <p className="font-manual text-[14px] leading-snug" style={{ color: '#2A2118' }}>
              {entry.description}
            </p>
          </figcaption>
        </figure>
      ))}
    </div>
  );
}
