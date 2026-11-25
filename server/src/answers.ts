/**
 * What the two endpoints say, as data.
 *
 * Plain objects, no request and no response: the HTTP layer serialises these.
 * So what the server reports is tested as two functions, and the HTTP layer is
 * left to be tested for only what is its own — paths, methods, headers.
 *
 * Neither answer says anything a stranger should not know: no settings, no
 * paths, no versions of our own. Both endpoints are reachable by anything that
 * can reach the loopback address, and nothing here authenticates.
 *
 * See openspec/specs/server-runtime.
 */

import type { ChainClient, ChainStatus } from './chain.js';
import type { Network, Settings } from './config.js';

export type HealthAnswer = {
  readonly up: true;
  /** Which network the server was configured for. One the project knows. */
  readonly network: Network;
};

export type StatusAnswer = HealthAnswer & {
  readonly chain: ChainStatus;
};

/** The server is running, and this is the network it is pointed at. */
export function health(settings: Settings): HealthAnswer {
  return { up: true, network: settings.network };
}

/**
 * The health answer, plus one read-only look at the chain.
 *
 * Nothing is remembered between calls: an outage leaves no mark, so the next
 * answer reports what is true then rather than what was true before.
 */
export async function status(settings: Settings, chain: ChainClient): Promise<StatusAnswer> {
  return { ...health(settings), chain: await chain.check() };
}
