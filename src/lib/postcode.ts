/**
 * UK outward codes ("postcode areas" plus district), e.g. M1, SW1A, EC1A, B33, CR2, DN55, W1A.
 * Letters I are not used as the first letter; Q, V and X are not used as the first letter either.
 */
const OUTCODE = /^[A-PR-UWYZ][A-HK-Y]?\d[A-HJKMNPR-Y\d]?$/;

/** Normalises user input: trims, upper-cases, drops spaces. If a full postcode is typed, keeps the outward part. */
export function normaliseOutcode(input: string): string {
  const compact = input.toUpperCase().replace(/\s+/g, "");
  // A full postcode ends with a digit and two letters (the inward code).
  const full = /^(.+?)\d[A-Z]{2}$/.exec(compact);
  if (full && compact.length >= 5) return full[1];
  return compact;
}

export function isValidOutcode(outcode: string): boolean {
  return OUTCODE.test(outcode);
}
