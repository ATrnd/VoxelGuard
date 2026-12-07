/**
 * The development harness's page, and nothing else.
 *
 * `dev.html` is its own document so that the game page can have the root URL
 * while the harness keeps a plain, undecorated page to mount into —
 * `openspec/specs/dev-round-page/spec.md` requires both, and one document
 * cannot be both plain and the game's.
 *
 * This file renders nothing. Whether the harness appears is still the marker's
 * decision, read inside `dev/index.ts`: without `?dev-round` the page stays
 * empty, which is why there is no placeholder here to leave behind.
 *
 * It is the one module that may import `dev`, and only in development:
 * `eslint.config.mjs` puts it in `dev-entry` for that reason, and
 * Vite replaces `import.meta.env.DEV` with `false` in a production build, so the
 * dynamic import below is tree-shaken out of the bundle entirely. That is what
 * keeps the harness out of what players receive even though `dev.html` is built.
 */

if (import.meta.env.DEV) {
  void import('./dev/index');
}
