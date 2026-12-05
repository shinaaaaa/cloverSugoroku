import React from 'react';
import { useGameStore } from '../../store/useGameStore';

export const FloatingVfxLayer: React.FC = () => {
  const floatingVfx = useGameStore((s) => s.floatingVfx);
  const activeCutinBanner = useGameStore((s) => s.activeCutinBanner);

  return (
    <div className="vfx-overlay-layer" aria-hidden="true">
      {floatingVfx.map((item) => (
        <div
          key={item.id}
          className={`floating-vfx-item tone-${item.tone} size-${item.size}`}
          style={{
            left: `${item.xPercent}%`,
            top: `${item.yPercent}%`,
          }}
        >
          {item.text}
        </div>
      ))}

      {activeCutinBanner && (
        <div key={activeCutinBanner.id} className="vfx-banner-cutin">
          {activeCutinBanner.text}
        </div>
      )}
    </div>
  );
};
