type ChartPointTargetsProps = {
  positions: number[];
  labels: string[];
  left: number;
  right: number;
  top: number;
  bottom: number;
  onActivate: (index: number) => void;
};

/** Give each plotted point the full height of its part of the chart. */
export function ChartPointTargets({ positions, labels, left, right, top, bottom, onActivate }: ChartPointTargetsProps) {
  return <g>{positions.map((x, index) => {
    const start = index === 0 ? left : (positions[index - 1] + x) / 2;
    const end = index === positions.length - 1 ? right : (x + positions[index + 1]) / 2;
    return <rect key={index} x={start} y={top} width={Math.max(0, end - start)} height={bottom - top}
      fill="transparent" tabIndex={0} role="img" aria-label={labels[index]} data-chart-point={index}
      className="outline-none focus-visible:stroke-current" stroke="transparent" strokeWidth="1.5"
      onPointerEnter={() => onActivate(index)} onPointerDown={() => onActivate(index)} onFocus={() => onActivate(index)}
      onKeyDown={(event) => {
        const next = event.key === 'ArrowRight' ? Math.min(index + 1, positions.length - 1)
          : event.key === 'ArrowLeft' ? Math.max(index - 1, 0)
            : event.key === 'Home' ? 0 : event.key === 'End' ? positions.length - 1 : null;
        if (next === null) return;
        event.preventDefault();
        event.currentTarget.ownerSVGElement?.querySelector<SVGRectElement>(`[data-chart-point="${next}"]`)?.focus();
      }}>
      <title>{labels[index]}</title>
    </rect>;
  })}</g>;
}
