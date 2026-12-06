/**
 * A round's cast: how many agents arrive, of which kinds, in which slots — and
 * what each one's robot looks like.
 *
 * `docs/visual-spec/05-robots.md` decision 4 is the authority: three agents a
 * round, one of each kind, so every round shows every outcome, and which agent
 * takes which slot is shuffled every round so position never hints at a role.
 *
 * **Why the plan and the agents are separate.** The kinds cannot be read back
 * off the agents. A stranger is recognisable — it claims nothing — but a legit
 * agent and a villain disguised as one both claim an identity, and telling them
 * apart before a check is precisely what the game withholds
 * (`openspec/specs/agent-identity`). So the kinds live in a **plan** that is
 * consumed once, when the arrivals are built, and then dropped. Nothing keeps
 * it, and nothing reads a kind again: after that the look comes from the
 * agent's own claim plus a plain verdict.
 *
 * **Why the size is not written here.** `services.ts` already states how many
 * agents answer a request, and the service window shows that figure to the
 * player. A count declared twice is a promise that can go stale, so this module
 * reads it and `cast.source.test.ts` fails if a number is typed beside it.
 */

import type { Agent, AgentId } from './agent';
import type { GameService } from './services';

/**
 * What a round needs one of.
 *
 * `claims-nothing` is the stranger, `legit` the certified merchant, and
 * `disguised` the villain wearing a legit agent's story. The names say what the
 * player can and cannot see rather than naming roles, because a role is not
 * something this layer may hold.
 */
export type CastKind = 'claims-nothing' | 'legit' | 'disguised';

export const CAST_KINDS: readonly CastKind[] = Object.freeze([
  'claims-nothing',
  'legit',
  'disguised',
]);

/** One agent's place in a round, before the agent itself exists. */
export interface CastPlanEntry {
  readonly kind: CastKind;
  /** 0, 1 or 2 — left, centre and right in front of the portal. */
  readonly slot: number;
}

export type CastPlan = readonly CastPlanEntry[];

/** How many agents answer a request for this service. */
export function castSize(service: GameService): number {
  const count = service.agentCount;

  if (count === undefined) {
    throw new Error(
      `[voxel-guard/web] the ${service.name} states no agent count, so no cast can be formed`,
    );
  }

  return count;
}

/** A source of numbers in [0, 1). Injected so a round can be replayed exactly. */
export type Random = () => number;

/**
 * A small deterministic generator, for tests and for any replay that has to
 * land on the same shuffle twice. Not used by the game itself.
 */
export function seededRandom(seed: number): Random {
  let state = seed >>> 0;

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;

    let t = state;

    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher–Yates, so every ordering is equally likely. */
export function shuffle<T>(items: readonly T[], random: Random): T[] {
  const out = [...items];

  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = out[i];
    const b = out[j];

    if (a !== undefined && b !== undefined) {
      out[i] = b;
      out[j] = a;
    }
  }

  return out;
}

/**
 * The plan for one round: one of each kind, in a shuffled slot order.
 *
 * Refuses to form a plan whose size disagrees with what the service promises,
 * which is the one way the window and the floor could ever disagree.
 */
export function buildCastPlan(service: GameService, random: Random): CastPlan {
  const size = castSize(service);

  if (size !== CAST_KINDS.length) {
    throw new Error(
      `[voxel-guard/web] the ${service.name} promises ${size} agents but a round has ` +
        `${CAST_KINDS.length} kinds, one of each — the two cannot both be right`,
    );
  }

  // The shuffle is over the kinds, not the slots, and nothing about a kind
  // enters the slot it lands in: that is what keeps position from hinting.
  return Object.freeze(
    shuffle(CAST_KINDS, random).map((kind, slot) => Object.freeze({ kind, slot })),
  );
}

/** Whether a plan is one of each kind. */
export function isOneOfEachKind(plan: CastPlan): boolean {
  if (plan.length !== CAST_KINDS.length) return false;

  const kinds = new Set(plan.map((entry) => entry.kind));

  return CAST_KINDS.every((kind) => kinds.has(kind));
}

// ---------------------------------------------------------------------------
// What a robot looks like
// ---------------------------------------------------------------------------

/**
 * Where an agent is in the round, as far as its robot is concerned.
 *
 * `dismissed` is not here: an agent the player sent away is an agent no longer
 * in the list, and its robot leaves because it is gone rather than because it
 * holds a state saying so.
 */
export type AgentStage = 'arriving' | 'standing' | 'paying' | 'settled' | 'leaving';

export const AGENT_STAGES: readonly AgentStage[] = Object.freeze([
  'arriving',
  'standing',
  'paying',
  'settled',
  'leaving',
]);

/** What a check has said about an agent so far. */
export type AgentVerdict = 'none' | 'passed' | 'failed' | 'unavailable';

export const AGENT_VERDICTS: readonly AgentVerdict[] = Object.freeze([
  'none',
  'passed',
  'failed',
  'unavailable',
]);

/**
 * One agent as the scene receives it: plain values only, no rendering type and
 * no role.
 */
export interface AgentView {
  readonly id: AgentId;
  readonly slot: number;
  /**
   * Whether this agent claimed an identity at all. Public from the moment it
   * arrives, and half of what decides the look after a failed check — the other
   * half being the verdict. A role is never needed.
   */
  readonly claimed: boolean;
  readonly stage: AgentStage;
  readonly verdict: AgentVerdict;
}

/** The three looks the brief draws. */
export type AgentLookName = 'unverified' | 'verified' | 'villain';

/** The three marker colours the brief gives. */
export type AgentMarkerColour = 'silver' | 'gold' | 'red';

export interface AgentAppearance {
  readonly look: AgentLookName;
  readonly marker: AgentMarkerColour;
  /** The marker is hidden while paying, after payment and when dismissed. */
  readonly markerHidden: boolean;
}

/** An agent's view, as it arrives: unverified, standing in its slot. */
export function arrivingView(agent: Agent, slot: number): AgentView {
  return Object.freeze({
    id: agent.id,
    slot,
    claimed: agent.claimedTokenId !== null,
    stage: 'arriving',
    verdict: 'none',
  });
}

/**
 * What an agent's robot and marker look like.
 *
 * The whole table, from the brief's decisions 1 to 3:
 *
 * | claim | verdict | look | marker |
 * |---|---|---|---|
 * | any | none | unverified | silver |
 * | any | unavailable | unverified | silver |
 * | claimed | passed | verified | gold |
 * | claimed | failed | villain | red |
 * | claimed nothing | failed | unverified | red |
 *
 * `unavailable` is the same row as `none` on purpose, and that is decision 3
 * read carefully: a check that could not be completed leaves the robot and its
 * silver marker **exactly as they were**, and the only state a check can be
 * attempted from is unverified. So "unchanged" and "unverified with a silver
 * marker" are the same answer here, not two.
 *
 * An agent that claimed nothing can never pass — it claimed nothing to verify —
 * so that row is absent rather than decided.
 */
export function appearanceOf(view: AgentView): AgentAppearance {
  const markerHidden = view.stage === 'paying' || view.stage === 'settled';

  if (view.verdict === 'passed') {
    return Object.freeze({ look: 'verified', marker: 'gold', markerHidden });
  }

  if (view.verdict === 'failed') {
    return Object.freeze({
      // The disguise drops; an agent that claimed nothing had none to drop.
      look: view.claimed ? 'villain' : 'unverified',
      marker: 'red',
      markerHidden,
    });
  }

  // `none` and `unavailable`: untouched.
  return Object.freeze({ look: 'unverified', marker: 'silver', markerHidden });
}
