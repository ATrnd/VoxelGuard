/**
 * Verifying an agent by asking our server.
 *
 * The game core says "verify this agent, the answer arrives in due course" and
 * knows nothing more. This is the first real implementation of that: a `POST`
 * to the server's `/verify`, which asks the Concordium agent registry.
 *
 * **It never throws, and it never reports a verdict it did not get.** Every way
 * of not getting an answer — nothing listening, a timeout, a refusal, a reply
 * that is not shaped like a result — becomes `unavailable` with a reason. That
 * is the project's oldest rule (an outage is never a verdict) holding across a
 * network.
 *
 * See openspec/specs/agent-verification.
 */

import type {
  RegistryTokenId,
  VerificationCheck,
  VerificationIssue,
  VerificationResult,
} from '@voxel-guard/shared-types';

import { toRegistryTokenId, type Agent, type VerificationPort } from '../game/index';

/** Short, written here, and never built from a response body. */
const REASONS = {
  unreachable: 'the verification service could not be reached',
  timedOut: 'the verification service did not answer in time',
  problem: 'the verification service reported a problem',
  rejected: 'the verification request was rejected',
  unexpected: 'the verification service answered with something unexpected',
} as const;

export type VerificationPortSettings = {
  /** Where the server is. Passed in, so this module reads no environment. */
  readonly serverUrl: string;
  readonly timeoutMs: number;
};

function unavailable(reason: string): VerificationResult {
  return { outcome: 'unavailable', reason };
}

/** The body as JSON, or `null` when it is not JSON at all. */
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

/** The checks, only if every one of them is a name and a pass or fail. */
function readChecks(value: unknown): readonly VerificationCheck[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const checks: VerificationCheck[] = [];
  for (const entry of value) {
    if (
      !isRecord(entry) ||
      typeof entry['name'] !== 'string' ||
      typeof entry['passed'] !== 'boolean'
    ) {
      return null;
    }
    checks.push({ name: entry['name'], passed: entry['passed'] });
  }
  return checks;
}

/** The issues, only if every one of them is three pieces of text. */
function readIssues(value: unknown): readonly VerificationIssue[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const issues: VerificationIssue[] = [];
  for (const entry of value) {
    if (
      !isRecord(entry) ||
      typeof entry['field'] !== 'string' ||
      typeof entry['severity'] !== 'string' ||
      typeof entry['message'] !== 'string'
    ) {
      return null;
    }
    issues.push({
      field: entry['field'],
      severity: entry['severity'],
      message: entry['message'],
    });
  }
  return issues;
}

/**
 * The agent the registry named, when the reply names one.
 *
 * A missing `tokenId` reads as "nobody was named" rather than as a bad reply,
 * because a server older than this field is an ordinary thing and an id is not
 * what makes a verdict usable. A `tokenId` that is present and is neither text
 * nor `null` is a reply we do not understand, so it is refused.
 */
function readTokenId(body: Record<string, unknown>): RegistryTokenId | null | 'bad' {
  const id = body['tokenId'];
  if (id === undefined || id === null) {
    return null;
  }
  return typeof id === 'string' ? toRegistryTokenId(id) : 'bad';
}

/**
 * Turn a reply into a result, or answer `null`.
 *
 * `null` means "the server did not answer", which the caller reports as an
 * outage. This is the whole trust boundary, and it is deliberately strict:
 *
 * - a verdict must carry a role that **agrees** with its outcome, so a reply
 *   claiming `passed` with `role: 'villain'` is refused rather than repaired.
 *   That contradiction is exactly what the game's types make unrepresentable,
 *   and accepting it here would import it;
 * - an `unavailable` must carry **no** role at all, and must name **no** agent:
 *   an outage that arrives carrying an id is refused for the same reason as one
 *   carrying a role, because there must be nothing in it to work an identity
 *   out of;
 * - unknown extra fields are **ignored**, so a newer server that adds
 *   information stays compatible. A `tokenId` on an outage is not an unknown
 *   field — it is a known one in a place it may not appear.
 *
 * This guards against a different version of our own server — an ordinary
 * thing — rather than against a hostile one.
 */
export function asVerificationResult(body: unknown): VerificationResult | null {
  if (!isRecord(body)) {
    return null;
  }

  const outcome = body['outcome'];

  if (outcome === 'unavailable') {
    // No role and no agent, ever: that is what makes an outage harmless.
    if (typeof body['reason'] !== 'string' || 'role' in body || 'tokenId' in body) {
      return null;
    }
    return { outcome: 'unavailable', reason: body['reason'] };
  }

  if (outcome !== 'passed' && outcome !== 'failed') {
    return null;
  }

  const role = body['role'];
  const agrees =
    outcome === 'passed' ? role === 'legit' : role === 'villain' || role === 'stranger';
  if (!agrees) {
    return null;
  }

  const checks = readChecks(body['checks']);
  const issues = readIssues(body['issues']);
  if (checks === null || issues === null) {
    return null;
  }

  const tokenId = readTokenId(body);
  if (tokenId === 'bad') {
    return null;
  }

  return outcome === 'passed'
    ? { outcome: 'passed', role: 'legit', tokenId, checks, issues }
    : { outcome: 'failed', role: role as 'villain' | 'stranger', tokenId, checks, issues };
}

/**
 * The server's own words about why it refused, for the developer's benefit.
 *
 * Only read for a 400, and only to write to the console — never into a reason
 * the game sees, which stays one of the fixed strings above.
 */
function refusalDetail(body: unknown): string {
  return isRecord(body) && typeof body['error'] === 'string' ? body['error'] : 'no reason given';
}

export function createVerificationPort(settings: VerificationPortSettings): VerificationPort {
  return {
    verify: async (agent: Agent): Promise<VerificationResult> => {
      let response: Response;
      try {
        response = await fetch(`${settings.serverUrl}/verify`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          // Exactly what the endpoint accepts and nothing else. The agent's
          // name, id and claimed service are the browser's business; the badge
          // check does not need them, so they do not leave.
          body: JSON.stringify({ claimedToken: agent.claimedTokenId }),
          signal: AbortSignal.timeout(settings.timeoutMs),
        });
      } catch (error) {
        // A refused connection, a CORS refusal, a dead DNS name and an aborted
        // request all arrive here. Only the timeout is worth distinguishing.
        const timedOut = error instanceof Error && error.name === 'TimeoutError';
        return unavailable(timedOut ? REASONS.timedOut : REASONS.unreachable);
      }

      // Read the body once, whatever the status: a refusal carries the reason.
      const body = await readJson(response);

      if (response.status === 400) {
        // A 400 can only mean *we* sent something the endpoint refuses — it
        // rejects unknown fields and malformed claims by design. The game is
        // told the check could not be run, because that is all it could do with
        // this; but a silent 400 would look like flaky verification forever, so
        // it is reported where a developer will see it.
        console.error(
          `[voxel-guard] the verification request was rejected by the server (400): ${refusalDetail(body)}`,
        );
        return unavailable(REASONS.rejected);
      }

      if (!response.ok) {
        return unavailable(REASONS.problem);
      }

      // The server is ours, but not necessarily the version this expects.
      return asVerificationResult(body) ?? unavailable(REASONS.unexpected);
    },
  };
}
