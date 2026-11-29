/**
 * Where the agent is paid, asked of the registry rather than configured.
 *
 * **Why this is not a setting.** A setting would be a second source of truth
 * for where the agent gets paid, and the two could drift. At that point the
 * agent either rejects payments that were correct, or accepts payments to an
 * address it no longer controls — and neither is recoverable by reading the
 * code. The registry holds the CIS-8004 payment-routing wallet; that is the
 * answer, so that is who is asked.
 *
 * **Why the owner account will not do.** CIS-8004 keeps the payment wallet
 * separate from the NFT's owner, and `check_badge` returns the owner but not
 * the wallet. So this is a second question, keyed by the token id. For agent
 * 1309 the two addresses happen to be *identical*, which means an
 * owner-reading bug passes every test against the real agent — any fixture
 * proving this reads the wallet must have wallet ≠ owner.
 *
 * **Asked per payment, not cached.** Simpler and correct; caching is an
 * optimisation to make only if the round trip shows up in practice. The
 * registry answers in about a second and this is not a hot path — a round has
 * one payment.
 *
 * See openspec/changes/merchant-agent/specs/merchant-agent/spec.md.
 */

import type { RegistryClient } from '@voxel-guard/concordium-registry';
import type { AgentTokenId } from '@voxel-guard/shared-types';

/**
 * What the registry said about where the agent is paid.
 *
 * Three answers rather than two, and the third is the one that matters: a
 * registry that cannot be reached is **not** the same as an agent with no
 * wallet. Collapsing them would let an outage look like a configuration
 * problem, or worse, let delivery proceed on a guess.
 */
export type OwnWallet =
  | { readonly outcome: 'wallet'; readonly account: string }
  | { readonly outcome: 'no-wallet' }
  | { readonly outcome: 'unavailable'; readonly reason: string };

/** Written by us. Never built from a registry message, which could carry anything. */
export const WALLET_REASONS = {
  malformed: 'the agent registry gave a payment wallet that is not an account',
} as const;

export type OwnWalletLookup = {
  /** Ask where this agent is paid. Answers with a value either way. */
  readonly find: () => Promise<OwnWallet>;
};

/**
 * A Concordium account address: 50 base58 characters.
 *
 * Deliberately a different shape from a badge token address, which is shorter.
 * Confusing the two is how an address ends up where a token belongs.
 */
function looksLikeAccount(value: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{50}$/.test(value);
}

/**
 * Read a wallet out of whatever the registry returned.
 *
 * Exported so it can be tested against payloads directly, without a transport.
 * Everything unrecognised becomes `unavailable` rather than `no-wallet`: not
 * understanding an answer is not the same as being told there is no wallet.
 */
export function walletFrom(payload: unknown): OwnWallet {
  if (typeof payload !== 'object' || payload === null) {
    return { outcome: 'unavailable', reason: WALLET_REASONS.malformed };
  }

  const wallet = (payload as { readonly agent_wallet?: unknown }).agent_wallet;

  // Legitimately unset. An agent may simply not have told the registry where
  // to pay it, which is a fact and not a failure of the call.
  if (wallet === null || wallet === undefined) {
    return { outcome: 'no-wallet' };
  }
  if (typeof wallet !== 'string' || !looksLikeAccount(wallet)) {
    return { outcome: 'unavailable', reason: WALLET_REASONS.malformed };
  }

  return { outcome: 'wallet', account: wallet };
}

/** Ask the registry about this agent's own wallet, through the one seam. */
export function createOwnWalletLookup(
  registry: RegistryClient,
  tokenId: AgentTokenId,
): OwnWalletLookup {
  return {
    find: async (): Promise<OwnWallet> => {
      const answer = await registry.agentWallet(tokenId);
      return answer.ok
        ? walletFrom(answer.payload)
        : // The registry's own reason, which is already one of its closed set
          // and carries no value. Passed through rather than flattened, so an
          // outage can be told from a timeout.
          { outcome: 'unavailable', reason: answer.reason };
    },
  };
}
