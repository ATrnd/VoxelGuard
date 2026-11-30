/**
 * What the agent says when it comes up.
 *
 * A function rather than a `console.log` in the entry point, so the rule about
 * what may appear in it is testable. The server's `startup.ts` makes the same
 * choice for the same reason.
 *
 * **What is permitted: the port, the network, and the agent's own token id.**
 * Somebody needs the first two to use the agent, and the token id is its public
 * identity — it is in `.env.example`, it is on the chain, and an operator
 * reading this line wants to know which agent came up. No other setting's value
 * may appear, and in particular not the Anthropic key, not the facilitator URL
 * and not the agent's wallet.
 *
 * Note what the line deliberately does **not** claim: that the agent is ready.
 * It is listening, which is a different thing — `/health` is the only thing
 * that answers the readiness question, because at this moment the answer is
 * almost always no.
 */

import type { Settings } from './config.js';
import { HEALTH_PATH, LISTEN_ADDRESS } from './http.js';

export function startupLine(settings: Settings): string {
  const url = `http://${LISTEN_ADDRESS}:${String(settings.port)}`;
  return [
    `[voxel-guard/agent] listening on ${url} (${settings.network}),`,
    `selling as agent ${settings.tokenId} —`,
    `readiness at ${url}${HEALTH_PATH}`,
  ].join(' ');
}
