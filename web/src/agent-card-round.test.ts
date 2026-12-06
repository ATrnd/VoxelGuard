/**
 * The card driving a **real** round runtime, in the order a player clicks in.
 *
 * This file is at the top level of `web/src` on purpose: `eslint.config.mjs`
 * makes every top-level file an entry, and an entry is the only thing that may
 * import both a layer that draws and a layer that talks to the server. So this
 * is the only place the card and the real round rules can be put in one test —
 * which is exactly the gap that let a by-hand bug through, because
 * `game-page.ts` itself is tested by reading it as text.
 *
 * The **runtime is the real one**. Only its four ports are stood in, and only
 * because they would otherwise reach the network: the bug under test is about
 * the order actions are accepted in, which is the runtime's own business and
 * is not stood in at all. Nothing here spends anything.
 */

import { describe, expect, it } from 'vitest';

import {
  EUDEMO_DECIMALS,
  arrivingView,
  buildCastPlan,
  castAgentFor,
  castOfferFor,
  findService,
  seededRandom,
  toAgentId,
  toOrderRef,
  toServiceId,
  type Agent,
  type AgentId,
  type AgentVerdict,
  type CastPlan,
  type VerificationResult,
} from './game/index';
import { createRoundRuntime } from './services/index';
import { createCardFlow, type CardFlow } from './ui/agent-card-flow';
import { cardViewModel, type CardPhase } from './ui/agent-card-view';
import { CHECKING_FLOOR_MS } from './ui/agent-card-maths';

const MARKET_DATA = toServiceId('market-data');

/** What the real server answers for each of the three, in shape and in kind. */
const ANSWERS: { readonly [id: string]: VerificationResult } = {
  'agent-legit': {
    outcome: 'passed',
    role: 'legit',
    tokenId: null,
    checks: [{ name: 'on_chain_agent_found', passed: true }],
    issues: [],
  },
  'agent-villain': {
    outcome: 'failed',
    role: 'villain',
    tokenId: null,
    checks: [{ name: 'hash_matches_on_chain', passed: false }],
    issues: [],
  },
  'agent-stranger': {
    outcome: 'failed',
    role: 'stranger',
    tokenId: null,
    checks: [{ name: 'on_chain_agent_found', passed: false }],
    issues: [],
  },
};

const UNREACHABLE = 'the verification service could not be reached';

/**
 * A round set up exactly as `game-page.ts` sets one up, with the card's flow
 * on top of it.
 *
 * `answer` decides what the verification port gives back; by default the real
 * answers above. It resolves on a microtask, as a real fetch does, so nothing
 * here depends on an answer arriving synchronously.
 */
function round(options: { readonly answer?: (agent: Agent) => VerificationResult } = {}) {
  const service = findService(MARKET_DATA);

  if (service === undefined) {
    throw new Error('the market data report is missing from the catalogue');
  }

  const verifyCalls: AgentId[] = [];

  const runtime = createRoundRuntime({
    verification: {
      verify: (agent: Agent) => {
        verifyCalls.push(agent.id);
        const give = options.answer ?? ((a: Agent) => ANSWERS[a.id] as VerificationResult);
        return Promise.resolve(give(agent));
      },
    },
    payment: {
      pay: () => Promise.reject(new Error('this test must never pay')),
      status: () => Promise.reject(new Error('this test must never ask about a payment')),
    },
    delivery: {
      collect: () => Promise.reject(new Error('this test must never collect')),
    },
    newOrderRef: () => toOrderRef('order-never'),
  });

  // The page's own sequence: request, choose, then feed the arrivals in.
  expect(runtime.requestRound()).toEqual({ outcome: 'accepted' });
  expect(runtime.chooseService(MARKET_DATA)).toEqual({ outcome: 'accepted' });

  // A fixed shuffle, so "left", "centre" and "right" mean the same thing in
  // every run of this test.
  const plan: CastPlan = buildCastPlan(service, seededRandom(7));
  const views = plan.map((entry) => {
    const agent = castAgentFor(entry.kind, toAgentId(`agent-${slotName(entry.kind)}`));
    expect(runtime.agentArrives(agent)).toEqual({ outcome: 'accepted' });
    return arrivingView(agent, entry.slot);
  });

  const offers = new Map(
    plan.map((entry, index) => [views[index]?.id ?? '', castOfferFor(entry.kind, service)]),
  );

  const drawn: { id: AgentId; phase: CardPhase; result: VerificationResult | null }[] = [];
  const verdicts: { id: AgentId; verdict: AgentVerdict }[] = [];
  const refusals: string[] = [];
  const picksRefused: string[] = [];
  let clock = 0;
  const queue: { at: number; run: () => void }[] = [];

  const flow: CardFlow = createCardFlow({
    now: () => clock,
    later: (run, afterMs) => {
      const entry = { at: clock + afterMs, run };
      queue.push(entry);
      return () => {
        const at = queue.indexOf(entry);
        if (at >= 0) queue.splice(at, 1);
      };
    },
    canSelect: () => true,
    findingFor: (id) => runtime.findings()[id] ?? null,
    verify: (id) => {
      const result = runtime.verifyAgent(id);

      if (result.outcome !== 'accepted') {
        const why = result.outcome === 'refused' ? result.refusal : result.reason;
        refusals.push(`${id}: ${why}`);
        return why;
      }

      return null;
    },
    pick: (id) => {
      const result = runtime.pickAgent(id);

      if (result.outcome !== 'accepted') {
        // Recorded for the test to read, and deliberately not acted on: the
        // verification's own answer decides whether a check may run.
        picksRefused.push(
          `${id}: ${result.outcome === 'refused' ? result.refusal : result.reason}`,
        );
      }
    },
    sendAway: () => undefined,
    show: (id, phase, result) => {
      drawn.push({ id, phase, result });
      // Proves the model can really be built for whatever the flow hands over.
      const offer = offers.get(id);
      if (offer !== undefined) {
        const view = views.find((candidate) => candidate?.id === id);
        cardViewModel({
          slot: view?.slot ?? 0,
          claimed: view?.claimed ?? false,
          offer,
          decimals: EUDEMO_DECIMALS,
          phase,
          result,
        });
      }
    },
    hide: () => undefined,
    setVerdict: (id, verdict) => verdicts.push({ id, verdict }),
    payRequested: () => undefined,
    setSelected: () => undefined,
  });

  function advance(ms: number): void {
    clock += ms;
    for (const entry of queue.filter((candidate) => candidate.at <= clock)) {
      const at = queue.indexOf(entry);
      if (at >= 0) queue.splice(at, 1);
      entry.run();
    }
  }

  /** Let the verification port's promise settle, then let the floor pass. */
  async function settleAndPass(): Promise<void> {
    await Promise.resolve();
    await Promise.resolve();
    flow.settle();
    advance(CHECKING_FLOOR_MS);
  }

  return {
    flow,
    runtime,
    views,
    drawn,
    verdicts,
    refusals,
    picksRefused,
    verifyCalls,
    advance,
    settleAndPass,
    idInSlot: (slot: number) => views.find((view) => view?.slot === slot)?.id,
    phaseOf: (id: AgentId) => flow.phaseOf(id),
    lastDrawnFor: (id: AgentId) => [...drawn].reverse().find((entry) => entry.id === id),
  };
}

/** The agent ids the game page uses, derived from the kind as it does. */
function slotName(kind: string): string {
  if (kind === 'legit') return 'legit';
  if (kind === 'disguised') return 'villain';
  return 'stranger';
}

describe('verifying from the arrived state, in the order the player clicks', () => {
  it('accepts a verification of the agent in the right slot', async () => {
    const r = round();
    const id = r.idInSlot(2);

    expect(id).toBeDefined();
    r.flow.select(id as AgentId);
    r.flow.verify(id as AgentId);

    expect(r.refusals).toEqual([]);
    expect(r.verifyCalls).toEqual([id]);

    await r.settleAndPass();

    expect(r.phaseOf(id as AgentId)).toBe('answered');
  });

  it.each([
    ['right, left, centre', [2, 0, 1]],
    ['left, centre, right', [0, 1, 2]],
    ['centre, right, left', [1, 2, 0]],
  ])('verifies all three in any order: %s', async (_label, order) => {
    const r = round();

    for (const slot of order) {
      const id = r.idInSlot(slot);
      expect(id, `slot ${String(slot)}`).toBeDefined();

      r.flow.select(id as AgentId);
      r.flow.verify(id as AgentId);
      await r.settleAndPass();

      // Every one of them reaches a verdict, and none is refused on the way.
      expect(r.phaseOf(id as AgentId), `slot ${String(slot)} phase`).not.toBe('checking');
    }

    expect(r.refusals).toEqual([]);
    expect(r.verifyCalls).toHaveLength(3);
    expect(r.verdicts).toHaveLength(3);
  });

  it('never leaves a card checking for ever', async () => {
    const r = round();

    for (const slot of [2, 0, 1]) {
      const id = r.idInSlot(slot) as AgentId;
      r.flow.select(id);
      r.flow.verify(id);
      await r.settleAndPass();

      expect(r.phaseOf(id), `slot ${String(slot)}`).not.toBe('checking');
    }
  });
});

describe('a runtime that refuses', () => {
  it('ends the card in check-unavailable with Try again, never checking', async () => {
    const r = round();
    const id = r.idInSlot(1) as AgentId;

    r.flow.select(id);
    // Verify it through to a verdict, then ask again: the runtime refuses a
    // second check of an agent it has already judged.
    r.flow.verify(id);
    await r.settleAndPass();
    expect(r.phaseOf(id)).toBe('answered');

    r.flow.verify(id);
    await r.settleAndPass();

    // A refusal is not a verdict: the card says the check could not be
    // completed and offers Try again, and it is never left on "checking".
    expect(r.refusals.length).toBeGreaterThan(0);
    expect(r.phaseOf(id)).not.toBe('checking');

    const drawn = r.lastDrawnFor(id);

    expect(drawn?.result?.outcome).toBe('unavailable');
  });

  it('leaves the robot alone when a check could not be started', async () => {
    const r = round();
    const id = r.idInSlot(0) as AgentId;

    r.flow.select(id);
    r.flow.verify(id);
    await r.settleAndPass();
    const verdictsBefore = r.verdicts.length;

    r.flow.verify(id);
    await r.settleAndPass();

    // `unavailable` is the one verdict that leaves a robot exactly as it was,
    // so a refusal may report it and nothing else.
    const added = r.verdicts.slice(verdictsBefore);

    expect(added.every((entry) => entry.verdict === 'unavailable')).toBe(true);
  });
});

describe('an answer that never arrives', () => {
  it('still leaves the card out of checking when the port reports an outage', async () => {
    const r = round({
      answer: () => ({ outcome: 'unavailable', reason: UNREACHABLE }),
    });
    const id = r.idInSlot(2) as AgentId;

    r.flow.select(id);
    r.flow.verify(id);
    await r.settleAndPass();

    expect(r.phaseOf(id)).toBe('answered');
    expect(r.lastDrawnFor(id)?.result).toEqual({ outcome: 'unavailable', reason: UNREACHABLE });
  });
});
