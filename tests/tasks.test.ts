import { describe, expect, it } from "vitest";
import { formatDuration, parseCustomHours } from "../src/lib/tasks";

describe("custom duration", () => {
  it("accepts half-hour steps between 0.5 and 24", () => {
    expect(parseCustomHours("0.5")).toBe(0.5);
    expect(parseCustomHours("3")).toBe(3);
    expect(parseCustomHours("24")).toBe(24);
    expect(parseCustomHours("2,5")).toBe(2.5);
  });

  it("rejects out-of-range and odd steps", () => {
    expect(parseCustomHours("0")).toBeNull();
    expect(parseCustomHours("25")).toBeNull();
    expect(parseCustomHours("1.25")).toBeNull();
    expect(parseCustomHours("abc")).toBeNull();
  });
});

describe("formatDuration", () => {
  it("formats hours and half hours", () => {
    expect(formatDuration(0.5)).toBe("30 minutes");
    expect(formatDuration(1)).toBe("1 hour");
    expect(formatDuration(1.5)).toBe("1 hour 30 minutes");
    expect(formatDuration(3)).toBe("3 hours");
  });
});
