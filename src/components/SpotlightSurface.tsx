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
      style={{
        ...(enabled && colorfulBorder
          ? {
              boxShadow: coords.active
                ? `0 0 28px -6px ${spotlightColor}55, 0 0 18px -8px rgba(236, 72, 153, 0.35)`
                : `0 0 20px -10px ${spotlightColor}33`,
            }
          : undefined),
        ...style,
      }}
      className={`relative overflow-hidden group transition-shadow duration-300 ${className}`}
    >
      {enabled && colorfulBorder && (
        <div
          aria-hidden="true"
          style={{
            background: `linear-gradient(135deg, rgba(255,255,255,0.26) 0%, ${spotlightColor}99 26%, rgba(236,72,153,0.58) 54%, rgba(249,115,22,0.48) 78%, rgba(56,189,248,0.45) 100%)`,
            WebkitMask:
              'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
            WebkitMaskComposite: 'xor',
            mask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
            maskComposite: 'exclude',
            padding: '1.5px',
          }}
          className={`pointer-events-none absolute inset-0 rounded-[inherit] z-20 transition-opacity duration-300 ${
            coords.active ? 'opacity-100' : 'opacity-65 group-hover:opacity-95'
          }`}
        />
      )}

      {enabled && (
        <div
          aria-hidden="true"
          style={{
            opacity: coords.active ? 1 : 0,
            background: `radial-gradient(380px circle at ${coords.x}px ${coords.y}px, ${spotlightColor}${alphaHex}, rgba(236,72,153,0.08) 45%, transparent 72%)`,
          }}
          className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-300"
        />
      )}

      {enabled && colorfulBorder && coords.active && (
        <div
          aria-hidden="true"
          style={{
            background: `radial-gradient(260px circle at ${coords.x}px ${coords.y}px, #EC4899CC 0%, #F97316BB 32%, ${spotlightColor}CC 65%, transparent 100%)`,
            WebkitMask:
              'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
            WebkitMaskComposite: 'xor',
            mask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
            maskComposite: 'exclude',
            padding: '1.75px',
          }}
          className="pointer-events-none absolute inset-0 rounded-[inherit] z-30 transition-opacity duration-200"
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
