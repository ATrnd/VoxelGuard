/**
 * What an agent is to the game core: its stable identity, what it claims about
 * itself, and what the game currently knows about its true role.
 *
 * An agent's role stays unestablished until a verification result establishes
 * it. This module deliberately ships no operation that produces an established
 * role — that arrives with the verification result type, as its single
 * producer. See openspec/specs/agent-identity.
 */

import type { AgentTokenId, RegistryTokenId } from '@voxel-guard/shared-types';

import type { Branded } from '../shared/index';

/** An agent's identity inside the game. Never an on-chain identifier. */
export type AgentId = Branded<string, 'AgentId'>;

/**
 * An on-chain agent token, as claimed by an agent. Opaque here on purpose: how
 * Concordium encodes a token is not the game core's business.
 *
 * Defined in `@voxel-guard/shared-types` because the server's badge check takes
 * it, and re-exported here. The converter below stays: a package that ships no
 * JavaScript cannot hold a function.
 */
export type { AgentTokenId } from '@voxel-guard/shared-types';

/**
 * The registry's own numeric token id for an agent, as it appears in a verdict.
 *
 * Re-exported for the same reason, and kept distinct from a claimed token: one
 * is what an agent says about itself, the other is what the registry answered.
 * Only a verification result produces one — nothing narrows a claim into it.
 */
export type { RegistryTokenId } from '@voxel-guard/shared-types';

export function toAgentId(value: string): AgentId {
  return value as AgentId;
}

export function toAgentTokenId(value: string): AgentTokenId {
  return value as AgentTokenId;
}

export function toRegistryTokenId(value: string): RegistryTokenId {
  return value as RegistryTokenId;
}

/** What an agent can turn out to be once verified. */
export type AgentRole = 'legit' | 'villain' | 'stranger';

/**
 * What the game knows about an agent's role. While `unestablished` there is no
 * `role` property to read, so an unverified agent cannot be mistaken for a
 * verified one.
 */
export type AgentRoleKnowledge =
  { readonly kind: 'unestablished' } | { readonly kind: 'established'; readonly role: AgentRole };

/** The role knowledge every agent starts with. */
export const UNESTABLISHED_ROLE: AgentRoleKnowledge = { kind: 'unestablished' };

export interface Agent {
  readonly id: AgentId;
  readonly displayName: string;
  /** The service the agent claims to offer. A claim, not a verified fact. */
  readonly claimedService: string;
  /** `null` when the agent claims no on-chain record at all, as a stranger. */
  readonly claimedTokenId: AgentTokenId | null;
  readonly roleKnowledge: AgentRoleKnowledge;
}

/**
 * An agent already known to be legit. Narrower than {@link Agent}: its role
 * knowledge is fixed to established legit, so a function requiring one cannot
 * be handed an unverified agent, a villain or a stranger.
 */
export type LegitAgent = Agent & {
  readonly roleKnowledge: { readonly kind: 'established'; readonly role: 'legit' };
};

/** Whether this agent's role has been established yet. */
export function hasEstablishedRole(agent: Agent): boolean {
  return agent.roleKnowledge.kind === 'established';
}

/**
 * Whether this agent is legit. An unverified agent is never legit.
 *
 * Narrows to {@link LegitAgent}, so the answer is usable where a legit agent is
 * required rather than only readable as a boolean. The runtime behavior is
 * exactly as before.
 */
export function isLegit(agent: Agent): agent is LegitAgent {
  return agent.roleKnowledge.kind === 'established' && agent.roleKnowledge.role === 'legit';
}
