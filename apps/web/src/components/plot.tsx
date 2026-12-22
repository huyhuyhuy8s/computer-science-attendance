/**
 * Small charts drawn on the server. Lines stretch with the container while text keeps its size, so
 * they stay readable on a phone.
 */

export type Series = { name: string; x: number[]; y: number[]; color: string; dash?: boolean; dots?: boolean };
type Axis = { from: number; to: number; ticks: { at: number; label: string }[]; label: string; log?: boolean };
export type Mark = { at: number; label: string; color?: string };

const place = (axis: Axis, v: number) => {
  const f = axis.log ? (n: number) => Math.log10(Math.max(n, 1e-12)) : (n: number) => n;
  return Math.min(100, Math.max(0, ((f(v) - f(axis.from)) / (f(axis.to) - f(axis.from))) * 100));
};

export function LinePlot({
  title,
  series,
  x,
  y,
  marks = [],
  height = "h-64",
}: {
  title: string;
  series: Series[];
  x: Axis;
  y: Axis;
  marks?: Mark[];
  height?: string;
}) {
  return (
    <figure className="min-w-0 space-y-3">
      <figcaption className="font-medium text-balance">{title}</figcaption>
      {series.length > 1 && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {series.map((s) => (
            <li key={s.name} className="flex items-center gap-2">
              <svg width="22" height="8" aria-hidden>
                <line
                  x1="0"
                  y1="4"
                  x2="22"
                  y2="4"
                  stroke={s.color}
                  strokeWidth="3"
                  strokeDasharray={s.dash ? "5 3" : undefined}
                />
              </svg>
              {s.name}
            </li>
          ))}
        </ul>
      )}
      <Frame x={x} y={y} height={height}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden>
          {series.map((s) =>
            s.dots ? null : (
              <polyline
                key={s.name}
                points={s.x
                  .flatMap((v, i) =>
                    v < x.from || v > x.to ? [] : [`${place(x, v).toFixed(2)},${(100 - place(y, s.y[i])).toFixed(2)}`],
                  )
                  .join(" ")}
                fill="none"
                stroke={s.color}
                strokeWidth="2.5"
                strokeDasharray={s.dash ? "6 4" : undefined}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            ),
          )}
        </svg>
        {series
          .filter((s) => s.dots)
          .flatMap((s) =>
            s.x.map((v, i) => (
              <span
                key={`${s.name}-${i}`}
                className="absolute size-1 -translate-x-1/2 translate-y-1/2 rounded-full opacity-50"
                style={{ left: `${place(x, v)}%`, bottom: `${place(y, s.y[i])}%`, background: s.color }}
              />
            )),
          )}
        {marks.map((m) => (
          <VerticalMark key={m.label} axis={x} mark={m} />
        ))}
      </Frame>
    </figure>
  );
}

function VerticalMark({ axis, mark }: { axis: Axis; mark: Mark }) {
  const left = place(axis, mark.at);
  return (
    <span
      className="absolute inset-y-0 border-l-2 border-dashed"
      style={{ left: `${left}%`, borderColor: mark.color ?? "var(--foreground)" }}
    >
      <span
        className={`absolute top-0 bg-background/90 px-1 text-xs whitespace-nowrap ${left > 70 ? "right-1" : "left-1"}`}
      >
        {mark.label}
      </span>
    </span>
  );
}

export function Frame({ x, y, height, children }: { x: Axis; y: Axis; height: string; children: React.ReactNode }) {
  return (
    <div className="text-xs text-muted-foreground">
      <p className="mb-1">{y.label}</p>
      <div className="flex">
        <div className={`relative w-10 shrink-0 ${height}`} aria-hidden>
          {y.ticks.map((t) => (
            <span
              key={t.label}
              className="absolute right-1.5 translate-y-1/2 tabular-nums"
              style={{ bottom: `${place(y, t.at)}%` }}
            >
              {t.label}
            </span>
          ))}
        </div>
        <div className={`relative min-w-0 flex-1 overflow-hidden border-b border-l border-input ${height}`}>
          {y.ticks.map((t) => (
            <span
              key={t.label}
              className="absolute inset-x-0 border-t border-border"
              style={{ bottom: `${place(y, t.at)}%` }}
            />
          ))}
          {children}
        </div>
      </div>
      <div className="relative ml-10 h-5" aria-hidden>
        {x.ticks.map((t) => {
          const at = place(x, t.at);
          return (
            <span
              key={t.label}
              className={`absolute top-1 tabular-nums ${at > 96 ? "right-0" : at < 4 ? "left-0" : "-translate-x-1/2"}`}
              style={at > 96 || at < 4 ? undefined : { left: `${at}%` }}
            >
              {t.label}
            </span>
          );
        })}
      </div>
      <p className="ml-10 text-right">{x.label}</p>
    </div>
  );
}

/** Evenly spaced ticks with Vietnamese decimals. */
export function ticks(from: number, to: number, step: number, format = (n: number) => number(n, 2)) {
  const n = Math.round((to - from) / step);
  return Array.from({ length: n + 1 }, (_, i) => ({ at: from + i * step, label: format(from + i * step) }));
}

export const number = (n: number, digits = 1) => n.toLocaleString("vi-VN", { maximumFractionDigits: digits });
export const percent = (n: number, digits = 1) => `${number(n * 100, digits)}%`;
/** "1 trên 4.000" reads better than 0,025% for rare things; one digit is all the data supports. */
export const oneIn = (n: number) => (n <= 0 ? "chưa thấy" : `1 trên ${number(Number((1 / n).toPrecision(1)), 0)}`);
