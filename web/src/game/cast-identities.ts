/**
 * The identity each kind of cast member arrives with.
 *
 * These three addresses were the development harness's for as long as the real
 * page had no agents to show. They moved here on 2026-12-06, when the robots
 * gave the player-facing page a cast of its own: `eslint.config.mjs` forbids an
 * entry file from importing `dev`, so a page that draws agents cannot reach
 * them there.
 *
 * They are **real** CIS-8004 token addresses on Concordium testnet, verified
 * against the live registry — not fixtures. Which is what makes the game worth
 * playing: the legit agent's badge really does check out and the villain's
 * really does fail, decided by the chain rather than by a flag in the browser.
 *
 * **This file settles an open decision.** "How the villain's credentials are
 * broken" was listed in `openspec/config.yaml` as never to be guessed. Moving
 * token 1484 into the player-facing game answers it: the villain's card no
 * longer hashes to the chain. That was already the choice the moment 1484 was
 * picked and checked; promoting it here only makes it the game's answer rather
 * than a harness's, so the entry was moved to the decided list with its
 * reasoning.
 *
 * Nothing here says which agent is which at run time. The claim is public from
 * the moment an agent arrives — that is the point of a disguise — and the role
 * behind it stays unestablished until a verification result establishes it.
 */

import { toAgentTokenId, UNESTABLISHED_ROLE, type Agent, type AgentId } from './agent';
import type { CastKind } from './cast';

/** The service every agent in a round claims to offer. */
export const CLAIMED_SERVICE = 'market data report';

/**
 * What each kind claims on chain, or `null` for a kind that claims nothing.
 *
 * The addresses are the identity; the comments are the reason each one answers
 * as it does, and the reason is the chain's, not this file's.
 */
export const CLAIMED_TOKENS: { readonly [kind in CastKind]: string | null } = Object.freeze({
  // Token 1309, the legit merchant. Its badge is valid, so it passes.
  legit: 'JyP9USAPxy4jtXQMrtKT9',
  // Token 1484, permanently broken: its card no longer hashes to the chain, so
  // the badge check fails however the disguise looks.
  disguised: 'JyP9XjhfyVMA6MyyU4S8Y',
  // No on-chain record at all, which decides the matter by itself.
  'claims-nothing': null,
});

/** What each kind is called on screen and in the log. */
export const CAST_AGENT_IDS: { readonly [kind in CastKind]: string } = Object.freeze({
  legit: 'agent-legit',
  disguised: 'agent-villain',
  'claims-nothing': 'agent-stranger',
});

/**
 * The agent a cast member arrives as.
 *
 * Identity only. The role is not set, and there is no argument that could set
 * it: an arriving agent's role is unestablished by construction, and only a
 * verification result may establish one.
 */
export function castAgentFor(kind: CastKind, id: AgentId): Agent {
  const claimed = CLAIMED_TOKENS[kind];

  return Object.freeze({
    id,
    displayName: id,
    claimedService: CLAIMED_SERVICE,
    claimedTokenId: claimed === null ? null : toAgentTokenId(claimed),
    roleKnowledge: UNESTABLISHED_ROLE,
  });
}
