import { useEffect, useRef, useState } from 'react';
import { interpolateCounterValue } from '../utils/lmsLogic';
import { toLocalizedDigits, type AppLanguage } from '../i18n/translations';

interface AnimatedCounterProps {
  value: number;
  durationMs?: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  lang?: AppLanguage;
  enabled?: boolean;
  immediate?: boolean;
  className?: string;
}

export function AnimatedCounter({
  value,
  durationMs = 1100,
  decimals = 0,
  prefix = '',
  suffix = '',
  lang = 'en',
  enabled = true,
  immediate = false,
  className = '',
}: AnimatedCounterProps) {
  const [displayValue, setDisplayValue] = useState<number>(value);
  const [inView, setInView] = useState<boolean>(immediate);
  const elRef = useRef<HTMLSpanElement | null>(null);
  const animatedTargetRef = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled) {
      setDisplayValue(value);
      return;
    }
    if (immediate) {
      setInView(true);
      return;
    }
    const el = elRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.15 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [enabled, immediate, value]);

  useEffect(() => {
    if (!enabled) {
      setDisplayValue(value);
      return;
    }
    if (!inView) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || durationMs <= 0) {
      setDisplayValue(value);
      animatedTargetRef.current = value;
      return;
    }

    if (animatedTargetRef.current === value) return;
    const startVal = animatedTargetRef.current === null ? 0 : displayValue;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const ratio = Math.min(1, elapsed / durationMs);
      const interpolated =
        startVal + interpolateCounterValue(value - startVal, ratio, decimals);
      setDisplayValue(interpolated);
      if (ratio < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplayValue(value);
        animatedTargetRef.current = value;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, inView, enabled, durationMs, decimals]);

  const formattedNum =
    decimals > 0
      ? displayValue.toFixed(decimals)
      : Math.round(displayValue).toLocaleString('en-US');

  return (
    <span ref={elRef} className={className}>
      {prefix}
      {toLocalizedDigits(formattedNum, lang)}
      {suffix}
    </span>
  );
}
