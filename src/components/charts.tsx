/**
 * Small server-rendered SVG charts for the dashboard. No chart library: the shapes are simple,
 * colours come from CSS variables so light and dark mode both work, and hover text uses <title>.
 */

export function compactRupees(n: number) {
  const abs = Math.abs(n);
  if (abs >= 1e7) return `₹${(n / 1e7).toFixed(abs >= 1e8 ? 0 : 1)}Cr`;
  if (abs >= 1e5) return `₹${(n / 1e5).toFixed(abs >= 1e6 ? 0 : 1)}L`;
  if (abs >= 1e3) return `₹${(n / 1e3).toFixed(abs >= 1e4 ? 0 : 1)}K`;
  return `₹${Math.round(n)}`;
}

function niceMax(v: number) {
  if (v <= 0) return 1000;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / exp;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * exp;
}

/** Smooth path through points (Catmull-Rom as cubic Bézier), never dipping below the baseline. */
function smoothPath(points: [number, number][], baseline: number) {
  if (points.length === 0) return "";
  if (points.length === 1) return `M${points[0][0]},${points[0][1]}`;
  let d = `M${points[0][0]},${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = Math.min(baseline, p1[1] + (p2[1] - p0[1]) / 6);
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = Math.min(baseline, p2[1] - (p3[1] - p1[1]) / 6);
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

export type LineSeries = { name: string; color: string; values: number[] };

export function ChartLegend({ series }: { series: { name: string; color: string }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-4 text-sm">
      {series.map((s) => (
        <span key={s.name} className="inline-flex items-center gap-1.5 text-muted">
          <span className="size-2.5 rounded-full" style={{ background: s.color }} />
          {s.name}
        </span>
      ))}
    </div>
  );
}

export function LineChart({
  labels,
  series,
  highlight,
  format = compactRupees,
}: {
  labels: string[];
  series: LineSeries[];
  /** Index of the point to mark (e.g. the current month). */
  highlight?: number;
  format?: (n: number) => string;
}) {
  const W = 720;
  const H = 260;
  const left = 52;
  const right = 16;
  const top = 16;
  const bottom = 30;
  const plotW = W - left - right;
  const plotH = H - top - bottom;
  const max = niceMax(Math.max(0, ...series.flatMap((s) => s.values)));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const x = (i: number) => left + (labels.length <= 1 ? plotW / 2 : (i * plotW) / (labels.length - 1));
  const y = (v: number) => top + plotH - (v / max) * plotH;
  const baseline = top + plotH;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={series.map((s) => s.name).join(" and ")}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={left} x2={W - right} y1={y(t)} y2={y(t)} style={{ stroke: "var(--line)" }} strokeDasharray={t === 0 ? undefined : "3 5"} />
          <text x={left - 10} y={y(t) + 4} textAnchor="end" fontSize="11" style={{ fill: "var(--muted)" }}>
            {format(t)}
          </text>
        </g>
      ))}
      {labels.map((l, i) => (
        <g key={l + i}>
          <line x1={x(i)} x2={x(i)} y1={top} y2={baseline} style={{ stroke: "var(--line)" }} strokeOpacity={0.5} />
          <text x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" style={{ fill: "var(--muted)" }}>
            {l}
          </text>
        </g>
      ))}
      {series.map((s, si) => {
        const pts = s.values.map((v, i) => [x(i), y(v)] as [number, number]);
        const line = smoothPath(pts, baseline);
        return (
          <g key={s.name}>
            {si === 0 && pts.length > 1 ? (
              <path
                d={`${line} L${pts[pts.length - 1][0]},${baseline} L${pts[0][0]},${baseline} Z`}
                style={{ fill: s.color }}
                fillOpacity={0.08}
              />
            ) : null}
            <path d={line} fill="none" style={{ stroke: s.color }} strokeWidth={2.5} strokeLinecap="round" />
            {pts.map((p, i) => (
              <circle key={i} cx={p[0]} cy={p[1]} r={8} fill="transparent">
                <title>{`${labels[i]} · ${s.name}: ${format(s.values[i])}`}</title>
              </circle>
            ))}
          </g>
        );
      })}
      {highlight != null && highlight >= 0 && highlight < labels.length && series[0] ? (
        <g>
          <circle cx={x(highlight)} cy={y(series[0].values[highlight])} r={5} style={{ fill: series[0].color, stroke: "var(--card)" }} strokeWidth={2} />
        </g>
      ) : null}
    </svg>
  );
}

export type DonutSegment = { label: string; value: number; color: string };

export function Donut({
  segments,
  centerValue,
  centerLabel,
  size = 190,
}: {
  segments: DonutSegment[];
  centerValue: string;
  centerLabel: string;
  size?: number;
}) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  const r = 70;
  const c = 2 * Math.PI * r;
  const gap = total > 0 && segments.filter((s) => s.value > 0).length > 1 ? 6 : 0;
  let offset = 0;
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} role="img" aria-label={`${centerValue} ${centerLabel}`}>
      <circle cx="100" cy="100" r={r} fill="none" style={{ stroke: "var(--soft)" }} strokeWidth={26} />
      {total > 0
        ? segments.map((s) => {
            if (s.value <= 0) return null;
            const len = (s.value / total) * c;
            const dash = Math.max(0, len - gap);
            const el = (
              <circle
                key={s.label}
                cx="100"
                cy="100"
                r={r}
                fill="none"
                style={{ stroke: s.color }}
                strokeWidth={26}
                strokeDasharray={`${dash} ${c - dash}`}
                strokeDashoffset={-offset}
                transform="rotate(-90 100 100)"
              >
                <title>{`${s.label}: ${s.value}`}</title>
              </circle>
            );
            offset += len;
            return el;
          })
        : null}
      <text x="100" y="100" textAnchor="middle" fontSize="30" fontWeight="700" style={{ fill: "var(--ink)" }}>
        {centerValue}
      </text>
      <text x="100" y="124" textAnchor="middle" fontSize="13" style={{ fill: "var(--muted)" }}>
        {centerLabel}
      </text>
    </svg>
  );
}

/** Two-part horizontal bar, e.g. own patties vs distributed brands. */
export function SplitBar({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  return (
    <div>
      <div className="flex h-3 overflow-hidden rounded-full bg-soft">
        {total > 0
          ? parts.map((p) =>
              p.value > 0 ? <div key={p.label} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} /> : null,
            )
          : null}
      </div>
    </div>
  );
}
