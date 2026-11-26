/**
 * Nominal typing for the shared vocabulary.
 *
 * Deliberately separate from `web/src/shared`'s identical helper: `shared` is
 * the layer that imports nothing, and it should not start depending on a
 * package for four lines of type.
 *
 * The consequence to know about: two `unique symbol` declarations produce two
 * incompatible brands, so **an id must be branded in exactly one place.** The
 * ids here are not declared in `web/src/shared` or `web/src/game`, and theirs
 * are not declared here. Keep it that way.
 */

declare const brand: unique symbol;

/**
 * Nominal wrapper: two `Branded` types never accept each other's values, even
 * when their underlying types are identical. The brand is phantom — it exists
 * only at compile time, so a branded string stays a plain string at runtime.
 */
export type Branded<TBase, TTag extends string> = TBase & { readonly [brand]: TTag };
