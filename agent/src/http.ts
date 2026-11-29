/**
 * Where the agent listens, and the one path it sells.
 *
 * **The address is a constant, not a setting.** The agent is one of three local
 * processes in a payment conversation that is unauthenticated: it is loopback
 * because there is nothing on it that should be reachable from a network, and a
 * setting is how that becomes reachable by accident. The server's own
 * `http.ts` makes the same choice for the same reason.
 *
 * See openspec/changes/merchant-agent/specs/merchant-agent/spec.md.
 */

import type { Server } from 'node:http';

/** The only address the agent binds to. Deliberately not configurable. */
export const LISTEN_ADDRESS = '127.0.0.1';

/**
 * The path the paid resource lives at.
 *
 * This string is the one piece of vocabulary the agent and the server must
 * agree on that is not a shared type — the server builds the URL it buys from,
 * and the agent decides what it serves. It cannot be shared as a constant:
 * `shared-types` ships no JavaScript, and the agent may not import the server.
 *
 * Disagreement is loud rather than silent, which is why a duplicated literal is
 * tolerable here: the agent answers `404` for a path it charges nothing for, so
 * a server pointed at the wrong path is refused with "no such resource" instead
 * of paying for something.
 */
export const RESOURCE_PATH = '/report';

/** The path the agent answers questions about its own readiness on. */
export const HEALTH_PATH = '/health';

/**
 * Start a server on a port, and report the one it actually got.
 *
 * Port `0` asks the operating system for a free one, which is what the tests
 * use so that two of them running at once cannot clash. The agent proper is
 * given a real port from its settings.
 */
export async function listen(
  server: Server,
  port: number,
): Promise<{ readonly url: string; readonly close: () => Promise<void> }> {
  await new Promise<void>((resolve) => {
    server.listen(port, LISTEN_ADDRESS, resolve);
  });
  const address = server.address();
  const actual = typeof address === 'object' && address !== null ? address.port : port;

  return {
    url: `http://${LISTEN_ADDRESS}:${String(actual)}`,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => {
          resolve();
        });
      }),
  };
}
