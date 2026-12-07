import { describe, expect, it } from "vitest";
import { isValidOutcode, normaliseOutcode } from "../src/lib/postcode";

describe("postcode outcodes", () => {
  it.each(["M1", "SW1A", "EC1A", "B33", "CR2", "DN55", "W1A", "EH1", "G1", "L1"])("accepts %s", (code) => {
    expect(isValidOutcode(code)).toBe(true);
  });

  it.each(["", "1M", "MMM1", "M", "ZZZ", "M1 1AE", "SW1A1AA!"])("rejects %s", (code) => {
    expect(isValidOutcode(code)).toBe(false);
  });

  it("normalises case and spaces", () => {
    expect(normaliseOutcode("  sw1a ")).toBe("SW1A");
    expect(normaliseOutcode("m1")).toBe("M1");
  });

  it("keeps the outward part of a full postcode", () => {
    expect(normaliseOutcode("M1 1AE")).toBe("M1");
    expect(normaliseOutcode("sw1a 1aa")).toBe("SW1A");
    expect(normaliseOutcode("EC1A 1BB")).toBe("EC1A");
  });
});
