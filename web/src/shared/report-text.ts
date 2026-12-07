/**
 * What reading a bought report's text answers.
 *
 * Here rather than in `services` or in `ui` because both ends need it and
 * neither may import the other: `ui` is allowed `ui`, `game`, `assets` and
 * `shared` and nothing else (`eslint.config.mjs`), which is what keeps a panel
 * from quietly learning where the server is. The panel is handed a reader; the
 * reader is built in `services` and wired at the page's entry.
 *
 * It is **not** in `game`, and that is deliberate: `round-runtime`'s own
 * requirement says a delivery's handles are addresses on this machine rather
 * than part of what happened, so the game core must not gain a type that reads
 * one.
 *
 * Two cases, never an exception. "We could not load it" is a thing the panel
 * has to draw, so it arrives as a value — see
 * `openspec/changes/delivery-panel/specs/delivery-panel/spec.md`, "Couldn't
 * load".
 */

export type ReportTextResult =
  | { readonly markdown: string }
  /** Short, player-facing, and written by whoever could not read the report. */
  | { readonly failed: string };

export type ReportTextPort = {
  /**
   * Read the report behind one delivery's view handle.
   *
   * The handle is a string that arrived over the network, so an implementation
   * is expected to decide whether it will fetch it at all.
   */
  readonly read: (handle: string) => Promise<ReportTextResult>;
};

/** True when a result carries the report rather than a failure. */
export function hasMarkdown(result: ReportTextResult): result is { readonly markdown: string } {
  return 'markdown' in result;
}
