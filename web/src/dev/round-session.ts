/**
 * One session of the developer harness: the single place that builds a runtime.
 *
 * This is the only module in the harness that names the stand-in services or
 * the runtime implementation. It hands back the runtime as the game-layer
 * `RoundRuntime` interface — exactly what the real interface will be given by
 * `main.ts` — plus an opaque way to release held answers. The page module can
 * therefore reach nothing but the interface, which is enforced by a lint rule
 * scoped to that module rather than left to good intentions.
 *
 * See openspec/specs/dev-round-page.
 */

import {
  toAgentId,
  toAgentTokenId,
  toAmount,
  UNESTABLISHED_ROLE,
  type Agent,
  type AgentId,
  type Amount,
  type RoundRuntime,
} from '../game/index';
import { createAgeCheckPort, type AgeCheckPort } from '../services/age-check';
import { createRoundRuntime } from '../services/round-runtime';
import { createWalletPort, type WalletPort } from '../services/wallet';
import { createDeliveryPort } from '../services/delivery';
import { createPaymentPort } from '../services/payment';
import { createOrderRefs, type NewOrderRef } from '../services/order-ref';
import {
  createAnchorAsk,
  createLogReader,
  type AnchorAsk,
  type LogReader,
} from '../services/trust-log';
import { createVerificationPort } from '../services/verification';

import {
  createFakeServices,
  createGate,
  createHoldingGate,
  type FakeAgentRole,
  type FakeServicesConfig,
  type Gate,
} from './fake-services';

/**
 * What an agent in the cast turns out to be, in the harness's own words.
 *
 * `outage` rather than the stand-ins' `unreachable`, because that is what the
 * harness is showing: not a kind of agent, but a check that could not be run.
 * The translation lives here, at the same seam the real interface will need it.
 */
export type CastRole = 'legit' | 'villain' | 'stranger' | 'outage';

export const CAST_ROLES: readonly CastRole[] = ['legit', 'villain', 'stranger', 'outage'];

/** Who is in the round, and what each turns out to be when verified. */
export type CastMember = {
  readonly agentId: AgentId;
  readonly role: CastRole;
};

/** The whole setup of a round: who is in it and what the services do. */
export type Cast = {
  readonly members: readonly CastMember[];
  /** When true, every payment fails. */
  readonly paymentFails: boolean;
  /**
   * When true, the stand-in leaves every payment **pending** — submitted and
   * not confirmed — so the resolve path can be played by hand.
   *
   * Only the stand-in. A real pending payment needs a confirmation that times
   * out, which a testnet will not do on request, so with real payment on this
   * does nothing.
   */
  readonly paymentPending: boolean;
  /** When true, every delivery fails. */
  readonly deliveryFails: boolean;
  /** When true, answers are held back until released. */
  readonly holdAnswers: boolean;
  /**
   * When true, verification is answered by the real server rather than the
   * stand-in. Delivery is stood in either way, so a whole round still
   * completes; payment follows {@link Cast.realPayment}.
   */
  readonly realVerification: boolean;
  /**
   * When true, payment is made by the real server rather than the stand-in —
   * which **moves real testnet EUDemo**.
   *
   * Requires {@link Cast.realVerification}: the server establishes the agent's
   * verdict again before paying, so paying for real while verifying against a
   * stand-in would mean the round and the money disagreed about who the agent
   * is. {@link createRoundSession} refuses that combination rather than
   * quietly picking one.
   */
  readonly realPayment: boolean;
  /**
   * When true, delivery is collected from the real server rather than the
   * stand-in — so the round ends in the report the agent actually produced.
   *
   * Spends nothing itself. The report was bought when the order was paid for,
   * so this only decides who is asked for it.
   *
   * Requires {@link Cast.realPayment}, and for a plainer reason than the
   * verification coupling: the server can only deliver an order it really
   * bought, so collecting for real after a stood-in payment would ask about an
   * order the server has never heard of and fail every time.
   * {@link createRoundSession} refuses that combination rather than presenting
   * a misconfiguration as a delivery failure.
   */
  readonly realDelivery: boolean;
};

/** The agent id the harness uses for each role, named for what it is. */
export function castAgentId(role: CastRole): AgentId {
  return toAgentId(`agent-${role}`);
}

/** The cast the harness starts with: one legit agent, everything succeeding. */
export function defaultCast(): Cast {
  return {
    members: [{ agentId: castAgentId('legit'), role: 'legit' }],
    paymentFails: false,
    paymentPending: false,
    deliveryFails: false,
    holdAnswers: false,
    // The stand-in by default, so the standard tests and the offline guarantee
    // are untouched: choosing the real server is a deliberate act.
    realVerification: false,
    // And paying for real is a more deliberate one still: it spends.
    realPayment: false,
    // Stood in too, so a round still completes with no server running.
    realDelivery: false,
  };
}

/**
 * Where the server is, and how long to wait for it.
 *
 * `127.0.0.1` rather than `localhost` because that is the address the server
 * binds to, and on some machines they resolve differently. The dev server is
 * pinned to port 5173 so this keeps agreeing with the server's one allowed
 * origin — see `web/vite.config.ts`.
 */
const DEFAULT_SERVER_URL = 'http://127.0.0.1:8787';

/** Long enough for a badge check, which fetches a card over the internet. */
const SERVER_TIMEOUT_MS = 20000;

/**
 * Longer still for a payment.
 *
 * A payment verifies the agent again, reads a balance, submits a transaction
 * and then waits for the chain to finalise it. The server has its own bounded
 * deadline for all of that; this only has to outlast it, so the browser hears
 * the answer rather than giving up first.
 */
const PAYMENT_TIMEOUT_MS = 120000;

function serverUrl(): string {
  const configured: unknown = import.meta.env.VITE_SERVER_URL;
  return typeof configured === 'string' && configured !== '' ? configured : DEFAULT_SERVER_URL;
}

/** The stand-ins' word for what the harness calls `outage`. */
function toFakeRole(role: CastRole): FakeAgentRole {
  return role === 'outage' ? 'unreachable' : role;
}

/**
 * The CIS-8004 token address each cast member claims.
 *
 * These matter for real: against the real server the cast's role is ignored
 * entirely and the **claimed token decides the verdict**, because the answer
 * comes from the chain. Giving every agent the same token — as this first did —
 * made the villain verify as legit, which is the kind of bug a stand-in can
 * never show you.
 *
 * `agent-outage` is the awkward one, and the reasoning is worth keeping.
 * **An outage is a property of the service, not of an agent**, so no token can
 * truly stage one. It cannot claim *nothing* either: the stand-ins treat an
 * absent token as deciding the matter — a stranger, whatever the role says —
 * so claiming nothing would silently cost the harness its outage role.
 *
 * So it claims a **deliberately invalid** address. A token address is
 * base58**check**, so this one fails its checksum: the registry cannot make
 * sense of it and answers prose rather than a verdict, which the server reports
 * as the check not having been run. Under the stand-in the role answers
 * `unreachable`. Both paths therefore read `unavailable`, which is what the
 * cast member is named for — though for different reasons, and the real one is
 * "we sent nonsense" rather than "the service is down". To see a genuine
 * outage, stop the server.
 */
const CLAIMED_TOKENS: { readonly [role in CastRole]: string | null } = {
  // Token 1309, the legit merchant. Its badge is valid.
  legit: 'JyP9USAPxy4jtXQMrtKT9',
  // Token 1484, permanently broken: its card no longer hashes to the chain.
  villain: 'JyP9XjhfyVMA6MyyU4S8Y',
  // No on-chain record at all, which decides the matter by itself.
  stranger: null,
  // Well-formed enough to be sent, invalid enough that no verdict comes back.
  outage: 'JyP9ZZZZZZZZZZZZZZZZZ',
};

/**
 * The agent a cast member arrives as.
 *
 * Identity only — nothing here says what an agent looks like, which is still an
 * open decision.
 */
export function castAgent(member: CastMember): Agent {
  const claimed = CLAIMED_TOKENS[member.role];
  return {
    id: member.agentId,
    displayName: member.agentId,
    claimedService: 'market data report',
    claimedTokenId: claimed === null ? null : toAgentTokenId(claimed),
    roleKnowledge: UNESTABLISHED_ROLE,
  };
}

/**
 * What the pay control offers, and what to call it on screen.
 *
 * The two paths want different things, and sending the wrong one is the bug
 * this type exists to stop:
 *
 * - the **stand-in** takes any text, and the harness has always offered an
 *   arbitrary `12.500000` — an amount, not a price, because pricing is not a
 *   decided thing in the game;
 * - the **server** takes the amount in EUDemo's smallest unit, as digits. A
 *   decimal is rejected before anything is signed, which is exactly what
 *   happened the first time the browser paid for real: it sent `12.500000` and
 *   `/pay` refused it.
 *
 * **The server's price is the authority.** The number here has to match it, and
 * nothing can share the constant: it lives in `server/src/price.ts`, which the
 * browser cannot import, and `shared-types` ships no JavaScript so it cannot
 * hold a value. That is survivable precisely because the server **refuses a
 * mismatch loudly** rather than preferring one side — a disagreement shows up
 * as a refusal naming the price, not as the wrong amount moving.
 */
export type PayAmount = {
  /** What the runtime is asked to pay. */
  readonly amount: Amount;
  /** The same amount as a person reads it, for the control's label. */
  readonly label: string;
};

/** The server's price for the one service: 0.25 EUDemo, in the smallest unit. */
const REAL_PRICE_ATOMIC = '250000';

/** How a person reads {@link REAL_PRICE_ATOMIC}. EUDemo has six decimals. */
const REAL_PRICE_LABEL = '0.25 EUDemo';

/** The harness's arbitrary stand-in amount. Not a price. */
const STAND_IN_AMOUNT = '12.500000';

/**
 * What to offer for this cast.
 *
 * Decided here rather than in the page, because this is the module that knows
 * which payment port the session was built with — and the amount has to agree
 * with that choice.
 */
export function payAmountFor(cast: Cast): PayAmount {
  return cast.realPayment
    ? { amount: toAmount(REAL_PRICE_ATOMIC), label: REAL_PRICE_LABEL }
    : { amount: toAmount(STAND_IN_AMOUNT), label: STAND_IN_AMOUNT };
}

/**
 * What a read of the server's record came back with.
 *
 * Re-exported here rather than imported by the page directly: lint forbids
 * `round-page.ts` naming anything under `services`, and this module is already
 * the seam through which the page receives everything it is allowed to hold.
 */
export type { AnchorWriting, LogReading } from '../services/trust-log';

/**
 * Minting an order reference.
 *
 * Re-exported for the same reason `LogReading` is: lint forbids
 * `round-page.ts` naming anything under `services`, and this module is the seam
 * the page receives everything through.
 */
export type { NewOrderRef } from '../services/order-ref';

/**
 * What a caller may put in place of a part the session would otherwise choose.
 *
 * Only the reference generator so far. It exists because a reference unique
 * across sessions is, by design, unpredictable — and a test that drives an
 * order is clearer naming it than discovering it. Production passes nothing
 * and gets the unique generator; see `design.md`, "The page tests keep their
 * literal references, deliberately".
 */
export type SessionParts = {
  readonly newOrderRef?: NewOrderRef;
  /**
   * The age check and the wallet, injected so the page can be driven without a
   * server or an extension.
   *
   * Both default to the real thing. They are **not** behind a cast switch like
   * verification and payment are: there is no stand-in for a browser extension
   * worth having, and a harness that pretended to have one would prove nothing
   * about the thing this exists to prove.
   */
  readonly ageChecks?: AgeCheckPort;
  readonly wallet?: WalletPort;
};

/** A built runtime, and the only other things the page is allowed to hold. */
export type RoundSession = {
  readonly runtime: RoundRuntime;
  /** Let through whatever answer is waiting now. Does nothing when none is. */
  readonly release: () => void;
  /** The agents this session's cast can send in, in cast order. */
  readonly arrivals: readonly Agent[];
  /**
   * Ask the server for its record.
   *
   * Always the real server, whatever the cast's switches say: the record is the
   * server's and there is no stand-in for it. With no server running this
   * answers that the record could not be read, which is what the harness then
   * shows.
   */
  readonly log: LogReader;
  /**
   * Asking the server to anchor the record now.
   *
   * The real server too, for the same reason: anchoring spends a fee from the
   * server's own account and there is no stand-in for a chain. The page sends
   * nothing with it — what gets anchored is the server's record, never the
   * page's idea of it.
   *
   * Its own, longer deadline, because anchoring waits for the chain to
   * finalise where reading the record only waits for a file.
   */
  readonly anchor: AnchorAsk;
  /**
   * The age check, against the real server and the real wallet.
   *
   * No stand-in, and no switch to turn it off: there is no pretending about a
   * wallet extension, and the whole reason the harness has this is to put a
   * real proof through the server. With no server running, beginning a check
   * answers that it could not be reached, which the panel then shows.
   *
   * Its own, longer deadline, because beginning a check waits for the chain to
   * finalise a request anchor where reading the record only waits for a file.
   */
  readonly ageChecks: AgeCheckPort;
  /** The wallet extension, or the four ways there is not one to ask. */
  readonly wallet: WalletPort;
};

/**
 * Why a cast cannot be played.
 *
 * Thrown rather than returned: the page builds a session from switches it
 * controls, so this is a programming mistake in the harness, not a condition a
 * player can reach. The page keeps the combination unreachable, and this is the
 * backstop if it ever stops doing so.
 */
export class ImpossibleCast extends Error {}

export function createRoundSession(cast: Cast, parts: SessionParts = {}): RoundSession {
  if (cast.realPayment && !cast.realVerification) {
    throw new ImpossibleCast(
      'paying for real requires verifying for real: the server establishes the verdict again before it pays',
    );
  }
  if (cast.realDelivery && !cast.realPayment) {
    throw new ImpossibleCast(
      'collecting for real requires paying for real: the server can only deliver an order it bought',
    );
  }

  const roles: Record<string, FakeAgentRole> = {};
  cast.members.forEach((member) => {
    roles[member.agentId] = toFakeRole(member.role);
  });

  const config: FakeServicesConfig = {
    roles,
    ...(cast.paymentFails ? { paymentFails: 'the stand-in was set to fail payments' } : {}),
    ...(cast.paymentPending
      ? { paymentPends: 'the stand-in was set to leave payments unconfirmed' }
      : {}),
    ...(cast.deliveryFails ? { deliveryFails: 'the stand-in was set to fail deliveries' } : {}),
  };

  const gate = gateFor(cast);
  const fakes = createFakeServices(config, gate);

  // The one place that assembles the parts. The page cannot do this — lint
  // forbids it `services` — which is exactly why the switch lives here.
  const runtime = createRoundRuntime({
    ...fakes,
    // The stand-ins no longer mint references: a unique one needs a clock and
    // randomness, which would cost `fake-services` its determinism. So this is
    // always supplied here, and defaults to the real generator.
    newOrderRef: parts.newOrderRef ?? createOrderRefs(),
    ...(cast.realVerification
      ? {
          verification: createVerificationPort({
            serverUrl: serverUrl(),
            timeoutMs: SERVER_TIMEOUT_MS,
          }),
        }
      : {}),
    ...(cast.realPayment
      ? {
          // Spends. The cap, the price and the ledger are the server's and are
          // untouched by this switch — it only decides who is asked.
          payment: createPaymentPort({
            serverUrl: serverUrl(),
            timeoutMs: PAYMENT_TIMEOUT_MS,
          }),
        }
      : {}),
    ...(cast.realDelivery
      ? {
          // Spends nothing: the report was bought at payment time, and this
          // only asks the server to hand over what it already holds.
          delivery: createDeliveryPort({
            serverUrl: serverUrl(),
            timeoutMs: SERVER_TIMEOUT_MS,
          }),
        }
      : {}),
  });

  return {
    runtime,
    release: gate.release,
    arrivals: cast.members.map(castAgent),
    log: createLogReader({ serverUrl: serverUrl(), timeoutMs: SERVER_TIMEOUT_MS }),
    anchor: createAnchorAsk({ serverUrl: serverUrl(), timeoutMs: PAYMENT_TIMEOUT_MS }),
    ageChecks:
      parts.ageChecks ??
      createAgeCheckPort({ serverUrl: serverUrl(), timeoutMs: PAYMENT_TIMEOUT_MS }),
    wallet: parts.wallet ?? createWalletPort(),
  };
}

/**
 * How this session's answers arrive.
 *
 * Held: a gate that frees only what is waiting now, so a verification, then a
 * payment, then a delivery can each be watched in progress. Not held: the
 * one-shot gate, released before anything can wait on it, so every answer is
 * instant and the release control has nothing to do.
 */
function gateFor(cast: Cast): Gate {
  if (cast.holdAnswers) {
    return createHoldingGate();
  }
  const open = createGate();
  open.release();
  return open;
}
