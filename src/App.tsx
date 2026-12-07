import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { ForecastChart } from "./components/ForecastChart";
import { ForecastTable, indexLabel } from "./components/ForecastTable";
import { ApiError, fetchCurrent, fetchForecast } from "./lib/api";
import { isValidOutcode, normaliseOutcode } from "./lib/postcode";
import { TASK_PRESETS, formatDuration, parseCustomHours } from "./lib/tasks";
import { formatUkRange, formatUkTime, ukZoneName } from "./lib/time";
import type { Area, CurrentIntensity, Period } from "./lib/types";
import { findCleanestWindows, hoursToSlots, upcomingPeriods } from "./lib/windows";

const SOURCE_URL = "https://github.com/ottonielmorais2008-rgb/uk-clean-charge-timer";
const DATA_URL = "https://carbonintensity.org.uk/";
const CUSTOM = "custom";
const MAX_LISTED_TIES = 4;

interface LoadedData {
  periods: Period[];
  regionName: string | null;
  current: CurrentIntensity | null;
  loadedAt: Date;
}

type Status = "loading" | "ready" | "error";

function readUrlState(): { hours: number; custom: boolean; outcode: string } {
  const params = new URLSearchParams(window.location.search);
  const raw = params.get("hours") ?? "";
  const parsed = parseCustomHours(raw);
  const preset = TASK_PRESETS.find((t) => t.hours === parsed);
  const outcode = normaliseOutcode(params.get("postcode") ?? "");
  return {
    hours: parsed ?? 3,
    custom: parsed !== null && !preset,
    outcode: isValidOutcode(outcode) ? outcode : "",
  };
}

function round1(value: number): string {
  return (Math.round(value * 10) / 10).toString();
}

export function App() {
  const initial = useRef(readUrlState());
  const [taskId, setTaskId] = useState<string>(() => {
    if (initial.current.custom) return CUSTOM;
    return TASK_PRESETS.find((t) => t.hours === initial.current.hours)?.id ?? "ev";
  });
  const [customInput, setCustomInput] = useState<string>(() => String(initial.current.hours));
  const [outcodeInput, setOutcodeInput] = useState(initial.current.outcode);
  const [area, setArea] = useState<Area>(() =>
    initial.current.outcode ? { kind: "postcode", outcode: initial.current.outcode } : { kind: "gb" },
  );
  const [postcodeError, setPostcodeError] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<LoadedData | null>(null);
  const [showTable, setShowTable] = useState(false);

  const customId = useId();
  const customHintId = useId();
  const postcodeId = useId();
  const postcodeHintId = useId();
  const postcodeErrorId = useId();

  const load = useCallback(async (target: Area, signal?: AbortSignal) => {
    setStatus("loading");
    setError(null);
    const now = new Date();
    try {
      const [forecast, current] = await Promise.all([
        fetchForecast(target, now, fetch, signal),
        fetchCurrent(target, fetch, signal).catch(() => null),
      ]);
      if (signal?.aborted) return;
      setData({ periods: forecast.periods, regionName: forecast.regionName, current, loadedAt: new Date() });
      setStatus("ready");
    } catch (err) {
      if (signal?.aborted) return;
      setError(err instanceof ApiError ? err.message : "Something went wrong while loading the forecast.");
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(area, controller.signal);
    return () => controller.abort();
  }, [area, load]);

  const customHours = parseCustomHours(customInput);
  const preset = TASK_PRESETS.find((t) => t.id === taskId);
  const hours = taskId === CUSTOM ? customHours : (preset?.hours ?? 3);

  // Keep the choices in the URL so a result can be shared.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (hours !== null) url.searchParams.set("hours", String(hours));
    if (area.kind === "postcode") url.searchParams.set("postcode", area.outcode);
    else url.searchParams.delete("postcode");
    window.history.replaceState(null, "", url);
  }, [hours, area]);

  const periods = useMemo(() => (data ? upcomingPeriods(data.periods, data.loadedAt) : []), [data]);
  const search = useMemo(() => {
    if (hours === null || periods.length === 0) return null;
    return findCleanestWindows(periods, hoursToSlots(hours));
  }, [periods, hours]);
  const best = search?.best[0] ?? null;

  function applyPostcode(event: FormEvent) {
    event.preventDefault();
    const outcode = normaliseOutcode(outcodeInput);
    if (outcode === "") {
      setPostcodeError(null);
      setArea({ kind: "gb" });
      return;
    }
    if (!isValidOutcode(outcode)) {
      setPostcodeError("Enter a postcode district such as M1, SW1A or EH1, or leave it empty for Great Britain.");
      return;
    }
    setPostcodeError(null);
    setOutcodeInput(outcode);
    setArea({ kind: "postcode", outcode });
  }

  function useGreatBritain() {
    setOutcodeInput("");
    setPostcodeError(null);
    setArea({ kind: "gb" });
  }

  const areaLabel =
    area.kind === "gb"
      ? "Great Britain"
      : data?.regionName
        ? `${data.regionName} (postcode district ${area.outcode})`
        : `postcode district ${area.outcode}`;

  const saving =
    best && search?.earliest && search.earliest.average > 0
      ? ((search.earliest.average - best.average) / search.earliest.average) * 100
      : null;

  const ties = search ? search.best.length : 0;
  const durationText = hours !== null ? formatDuration(hours) : "";

  let announcement = "";
  if (status === "loading") announcement = "Loading the carbon intensity forecast.";
  else if (status === "error") announcement = error ?? "Could not load the forecast.";
  else if (periods.length === 0) announcement = "The forecast is empty right now.";
  else if (hours === null) announcement = "Enter a duration between 30 minutes and 24 hours, in steps of 30 minutes.";
  else if (!best) announcement = `No complete ${durationText} window was found in the forecast.`;
  else
    announcement = `Cleanest ${durationText} window for ${areaLabel}: ${formatUkRange(best.from, best.to)}, averaging ${round1(best.average)} gCO2 per kWh.`;

  const chartDescription = best
    ? `${periods.length} half-hour periods. The highlighted cleanest ${durationText} window runs ${formatUkRange(best.from, best.to)}. The table below lists every value.`
    : `${periods.length} half-hour periods. The table below lists every value.`;

  return (
    <>
      <a className="skip-link" href="#results">
        Skip to results
      </a>
      <div className="page">
        <header className="hero">
          <p className="eyebrow">Great Britain electricity grid</p>
          <h1>When to charge?</h1>
          <p className="lede">
            Find the cleanest time in the next 48 hours to charge an electric car or run an appliance. The app reads the
            official Carbon Intensity forecast for Great Britain and slides a window of your chosen length across it to
            find the stretch with the lowest average emissions per kWh.
          </p>
        </header>

        <section className="panel current" aria-labelledby="current-heading">
          <h2 id="current-heading">Right now</h2>
          {status === "loading" && !data ? (
            <p className="muted">Loading…</p>
          ) : data?.current ? (
            <div className="current-row">
              <p className="current-value">
                <span className="big">{data.current.actual ?? data.current.forecast ?? "–"}</span>{" "}
                <span className="unit">gCO2/kWh</span>
              </p>
              {data.current.index && (
                <p className={`badge badge-${data.current.index.replace(" ", "-")} badge-lg`}>
                  <span className="visually-hidden">Index: </span>
                  {indexLabel(data.current.index)}
                </p>
              )}
              <p className="muted small">
                {formatUkTime(data.current.from)} to {formatUkTime(data.current.to)} {ukZoneName(data.current.from)} ·{" "}
                {data.current.actual !== null ? "estimated actual" : "forecast"} · {areaLabel}
              </p>
            </div>
          ) : (
            <p className="muted">The current intensity is not available right now.</p>
          )}
        </section>

        <section className="panel controls" aria-labelledby="controls-heading">
          <h2 id="controls-heading">Your task</h2>
          <div className="controls-grid">
            <fieldset className="tasks">
              <legend>How long will it run?</legend>
              {TASK_PRESETS.map((task) => (
                <label key={task.id} className={taskId === task.id ? "chip chip-on" : "chip"}>
                  <input
                    type="radio"
                    name="task"
                    value={task.id}
                    checked={taskId === task.id}
                    onChange={() => setTaskId(task.id)}
                  />
                  <span>
                    {task.label} <span className="count">{formatDuration(task.hours)}</span>
                  </span>
                </label>
              ))}
              <label className={taskId === CUSTOM ? "chip chip-on" : "chip"}>
                <input
                  type="radio"
                  name="task"
                  value={CUSTOM}
                  checked={taskId === CUSTOM}
                  onChange={() => setTaskId(CUSTOM)}
                />
                <span>Custom</span>
              </label>
              {taskId === CUSTOM && (
                <div className="field custom-field">
                  <label htmlFor={customId}>Custom duration (hours)</label>
                  <input
                    id={customId}
                    type="number"
                    inputMode="decimal"
                    min={0.5}
                    max={24}
                    step={0.5}
                    value={customInput}
                    aria-describedby={customHintId}
                    aria-invalid={customHours === null}
                    onChange={(e) => setCustomInput(e.target.value)}
                  />
                  <p id={customHintId} className={customHours === null ? "error small" : "muted small"}>
                    {customHours === null
                      ? "Enter a duration between 0.5 and 24 hours, in steps of 0.5."
                      : "From 0.5 to 24 hours, in steps of 0.5."}
                  </p>
                </div>
              )}
            </fieldset>

            <form className="field postcode" onSubmit={applyPostcode} noValidate>
              <label htmlFor={postcodeId}>Postcode district (optional)</label>
              <div className="inline">
                <input
                  id={postcodeId}
                  type="text"
                  autoComplete="postal-code"
                  placeholder="e.g. M1"
                  value={outcodeInput}
                  aria-describedby={postcodeError ? `${postcodeHintId} ${postcodeErrorId}` : postcodeHintId}
                  aria-invalid={postcodeError !== null}
                  onChange={(e) => setOutcodeInput(e.target.value)}
                />
                <button type="submit" className="btn">
                  Use postcode
                </button>
                {area.kind === "postcode" && (
                  <button type="button" className="btn btn-secondary" onClick={useGreatBritain}>
                    Great Britain
                  </button>
                )}
              </div>
              <p id={postcodeHintId} className="muted small">
                Leave empty for the Great Britain average, or enter a district to use your regional forecast.
              </p>
              {postcodeError && (
                <p id={postcodeErrorId} className="error small">
                  {postcodeError}
                </p>
              )}
            </form>
          </div>
        </section>

        <section className="panel results" id="results" tabIndex={-1} aria-labelledby="results-heading">
          <h2 id="results-heading">Cleanest window</h2>
          <p className="visually-hidden" role="status" aria-live="polite">
            {announcement}
          </p>

          {status === "loading" && (
            <p className="notice" aria-hidden="true">
              Loading the forecast…
            </p>
          )}

          {status === "error" && (
            <div className="notice notice-error">
              <p>{error}</p>
              <div className="inline">
                <button type="button" className="btn" onClick={() => void load(area)}>
                  Try again
                </button>
                {area.kind === "postcode" && (
                  <button type="button" className="btn btn-secondary" onClick={useGreatBritain}>
                    Show Great Britain instead
                  </button>
                )}
              </div>
            </div>
          )}

          {status === "ready" && periods.length === 0 && (
            <div className="notice">
              <p>The Carbon Intensity API returned no forecast for the next 48 hours. Try again in a few minutes.</p>
              <button type="button" className="btn" onClick={() => void load(area)}>
                Refresh
              </button>
            </div>
          )}

          {status === "ready" && periods.length > 0 && hours === null && (
            <p className="notice">Enter a valid custom duration to see the cleanest window.</p>
          )}

          {status === "ready" && periods.length > 0 && hours !== null && !best && (
            <p className="notice">
              No complete {durationText} window was found: the forecast is shorter than that, or it has gaps.
            </p>
          )}

          {status === "ready" && best && search && (
            <div className="result-grid">
              <div className="result-main">
                <p className="result-time">
                  <time dateTime={best.from}>{formatUkRange(best.from, best.to)}</time>
                </p>
                <p className="muted">
                  Best {durationText} to run your task in {areaLabel}.
                </p>
              </div>
              <dl className="stats">
                <div>
                  <dt>Average in this window</dt>
                  <dd>
                    {round1(best.average)} <span className="unit">gCO2/kWh</span>
                  </dd>
                </div>
                {search.earliest && (
                  <div>
                    <dt>Starting now ({formatUkTime(search.earliest.from)})</dt>
                    <dd>
                      {round1(search.earliest.average)} <span className="unit">gCO2/kWh</span>
                    </dd>
                  </div>
                )}
                {saving !== null && (
                  <div>
                    <dt>Lower than starting now</dt>
                    <dd>{saving < 0.05 ? "0%" : `${Math.round(saving)}%`}</dd>
                  </div>
                )}
              </dl>
              {ties > 1 && (
                <div className="muted small ties">
                  <p>
                    {ties} windows tie for the lowest average. Showing the earliest
                    {ties > MAX_LISTED_TIES ? "; the others overlap it or each other." : ":"}
                  </p>
                  {ties <= MAX_LISTED_TIES && (
                    <ul>
                      {search.best.slice(1).map((w) => (
                        <li key={w.from}>{formatUkRange(w.from, w.to)}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {status === "ready" && periods.length > 0 && (
          <section className="panel forecast" aria-labelledby="forecast-heading">
            <div className="section-head">
              <h2 id="forecast-heading">48-hour forecast</h2>
              <button
                type="button"
                className="btn btn-secondary"
                aria-expanded={showTable}
                aria-controls="forecast-table"
                onClick={() => setShowTable((v) => !v)}
              >
                {showTable ? "Hide data table" : "Show data table"}
              </button>
            </div>
            <ForecastChart
              periods={periods}
              highlight={best ? { startIndex: best.startIndex, endIndex: best.endIndex } : null}
              description={chartDescription}
            />
            <p className="muted small scroll-hint">On a small screen, scroll the chart sideways to see all 48 hours.</p>
            <ul className="legend" aria-label="Chart legend">
              <li>
                <span className="swatch swatch-forecast" aria-hidden="true" /> Forecast intensity
              </li>
              <li>
                <span className="swatch swatch-best" aria-hidden="true" /> Cleanest window
              </li>
            </ul>
            <div id="forecast-table" hidden={!showTable}>
              <ForecastTable
                periods={periods}
                highlight={best ? { startIndex: best.startIndex, endIndex: best.endIndex } : null}
              />
            </div>
            {data && (
              <p className="muted small">
                Forecast loaded at {formatUkTime(data.loadedAt)} {ukZoneName(data.loadedAt)}.{" "}
                <button type="button" className="link-btn" onClick={() => void load(area)}>
                  Refresh
                </button>
              </p>
            )}
          </section>
        )}

        <section className="panel" aria-labelledby="how-heading">
          <h2 id="how-heading">How the cleanest window is found</h2>
          <ol className="steps">
            <li>The forecast is a list of half-hour periods, 96 of them for 48 hours.</li>
            <li>Your duration becomes a number of half-hour slots: 3 hours is 6 slots.</li>
            <li>
              A window of that many slots slides across the forecast one slot at a time, and the average intensity of
              each position is kept as a running sum, so the scan is linear.
            </li>
            <li>Windows with a missing value or a gap in the timeline are skipped, and periods already over are ignored.</li>
            <li>The window with the lowest average wins. If several tie, all are kept and the earliest is shown first.</li>
          </ol>
        </section>

        <footer className="footer muted small">
          <p>
            Data: <a href={DATA_URL}>Carbon Intensity API for Great Britain</a>, National Grid ESO (National Energy
            System Operator), licensed under{" "}
            <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Forecasts are indicative and can
            change. This is not advice from the grid operator.
          </p>
          <p>
            Code: <a href={SOURCE_URL}>GitHub</a> · MIT licence
          </p>
        </footer>
      </div>
    </>
  );
}
