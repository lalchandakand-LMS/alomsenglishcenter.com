import type { PointerEvent, ReactNode } from 'react';

interface Tilt3DCardProps {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
}

/**
 * Adds a restrained mouse-tracked perspective tilt and cursor-following
 * spotlight to a card. Touch, pen, keyboard and reduced-motion users retain
 * a stable, fully interactive surface.
 */
export function Tilt3DCard({ children, className = '', maxTilt = 5 }: Tilt3DCardProps) {
  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const x = (event.clientX - bounds.left) / bounds.width;
    const y = (event.clientY - bounds.top) / bounds.height;
    const rotateY = (x - 0.5) * maxTilt * 2;
    const rotateX = (0.5 - y) * maxTilt * 2;
    event.currentTarget.style.setProperty('--aec-tilt-x', rotateX.toFixed(2) + 'deg');
    event.currentTarget.style.setProperty('--aec-tilt-y', rotateY.toFixed(2) + 'deg');
    event.currentTarget.style.setProperty('--aec-tilt-glare-x', (x * 100).toFixed(1) + '%');
    event.currentTarget.style.setProperty('--aec-tilt-glare-y', (y * 100).toFixed(1) + '%');
    event.currentTarget.dataset.tiltActive = 'true';
  };

  const resetPointer = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.style.setProperty('--aec-tilt-x', '0deg');
    event.currentTarget.style.setProperty('--aec-tilt-y', '0deg');
    event.currentTarget.dataset.tiltActive = 'false';
  };

  return (
    <div
      className={`aec-tilt3d-card ${className}`}
      onPointerMove={handlePointerMove}
      onPointerLeave={resetPointer}
      onPointerCancel={resetPointer}
      data-tilt-active="false"
    >
      <div className="aec-tilt3d-card__inner">{children}</div>
    </div>
  );
}
