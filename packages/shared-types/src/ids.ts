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
