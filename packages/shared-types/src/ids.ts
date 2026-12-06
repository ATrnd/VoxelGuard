/**
 * Identifiers that cross between the browser and the server.
 *
 * Branded so none can stand in for another. The converters that produce them
 * are not here — a function cannot live in a package that ships no JavaScript —
 * so each side narrows into these types itself: the game with `toAgentTokenId`,
 * the server when it validates what it was sent.
 */

import type { Branded } from './branded.js';

/**
 * An on-chain agent token, as claimed by an agent.
 *
 * Opaque on purpose: what it encodes is the registry's business, not the
 * game's. `null` elsewhere means an agent claims no on-chain record at all.
 */
export type AgentTokenId = Branded<string, 'AgentTokenId'>;

/**
 * The agent registry's own numeric token id, as text.
 *
 * **A different identifier from {@link AgentTokenId}, not a second spelling of
 * it.** An agent claims a base58 token *address*; the registry answers about it
 * with a decimal id (`1309`), which is what `get_agent_wallet` is keyed by and
 * what a verdict names the agent with. Branded apart because the two are both
 * opaque strings about the same agent, which is exactly the pair a reader would
 * otherwise pass in the wrong order.
 *
 * Only ever the registry's answer. Nothing narrows a claim into this type.
 */
export type RegistryTokenId = Branded<string, 'RegistryTokenId'>;
