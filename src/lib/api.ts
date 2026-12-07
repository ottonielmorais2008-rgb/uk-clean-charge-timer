import { toApiQueryTime } from "./time";
import type { Area, CurrentIntensity, ForecastResult, IntensityIndex, Period } from "./types";
import { INDEXES } from "./types";

export const API_BASE = "https://api.carbonintensity.org.uk";

export class ApiError extends Error {
  readonly kind: "network" | "http" | "not-found" | "invalid";

  constructor(kind: ApiError["kind"], message: string) {
    super(message);
    this.name = "ApiError";
    this.kind = kind;
  }
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export function forecastUrl(area: Area, now: Date): string {
  const from = toApiQueryTime(now);
  return area.kind === "gb"
    ? `${API_BASE}/intensity/${from}/fw48h`
    : `${API_BASE}/regional/intensity/${from}/fw48h/postcode/${encodeURIComponent(area.outcode)}`;
}

export function currentUrl(area: Area): string {
  return area.kind === "gb"
    ? `${API_BASE}/intensity`
    : `${API_BASE}/regional/postcode/${encodeURIComponent(area.outcode)}`;
}

/** Normalises "veryhigh" / "Very High" to "very high"; unknown values become null. */
export function normaliseIndex(value: unknown): IntensityIndex | null {
  if (typeof value !== "string") return null;
  const v = value.toLowerCase().replace(/\s+/g, " ").trim().replace(/^very ?/, "very ");
  return (INDEXES as readonly string[]).includes(v) ? (v as IntensityIndex) : null;
}

function toNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function normaliseTimestamp(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function parsePeriod(raw: unknown): Period | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const from = normaliseTimestamp(r.from);
  const to = normaliseTimestamp(r.to);
  if (!from || !to) return null;
  const intensity = (r.intensity ?? {}) as Record<string, unknown>;
  return {
    from,
    to,
    forecast: toNumber(intensity.forecast),
    index: normaliseIndex(intensity.index),
  };
}

function parsePeriods(list: unknown): Period[] {
  if (!Array.isArray(list)) return [];
  return list
    .map(parsePeriod)
    .filter((p): p is Period => p !== null)
    .sort((a, b) => a.from.localeCompare(b.from));
}

async function getJson(url: string, fetchFn: FetchLike, signal?: AbortSignal): Promise<unknown> {
  let response: Response;
  try {
    response = await fetchFn(url, { signal, headers: { Accept: "application/json" } });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError("network", "Could not reach the Carbon Intensity API. Check your connection and try again.");
  }
  if (response.status === 404) {
    throw new ApiError("not-found", "The Carbon Intensity API has no data for this request.");
  }
  if (!response.ok) {
    throw new ApiError("http", `The Carbon Intensity API answered with an error (HTTP ${response.status}).`);
  }
  const text = await response.text();
  if (text.trim() === "" || text.trim() === "null") return null;
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError("invalid", "The Carbon Intensity API returned data that could not be read.");
  }
}

/** Reads the 48-hour forecast for Great Britain or for the region of a postcode outcode. */
export async function fetchForecast(
  area: Area,
  now: Date,
  fetchFn: FetchLike = fetch,
  signal?: AbortSignal,
): Promise<ForecastResult> {
  const body = await getJson(forecastUrl(area, now), fetchFn, signal);
  if (body === null) {
    if (area.kind === "postcode") {
      throw new ApiError(
        "not-found",
        `No regional forecast for "${area.outcode}". The regional data covers Great Britain only, so Northern Ireland and the Channel Islands are not included.`,
      );
    }
    return { periods: [], regionName: null };
  }
  const data = (body as { data?: unknown }).data;
  if (area.kind === "gb") {
    return { periods: parsePeriods(data), regionName: null };
  }
  const region = (data ?? {}) as Record<string, unknown>;
  const regionName = typeof region.shortname === "string" ? region.shortname : null;
  return { periods: parsePeriods(region.data), regionName };
}

/** Reads the intensity of the current half-hour period. Returns null when there is no data. */
export async function fetchCurrent(
  area: Area,
  fetchFn: FetchLike = fetch,
  signal?: AbortSignal,
): Promise<CurrentIntensity | null> {
  const body = await getJson(currentUrl(area), fetchFn, signal);
  if (body === null) return null;
  let list = (body as { data?: unknown }).data;
  if (area.kind === "postcode" && Array.isArray(list)) {
    list = (list[0] as Record<string, unknown> | undefined)?.data;
  }
  const first = Array.isArray(list) ? list[0] : undefined;
  const period = parsePeriod(first);
  if (!period) return null;
  const intensity = ((first as Record<string, unknown>).intensity ?? {}) as Record<string, unknown>;
  return { ...period, actual: toNumber(intensity.actual) };
}
