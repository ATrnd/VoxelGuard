/**
 * Where the server is, and how long to wait for it.
 *
 * These were the development harness's until the player-facing page needed a
 * round of its own. Both read them from here now: a server address written
 * down twice is a configuration that can disagree with itself, and the page
 * and the harness have to talk to the same server.
 *
 * `127.0.0.1` rather than `localhost` because that is the address the server
 * binds to, and on some machines they resolve differently. The dev server is
 * pinned to port 5173 so this keeps agreeing with the server's one allowed
 * origin — see `web/vite.config.ts`.
 */

export const DEFAULT_SERVER_URL = 'http://127.0.0.1:8787';

/** Long enough for a badge check, which fetches a card over the internet. */
export const SERVER_TIMEOUT_MS = 20000;

/**
 * Longer still for a payment.
 *
 * A payment verifies the agent again, reads a balance, submits a transaction
 * and then waits for the chain to finalise it. The server has its own bounded
 * deadline for all of that; this only has to outlast it, so the browser hears
 * the answer rather than giving up first.
 */
export const PAYMENT_TIMEOUT_MS = 120000;

/**
 * The configured server address, or the default.
 *
 * The environment is read here and nowhere else, so a port that takes a URL
 * stays a function of its settings and reads no environment of its own.
 */
export function serverUrl(): string {
  const configured: unknown = import.meta.env.VITE_SERVER_URL;

  return typeof configured === 'string' && configured !== '' ? configured : DEFAULT_SERVER_URL;
}
