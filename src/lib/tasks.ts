export interface TaskPreset {
  id: string;
  label: string;
  hours: number;
}

export const TASK_PRESETS: TaskPreset[] = [
  { id: "dishwasher", label: "Dishwasher", hours: 1.5 },
  { id: "washing", label: "Washing machine", hours: 2 },
  { id: "ev", label: "EV charge", hours: 3 },
  { id: "ev-long", label: "EV charge (long)", hours: 6 },
];

export const MIN_HOURS = 0.5;
export const MAX_HOURS = 24;

/** Parses a custom duration in hours; must be between 0.5 and 24 in steps of 0.5. */
export function parseCustomHours(input: string): number | null {
  const value = Number(input.replace(",", "."));
  if (!Number.isFinite(value) || value < MIN_HOURS || value > MAX_HOURS) return null;
  if (Math.abs(value * 2 - Math.round(value * 2)) > 1e-9) return null;
  return value;
}

export function formatDuration(hours: number): string {
  const whole = Math.floor(hours);
  const half = hours - whole >= 0.5;
  if (whole === 0) return "30 minutes";
  const h = `${whole} hour${whole === 1 ? "" : "s"}`;
  return half ? `${h} 30 minutes` : h;
}
