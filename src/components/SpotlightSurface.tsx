import { ArrowRight } from 'lucide-react';
import { type CSSProperties, type ReactNode, useRef, useState } from 'react';

interface SpotlightSurfaceProps {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  spotlightColor?: string;
  intensityAlpha?: number;
  enabled?: boolean;
  colorfulBorder?: boolean;
  spotlightRadius?: number;
  borderGlowAlpha?: string;
  'data-testid'?: string;
}

export function SpotlightSurface({
  children,
  className = '',
  style,
  spotlightColor = '#F97316',
  intensityAlpha = 0.24,
  enabled = true,
  colorfulBorder = true,
  spotlightRadius = 360,
  borderGlowAlpha = 'AA',
  'data-testid': testId,
}: SpotlightSurfaceProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!enabled || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    setCoords({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      active: true,
    });
  };

  const alphaHex = Math.round(Math.max(0.05, Math.min(0.65, intensityAlpha)) * 255)
    .toString(16)
    .padStart(2, '0');

  return (
    <div
      ref={containerRef}
      data-testid={testId}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseMove}
      onMouseLeave={() => setCoords((prev) => ({ ...prev, active: false }))}
      style={style}
      className={`relative overflow-hidden group ${className}`}
    >
      {enabled && (
        <div
          aria-hidden="true"
          style={{
            opacity: coords.active ? 1 : 0,
            background: `radial-gradient(${spotlightRadius}px circle at ${coords.x}px ${coords.y}px, ${spotlightColor}${alphaHex}, transparent 70%)`,
          }}
          className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-300"
        />
      )}

      {enabled && colorfulBorder && coords.active && (
        <div
          aria-hidden="true"
          style={{
            background: `radial-gradient(${spotlightRadius}px circle at ${coords.x}px ${coords.y}px, ${spotlightColor}${borderGlowAlpha}, transparent 70%)`,
            WebkitMask:
              'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
            WebkitMaskComposite: 'xor',
            maskComposite: 'exclude',
            padding: '1.5px',
          }}
          className="pointer-events-none absolute inset-0 rounded-[inherit] z-20 transition-opacity duration-200"
        />
      )}

      {children}
    </div>
  );
}

interface BobbingEnrollButtonProps {
  label: string;
  onClick: () => void;
  accentColor?: string;
  animated?: boolean;
  className?: string;
  testId?: string;
}

export function BobbingEnrollButton({
  label,
  onClick,
  accentColor = '#F97316',
  animated = true,
  className = '',
  testId,
}: BobbingEnrollButtonProps) {
  return (
    <div className="inline-flex flex-col items-center gap-2">
      <button
        type="button"
        data-testid={testId}
        onClick={onClick}
        style={{
          backgroundColor: accentColor,
          boxShadow: `0 12px 30px -6px ${accentColor}99`,
        }}
        className={`relative px-7 py-3.5 rounded-full text-white text-sm font-extrabold inline-flex items-center gap-2.5 cursor-pointer transition-transform hover:scale-105 active:scale-95 ${
          animated ? 'aec-bobbing-cta aec-light-sweep' : ''
        } ${className}`}
      >
        <span>{label}</span>
        <ArrowRight className="w-4 h-4" />
      </button>
    </div>
  );
}
