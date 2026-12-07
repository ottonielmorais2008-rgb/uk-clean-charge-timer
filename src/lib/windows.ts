import type { Period } from "./types";

export const SLOT_MINUTES = 30;
const SLOT_MS = SLOT_MINUTES * 60 * 1000;

export interface CleanWindow {
  /** Index of the first period in `periods`. */
  startIndex: number;
  /** Index one past the last period. */
  endIndex: number;
  from: string;
  to: string;
  /** Mean forecast intensity over the window, gCO2/kWh. */
  average: number;
}

export interface WindowSearch {
  /** Every window that ties for the lowest average, earliest first. */
  best: CleanWindow[];
  /** The window starting at the earliest period still ahead, for comparison. */
  earliest: CleanWindow | null;
  /** Number of candidate windows that were checked. */
  candidates: number;
  slots: number;
}

/** Number of half-hour slots in a duration given in hours (must be a multiple of 0.5). */
export function hoursToSlots(hours: number): number {
  const slots = Math.round(hours * 2);
  if (!Number.isFinite(hours) || hours <= 0 || Math.abs(slots - hours * 2) > 1e-9) {
    throw new RangeError("Duration must be a positive multiple of 30 minutes.");
  }
  return slots;
}

function contiguous(a: Period, b: Period): boolean {
  return new Date(b.from).getTime() - new Date(a.from).getTime() === SLOT_MS;
}

/**
 * Sliding-window search for the cleanest run of `slots` consecutive half-hour periods.
 *
 * - Keeps a running sum, so the whole forecast is scanned in O(n).
 * - Skips any window that contains a missing forecast or a gap in the timeline,
 *   so an average is never computed over incomplete data.
 * - Collects every window whose average equals the minimum (ties), earliest first.
 */
export function findCleanestWindows(periods: Period[], slots: number): WindowSearch {
  if (!Number.isInteger(slots) || slots < 1) {
    throw new RangeError("slots must be a positive integer");
  }
  const n = periods.length;
  const empty: WindowSearch = { best: [], earliest: null, candidates: 0, slots };
  if (n < slots) return empty;

  // missingUpTo[i]: missing forecasts in periods[0..i]. gapUpTo[i]: gaps between consecutive
  // periods with the later period index <= i.
  const missingUpTo: number[] = new Array<number>(n).fill(0);
  const gapUpTo: number[] = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    const prevMissing = i > 0 ? missingUpTo[i - 1] : 0;
    const prevGap = i > 0 ? gapUpTo[i - 1] : 0;
    missingUpTo[i] = prevMissing + (periods[i].forecast === null ? 1 : 0);
    gapUpTo[i] = prevGap + (i > 0 && !contiguous(periods[i - 1], periods[i]) ? 1 : 0);
  }
  const rangeSum = (prefix: number[], a: number, b: number) => prefix[b] - (a > 0 ? prefix[a - 1] : 0);

  let sum = 0;
  for (let i = 0; i < slots; i++) sum += periods[i].forecast ?? 0;

  let bestAvg = Number.POSITIVE_INFINITY;
  let best: CleanWindow[] = [];
  let earliest: CleanWindow | null = null;
  let candidates = 0;

  for (let start = 0; start + slots <= n; start++) {
    if (start > 0) {
      sum += periods[start + slots - 1].forecast ?? 0;
      sum -= periods[start - 1].forecast ?? 0;
    }
    const end = start + slots - 1;
    // Missing values inside the window, and gaps strictly inside it (later index in start+1..end).
    const bad = rangeSum(missingUpTo, start, end) + rangeSum(gapUpTo, start + 1, end);
    if (bad > 0) continue;
    candidates++;
    const average = sum / slots;
    const win: CleanWindow = {
      startIndex: start,
      endIndex: start + slots,
      from: periods[start].from,
      to: periods[start + slots - 1].to,
      average,
    };
    if (!earliest) earliest = win;
    // Intensities are integers, so sums are exact; compare on the sum to avoid float noise.
    if (sum < bestAvg) {
      bestAvg = sum;
      best = [win];
    } else if (sum === bestAvg) {
      best.push(win);
    }
  }
  return { best, earliest, candidates, slots };
}

/** Drops periods that ended before `now`, so only windows you can still start are suggested. */
export function upcomingPeriods(periods: Period[], now: Date): Period[] {
  const t = now.getTime();
  return periods.filter((p) => new Date(p.to).getTime() > t);
}
