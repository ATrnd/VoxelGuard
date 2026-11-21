/**
 * What an agent is to the game core: its stable identity, what it claims about
 * itself, and what the game currently knows about its true role.
 *
 * An agent's role stays unestablished until a verification result establishes
 * it. This module deliberately ships no operation that produces an established
 * role — that arrives with the verification result type, as its single
 * producer. See openspec/specs/agent-identity.
 */

declare const brand: unique symbol;

/** Nominal wrapper: two `Branded` types never accept each other's values. */
type Branded<TBase, TTag extends string> = TBase & { readonly [brand]: TTag };

/** An agent's identity inside the game. Never an on-chain identifier. */
export type AgentId = Branded<string, 'AgentId'>;

/**
 * An on-chain agent token id, as claimed by an agent. Opaque here on purpose:
 * how Concordium encodes a token is not the game core's business.
 */
export type AgentTokenId = Branded<string, 'AgentTokenId'>;

export function toAgentId(value: string): AgentId {
  return value as AgentId;
}

export function toAgentTokenId(value: string): AgentTokenId {
  return value as AgentTokenId;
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

/** Whether this agent's role has been established yet. */
export function hasEstablishedRole(agent: Agent): boolean {
  return agent.roleKnowledge.kind === 'established';
}

/** Whether this agent is legit. An unverified agent is never legit. */
export function isLegit(agent: Agent): boolean {
  return agent.roleKnowledge.kind === 'established' && agent.roleKnowledge.role === 'legit';
}
