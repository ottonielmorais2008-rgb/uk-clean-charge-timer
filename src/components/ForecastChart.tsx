import { useId } from "react";
import { formatUkDay, formatUkTime, ukZoneName } from "../lib/time";
import type { Period } from "../lib/types";

interface Props {
  periods: Period[];
  /** Range of period indexes (start inclusive, end exclusive) in the chosen cleanest window, if any. */
  highlight: { startIndex: number; endIndex: number } | null;
  /** Short description read by screen readers instead of the drawing. */
  description: string;
}

const WIDTH = 720;
const HEIGHT = 340;
const MARGIN = { top: 28, right: 16, bottom: 56, left: 56 };
/** Minimum horizontal gap between two x-axis time labels, in SVG units. */
const MIN_LABEL_GAP = 44;
const LABEL_EVERY_HOURS = 6;
const PLOT_W = WIDTH - MARGIN.left - MARGIN.right;
const PLOT_H = HEIGHT - MARGIN.top - MARGIN.bottom;

function niceMax(value: number): number {
  const step = 50;
  return Math.max(step, Math.ceil(value / step) * step);
}

export function ForecastChart({ periods, highlight, description }: Props) {
  const titleId = useId();
  const descId = useId();
  const n = periods.length;
  const values = periods.map((p) => p.forecast).filter((v): v is number => v !== null);
  const yMax = niceMax(Math.max(0, ...values));
  const slotW = n > 0 ? PLOT_W / n : PLOT_W;
  const x = (i: number) => MARGIN.left + i * slotW;
  const y = (v: number) => MARGIN.top + PLOT_H - (v / yMax) * PLOT_H;

  const yTicks: number[] = [];
  for (let v = 0; v <= yMax; v += 50) yTicks.push(v);

  // Time labels every 6 hours on the hour, at the left edge of the period that starts then.
  const xTicks: { i: number; time: string | null }[] = [];

  periods.forEach((p, i) => {
    const time = formatUkTime(p.from);
    const onGrid = time.slice(3) === "00" && Number(time.slice(0, 2)) % LABEL_EVERY_HOURS === 0;
    if (onGrid) xTicks.push({ i, time });
  });
  // The first period is labelled only when it does not collide with the next grid label.
  if (xTicks.length === 0 || x(xTicks[0].i) - x(0) >= MIN_LABEL_GAP) {
    if (xTicks[0]?.i !== 0) xTicks.unshift({ i: 0, time: formatUkTime(periods[0].from) });
  }

  // Day names are centred under the stretch of each UK calendar day; a stretch too narrow
  // for its label (for example a few hours at the start) is left unlabelled.
  const daySpans: { start: number; end: number; day: string }[] = [];
  periods.forEach((p, i) => {
    const day = formatUkDay(p.from);
    const last = daySpans[daySpans.length - 1];
    if (last && last.day === day) last.end = i + 1;
    else daySpans.push({ start: i, end: i + 1, day });
  });
  const fitting = daySpans
    .map((d) => ({ ...d, centre: (x(d.start) + x(d.end)) / 2 }))
    .filter((d) => x(d.end) - x(d.start) >= d.day.length * 8);
  const dayMarks = fitting.filter((d, k) =>
    fitting.every((o, j) => j === k || Math.abs(o.centre - d.centre) >= (o.day.length + d.day.length) * 4 + 8),
  );

  const hl = highlight && highlight.endIndex > highlight.startIndex ? highlight : null;

  return (
    <div className="chart-scroll" role="region" aria-label="Forecast chart, scroll sideways on small screens" tabIndex={0}>
    <svg
      className="chart"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-labelledby={`${titleId} ${descId}`}
      preserveAspectRatio="xMidYMid meet"
    >
      <title id={titleId}>Forecast carbon intensity for the next 48 hours</title>
      <desc id={descId}>{description}</desc>

      {yTicks.map((v) => (
        <g key={v}>
          <line className="grid" x1={MARGIN.left} x2={WIDTH - MARGIN.right} y1={y(v)} y2={y(v)} />
          <text className="axis" x={MARGIN.left - 8} y={y(v)} textAnchor="end" dominantBaseline="middle">
            {v}
          </text>
        </g>
      ))}
      <text
        className="axis"
        transform={`translate(16 ${MARGIN.top + PLOT_H / 2}) rotate(-90)`}
        textAnchor="middle"
      >
        gCO2/kWh
      </text>

      {periods.map((p, i) => {
        if (p.forecast === null) return null;
        const inWindow = hl !== null && i >= hl.startIndex && i < hl.endIndex;
        const top = y(p.forecast);
        return (
          <rect
            key={p.from}
            className={inWindow ? "bar bar-best" : "bar"}
            x={x(i) + 0.5}
            y={top}
            width={Math.max(1, slotW - 1)}
            height={MARGIN.top + PLOT_H - top}
            fill={inWindow ? "#14f195" : undefined}
          />
        );
      })}

      {hl && (
        <g className="window-marker">
          <rect
            x={x(hl.startIndex)}
            y={MARGIN.top - 6}
            width={x(hl.endIndex) - x(hl.startIndex)}
            height={PLOT_H + 6}
          />
          <text
            className="window-label"
            x={(x(hl.startIndex) + x(hl.endIndex)) / 2}
            y={MARGIN.top - 12}
            textAnchor="middle"
          >
            Cleanest window
          </text>
        </g>
      )}

      <line className="axis-line" x1={MARGIN.left} x2={WIDTH - MARGIN.right} y1={MARGIN.top + PLOT_H} y2={MARGIN.top + PLOT_H} />
      {xTicks.map((t) => (
        <g key={t.i}>
          <line className="axis-line" x1={x(t.i)} x2={x(t.i)} y1={MARGIN.top + PLOT_H} y2={MARGIN.top + PLOT_H + 5} />
          {t.time && (
            <text className="axis" x={x(t.i) + slotW / 2} y={MARGIN.top + PLOT_H + 20} textAnchor="middle">
              {t.time}
            </text>
          )}
        </g>
      ))}
      {daySpans.map((d) =>
        d.start > 0 ? (
          <line
            key={`line-${d.start}`}
            className="day-line"
            x1={x(d.start)}
            x2={x(d.start)}
            y1={MARGIN.top}
            y2={MARGIN.top + PLOT_H + 30}
          />
        ) : null,
      )}
      {dayMarks.map((d) => (
        <text key={d.day} className="axis axis-day" x={d.centre} y={MARGIN.top + PLOT_H + 40} textAnchor="middle">
          {d.day}
        </text>
      ))}
      <text className="axis" x={WIDTH - MARGIN.right} y={MARGIN.top - 12} textAnchor="end">
        UK time ({periods.length > 0 ? ukZoneName(periods[0].from) : "GMT"})
      </text>
    </svg>
    </div>
  );
}