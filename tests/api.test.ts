import { describe, expect, it, vi } from "vitest";
import { ApiError, currentUrl, fetchCurrent, fetchForecast, forecastUrl, normaliseIndex } from "../src/lib/api";
import nationalForecast from "./fixtures/national-fw48h.json";
import regionalForecast from "./fixtures/regional-fw48h-M1.json";
import nationalCurrent from "./fixtures/national-current.json";
import regionalCurrent from "./fixtures/regional-current-M1.json";

const NOW = new Date("2026-12-07T20:17:00Z");

function json(body: unknown, status = 200): Response {
  return new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("URLs", () => {
  it("builds the national 48-hour forecast URL", () => {
    expect(forecastUrl({ kind: "gb" }, NOW)).toBe("https://api.carbonintensity.org.uk/intensity/2026-12-07T20:17Z/fw48h");
  });

  it("builds the regional postcode forecast URL", () => {
    expect(forecastUrl({ kind: "postcode", outcode: "M1" }, NOW)).toBe(
      "https://api.carbonintensity.org.uk/regional/intensity/2026-12-07T20:17Z/fw48h/postcode/M1",
    );
  });

  it("builds the current intensity URLs", () => {
    expect(currentUrl({ kind: "gb" })).toBe("https://api.carbonintensity.org.uk/intensity");
    expect(currentUrl({ kind: "postcode", outcode: "SW1A" })).toBe(
      "https://api.carbonintensity.org.uk/regional/postcode/SW1A",
    );
  });
});

describe("normaliseIndex", () => {
  it("normalises spacing and case", () => {
    expect(normaliseIndex("veryhigh")).toBe("very high");
    expect(normaliseIndex("Very Low")).toBe("very low");
    expect(normaliseIndex("moderate")).toBe("moderate");
  });

  it("returns null for unknown values", () => {
    expect(normaliseIndex("extreme")).toBeNull();
    expect(normaliseIndex(3)).toBeNull();
  });
});

describe("fetchForecast", () => {
  it("parses the captured national forecast (96 half-hour periods)", async () => {
    const fetchFn = vi.fn(async () => json(nationalForecast));
    const result = await fetchForecast({ kind: "gb" }, NOW, fetchFn);
    expect(result.periods).toHaveLength(96);
    expect(result.regionName).toBeNull();
    expect(result.periods[0].from).toMatch(/Z$/);
    expect(typeof result.periods[0].forecast).toBe("number");
    expect(fetchFn).toHaveBeenCalledWith(
      "https://api.carbonintensity.org.uk/intensity/2026-12-07T20:17Z/fw48h",
      expect.anything(),
    );
  });

  it("parses the captured regional forecast and its region name", async () => {
    const fetchFn = vi.fn(async () => json(regionalForecast));
    const result = await fetchForecast({ kind: "postcode", outcode: "M1" }, NOW, fetchFn);
    expect(result.periods).toHaveLength(96);
    expect(result.regionName).toBe("North West England");
  });

  it("treats a null body for a postcode as not covered", async () => {
    const fetchFn = vi.fn(async () => json("null"));
    await expect(fetchForecast({ kind: "postcode", outcode: "BT1" }, NOW, fetchFn)).rejects.toMatchObject({
      kind: "not-found",
    });
  });

  it("returns an empty list for a null national body", async () => {
    const fetchFn = vi.fn(async () => json("null"));
    await expect(fetchForecast({ kind: "gb" }, NOW, fetchFn)).resolves.toEqual({ periods: [], regionName: null });
  });

  it("reports HTTP errors", async () => {
    const fetchFn = vi.fn(async () => json({ error: { code: "500" } }, 500));
    await expect(fetchForecast({ kind: "gb" }, NOW, fetchFn)).rejects.toBeInstanceOf(ApiError);
  });

  it("reports network errors", async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(fetchForecast({ kind: "gb" }, NOW, fetchFn)).rejects.toMatchObject({ kind: "network" });
  });

  it("reports unreadable JSON", async () => {
    const fetchFn = vi.fn(async () => json("<html>"));
    await expect(fetchForecast({ kind: "gb" }, NOW, fetchFn)).rejects.toMatchObject({ kind: "invalid" });
  });

  it("drops malformed periods and sorts by time", async () => {
    const body = {
      data: [
        { from: "2026-12-07T21:00Z", to: "2026-12-07T21:30Z", intensity: { forecast: 10, index: "low" } },
        { from: "bad", to: "2026-12-07T21:30Z", intensity: { forecast: 10 } },
        { from: "2026-12-07T20:30Z", to: "2026-12-07T21:00Z", intensity: { forecast: null, index: "low" } },
      ],
    };
    const result = await fetchForecast({ kind: "gb" }, NOW, vi.fn(async () => json(body)));
    expect(result.periods.map((p) => p.forecast)).toEqual([null, 10]);
  });
});

describe("fetchCurrent", () => {
  it("reads the national current period with actual and forecast", async () => {
    const current = await fetchCurrent({ kind: "gb" }, vi.fn(async () => json(nationalCurrent)));
    expect(current?.forecast).toBe(235);
    expect(current?.actual).toBe(232);
    expect(current?.index).toBe("very high");
  });

  it("reads the regional current period", async () => {
    const current = await fetchCurrent({ kind: "postcode", outcode: "M1" }, vi.fn(async () => json(regionalCurrent)));
    expect(current?.forecast).toBe(47);
    expect(current?.actual).toBeNull();
    expect(current?.index).toBe("low");
  });

  it("returns null when there is no data", async () => {
    await expect(fetchCurrent({ kind: "postcode", outcode: "BT1" }, vi.fn(async () => json("null")))).resolves.toBeNull();
  });
});
