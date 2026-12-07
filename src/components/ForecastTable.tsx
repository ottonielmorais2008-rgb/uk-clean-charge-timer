import { formatUkDay, formatUkRange, formatUkTime } from "../lib/time";
import type { Period } from "../lib/types";

interface Props {
  periods: Period[];
  highlight: { startIndex: number; endIndex: number } | null;
}

export function indexLabel(index: Period["index"]): string {
  if (!index) return "No index";
  return index.charAt(0).toUpperCase() + index.slice(1);
}

export function ForecastTable({ periods, highlight }: Props) {
  return (
    <div className="table-wrap" role="region" aria-label="Forecast table" tabIndex={0}>
      <table>
        <caption>
          Half-hourly forecast in UK time, from {periods.length > 0 ? formatUkRange(periods[0].from, periods[periods.length - 1].to) : "no data"}.
        </caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">From</th>
            <th scope="col">To</th>
            <th scope="col">Forecast (gCO2/kWh)</th>
            <th scope="col">Index</th>
            <th scope="col">Cleanest window</th>
          </tr>
        </thead>
        <tbody>
          {periods.map((p, i) => {
            const inWindow = highlight !== null && i >= highlight.startIndex && i < highlight.endIndex;
            return (
              <tr key={p.from} className={inWindow ? "row-best" : undefined}>
                <td>{formatUkDay(p.from)}</td>
                <td>{formatUkTime(p.from)}</td>
                <td>{formatUkTime(p.to)}</td>
                <td>{p.forecast === null ? "No data" : p.forecast}</td>
                <td>
                  {p.index ? <span className={`badge badge-${p.index.replace(" ", "-")}`}>{indexLabel(p.index)}</span> : "No index"}
                </td>
                <td>{inWindow ? <span className="in-window">Yes</span> : <span aria-hidden="true">–</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
