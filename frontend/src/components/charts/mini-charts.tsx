'use client';

// Lightweight, dependency-free SVG charts styled for the dashboard.

/** Rounds a maximum up to a clean axis bound (10, 20, 50, 100, …). */
function niceMax(value: number): number {
  if (value <= 0) return 1;
  const mag = 10 ** Math.floor(Math.log10(value));
  const step = value / mag <= 2 ? 0.5 : value / mag <= 5 ? 1 : 2;
  return Math.ceil(value / (step * mag)) * step * mag;
}

function EmptyChart({ height }: { height: number }) {
  return (
    <div
      className="flex items-center justify-center text-sm text-muted-foreground"
      style={{ height }}
    >
      No data yet
    </div>
  );
}

export interface Series {
  name: string;
  color: string;
  values: number[];
}

/**
 * Multi-series line chart with a legend, horizontal grid and axis ticks.
 */
export function LineChart({
  labels,
  series,
  height = 260,
  format = (n: number) => String(n),
}: {
  labels: string[];
  series: Series[];
  height?: number;
  format?: (n: number) => string;
}) {
  const hasData = labels.length > 0 && series.some((s) => s.values.length > 0);
  if (!hasData) return <EmptyChart height={height} />;

  const W = 820;
  const H = height;
  const padL = 46;
  const padR = 16;
  const padT = 12;
  const padB = 30;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const max = niceMax(Math.max(...series.flatMap((s) => s.values), 1));
  const stepX = innerW / Math.max(labels.length - 1, 1);
  const x = (i: number) => padL + i * stepX;
  const y = (v: number) => padT + innerH - (v / max) * innerH;

  // Dedupe: small integer ranges (max of 1 or 2) would otherwise repeat the same tick label.
  const ticks = [...new Set([0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(max * t)))];
  // Thin x labels so they never collide.
  const labelStep = Math.max(1, Math.ceil(labels.length / 8));

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-4">
        {series.map((s) => (
          <span key={s.name} className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
            {s.name}
          </span>
        ))}
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        style={{ height }}
        preserveAspectRatio="none"
        role="img"
        aria-label={series.map((s) => s.name).join(' vs ')}
      >
        {/* grid + y ticks */}
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={padL}
              x2={W - padR}
              y1={y(t)}
              y2={y(t)}
              stroke="hsl(var(--border))"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
            <text
              x={padL - 8}
              y={y(t) + 4}
              textAnchor="end"
              className="fill-muted-foreground"
              style={{ fontSize: 11 }}
            >
              {format(t)}
            </text>
          </g>
        ))}

        {series.map((s) => {
          const pts = s.values.map((v, i) => [x(i), y(v)] as const);
          const path = pts.map(([px, py], i) => `${i === 0 ? 'M' : 'L'} ${px} ${py}`).join(' ');
          const area = `${path} L ${pts[pts.length - 1][0]} ${padT + innerH} L ${pts[0][0]} ${padT + innerH} Z`;
          return (
            <g key={s.name}>
              <path d={area} fill={s.color} opacity={0.07} />
              <path
                d={path}
                fill="none"
                stroke={s.color}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          );
        })}

        {/* x labels */}
        {labels.map((l, i) =>
          i % labelStep === 0 ? (
            <text
              key={`${l}-${i}`}
              x={x(i)}
              y={H - 8}
              textAnchor="middle"
              className="fill-muted-foreground"
              style={{ fontSize: 11 }}
            >
              {l}
            </text>
          ) : null,
        )}
      </svg>
    </div>
  );
}

/**
 * Vertical bars with the value printed above each column.
 */
export function BarChart({
  data,
  height = 240,
  format = (n: number) => String(n),
}: {
  data: { label: string; value: number; color?: string }[];
  height?: number;
  format?: (n: number) => string;
}) {
  if (data.length === 0) return <EmptyChart height={height} />;
  const max = niceMax(Math.max(...data.map((d) => d.value), 1));

  return (
    // `items-stretch` (not `items-end`) so each column inherits the container height —
    // otherwise the columns collapse to content height and the bars' % heights resolve to 0.
    <div className="flex items-stretch gap-3" style={{ height }}>
      {data.map((d, i) => (
        <div
          key={`${d.label}-${i}`}
          className="flex h-full min-w-0 flex-1 flex-col items-center gap-1.5"
        >
          <span className="tabular text-xs font-semibold">{format(d.value)}</span>
          <div className="flex w-full flex-1 items-end">
            <div
              className="w-full rounded-t-md transition-all"
              style={{
                height: `${(d.value / max) * 100}%`,
                minHeight: d.value > 0 ? 4 : 0,
                background: d.color ?? 'hsl(var(--chart-1))',
              }}
              title={`${d.label}: ${d.value}`}
            />
          </div>
          <span
            className="w-full truncate text-center text-[11px] text-muted-foreground"
            title={d.label}
          >
            {d.label}
          </span>
        </div>
      ))}
    </div>
  );
}

/**
 * Horizontal ranked bars — label on the left, value at the end of the bar.
 */
export function HBarChart({
  data,
  format = (n: number) => String(n),
}: {
  data: { label: string; value: number }[];
  format?: (n: number) => string;
}) {
  if (data.length === 0) return <EmptyChart height={180} />;
  const max = Math.max(...data.map((d) => d.value), 1);

  return (
    <div className="space-y-2.5">
      {data.map((d, i) => (
        <div key={`${d.label}-${i}`} className="flex items-center gap-3">
          <span className="w-24 shrink-0 truncate text-xs text-muted-foreground" title={d.label}>
            {d.label}
          </span>
          <div className="h-7 flex-1 overflow-hidden rounded-md bg-muted">
            <div
              className="flex h-full items-center justify-end rounded-md px-2"
              style={{
                width: `${Math.max((d.value / max) * 100, 8)}%`,
                background: 'hsl(var(--chart-3))',
              }}
            >
              <span className="tabular text-[11px] font-semibold text-white">
                {format(d.value)}
              </span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Shared categorical palette for pie/donut slices and multi-series charts. */
export const CHART_COLORS = [
  'hsl(var(--chart-1))',
  'hsl(var(--chart-2))',
  'hsl(var(--chart-3))',
  'hsl(var(--chart-4))',
  'hsl(var(--chart-5))',
  'hsl(var(--chart-1) / 0.55)',
  'hsl(var(--chart-2) / 0.55)',
];

function polar(cx: number, cy: number, r: number, angle: number) {
  const a = ((angle - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const;
}

/** Arc path between two angles; `inner > 0` makes it a donut segment. */
function arcPath(cx: number, cy: number, r: number, inner: number, from: number, to: number) {
  // A single arc cannot express a full circle, so nudge it just under 360°.
  const sweep = Math.min(to - from, 359.999);
  const end = from + sweep;
  const [x1, y1] = polar(cx, cy, r, from);
  const [x2, y2] = polar(cx, cy, r, end);
  const large = sweep > 180 ? 1 : 0;
  if (inner <= 0) {
    return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`;
  }
  const [ix2, iy2] = polar(cx, cy, inner, end);
  const [ix1, iy1] = polar(cx, cy, inner, from);
  return `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} L ${ix2} ${iy2} A ${inner} ${inner} 0 ${large} 0 ${ix1} ${iy1} Z`;
}

/**
 * Pie or donut chart with a side legend. Pass `donut` for a ring with a centre label.
 */
export function PieChart({
  data,
  size = 180,
  donut = false,
  centerLabel,
  centerValue,
  format = (n: number) => String(n),
}: {
  data: { label: string; value: number; color?: string }[];
  size?: number;
  donut?: boolean;
  centerLabel?: string;
  centerValue?: string;
  format?: (n: number) => string;
}) {
  const slices = data.filter((d) => d.value > 0);
  const total = slices.reduce((s, d) => s + d.value, 0);
  if (total <= 0) return <EmptyChart height={size} />;

  const r = size / 2 - 2;
  const inner = donut ? r * 0.62 : 0;
  let angle = 0;

  return (
    <div className="flex flex-wrap items-center gap-5">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label="Breakdown">
          {slices.map((d, i) => {
            const from = angle;
            const to = angle + (d.value / total) * 360;
            angle = to;
            return (
              <path
                key={d.label}
                d={arcPath(size / 2, size / 2, r, inner, from, to)}
                fill={d.color ?? CHART_COLORS[i % CHART_COLORS.length]}
                stroke="hsl(var(--card))"
                strokeWidth={1.5}
              >
                <title>{`${d.label}: ${format(d.value)}`}</title>
              </path>
            );
          })}
        </svg>
        {donut && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="tabular text-xl font-bold">{centerValue ?? format(total)}</span>
            {centerLabel && (
              <span className="text-[11px] text-muted-foreground">{centerLabel}</span>
            )}
          </div>
        )}
      </div>
      <ul className="min-w-[9rem] flex-1 space-y-2">
        {slices.map((d, i) => (
          <li key={d.label} className="flex items-start gap-2 text-xs" title={`${d.label}: ${format(d.value)}`}>
            <span
              className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ background: d.color ?? CHART_COLORS[i % CHART_COLORS.length] }}
            />
            {/* Label above value: long money strings would otherwise squeeze the label to nothing. */}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-muted-foreground">{d.label}</span>
              <span className="tabular block font-semibold">{format(d.value)}</span>
            </span>
            <span className="tabular w-9 shrink-0 text-right text-muted-foreground">
              {Math.round((d.value / total) * 100)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Circular progress ring for a single 0-100 percentage. */
export function ProgressRing({
  value,
  size = 120,
  label,
  color = 'hsl(var(--chart-2))',
}: {
  value: number;
  size?: number;
  label?: string;
  color?: string;
}) {
  const pct = Math.max(0, Math.min(100, value));
  const stroke = Math.max(8, size * 0.1);
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;

  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} role="img" aria-label={`${label ?? 'Progress'}: ${Math.round(pct)}%`}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="hsl(var(--muted))"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={circ * (1 - pct / 100)}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
            style={{ transition: 'stroke-dashoffset 500ms ease' }}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="tabular text-lg font-bold">{Math.round(pct)}%</span>
        </div>
      </div>
      {label && <span className="text-center text-xs text-muted-foreground">{label}</span>}
    </div>
  );
}

/** Half-circle gauge with coloured bands, for a value against a maximum. */
export function Gauge({
  value,
  max,
  label,
  format = (n: number) => String(n),
  bands = [
    { upTo: 0.5, color: 'hsl(var(--chart-2))' },
    { upTo: 0.8, color: 'hsl(var(--chart-4))' },
    { upTo: 1, color: 'hsl(var(--chart-5))' },
  ],
}: {
  value: number;
  max: number;
  label?: string;
  format?: (n: number) => string;
  bands?: { upTo: number; color: string }[];
}) {
  const W = 220;
  const H = 124;
  const cx = W / 2;
  const cy = H - 12;
  const r = 92;
  const thickness = 18;
  const safeMax = max > 0 ? max : 1;
  const ratio = Math.max(0, Math.min(1, value / safeMax));

  // Semi-circle spans 180° (-90 → +90 in the polar helper's frame).
  const toAngle = (t: number) => -90 + t * 180;
  const needle = polar(cx, cy, r - thickness - 6, toAngle(ratio));
  let from = 0;

  return (
    <div className="flex flex-col items-center">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ maxWidth: W }} role="img"
        aria-label={`${label ?? 'Gauge'}: ${format(value)} of ${format(max)}`}>
        {bands.map((b, i) => {
          const seg = arcPath(cx, cy, r, r - thickness, toAngle(from), toAngle(b.upTo));
          from = b.upTo;
          return <path key={i} d={seg} fill={b.color} opacity={0.85} />;
        })}
        <line
          x1={cx}
          y1={cy}
          x2={needle[0]}
          y2={needle[1]}
          stroke="hsl(var(--foreground))"
          strokeWidth={3}
          strokeLinecap="round"
        />
        <circle cx={cx} cy={cy} r={5} fill="hsl(var(--foreground))" />
      </svg>
      <div className="-mt-2 text-center">
        <p className="tabular text-xl font-bold">{format(value)}</p>
        {label && <p className="text-xs text-muted-foreground">{label}</p>}
      </div>
    </div>
  );
}

/**
 * Filled area chart with a vertical gradient — same geometry as LineChart but
 * weighted toward showing volume rather than the precise line.
 */
export function AreaChart({
  labels,
  series,
  height = 220,
  format = (n: number) => String(n),
}: {
  labels: string[];
  series: Series[];
  height?: number;
  format?: (n: number) => string;
}) {
  const hasData = labels.length > 0 && series.some((s) => s.values.length > 0);
  if (!hasData) return <EmptyChart height={height} />;

  const W = 820;
  const padL = 46;
  const padR = 16;
  const padT = 12;
  const padB = 28;
  const innerW = W - padL - padR;
  const innerH = height - padT - padB;
  const max = niceMax(Math.max(...series.flatMap((s) => s.values), 1));
  const stepX = innerW / Math.max(labels.length - 1, 1);
  const x = (i: number) => padL + i * stepX;
  const y = (v: number) => padT + innerH - (v / max) * innerH;
  const ticks = [...new Set([0, 0.5, 1].map((t) => Math.round(max * t)))];
  const labelStep = Math.max(1, Math.ceil(labels.length / 7));
  const gid = `area-${labels.length}-${series.map((s) => s.name).join('-').replace(/\W/g, '')}`;

  return (
    <div>
      {series.length > 1 && (
        <div className="mb-3 flex flex-wrap items-center gap-4">
          {series.map((s) => (
            <span key={s.name} className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
              {s.name}
            </span>
          ))}
        </div>
      )}
      <svg
        viewBox={`0 0 ${W} ${height}`}
        className="w-full"
        style={{ height }}
        preserveAspectRatio="none"
        role="img"
        aria-label={series.map((s) => s.name).join(', ')}
      >
        <defs>
          {series.map((s, i) => (
            <linearGradient key={s.name} id={`${gid}-${i}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity={0.42} />
              <stop offset="100%" stopColor={s.color} stopOpacity={0.02} />
            </linearGradient>
          ))}
        </defs>

        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={padL}
              x2={W - padR}
              y1={y(t)}
              y2={y(t)}
              stroke="hsl(var(--border))"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
            <text
              x={padL - 8}
              y={y(t) + 4}
              textAnchor="end"
              className="fill-muted-foreground"
              style={{ fontSize: 11 }}
            >
              {format(t)}
            </text>
          </g>
        ))}

        {series.map((s, i) => {
          const pts = s.values.map((v, idx) => [x(idx), y(v)] as const);
          const line = pts.map(([px, py], idx) => `${idx === 0 ? 'M' : 'L'} ${px} ${py}`).join(' ');
          const area = `${line} L ${pts[pts.length - 1][0]} ${padT + innerH} L ${pts[0][0]} ${padT + innerH} Z`;
          return (
            <g key={s.name}>
              <path d={area} fill={`url(#${gid}-${i})`} />
              <path
                d={line}
                fill="none"
                stroke={s.color}
                strokeWidth={2}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          );
        })}

        {labels.map((l, i) =>
          i % labelStep === 0 ? (
            <text
              key={`${l}-${i}`}
              x={x(i)}
              y={height - 8}
              textAnchor="middle"
              className="fill-muted-foreground"
              style={{ fontSize: 11 }}
            >
              {l}
            </text>
          ) : null,
        )}
      </svg>
    </div>
  );
}
