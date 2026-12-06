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
import type { GameService, Price } from './services';

/** The service every agent in a round claims to offer. */
export const CLAIMED_SERVICE = 'market data report';

/**
 * What the villain asks for its work: **0.10 EUDemo**, well under the going
 * rate.
 *
 * Decision 14, taken by the owner on 2026-12-06. It overrides decision 1 of
 * `docs/visual-spec/07-agent-card.md`, which had every arrived card showing the
 * catalogue price and differing in nothing: the price is now a **deliberate
 * tell**, shown before anybody verifies anything, and an undercut is the oldest
 * lure there is.
 *
 * It is still not a role check. The offer is attached to the agent when the
 * cast is formed, in the one place a kind is known, and is read from the agent
 * afterwards — exactly as its claimed token is. Nothing downstream asks what
 * kind an agent is in order to price it.
 */
export const VILLAIN_OFFER: Price = Object.freeze({ amount: '100000', asset: 'EUDemo' });

/**
 * What the stranger asks: **0.25 EUDemo**, its own figure.
 *
 * It happens to equal the catalogue price today, which is the point — quoting
 * the going rate is what makes a stranger with no record look ordinary. It is
 * its own data all the same, so if the real service's price moves, the
 * stranger's quote deliberately does not follow it. A test pins both halves of
 * that: the figure, and that the legit agent's is *not* this constant.
 */
export const STRANGER_OFFER: Price = Object.freeze({ amount: '250000', asset: 'EUDemo' });

/**
 * What one cast member offers to do the work for.
 *
 * The legit agent's comes from the chosen service itself, so the card and the
 * service window can never disagree about what the real thing costs, and there
 * is no second copy of the real price to go stale. The other two are their own.
 */
export function castOfferFor(kind: CastKind, service: GameService): Price {
  if (kind === 'disguised') {
    return VILLAIN_OFFER;
  }

  if (kind === 'claims-nothing') {
    return STRANGER_OFFER;
  }

  const price = service.price;

  if (price === undefined) {
    throw new Error(
      `[voxel-guard/web] the ${service.name} states no price, so no agent can offer it`,
    );
  }

  return price;
}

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
