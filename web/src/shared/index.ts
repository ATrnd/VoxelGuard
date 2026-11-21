export const PROJECT_NAME = 'voxel-guard';

/**
 * Any value that survives being written to JSON and read back unchanged.
 *
 * Used to constrain data that must be recordable — notably game events, which
 * are destined for the hash-chained log. Deliberately narrower than
 * `structuredClone` accepts: a `Date` or `Map` would clone but would not
 * survive a JSON round trip.
 */
export type JsonValue =
  string | number | boolean | null | readonly JsonValue[] | { readonly [key: string]: JsonValue };

/** Clamp `value` into the inclusive range [`min`, `max`]. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
