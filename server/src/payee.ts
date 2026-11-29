/**
 * Where to pay an agent.
 *
 * Kept apart from the verdict on purpose. A badge check says *whether* an agent
 * is legit; this says *where* a legit one wants its money. They are different
 * questions to the registry and they fail differently, and collapsing them
 * would make "the badge is valid but the wallet is unset" look like a bad
 * badge.
 *
 * **The payee is never inferred from the owner account.** CIS-8004 keeps a
 * payment-routing wallet (`get_agent_wallet`) separately from the NFT's owner,
 * and `check_badge` returns the owner but not the wallet. For the cast's agent
 * 1309 the two happen to hold the same address, so an implementation that read
 * the owner would pass every test against the cast and be wrong for any agent
 * that routes payments elsewhere. Only the wallet answer is read here, and the
 * owner is not even parsed.
 *
 * Nothing here throws: a wallet, no wallet, or an outage — always a value.
 *
 * See openspec/changes/eudemo-payment/specs/agent-badge-check/spec.md.
 */

import type { RegistryClient } from '@voxel-guard/concordium-registry';

/** Where an agent wants to be paid, or why that is not known. */
export type Payee =
  | { readonly outcome: 'wallet'; readonly account: string }
  /** The agent is fine; it simply has no payment wallet set. Unpayable. */
  | { readonly outcome: 'no-wallet' }
  /** The registry could not be asked. Not a statement about the agent. */
  | { readonly outcome: 'unavailable'; readonly reason: string };

/** The one way the rest of the server asks where to pay. */
export type PayeeLookup = {
  readonly find: (tokenId: string) => Promise<Payee>;
};

/** Short, written by us, and never built from a payload. */
const MALFORMED = 'the agent registry did not say where to pay';

/** A Concordium account address: 50 base58 characters. */
function looksLikeAccount(value: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{50}$/.test(value);
}

/**
 * What `get_agent_wallet`'s payload means.
 *
 * Exported so the mapping is testable without a registry, in the same spirit as
 * `verdictFor` in `badge-check.ts`.
 *
 * `agent_wallet` is explicitly nullable in the registry's own description
 * ("Returns null when unset"), so `null` is a real answer and not a surprise.
 * Anything else that is not an account address is treated as the registry
 * answering oddly, which is an outage rather than "no wallet" — guessing would
 * mean a payable agent silently becoming unpayable.
 */
export function payeeFor(payload: unknown): Payee {
  if (typeof payload !== 'object' || payload === null) {
    return { outcome: 'unavailable', reason: MALFORMED };
  }

  const wallet = (payload as { readonly agent_wallet?: unknown }).agent_wallet;

  if (wallet === null || wallet === undefined) {
    return { outcome: 'no-wallet' };
  }
  if (typeof wallet !== 'string' || !looksLikeAccount(wallet)) {
    return { outcome: 'unavailable', reason: MALFORMED };
  }

  return { outcome: 'wallet', account: wallet };
}

/** Ask the registry where to pay, through the one registry seam. */
export function createPayeeLookup(registry: RegistryClient): PayeeLookup {
  return {
    find: async (tokenId: string): Promise<Payee> => {
      const answer = await registry.agentWallet(tokenId);
      return answer.ok
        ? payeeFor(answer.payload)
        : { outcome: 'unavailable', reason: answer.reason };
    },
  };
}
