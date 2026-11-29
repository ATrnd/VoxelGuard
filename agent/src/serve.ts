/**
 * The agent's own listener: health always, the merchant once there is one.
 *
 * The agent owns this port, not the merchant. That is what lets it answer "I am
 * not ready" at all — a merchant that brought its own server could not exist
 * before the facilitator did, so there would be nothing listening to say so,
 * and the symptom of a forgotten process would be a connection refused with no
 * explanation attached.
 *
 * Three answers, and nothing else:
 *
 * - `/health` — ready or not, and why not. Always answers.
 * - `/report` — the merchant's, once ready. Refused with a reason until then.
 * - anything else — `404`.
 *
 * See openspec/changes/merchant-agent/specs/merchant-agent/spec.md.
 */

import { createServer, type Server } from 'node:http';

import { HEALTH_PATH, LISTEN_ADDRESS, RESOURCE_PATH } from './http.js';
import type { ReadinessKeeper } from './ready.js';

/**
 * The status the agent uses for "I exist but cannot serve this yet".
 *
 * Deliberately not `402`. A payment-required answer invites the payer to pay,
 * and being unpaid is a different problem from the seller being unable to
 * trade — different cause, different person to fix it. A payer that treated
 * these the same would sign a payment against a merchant that cannot settle it.
 */
export const NOT_READY_STATUS = 503;

export function createAgentServer(readiness: ReadinessKeeper): Server {
  return createServer((request, response) => {
    const send = (status: number, body: unknown): void => {
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(JSON.stringify(body));
    };

    // Parsed against the address the agent actually binds to, because
    // `request.url` is a path and `new URL` wants an origin to resolve it.
    const path = new URL(request.url ?? '/', `http://${LISTEN_ADDRESS}`).pathname;
    const state = readiness.state();

    if (path === HEALTH_PATH) {
      // Readiness is a `200` only when it is true. A health check that answers
      // `200` while not ready is not a health check.
      send(
        state.ready ? 200 : NOT_READY_STATUS,
        state.ready ? { ready: true } : { ready: false, reason: state.reason },
      );
      return;
    }

    if (path === RESOURCE_PATH) {
      if (!state.ready) {
        send(NOT_READY_STATUS, { error: state.reason, ready: false });
        return;
      }
      // The merchant's own handler, which owns everything from here: the `402`,
      // the requirements, the settlement. This module does not inspect it.
      state.handler(request, response);
      return;
    }

    send(404, { error: 'no such resource' });
  });
}
