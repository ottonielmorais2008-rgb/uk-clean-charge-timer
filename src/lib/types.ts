export const INDEXES = ["very low", "low", "moderate", "high", "very high"] as const;

export type IntensityIndex = (typeof INDEXES)[number];

/** One half-hour settlement period of the forecast. */
export interface Period {
  /** ISO 8601 UTC start, e.g. 2026-12-07T20:00:00.000Z */
  from: string;
  /** ISO 8601 UTC end */
  to: string;
  /** Forecast carbon intensity in gCO2/kWh, or null when the API has no value. */
  forecast: number | null;
  index: IntensityIndex | null;
}

export interface CurrentIntensity {
  from: string;
  to: string;
  forecast: number | null;
  actual: number | null;
  index: IntensityIndex | null;
}

export type Area =
  | { kind: "gb" }
  | { kind: "postcode"; outcode: string };

export interface ForecastResult {
  periods: Period[];
  /** Region name for a postcode lookup, e.g. "North West England". Null for Great Britain. */
  regionName: string | null;
}
