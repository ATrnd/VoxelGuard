export * from './age-answer';
export * from './report-text';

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

declare const brand: unique symbol;

/**
 * Nominal wrapper: two `Branded` types never accept each other's values, even
 * when their underlying types are identical. The brand is phantom — it exists
 * only at compile time, so a branded string stays a plain string at runtime
 * and remains assignable to `string` and to {@link JsonValue}.
 */
export type Branded<TBase, TTag extends string> = TBase & { readonly [brand]: TTag };

/** Clamp `value` into the inclusive range [`min`, `max`]. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
