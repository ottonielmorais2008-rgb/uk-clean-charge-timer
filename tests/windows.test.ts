import { describe, expect, it } from "vitest";
import { findCleanestWindows, hoursToSlots, upcomingPeriods } from "../src/lib/windows";
import type { Period } from "../src/lib/types";

const START = Date.UTC(2026, 11, 7, 0, 0);
const HALF_HOUR = 30 * 60 * 1000;

function series(values: (number | null)[], startMs = START): Period[] {
  return values.map((forecast, i) => ({
    from: new Date(startMs + i * HALF_HOUR).toISOString(),
    to: new Date(startMs + (i + 1) * HALF_HOUR).toISOString(),
    forecast,
    index: null,
  }));
}

/** Brute force reference: checks every window independently. */
function bruteForce(periods: Period[], slots: number): number[] {
  const starts: number[] = [];
  let best = Infinity;
  for (let s = 0; s + slots <= periods.length; s++) {
    const slice = periods.slice(s, s + slots);
    let ok = true;
    let sum = 0;
    for (let k = 0; k < slice.length; k++) {
      if (slice[k].forecast === null) ok = false;
      if (k > 0 && new Date(slice[k].from).getTime() - new Date(slice[k - 1].from).getTime() !== HALF_HOUR) ok = false;
      sum += slice[k].forecast ?? 0;
    }
    if (!ok) continue;
    if (sum < best) {
      best = sum;
      starts.length = 0;
      starts.push(s);
    } else if (sum === best) {
      starts.push(s);
    }
  }
  return starts;
}

describe("hoursToSlots", () => {
  it("converts hours to half-hour slots", () => {
    expect(hoursToSlots(0.5)).toBe(1);
    expect(hoursToSlots(2)).toBe(4);
    expect(hoursToSlots(3)).toBe(6);
  });

  it("rejects zero, negative and non half-hour durations", () => {
    expect(() => hoursToSlots(0)).toThrow(RangeError);
    expect(() => hoursToSlots(-1)).toThrow(RangeError);
    expect(() => hoursToSlots(1.25)).toThrow(RangeError);
  });
});

describe("findCleanestWindows", () => {
  it("finds the lowest-average window", () => {
    const periods = series([200, 180, 100, 90, 95, 150, 220]);
    const result = findCleanestWindows(periods, 3);
    expect(result.best).toHaveLength(1);
    expect(result.best[0].startIndex).toBe(2);
    expect(result.best[0].average).toBeCloseTo((100 + 90 + 95) / 3);
    expect(result.best[0].from).toBe(periods[2].from);
    expect(result.best[0].to).toBe(periods[4].to);
  });

  it("returns every tied window, earliest first", () => {
    const periods = series([50, 50, 200, 50, 50, 300, 50, 50]);
    const result = findCleanestWindows(periods, 2);
    expect(result.best.map((w) => w.startIndex)).toEqual([0, 3, 6]);
    expect(result.best.every((w) => w.average === 50)).toBe(true);
  });

  it("reports the earliest valid window for comparison", () => {
    const periods = series([300, 250, 100, 80]);
    const result = findCleanestWindows(periods, 2);
    expect(result.earliest?.startIndex).toBe(0);
    expect(result.earliest?.average).toBe(275);
  });

  it("skips windows that contain a missing forecast", () => {
    const periods = series([100, null, 10, 200, 210]);
    const result = findCleanestWindows(periods, 2);
    // Windows at 0 and 1 contain the missing value; 10 + 200 beats 200 + 210.
    expect(result.best.map((w) => w.startIndex)).toEqual([2]);
    expect(result.candidates).toBe(2);
  });

  it("skips windows that cross a gap in the timeline", () => {
    const a = series([100, 100]);
    const b = series([20, 20], START + 5 * HALF_HOUR);
    const result = findCleanestWindows([...a, ...b], 2);
    expect(result.best.map((w) => w.startIndex)).toEqual([2]);
    expect(result.candidates).toBe(2);
  });

  it("handles a one-slot window", () => {
    const periods = series([90, null, 30, 40]);
    const result = findCleanestWindows(periods, 1);
    expect(result.best.map((w) => w.startIndex)).toEqual([2]);
  });

  it("returns nothing when the duration is longer than the forecast", () => {
    const result = findCleanestWindows(series([10, 20]), 3);
    expect(result.best).toEqual([]);
    expect(result.earliest).toBeNull();
  });

  it("returns nothing for an empty forecast", () => {
    expect(findCleanestWindows([], 2).best).toEqual([]);
  });

  it("returns nothing when every window has a gap or missing value", () => {
    expect(findCleanestWindows(series([null, null, null]), 2).best).toEqual([]);
  });

  it("rejects invalid slot counts", () => {
    expect(() => findCleanestWindows(series([1]), 0)).toThrow(RangeError);
    expect(() => findCleanestWindows(series([1]), 1.5)).toThrow(RangeError);
  });

  it("matches a brute-force search on random data with gaps and missing values", () => {
    let seed = 42;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (let run = 0; run < 200; run++) {
      const n = 1 + Math.floor(rand() * 40);
      const periods: Period[] = [];
      let t = START;
      for (let i = 0; i < n; i++) {
        if (i > 0 && rand() < 0.08) t += HALF_HOUR; // gap
        const forecast = rand() < 0.08 ? null : Math.floor(rand() * 30) * 10;
        periods.push({
          from: new Date(t).toISOString(),
          to: new Date(t + HALF_HOUR).toISOString(),
          forecast,
          index: null,
        });
        t += HALF_HOUR;
      }
      const slots = 1 + Math.floor(rand() * 8);
      const got = findCleanestWindows(periods, slots).best.map((w) => w.startIndex);
      expect(got).toEqual(bruteForce(periods, slots));
    }
  });
});

describe("upcomingPeriods", () => {
  it("drops periods that have already ended", () => {
    const periods = series([1, 2, 3, 4]);
    const now = new Date(START + 2 * HALF_HOUR + 5 * 60 * 1000);
    expect(upcomingPeriods(periods, now)).toHaveLength(2);
  });

  it("keeps the period in progress", () => {
    const periods = series([1, 2]);
    const now = new Date(START + 10 * 60 * 1000);
    expect(upcomingPeriods(periods, now)).toHaveLength(2);
  });
});
