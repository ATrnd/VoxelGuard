/**
 * Paying an agent by asking our server.
 *
 * The game core says "pay this order, to this legit agent, this amount" and
 * knows nothing more. This is the first real implementation of that: a `POST`
 * to the server's `/pay`, which establishes the verdict again, finds the
 * agent's wallet, and moves EUDemo over x402.
 *
 * **It never throws, and it never reports a payment it did not get.** Every way
 * of not getting an answer becomes a failure with a reason — except one, which
 * matters more than the rest:
 *
 * **A payment the server reports as `pending` is never reported as failed.**
 * The money may well have moved. The port's own result type has only `paid` and
 * `failed`, so a pending payment is surfaced as a failure *of confirmation*,
 * with a reason that says so and the transaction in it. Nothing here may claim
 * the money did not move, because nothing here knows that.
 *
 * The browser holds no key and sees no account: it sends what it is paying for
 * and what it believes it costs, and the server decides everything else.
 *
 * See openspec/changes/eudemo-payment/specs/x402-payment/spec.md.
 */

import type { PaymentOutcome } from '@voxel-guard/shared-types';

import type { Amount, LegitAgent, OrderRef, PaymentPort, PaymentResult } from '../game/index';

/** Short, written here, and never built from a response body. */
const REASONS = {
  unreachable: 'the payment service could not be reached',
  timedOut: 'the payment service did not answer in time',
  problem: 'the payment service reported a problem',
  rejected: 'the payment request was rejected',
  unexpected: 'the payment service answered with something unexpected',
  noAgentToken: 'the agent claims no on-chain token, so it cannot be paid',
} as const;

export type PaymentPortSettings = {
  /** Where the server is. Passed in, so this module reads no environment. */
  readonly serverUrl: string;
  readonly timeoutMs: number;
};

function failed(reason: string): PaymentResult {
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
 * Turn a reply into an outcome, or answer `null` for "that was not an answer".
 *
 * Strict in the same way the verification port is, and for the same reason: the
 * server is ours but not necessarily the version this expects. The shapes are
 * checked rather than repaired — a `paid` with no transaction is refused, not
 * filled in, because an empty transaction cannot be confirmed later.
 */
export function asPaymentOutcome(body: unknown): PaymentOutcome | null {
  if (!isRecord(body)) {
    return null;
  }

  const outcome = body['outcome'];
  const transaction = body['transaction'];
  const reason = body['reason'];

  if (outcome === 'paid') {
    return typeof transaction === 'string' && transaction !== ''
      ? { outcome: 'paid', transaction }
      : null;
  }

  if (outcome === 'pending') {
    // A pending payment must carry its transaction, or nothing can resolve it.
    return typeof transaction === 'string' && transaction !== '' && typeof reason === 'string'
      ? { outcome: 'pending', transaction, reason }
      : null;
  }

  if (outcome === 'failed' || outcome === 'refused') {
    return typeof reason === 'string' ? { outcome, reason } : null;
  }

  return null;
}

/**
 * What the game is told about a server outcome.
 *
 * The game core's `PaymentResult` has two cases and the server's has four, so
 * the mapping is where the care goes:
 *
 * - `paid` → paid, carrying the transaction as the opaque reference.
 * - `refused` → failed. Nothing was signed, so the money certainly did not
 *   move, and the server's reason is already in plain words.
 * - `failed` → failed. The chain rejected it.
 * - `pending` → failed, **but never described as money that did not move**.
 *   The reason says the payment was submitted and not confirmed, and carries
 *   the transaction so a person can look it up.
 */
export function asPaymentResult(outcome: PaymentOutcome): PaymentResult {
  switch (outcome.outcome) {
    case 'paid':
      return { outcome: 'paid', transactionRef: outcome.transaction };
    case 'pending':
      return {
        outcome: 'failed',
        reason: `${outcome.reason}; it may still have gone through — transaction ${outcome.transaction}`,
      };
    case 'failed':
    case 'refused':
      return { outcome: 'failed', reason: outcome.reason };
  }
}

export function createPaymentPort(settings: PaymentPortSettings): PaymentPort {
  return {
    pay: async (order: OrderRef, agent: LegitAgent, amount: Amount): Promise<PaymentResult> => {
      if (agent.claimedTokenId === null) {
        // A legit agent always has a token, so this is unreachable through the
        // game's own rules — kept because the port's signature permits it and
        // a silent `null` in a request body would be rejected as malformed.
        return failed(REASONS.noAgentToken);
      }

      let response: Response;
      try {
        response = await fetch(`${settings.serverUrl}/pay`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          // Exactly what the endpoint accepts. No payee, no account, no key
          // and no verdict: the server decides every one of those, and the
          // endpoint rejects a request that tries to.
          body: JSON.stringify({
            order,
            claimedToken: agent.claimedTokenId,
            amountAtomic: amount,
          }),
          signal: AbortSignal.timeout(settings.timeoutMs),
        });
      } catch (error) {
        const timedOut = error instanceof Error && error.name === 'TimeoutError';
        return failed(timedOut ? REASONS.timedOut : REASONS.unreachable);
      }

      const body = await readJson(response);

      if (response.status === 400) {
        // We sent something the endpoint refuses. Reported where a developer
        // will see it, because a silent 400 looks like flaky payment forever.
        const detail =
          isRecord(body) && typeof body['error'] === 'string' ? body['error'] : 'no reason given';
        console.error(
          `[voxel-guard] the payment request was rejected by the server (400): ${detail}`,
        );
        return failed(REASONS.rejected);
      }

      if (!response.ok) {
        return failed(REASONS.problem);
      }

      const outcome = asPaymentOutcome(body);
      return outcome === null ? failed(REASONS.unexpected) : asPaymentResult(outcome);
    },
  };
}
