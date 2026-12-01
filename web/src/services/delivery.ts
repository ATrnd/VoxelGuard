/**
 * Collecting a delivery by asking our server.
 *
 * The game core says "collect this order" and knows nothing more. This is the
 * first real implementation of that: a `POST` to the server's `/delivery`,
 * which answers out of the report it already bought when the order was paid
 * for. **Nothing here buys anything** — the purchase happened at payment time,
 * which is also the only moment it could have happened.
 *
 * **It never throws.** Every way of not getting an answer becomes a failure
 * with a reason, because the core's result type has exactly two cases and a
 * delivery that did not arrive is one of them.
 *
 * **This is where the server's relative paths become handles.** The server
 * answers where each form is relative to itself, because it is never told its
 * own public address; this module knows that address, so it resolves them here
 * and hands the core something a browser can open. That is the one piece of
 * interpretation anybody does, and it belongs in the layer that knows where the
 * server is — see `agent-delivery`'s `design.md`.
 *
 * See openspec/changes/agent-delivery/specs/server-runtime/spec.md.
 */

import type { DeliveryAnswer, ServedDelivery } from '@voxel-guard/shared-types';

import type { Delivery, DeliveryPort, DeliveryResult, OrderRef } from '../game/index';

/** Short, written here, and never built from a response body. */
const REASONS = {
  unreachable: 'the delivery service could not be reached',
  timedOut: 'the delivery service did not answer in time',
  problem: 'the delivery service reported a problem',
  rejected: 'the delivery request was rejected',
  unexpected: 'the delivery service answered with something unexpected',
} as const;

export type DeliveryPortSettings = {
  /** Where the server is. Passed in, so this module reads no environment. */
  readonly serverUrl: string;
  readonly timeoutMs: number;
};

function failed(reason: string): DeliveryResult {
  return { outcome: 'failed', reason };
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Turn a reply into an answer, or `null` for "that was not an answer".
 *
 * Strict in the same way the payment port is, and for the same reason: the
 * server is ours but not necessarily the version this expects. The shapes are
 * checked rather than repaired — a `delivered` missing either form is refused
 * rather than filled in, because a handle that is the empty string is a link
 * to nowhere and the player would find that out by clicking it.
 */
export function asDeliveryAnswer(body: unknown): DeliveryAnswer | null {
  if (!isRecord(body)) {
    return null;
  }

  const outcome = body['outcome'];

  if (outcome === 'delivered') {
    const delivery = body['delivery'];
    if (!isRecord(delivery)) {
      return null;
    }

    const deliveryRef = delivery['deliveryRef'];
    const viewPath = delivery['viewPath'];
    const downloadPath = delivery['downloadPath'];

    return typeof deliveryRef === 'string' &&
      deliveryRef !== '' &&
      typeof viewPath === 'string' &&
      viewPath !== '' &&
      typeof downloadPath === 'string' &&
      downloadPath !== ''
      ? { outcome: 'delivered', delivery: { deliveryRef, viewPath, downloadPath } }
      : null;
  }

  if (outcome === 'failed') {
    const reason = body['reason'];
    return typeof reason === 'string' ? { outcome: 'failed', reason } : null;
  }

  return null;
}

/**
 * Resolve one of the server's paths against where the server actually is.
 *
 * `new URL` rather than concatenation, so a `serverUrl` with or without a
 * trailing slash resolves the same way and a path cannot accidentally be
 * appended to another path.
 */
function resolveAgainst(serverUrl: string, path: string): string {
  return new URL(path, serverUrl).toString();
}

/**
 * What the game is told about a server answer.
 *
 * The only change is the one above: paths become handles. Nothing else is
 * translated, because the core's two cases and the server's two cases are the
 * same two cases.
 */
export function asDeliveryResult(serverUrl: string, answer: DeliveryAnswer): DeliveryResult {
  if (answer.outcome === 'failed') {
    return failed(answer.reason);
  }

  const served: ServedDelivery = answer.delivery;
  const delivery: Delivery = {
    deliveryRef: served.deliveryRef,
    viewHandle: resolveAgainst(serverUrl, served.viewPath),
    downloadHandle: resolveAgainst(serverUrl, served.downloadPath),
  };

  return { outcome: 'delivered', delivery };
}

export function createDeliveryPort(settings: DeliveryPortSettings): DeliveryPort {
  return {
    collect: async (order: OrderRef): Promise<DeliveryResult> => {
      let response: Response;
      try {
        response = await fetch(`${settings.serverUrl}/delivery`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          // The order and nothing else. What was bought and what it cost were
          // settled when the payment was made; restating any of it here would
          // be offering the server a chance to be told what it holds.
          body: JSON.stringify({ order }),
          signal: AbortSignal.timeout(settings.timeoutMs),
        });
      } catch (error) {
        const timedOut = error instanceof Error && error.name === 'TimeoutError';
        return failed(timedOut ? REASONS.timedOut : REASONS.unreachable);
      }

      const body = await readJson(response);

      if (response.status === 400) {
        // We sent something the endpoint refuses. Reported where a developer
        // will see it, because a silent 400 looks like flaky delivery forever.
        const detail =
          isRecord(body) && typeof body['error'] === 'string' ? body['error'] : 'no reason given';
        console.error(
          `[voxel-guard] the delivery request was rejected by the server (400): ${detail}`,
        );
        return failed(REASONS.rejected);
      }

      if (!response.ok) {
        return failed(REASONS.problem);
      }

      const answer = asDeliveryAnswer(body);
      return answer === null
        ? failed(REASONS.unexpected)
        : asDeliveryResult(settings.serverUrl, answer);
    },
  };
}
