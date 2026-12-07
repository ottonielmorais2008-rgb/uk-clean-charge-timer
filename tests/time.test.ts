import { describe, expect, it } from "vitest";
import { formatUkRange, formatUkTime, parseApiTime, toApiQueryTime, ukDayKey, ukZoneName } from "../src/lib/time";

describe("UK time formatting", () => {
  it("parses the API timestamp without seconds", () => {
    expect(parseApiTime("2026-12-07T20:00Z").toISOString()).toBe("2026-12-07T20:00:00.000Z");
  });

  it("rejects invalid timestamps", () => {
    expect(() => parseApiTime("not a date")).toThrow();
  });

  it("shows winter time as GMT", () => {
    expect(formatUkTime("2026-12-07T20:00Z")).toBe("20:00");
    expect(ukZoneName("2026-12-07T20:00Z")).toBe("GMT");
  });

  it("shows summer time as BST, one hour ahead of UTC", () => {
    expect(formatUkTime("2026-07-07T20:00Z")).toBe("21:00");
    expect(ukZoneName("2026-07-07T20:00Z")).toBe("BST");
  });

  it("handles the spring clock change (29 March 2026, 01:00 UTC)", () => {
    expect(formatUkTime("2026-03-29T00:30Z")).toBe("00:30");
    expect(ukZoneName("2026-03-29T00:30Z")).toBe("GMT");
    expect(formatUkTime("2026-03-29T01:00Z")).toBe("02:00");
    expect(ukZoneName("2026-03-29T01:00Z")).toBe("BST");
  });

  it("handles the autumn clock change (25 October 2026, 01:00 UTC)", () => {
    expect(formatUkTime("2026-10-25T00:30Z")).toBe("01:30");
    expect(ukZoneName("2026-10-25T00:30Z")).toBe("BST");
    expect(formatUkTime("2026-10-25T01:00Z")).toBe("01:00");
    expect(ukZoneName("2026-10-25T01:00Z")).toBe("GMT");
  });

  it("uses the UK calendar day, not the UTC day", () => {
    // 23:30 UTC in summer is 00:30 BST the next day.
    expect(ukDayKey("2026-07-07T23:30Z")).toBe("2026-07-08");
  });

  it("formats a range within one day", () => {
    expect(formatUkRange("2026-12-08T01:00Z", "2026-12-08T04:00Z")).toBe("Tue 8 Dec, 01:00 to 04:00 GMT");
  });

  it("repeats the day when a range crosses midnight", () => {
    expect(formatUkRange("2026-12-07T23:00Z", "2026-12-08T02:00Z")).toBe("Mon 7 Dec, 23:00 to Tue 8 Dec, 02:00 GMT");
  });

  it("names both zones when the clocks change inside the range", () => {
    expect(formatUkRange("2026-03-29T00:00Z", "2026-03-29T03:00Z")).toBe("Sun 29 Mar, 00:00 GMT to 04:00 BST");
  });

  it("builds the API query time without seconds or milliseconds", () => {
    expect(toApiQueryTime(new Date("2026-12-07T20:17:45.123Z"))).toBe("2026-12-07T20:17Z");
  });
});
