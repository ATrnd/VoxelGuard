import { describe, expect, it } from 'vitest';

import {
  hasEstablishedRole,
  isLegit,
  toAgentId,
  toAgentTokenId,
  UNESTABLISHED_ROLE,
  type Agent,
  type AgentRole,
  type AgentRoleKnowledge,
  type LegitAgent,
} from './agent';

function anAgent(overrides: Partial<Agent> = {}): Agent {
  return {
    id: toAgentId('agent-1'),
    displayName: 'Marketa',
    claimedService: 'market data report',
    claimedTokenId: toAgentTokenId('JyP9USAPxy4jtXQMrtKT9'),
    roleKnowledge: UNESTABLISHED_ROLE,
    ...overrides,
  };
}

function established(role: AgentRole): AgentRoleKnowledge {
  return { kind: 'established', role };
}

describe('agent claims', () => {
  it('keeps the claimed token alongside the name and claimed service', () => {
    const agent = anAgent();

    expect(agent.claimedTokenId).toBe('JyP9USAPxy4jtXQMrtKT9');
    expect(agent.displayName).toBe('Marketa');
    expect(agent.claimedService).toBe('market data report');
  });

  it('records a missing on-chain record as absent, not as a blank value', () => {
    const stranger = anAgent({ claimedTokenId: null });

    expect(stranger.claimedTokenId).toBeNull();
    expect(stranger.claimedTokenId).not.toBe('');
  });
});

describe('role knowledge', () => {
  it('starts out unestablished', () => {
    expect(anAgent().roleKnowledge.kind).toBe('unestablished');
  });

  it('reads the role once established', () => {
    const agent = anAgent({ roleKnowledge: established('legit') });

    expect(agent.roleKnowledge.kind).toBe('established');
    // Narrowing is what grants access to `role` at all.
    expect(agent.roleKnowledge.kind === 'established' && agent.roleKnowledge.role).toBe('legit');
  });
});

describe('hasEstablishedRole', () => {
  it('is false while the role is unestablished', () => {
    expect(hasEstablishedRole(anAgent())).toBe(false);
  });

  it('is true once the role is established', () => {
    expect(hasEstablishedRole(anAgent({ roleKnowledge: established('villain') }))).toBe(true);
  });
});

describe('isLegit', () => {
  it('is true for an agent established as legit', () => {
    expect(isLegit(anAgent({ roleKnowledge: established('legit') }))).toBe(true);
  });

  it('is false for an agent established as villain', () => {
    expect(isLegit(anAgent({ roleKnowledge: established('villain') }))).toBe(false);
  });

  it('is false for an agent established as stranger', () => {
    expect(isLegit(anAgent({ roleKnowledge: established('stranger') }))).toBe(false);
  });

  it('narrows a general agent to one usable where a legit agent is required', () => {
    // The four cases above pin the runtime answer, unchanged by the narrowing.
    // This case covers what the type predicate adds: after the guard, the same
    // value satisfies `LegitAgent`, which is what gates payment.
    const agent = anAgent({ roleKnowledge: established('legit') });

    const takesLegitAgent = (legit: LegitAgent): AgentRole => legit.roleKnowledge.role;

    expect(isLegit(agent) ? takesLegitAgent(agent) : 'not-narrowed').toBe('legit');
  });

  it('does not narrow an agent that is not legit', () => {
    const villain = anAgent({ roleKnowledge: established('villain') });

    expect(isLegit(villain) ? 'narrowed' : 'not-narrowed').toBe('not-narrowed');
  });

  it('is false — never true — for an agent nobody has verified yet', () => {
    expect(isLegit(anAgent())).toBe(false);
  });
});

describe('immutability', () => {
  it('produces a new value and leaves the original untouched', () => {
    const original = anAgent();
    const renamed: Agent = { ...original, displayName: 'Marketa the Second' };

    expect(renamed).not.toBe(original);
    expect(renamed.displayName).toBe('Marketa the Second');
    expect(original.displayName).toBe('Marketa');
  });

  it('carries a newly established role on a new value, leaving the original as it read', () => {
    const verifiedLegit = anAgent({ roleKnowledge: established('legit') });
    const reverified: Agent = { ...verifiedLegit, roleKnowledge: established('villain') };

    expect(isLegit(reverified)).toBe(false);
    expect(isLegit(verifiedLegit)).toBe(true);
  });
});
