/**
 * Stand-in verify, pay and deliver services, for tests and development only.
 *
 * They live in the dev layer because nothing but the entry file may import it,
 * and the production build has been proven to exclude the layer entirely — so a
 * stand-in cannot be wired into what players receive, even by accident.
 *
 * Deterministic by construction: the same configuration always answers the
 * same way. Delays are gates the caller releases, never timers, so an async
 * test is instant and never reads a clock.
 *
 * See openspec/specs/fake-services.
 */

import {
  toRegistryTokenId,
  type Agent,
  type AgentId,
  type Amount,
  type DeliveryPort,
  type DeliveryResult,
  type LegitAgent,
  type OrderRef,
  type PaymentPort,
  type PaymentResult,
  type VerificationCheck,
  type VerificationPort,
  type VerificationResult,
} from '../game/index';

/** Unique marker proving the stand-ins never reach a production build. */
export const FAKE_SERVICES_SENTINEL = 'VG_FAKE_SERVICES_ONLY_7b2e51';

/** What a configured agent turns out to be when verified. */
export type FakeAgentRole = 'legit' | 'villain' | 'stranger' | 'unreachable';

export type FakeServicesConfig = {
  /** What each agent turns out to be. An unlisted agent is a stranger. */
  readonly roles?: { readonly [agentId: string]: FakeAgentRole };
  /** When set, every payment fails with this reason. */
  readonly paymentFails?: string;
  /**
   * When set, every payment comes back **pending** with this reason, until it
   * is asked about.
   *
   * The only way to stage a pending payment without a chain: a real one needs
   * a confirmation that times out, which a testnet will not do on request.
   */
  readonly paymentPends?: string;
  /**
   * When set, a payment comes back **unsure** with this reason — neither
   * confirmed nor known to have left the money alone — and so does a question
   * about one, when `pendingResolvesTo` says `unsure`.
   *
   * Staged here because the real server answers it only from
   * `/payment-status`, and only for an order whose record it can no longer
   * read. That is not a state a testnet can be asked to produce.
   */
  readonly paymentUnsure?: string;
  /**
   * What asking about a pending payment answers. Defaults to settled.
   *
   * `pending` keeps it unresolved, so asking repeatedly can be watched.
   * `unsure` is the answer that cannot say whether value moved.
   */
  readonly pendingResolvesTo?: 'paid' | 'failed' | 'pending' | 'unsure';
  /** When set, every delivery fails with this reason. */
  readonly deliveryFails?: string;
  /** When set, the first delivery per order fails with this reason, then succeeds. */
  readonly deliveryFailsOnce?: string;
};

/**
 * Holds answers back until released, so a test can observe something being in
 * progress without waiting for real time to pass.
 */
export type Gate = {
  /** Called by the stand-ins before answering. */
  readonly wait: () => Promise<void>;
  /** Let every held answer through. */
  readonly release: () => void;
};

/** A gate that holds answers until `release` is called, and is open from then on. */
export function createGate(): Gate {
  let waiters: (() => void)[] = [];
  let open = false;
  return {
    wait: () =>
      new Promise<void>((resolve) => {
        if (open) {
          resolve();
          return;
        }
        waiters.push(resolve);
      }),
    release: () => {
      open = true;
      const pending = waiters;
      waiters = [];
      pending.forEach((resolve) => {
        resolve();
      });
    },
  };
}

/**
 * A gate that lets through only what is waiting when it is released, and then
 * holds again.
 *
 * The difference from {@link createGate} is the whole point: there, one release
 * opens the gate for good, so only the first held answer can ever be watched.
 * Here each release frees exactly the answers outstanding at that moment, so a
 * verification, then a payment, then a delivery can be watched one at a time.
 *
 * Releasing with nothing waiting does nothing — it is not stored up for the
 * next answer.
 */
export function createHoldingGate(): Gate {
  let waiters: (() => void)[] = [];
  return {
    wait: () =>
      new Promise<void>((resolve) => {
        waiters.push(resolve);
      }),
    release: () => {
      // Taken before resolving: a waiter that asks again in response to being
      // freed must be held, not freed by the release that woke it.
      const pending = waiters;
      waiters = [];
      pending.forEach((resolve) => {
        resolve();
      });
    },
  };
}

/** A gate that never holds anything back. */
const openGate: Gate = { wait: () => Promise.resolve(), release: () => undefined };

/**
 * The checks a badge check reports, named as the real registry names them so
 * the harness shows the shape the server will really produce.
 */
const CHECK_NAMES = [
  'on_chain_agent_found',
  'status_active',
  'has_agent_uri',
  'card_fetched',
  'hash_matches_on_chain',
  'badge_present',
  'badge_well_formed',
] as const;

/** Every check passing, except the ones named as failing. */
function checksWith(failing: { readonly [name: string]: boolean }): VerificationCheck[] {
  return CHECK_NAMES.map((name) => ({ name, passed: failing[name] ?? true }));
}

/**
 * The token id a stand-in verdict names its agent with.
 *
 * Deliberately **not** the real 1309 or 1484: a stand-in that answers with the
 * real registry's ids invites a reader to trust the number, and this module
 * exists to be obviously deterministic rather than convincing. What matters to
 * anything downstream is only that a verdict names somebody and an unconfirmed
 * claim names nobody, and both of those are what this reproduces.
 */
const STAND_IN_TOKEN_IDS = {
  legit: toRegistryTokenId('900001'),
  villain: toRegistryTokenId('900002'),
} as const;

/** No such agent on chain: nothing after the lookup could be examined. */
function notFound(): VerificationResult {
  return {
    outcome: 'failed',
    role: 'stranger',
    // Nobody confirmed, so nobody is named.
    tokenId: null,
    checks: [
      { name: 'on_chain_agent_found', passed: false },
      ...CHECK_NAMES.slice(1).map((name) => ({ name, passed: false })),
    ],
    issues: [
      {
        field: 'token_address',
        severity: 'error',
        message: 'no agent with that token address is registered on chain',
      },
    ],
  };
}

/** A payment the stand-in was asked to make. */
export type PaymentAsked = {
  readonly order: OrderRef;
  readonly agentId: AgentId;
  readonly amount: Amount;
};

export type FakeServices = {
  readonly verification: VerificationPort;
  readonly payment: PaymentPort;
  readonly delivery: DeliveryPort;
  /** How many times each service was asked, for tests about double-clicking. */
  readonly calls: () => {
    readonly verify: number;
    readonly pay: number;
    readonly collect: number;
    /** How many times a payment was asked about again. */
    readonly status: number;
  };
  /** Which orders were asked about, in order, so a test can check it. */
  readonly statuses: () => readonly OrderRef[];
  /** What each payment was asked to do, in order, so a test can check it. */
  readonly payments: () => readonly PaymentAsked[];
};

export function createFakeServices(
  config: FakeServicesConfig = {},
  gate: Gate = openGate,
): FakeServices {
  const roles = config.roles ?? {};
  let verifyCalls = 0;
  let payCalls = 0;
  let statusCalls = 0;
  const statusAsked: OrderRef[] = [];
  let collectCalls = 0;
  const deliveriesAttempted = new Set<string>();
  const paymentsAsked: PaymentAsked[] = [];

  function roleOf(agentId: AgentId): FakeAgentRole {
    return roles[agentId] ?? 'stranger';
  }

  const verification: VerificationPort = {
    verify: async (agent: Agent): Promise<VerificationResult> => {
      verifyCalls += 1;
      await gate.wait();

      // An agent with no on-chain record is a stranger, whatever it was
      // configured as. The absence of a record decides it — the obligation
      // recorded by the service interfaces change.
      if (agent.claimedTokenId === null) {
        return notFound();
      }

      switch (roleOf(agent.id)) {
        case 'legit':
          return {
            outcome: 'passed',
            role: 'legit',
            tokenId: STAND_IN_TOKEN_IDS.legit,
            checks: checksWith({}),
            issues: [],
          };
        case 'villain':
          return {
            outcome: 'failed',
            role: 'villain',
            // Found on chain, so it is named — a caught disguise still has an
            // identity, which is the whole point of catching it.
            tokenId: STAND_IN_TOKEN_IDS.villain,
            // Mirrors the real registry's broken-badge case: found and active,
            // but the card no longer hashes to what was recorded on chain.
            checks: checksWith({ hash_matches_on_chain: false }),
            issues: [
              {
                field: 'metadata_hash',
                severity: 'error',
                message: 'card SHA-256 does not match the on-chain metadata_hash',
              },
            ],
          };
        case 'stranger':
          return notFound();
        case 'unreachable':
          return { outcome: 'unavailable', reason: 'the stand-in was set to be unreachable' };
      }
    },
  };

  const payment: PaymentPort = {
    pay: async (order: OrderRef, agent: LegitAgent, amount: Amount): Promise<PaymentResult> => {
      payCalls += 1;
      paymentsAsked.push({ order, agentId: agent.id, amount });
      await gate.wait();
      if (config.paymentFails !== undefined) {
        return { outcome: 'failed', reason: config.paymentFails };
      }
      if (config.paymentPends !== undefined) {
        // Submitted, not confirmed. Carries a reference, because that is what
        // makes it answerable again.
        return {
          outcome: 'pending',
          transactionRef: `tx-for-${order}`,
          reason: config.paymentPends,
        };
      }
      if (config.paymentUnsure !== undefined) {
        // Weaker than pending: no reference, and no claim either way about
        // whether value moved. The real server never answers this to a payment
        // — only to a question about one — so this exists for the branch's
        // sake rather than to imitate a thing `/pay` does.
        return { outcome: 'unsure', reason: config.paymentUnsure };
      }
      return { outcome: 'paid', transactionRef: `tx-for-${order}` };
    },

    status: async (order: OrderRef): Promise<PaymentResult> => {
      statusCalls += 1;
      statusAsked.push(order);
      await gate.wait();

      switch (config.pendingResolvesTo ?? 'paid') {
        case 'failed':
          return { outcome: 'failed', reason: 'the stand-in was set to reject on resolution' };
        case 'pending':
          return {
            outcome: 'pending',
            transactionRef: `tx-for-${order}`,
            reason: config.paymentPends ?? 'the stand-in is still not sure',
          };
        case 'unsure':
          // The one the real server actually answers this way: asked about an
          // order it holds no usable record for, it can neither confirm the
          // payment nor say the money stayed put.
          return {
            outcome: 'unsure',
            reason: config.paymentUnsure ?? 'the stand-in can no longer tell',
          };
        case 'paid':
          return { outcome: 'paid', transactionRef: `tx-for-${order}` };
      }
    },
  };

  const delivery: DeliveryPort = {
    collect: async (order: OrderRef): Promise<DeliveryResult> => {
      collectCalls += 1;
      const firstAttempt = !deliveriesAttempted.has(order);
      deliveriesAttempted.add(order);
      await gate.wait();

      if (config.deliveryFails !== undefined) {
        return { outcome: 'failed', reason: config.deliveryFails };
      }
      if (config.deliveryFailsOnce !== undefined && firstAttempt) {
        return { outcome: 'failed', reason: config.deliveryFailsOnce };
      }
      return {
        outcome: 'delivered',
        delivery: {
          deliveryRef: `delivery-for-${order}`,
          viewHandle: `view-${order}`,
          downloadHandle: `download-${order}`,
        },
      };
    },
  };

  return {
    verification,
    payment,
    delivery,
    calls: () => ({
      verify: verifyCalls,
      pay: payCalls,
      collect: collectCalls,
      status: statusCalls,
    }),
    statuses: () => [...statusAsked],
    payments: () => [...paymentsAsked],
  };
}
