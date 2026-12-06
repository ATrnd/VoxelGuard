/**
 * A round's cast, and what each agent's robot looks like.
 *
 * The sameness tests here are the brief's own: for any two true roles, nothing
 * about the robot before its verdict may differ. They are written in the
 * failing direction — they would catch a look that leaked a role — rather than
 * only asserting the happy path.
 */

import { describe, expect, it } from 'vitest';

import { toAgentId, toAgentTokenId, UNESTABLISHED_ROLE, type Agent } from './agent';
import {
  AGENT_STAGES,
  AGENT_VERDICTS,
  CAST_KINDS,
  appearanceOf,
  arrivingView,
  buildCastPlan,
  castSize,
  isOneOfEachKind,
  seededRandom,
  shuffle,
  type AgentView,
  type CastKind,
} from './cast';
import { GAME_SERVICES, MARKET_DATA_REPORT_AGENT_COUNT, type GameService } from './services';

const MARKET_DATA = GAME_SERVICES[0];

function agentClaiming(id: string, token: string | null): Agent {
  return {
    id: toAgentId(id),
    displayName: id,
    claimedService: 'market data report',
    claimedTokenId: token === null ? null : toAgentTokenId(token),
    roleKnowledge: UNESTABLISHED_ROLE,
  };
}

function view(overrides: Partial<AgentView> = {}): AgentView {
  return {
    id: toAgentId('agent-a'),
    slot: 0,
    claimed: true,
    stage: 'standing',
    verdict: 'none',
    ...overrides,
  };
}

describe('the cast size', () => {
  it("is the service's own agent count", () => {
    expect(MARKET_DATA).toBeDefined();
    if (MARKET_DATA === undefined) return;

    expect(castSize(MARKET_DATA)).toBe(MARKET_DATA_REPORT_AGENT_COUNT);
  });

  it('is three, which is what the window promises', () => {
    expect(MARKET_DATA_REPORT_AGENT_COUNT).toBe(3);
    expect(CAST_KINDS).toHaveLength(MARKET_DATA_REPORT_AGENT_COUNT);
  });

  it('refuses a service that states no count rather than guessing one', () => {
    const unavailable = GAME_SERVICES.find((service) => !service.available);

    expect(unavailable).toBeDefined();
    if (unavailable === undefined) return;

    expect(() => castSize(unavailable)).toThrow(/states no agent count/);
  });

  it('refuses to form a plan when the count and the kinds disagree', () => {
    // The failing direction for the one thing the player would see: a window
    // promising three and a round sending two.
    const lying: GameService = { ...(MARKET_DATA as GameService), agentCount: 2 };

    expect(() => buildCastPlan(lying, seededRandom(1))).toThrow(
      /promises 2 agents but a round has 3 kinds/,
    );
  });
});

describe('the cast plan', () => {
  it('is one of each kind', () => {
    expect(MARKET_DATA).toBeDefined();
    if (MARKET_DATA === undefined) return;

    for (let seed = 0; seed < 50; seed += 1) {
      const plan = buildCastPlan(MARKET_DATA, seededRandom(seed));

      expect(plan).toHaveLength(3);
      expect(isOneOfEachKind(plan), `seed ${seed}`).toBe(true);
    }
  });

  it('fills slots 0, 1 and 2 exactly once each', () => {
    expect(MARKET_DATA).toBeDefined();
    if (MARKET_DATA === undefined) return;

    const plan = buildCastPlan(MARKET_DATA, seededRandom(7));

    expect(plan.map((entry) => entry.slot).sort()).toEqual([0, 1, 2]);
  });

  it('puts every kind in every slot over many rounds', () => {
    expect(MARKET_DATA).toBeDefined();
    if (MARKET_DATA === undefined) return;

    // The brief: each role appears in each of the three slots, so the slot
    // never hints at the role.
    const seen = new Map<CastKind, Set<number>>(
      CAST_KINDS.map((kind) => [kind, new Set<number>()]),
    );

    for (let seed = 0; seed < 200; seed += 1) {
      for (const entry of buildCastPlan(MARKET_DATA, seededRandom(seed))) {
        seen.get(entry.kind)?.add(entry.slot);
      }
    }

    for (const kind of CAST_KINDS) {
      expect([...(seen.get(kind) ?? [])].sort(), `${kind} slots`).toEqual([0, 1, 2]);
    }
  });

  it('does not favour a slot for any kind', () => {
    expect(MARKET_DATA).toBeDefined();
    if (MARKET_DATA === undefined) return;

    // A shuffle independent of kind: over many rounds each kind lands in each
    // slot about a third of the time. A plan that quietly ordered the kinds
    // would show up as a slot it never leaves.
    const rounds = 1200;
    const counts = new Map<string, number>();

    for (let seed = 0; seed < rounds; seed += 1) {
      for (const entry of buildCastPlan(MARKET_DATA, seededRandom(seed))) {
        const key = `${entry.kind}:${entry.slot}`;

        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }

    for (const kind of CAST_KINDS) {
      for (const slot of [0, 1, 2]) {
        const share = (counts.get(`${kind}:${slot}`) ?? 0) / rounds;

        expect(share, `${kind} in slot ${slot}`).toBeGreaterThan(0.25);
        expect(share, `${kind} in slot ${slot}`).toBeLessThan(0.42);
      }
    }
  });

  it('repeats exactly for the same seed, so a round can be replayed', () => {
    expect(MARKET_DATA).toBeDefined();
    if (MARKET_DATA === undefined) return;

    const a = buildCastPlan(MARKET_DATA, seededRandom(42));
    const b = buildCastPlan(MARKET_DATA, seededRandom(42));

    expect(a).toEqual(b);
  });

  it('does not always give the same order, which would be no shuffle at all', () => {
    expect(MARKET_DATA).toBeDefined();
    if (MARKET_DATA === undefined) return;

    const orders = new Set<string>();

    for (let seed = 0; seed < 100; seed += 1) {
      orders.add(
        buildCastPlan(MARKET_DATA, seededRandom(seed))
          .map((entry) => entry.kind)
          .join(','),
      );
    }

    // Three kinds have six orderings; a fixed order would give one.
    expect(orders.size).toBe(6);
  });
});

describe('isOneOfEachKind', () => {
  it('rejects two of a kind', () => {
    expect(
      isOneOfEachKind([
        { kind: 'legit', slot: 0 },
        { kind: 'legit', slot: 1 },
        { kind: 'disguised', slot: 2 },
      ]),
    ).toBe(false);
  });

  it('rejects a kind missing', () => {
    expect(
      isOneOfEachKind([
        { kind: 'legit', slot: 0 },
        { kind: 'disguised', slot: 1 },
      ]),
    ).toBe(false);
  });

  it('accepts one of each', () => {
    expect(
      isOneOfEachKind([
        { kind: 'disguised', slot: 0 },
        { kind: 'claims-nothing', slot: 1 },
        { kind: 'legit', slot: 2 },
      ]),
    ).toBe(true);
  });
});

describe('the shuffle', () => {
  it('keeps every item', () => {
    const items = [1, 2, 3, 4, 5];

    expect(shuffle(items, seededRandom(3)).sort((a, b) => a - b)).toEqual(items);
  });

  it('leaves the original alone', () => {
    const items = [1, 2, 3, 4, 5];

    shuffle(items, seededRandom(3));
    expect(items).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('an arriving agent', () => {
  it('arrives unverified, whatever it claims', () => {
    const stranger = arrivingView(agentClaiming('agent-stranger', null), 1);
    const claimant = arrivingView(agentClaiming('agent-claimant', 'JyP9'), 2);

    expect(stranger.stage).toBe('arriving');
    expect(stranger.verdict).toBe('none');
    expect(claimant.stage).toBe('arriving');
    expect(claimant.verdict).toBe('none');
  });

  it('records only whether it claimed, never what', () => {
    const claimant = arrivingView(agentClaiming('agent-claimant', 'JyP9USAPxy4jtXQMrtKT9'), 0);

    expect(claimant.claimed).toBe(true);
    expect(arrivingView(agentClaiming('agent-stranger', null), 0).claimed).toBe(false);
    // The view carries no token, no role and no name — only the id and the fact
    // of a claim.
    expect(Object.keys(claimant).sort()).toEqual(['claimed', 'id', 'slot', 'stage', 'verdict']);
  });
});

describe("a robot's look", () => {
  it('is unverified and silver before any check', () => {
    expect(appearanceOf(view({ verdict: 'none' }))).toEqual({
      look: 'unverified',
      marker: 'silver',
      markerHidden: false,
    });
  });

  it('is verified and gold after a pass', () => {
    expect(appearanceOf(view({ verdict: 'passed' }))).toEqual({
      look: 'verified',
      marker: 'gold',
      markerHidden: false,
    });
  });

  it('is the villain and red when a claim fails', () => {
    expect(appearanceOf(view({ claimed: true, verdict: 'failed' }))).toEqual({
      look: 'villain',
      marker: 'red',
      markerHidden: false,
    });
  });

  it('keeps the unverified look and turns red when an agent that claimed nothing fails', () => {
    expect(appearanceOf(view({ claimed: false, verdict: 'failed' }))).toEqual({
      look: 'unverified',
      marker: 'red',
      markerHidden: false,
    });
  });

  it('is unchanged when a check could not be completed', () => {
    // Decision 3: unavailable is never a verdict. The robot and its silver
    // marker stay exactly as they were, for a claimant and a stranger alike.
    const before = appearanceOf(view({ verdict: 'none' }));

    expect(appearanceOf(view({ claimed: true, verdict: 'unavailable' }))).toEqual(before);
    expect(appearanceOf(view({ claimed: false, verdict: 'unavailable' }))).toEqual(before);
  });

  it('hides the marker while paying and after payment, and shows it otherwise', () => {
    expect(appearanceOf(view({ stage: 'paying' })).markerHidden).toBe(true);
    expect(appearanceOf(view({ stage: 'settled' })).markerHidden).toBe(true);
    expect(appearanceOf(view({ stage: 'standing' })).markerHidden).toBe(false);
    expect(appearanceOf(view({ stage: 'arriving' })).markerHidden).toBe(false);
    expect(appearanceOf(view({ stage: 'leaving' })).markerHidden).toBe(false);
  });

  it('shows the marker again if a payment fails', () => {
    // A failed payment is a robot back to standing, so the marker returns —
    // red, because the check behind it had already failed.
    const paying = appearanceOf(view({ claimed: true, verdict: 'failed', stage: 'paying' }));
    const backToStanding = appearanceOf(
      view({ claimed: true, verdict: 'failed', stage: 'standing' }),
    );

    expect(paying.markerHidden).toBe(true);
    expect(backToStanding.markerHidden).toBe(false);
    expect(backToStanding.marker).toBe('red');
  });
});

describe('sameness before a verdict', () => {
  it('gives every agent the same look, whatever it claims', () => {
    // The brief: for any two true roles the pre-verdict look, face, lights,
    // flame colours and marker colour are equal. The look name is what carries
    // all of those, so one comparison covers them.
    const claimant = appearanceOf(view({ claimed: true, verdict: 'none' }));
    const stranger = appearanceOf(view({ claimed: false, verdict: 'none' }));

    expect(claimant).toEqual(stranger);
  });

  it('gives every agent the same look in every slot and stage before a verdict', () => {
    const looks = new Set<string>();

    for (const claimed of [true, false]) {
      for (const slot of [0, 1, 2]) {
        for (const stage of AGENT_STAGES) {
          const { look, marker } = appearanceOf(view({ claimed, slot, stage, verdict: 'none' }));

          looks.add(`${look}/${marker}`);
        }
      }
    }

    // One look and one marker colour across every combination: nothing about a
    // slot, a stage or a claim shows before the check finishes.
    expect([...looks]).toEqual(['unverified/silver']);
  });

  it('is told apart only once a verdict lands', () => {
    const claimant = appearanceOf(view({ claimed: true, verdict: 'failed' }));
    const stranger = appearanceOf(view({ claimed: false, verdict: 'failed' }));

    // The direction that matters: after a failed check they differ.
    expect(claimant).not.toEqual(stranger);
  });
});

describe('the look needs no role', () => {
  it('is decided by claim, stage and verdict alone', () => {
    // `AgentView` has no role field to read, and `appearanceOf` takes nothing
    // else. This asserts the shape rather than the wording: a role added to the
    // view later would fail here.
    const keys = Object.keys(view()).sort();

    expect(keys).toEqual(['claimed', 'id', 'slot', 'stage', 'verdict']);
    expect(keys).not.toContain('role');
    expect(keys).not.toContain('roleKnowledge');
    expect(keys).not.toContain('kind');
  });

  it('covers every stage and verdict without ever needing one', () => {
    // Exhaustive: every combination resolves to a look, so there is no case
    // where something else would have to be consulted.
    for (const stage of AGENT_STAGES) {
      for (const verdict of AGENT_VERDICTS) {
        for (const claimed of [true, false]) {
          const appearance = appearanceOf(view({ stage, verdict, claimed }));

          expect(['unverified', 'verified', 'villain']).toContain(appearance.look);
          expect(['silver', 'gold', 'red']).toContain(appearance.marker);
        }
      }
    }
  });

  it('reaches all eight states the brief names', () => {
    // unverified, passed, failed-disguised, failed-claimed-nothing,
    // unavailable, paying, settled, and dismissed — the last being an agent no
    // longer in the list, which is why it is not a stage.
    expect(appearanceOf(view({ verdict: 'none' })).look).toBe('unverified');
    expect(appearanceOf(view({ verdict: 'passed' })).look).toBe('verified');
    expect(appearanceOf(view({ verdict: 'failed', claimed: true })).look).toBe('villain');
    expect(appearanceOf(view({ verdict: 'failed', claimed: false })).look).toBe('unverified');
    expect(appearanceOf(view({ verdict: 'unavailable' })).marker).toBe('silver');
    expect(appearanceOf(view({ stage: 'paying' })).markerHidden).toBe(true);
    expect(appearanceOf(view({ stage: 'settled' })).markerHidden).toBe(true);
    expect(AGENT_STAGES).not.toContain('dismissed');
  });
});

describe('what reaches the scene, and what does not', () => {
  it('is exactly the id, the slot, the claim, the stage and the verdict', () => {
    const view = arrivingView(agentClaiming('agent-legit', 'JyP9USAPxy4jtXQMrtKT9'), 0);

    // `agents`' requirement "Agents reach the scene as plain state" pins this
    // list. The card shows an offer price and, after a verdict, a token id —
    // and neither may travel this way, because the scene draws every robot
    // identically until a check has run.
    expect(Object.keys(view).sort()).toEqual(['claimed', 'id', 'slot', 'stage', 'verdict']);
  });

  it('carries no price and no offer, so a robot cannot be priced by eye', () => {
    const view = arrivingView(agentClaiming('agent-villain', 'JyP9XjhfyVMA6MyyU4S8Y'), 1);
    const written = JSON.stringify(view);

    expect(written).not.toContain('100000');
    expect(written).not.toContain('250000');
    expect(written).not.toContain('EUDemo');
    expect(view).not.toHaveProperty('offer');
    expect(view).not.toHaveProperty('price');
  });
});
