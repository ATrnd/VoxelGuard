/**
 * Establishing an agent's role from the Concordium agent registry.
 *
 * Two jobs, kept apart on purpose:
 *
 * - {@link BadgeCheck} is the one way the rest of the server asks. It never
 *   throws: a badge report or an outage, always a value. Swapping how the
 *   registry is reached — a different client, or the official MCP SDK — changes
 *   only the implementation handed to {@link createBadgeCheck}.
 * - {@link verdictFor} is the mapping, pure and in a fixed order, so what each
 *   answer means is readable in one place and testable without a network.
 *
 * See openspec/specs/agent-badge-check.
 */

import type {
  RegistryTokenId,
  VerificationCheck,
  VerificationIssue,
  VerificationResult,
} from '@voxel-guard/shared-types';

import type { RegistryClient } from '@voxel-guard/concordium-registry';

/** What the registry said about one badge, or why it did not say. */
export type BadgeReport =
  | { readonly found: true; readonly report: unknown }
  | { readonly found: false; readonly reason: string };

export type BadgeCheck = {
  /** `null` means the agent claims no on-chain token at all. */
  readonly check: (claimedToken: string | null) => Promise<VerificationResult>;
  /**
   * The same check, plus the token id the registry reported, beside the verdict
   * rather than inside it.
   *
   * Paying needs the id as its own value: `get_agent_wallet` is keyed by it,
   * and it comes from this answer rather than from the request, so a payee
   * cannot be redirected by asking about one agent and paying another. A
   * verdict now also *names* the agent, but the two are not the same value —
   * a stranger's verdict names nobody while this still reports whatever the
   * registry echoed, and only this one may route a payment.
   */
  readonly establish: (claimedToken: string | null) => Promise<EstablishedBadge>;
};

/** A verdict, and the agent the registry answered about. */
export type EstablishedBadge = {
  readonly result: VerificationResult;
  /** The registry's numeric token id, or `null` when it reported none. */
  readonly tokenId: RegistryTokenId | null;
};

/** Why a claim never reached the registry. Not a verdict about an agent. */
export type ClaimProblem = 'malformed-token';

/**
 * Whether a claimed token looks like a CIS-8004 badge token address.
 *
 * Not full validation — the registry is the authority — but enough that a
 * malformed claim never reaches it. That matters because the registry answers
 * a malformed id with English prose at HTTP 200, which would otherwise have to
 * be treated as an outage.
 *
 * Deliberately refuses: a numeric token id (`1484`), a CAIP composite
 * (`ccd:…/cis-2:…`), anything with a scheme or a path, and a full account
 * address, which is a different and much longer thing.
 */
export function looksLikeTokenAddress(value: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{15,30}$/.test(value);
}

/** Base58 has no 0, O, I or l; a token address is short. */
export function claimProblemOf(claimedToken: string): ClaimProblem | null {
  return looksLikeTokenAddress(claimedToken) ? null : 'malformed-token';
}

type RegistryChecks = { readonly [name: string]: unknown };

type RegistryReport = {
  readonly badge_valid?: unknown;
  readonly checks?: RegistryChecks;
  readonly issues?: readonly unknown[];
  readonly token_id?: unknown;
};

function reportOf(payload: unknown): RegistryReport {
  return typeof payload === 'object' && payload !== null ? payload : {};
}

/**
 * The checks, as plain data.
 *
 * **Only the boolean entries.** The registry's `checks` object is mostly
 * booleans but carries at least one string — `badge_embedding: "extension"` —
 * and a readout must never claim that `"extension"` passed. Anything that is
 * not a boolean is ignored rather than coerced.
 */
function checksFrom(report: RegistryReport): VerificationCheck[] {
  return Object.entries(report.checks ?? {})
    .filter((entry): entry is [string, boolean] => typeof entry[1] === 'boolean')
    .map(([name, passed]) => ({ name, passed }));
}

/**
 * The issues, as plain data.
 *
 * Keeps the field, the severity and the message — the "why" a screen would
 * show — and drops `expected` and `actual`, which are long hashes whose meaning
 * is internal to the registry.
 */
function issuesFrom(report: RegistryReport): VerificationIssue[] {
  return (report.issues ?? [])
    .filter(
      (issue): issue is Record<string, unknown> => typeof issue === 'object' && issue !== null,
    )
    .map((issue) => ({
      field: typeof issue['field'] === 'string' ? issue['field'] : 'unknown',
      severity: typeof issue['severity'] === 'string' ? issue['severity'] : 'error',
      message: typeof issue['message'] === 'string' ? issue['message'] : '',
    }));
}

/** Read one named check, or `undefined` when the registry did not report it. */
function checkValue(report: RegistryReport, name: string): boolean | undefined {
  const value = report.checks?.[name];
  return typeof value === 'boolean' ? value : undefined;
}

/**
 * What the registry's answer means, in a fixed order.
 *
 * The order is the rule, not an implementation detail:
 *
 * 1. **not found on chain → stranger.** An agent nobody registered is a
 *    stranger, never a villain.
 * 2. **card could not be fetched → unavailable.** Read *before* any verdict:
 *    from outside, a removed card and a downed host are the same thing, and
 *    neither may brand an agent.
 * 3. **badge valid → legit.**
 * 4. **otherwise → villain.** Last on purpose: it catches every way a badge
 *    can be broken that is not an outage, including ones the registry may add.
 */
export function verdictFor(payload: unknown): VerificationResult {
  const report = reportOf(payload);
  const checks = checksFrom(report);
  const issues = issuesFrom(report);
  const tokenId = tokenIdFor(payload);

  if (checkValue(report, 'on_chain_agent_found') === false) {
    // Nobody confirmed, so nobody is named. The registry may still echo the id
    // it was asked about, and reporting that back would turn an unconfirmed
    // claim into an identity a card could show beside a verdict.
    return { outcome: 'failed', role: 'stranger', tokenId: null, checks, issues };
  }

  if (checkValue(report, 'card_fetched') === false) {
    return {
      outcome: 'unavailable',
      reason: "the agent's card could not be fetched, so the badge could not be checked",
    };
  }

  if (report.badge_valid === true) {
    return { outcome: 'passed', role: 'legit', tokenId, checks, issues };
  }

  return { outcome: 'failed', role: 'villain', tokenId, checks, issues };
}

/**
 * An agent that claims no on-chain record is a stranger.
 *
 * The obligation the service-interfaces change recorded: the absence of a
 * record decides it, and the registry is never asked.
 */
export function strangerForNoClaim(): VerificationResult {
  return {
    outcome: 'failed',
    role: 'stranger',
    // Nothing was claimed, so the registry was never asked and names nobody.
    tokenId: null,
    checks: [{ name: 'on_chain_agent_found', passed: false }],
    issues: [
      {
        field: 'claimed_token',
        severity: 'error',
        message: 'the agent claims no on-chain token',
      },
    ],
  };
}

/**
 * The numeric token id the registry answered about, as text.
 *
 * `check_badge` reports it as a number; `get_agent_wallet` wants a decimal
 * string. Converted in one place, and only for a whole non-negative number, so
 * nothing downstream has to guess which form it holds.
 */
export function tokenIdFor(payload: unknown): RegistryTokenId | null {
  const report = reportOf(payload);
  const id = report.token_id;

  if (typeof id === 'number' && Number.isInteger(id) && id >= 0) {
    return String(id) as RegistryTokenId;
  }
  if (typeof id === 'string' && /^\d+$/.test(id)) {
    return id as RegistryTokenId;
  }
  return null;
}

export function createBadgeCheck(registry: RegistryClient): BadgeCheck {
  const establish = async (claimedToken: string | null): Promise<EstablishedBadge> => {
    // Nothing claimed: decided here, with no call made at all.
    if (claimedToken === null) {
      return { result: strangerForNoClaim(), tokenId: null };
    }

    const answer = await registry.checkBadge(claimedToken);
    if (!answer.ok) {
      return { result: { outcome: 'unavailable', reason: answer.reason }, tokenId: null };
    }

    return { result: verdictFor(answer.payload), tokenId: tokenIdFor(answer.payload) };
  };

  return {
    // Verifying is the same call, keeping only the verdict — which now names
    // the agent itself, so nothing is dropped that a caller would have to ask
    // for again, and the two can never disagree about what the registry said.
    check: async (claimedToken: string | null): Promise<VerificationResult> =>
      (await establish(claimedToken)).result,
    establish,
  };
}
