/** @vitest-environment happy-dom */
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
  MARKET_DATA_REPORT_PRICE,
  ROUND_FINISHED,
  arrivingView,
  buildCastPlan,
  castAgentFor,
  castOfferFor,
  findService,
  seededRandom,
  toAgentId,
  toAmount,
  toRegistryTokenId,
  toServiceId,
  type Agent,
  type AgentId,
  type AgentVerdict,
  type CastPlan,
  type DeliveryResult,
  type OrderRef,
  type PaymentResult,
  type VerificationResult,
} from './game/index';
import { createCountingOrderRefs } from './services/order-ref';
import { createRoundRuntime } from './services/index';
import { createAgentCard } from './ui/agent-card';
import { createCardFlow, type CardFlow } from './ui/agent-card-flow';
import { cardPaymentOf, type CardPayment } from './ui/agent-card-payment';
import { cardViewModel, type CardPhase } from './ui/agent-card-view';
import { CHECKING_FLOOR_MS } from './ui/agent-card-maths';
import { createDeliveryPanel } from './ui/delivery-panel';
import { panelSnapshotFor } from './ui/delivery-panel-view';

/**
 * A real-shaped transaction hash, so the card's explorer link is the real
 * thing rather than a string that only looks like one here.
 */
const PAID_TX = '53576190aa99fe1a559723b20bcb4866c515ea7e7d5a1aaf57377926b5d058c7';

const MARKET_DATA = toServiceId('market-data');

/** What the real server answers for each of the three, in shape and in kind. */
const ANSWERS: { readonly [id: string]: VerificationResult } = {
  'agent-legit': {
    outcome: 'passed',
    role: 'legit',
    // The id the live registry really answers with for the legit agent. It was
    // `null` here until the delivery panel needed a proof block: "Delivered by
    // Agent #1309" is the verdict's own id, so a fixture that named nobody
    // could not exercise it.
    tokenId: toRegistryTokenId('1309'),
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
function round(
  options: {
    readonly answer?: (agent: Agent) => VerificationResult;
    /** What a payment answers. Defaults to paid, with a real-shaped hash. */
    readonly payWith?: () => PaymentResult;
    /** What a delivery answers. Defaults to delivered. */
    readonly deliverWith?: () => DeliveryResult;
  } = {},
) {
  const service = findService(MARKET_DATA);

  if (service === undefined) {
    throw new Error('the market data report is missing from the catalogue');
  }

  const verifyCalls: AgentId[] = [];
  const payCalls: OrderRef[] = [];
  const statusCalls: OrderRef[] = [];
  const collectCalls: OrderRef[] = [];

  const runtime = createRoundRuntime({
    verification: {
      verify: (agent: Agent) => {
        verifyCalls.push(agent.id);
        const give = options.answer ?? ((a: Agent) => ANSWERS[a.id] as VerificationResult);
        return Promise.resolve(give(agent));
      },
    },
    payment: {
      // A stand-in that answers, where this used to throw. **Nothing real is
      // paid**: there is no server, no facilitator and no key anywhere near
      // this test — the whole point is to drive the page's own flow against the
      // real round runtime without one.
      pay: (order) => {
        payCalls.push(order);
        return Promise.resolve(options.payWith?.() ?? { outcome: 'paid', transactionRef: PAID_TX });
      },
      status: (order) => {
        statusCalls.push(order);
        return Promise.resolve({ outcome: 'paid', transactionRef: PAID_TX });
      },
    },
    delivery: {
      collect: (order) => {
        collectCalls.push(order);
        return Promise.resolve(
          options.deliverWith?.() ?? {
            outcome: 'delivered',
            delivery: {
              deliveryRef: `delivery-for-${order}`,
              // The shape the real delivery port resolves: absolute URLs on
              // the server's own origin, because the panel follows the
              // download one as a link and a relative handle would resolve
              // against whatever page it happened to be on.
              viewHandle: `http://127.0.0.1:8787/delivery/view?delivery=${order}`,
              downloadHandle: `http://127.0.0.1:8787/delivery/download?delivery=${order}`,
            },
          },
        );
      },
    },
    // A fresh reference per attempt, as production gets. It was the constant
    // `order-never` until 2026-12-06, which was fine while nothing paid and
    // would have made two orders collide the moment anything did — and a
    // collision is exactly what the ledger refuses, so a retry would have
    // looked broken for a reason that was the test's own.
    newOrderRef: createCountingOrderRefs(),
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

  const drawn: {
    id: AgentId;
    phase: CardPhase;
    result: VerificationResult | null;
    payment: CardPayment | null;
  }[] = [];
  const verdicts: { id: AgentId; verdict: AgentVerdict }[] = [];
  const refusals: string[] = [];
  const payRefusals: string[] = [];
  const picksRefused: string[] = [];
  const reportsOpened: OrderRef[] = [];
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
    // The page's own wiring, line for line: a pure function over the three
    // parts of the runtime's readable state that bear on a payment row.
    paymentFor: (id) =>
      cardPaymentOf(
        {
          paying: runtime.inFlight().paying,
          orders: runtime.orders(),
          unresolved: runtime.unresolved(),
        },
        id,
      ),
    pay: (id) => {
      const offer = offers.get(id);

      if (offer === undefined) {
        return 'that agent made no offer';
      }

      const result = runtime.payAgent(id, toAmount(offer.amount));

      if (result.outcome === 'accepted') {
        return null;
      }

      const why = result.outcome === 'refused' ? result.refusal : result.reason;
      payRefusals.push(`${id}: ${why}`);
      return why;
    },
    checkPayment: (order) => {
      runtime.resolvePayment(order);
    },
    retryDelivery: (order) => {
      runtime.retryDelivery(order);
    },
    // What Open report reaches. The panel itself is driven in its own test;
    // what matters here is that the press reaches the order and pays nothing.
    openReport: (order) => {
      reportsOpened.push(order);
    },
    show: (id, phase, result, payment) => {
      drawn.push({ id, phase, result, payment });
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
          paymentError: payment?.reason ?? null,
          transaction: payment?.transaction ?? null,
        });
      }
    },
    hide: () => undefined,
    setVerdict: (id, verdict) => verdicts.push({ id, verdict }),
    setSelected: () => undefined,
  });

  // The page forwards a payment failure to the flow, because the runtime
  // announces one and keeps it nowhere.
  runtime.subscribe((notice) => {
    if (notice.kind === 'event-accepted' && notice.event.type === 'payment-failed') {
      flow.paymentFailed(notice.event.agentId, notice.event.reason);
    }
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

  /**
   * Let a payment and the delivery it starts by itself settle.
   *
   * More turns than the verification needs, because a confirmed payment asks
   * for its delivery in the background and that is a second chain of promises.
   */
  async function settlePayment(): Promise<void> {
    for (let i = 0; i < 25; i += 1) {
      await Promise.resolve();
    }
    flow.settle();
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
    settlePayment,
    payCalls,
    statusCalls,
    collectCalls,
    payRefusals,
    reportsOpened,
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

describe('the whole round, from Verify to a delivered report', () => {
  it('verifies, pays, confirms and delivers on the legit agent', async () => {
    const r = round();
    const legit = toAgentId('agent-legit');

    r.flow.select(legit);
    r.flow.verify(legit);
    await r.settleAndPass();
    expect(r.phaseOf(legit)).toBe('answered');
    expect(r.lastDrawnFor(legit)?.result?.outcome).toBe('passed');

    r.flow.pay(legit);

    // One payment, under a reference the runtime minted.
    expect(r.payCalls).toHaveLength(1);

    await r.settlePayment();

    // Paid, and the delivery the runtime starts by itself has already landed.
    expect(r.lastDrawnFor(legit)?.phase).toBe('paid-delivered');
    expect(r.lastDrawnFor(legit)?.payment?.transaction).toBe(PAID_TX);
    expect(r.collectCalls).toHaveLength(1);
    // The player pressed Pay and nothing else: delivery was never asked for.
    expect(r.statusCalls).toEqual([]);
  });

  it('refuses Pay on the villain and the stranger', async () => {
    const r = round();

    for (const id of [toAgentId('agent-villain'), toAgentId('agent-stranger')]) {
      r.flow.select(id);
      r.flow.verify(id);
      await r.settleAndPass();

      // Both fail their check, so neither may be paid — and the card's own
      // guard and the round's rules both say so.
      r.flow.pay(id);
    }

    expect(r.payCalls).toEqual([]);
  });

  it('shows PAYING on the paid agent only', async () => {
    const r = round({ payWith: () => ({ outcome: 'paid', transactionRef: PAID_TX }) });
    const legit = toAgentId('agent-legit');
    const villain = toAgentId('agent-villain');

    r.flow.select(legit);
    r.flow.verify(legit);
    await r.settleAndPass();
    r.flow.pay(legit);

    // Read while the payment is still in flight: the runtime names one agent.
    expect(r.runtime.inFlight().paying).toBe(legit);
    expect(r.lastDrawnFor(legit)?.phase).toBe('paying');

    r.flow.select(villain);
    expect(r.lastDrawnFor(villain)?.phase).not.toBe('paying');

    await r.settlePayment();
    expect(r.runtime.inFlight().paying).toBeNull();
  });

  it('keeps the card PAID when the report does not arrive, and retries it', async () => {
    const r = round({ deliverWith: () => ({ outcome: 'failed', reason: 'report not ready' }) });
    const legit = toAgentId('agent-legit');

    r.flow.select(legit);
    r.flow.verify(legit);
    await r.settleAndPass();
    r.flow.pay(legit);
    await r.settlePayment();

    expect(r.lastDrawnFor(legit)?.phase).toBe('paid-delivery-failed');

    const collectsBefore = r.collectCalls.length;
    r.flow.tryAgain(legit);
    await r.settlePayment();

    // Try again asked for the delivery, not for a verification and not for a
    // payment — the two things that button must never do here.
    expect(r.collectCalls.length).toBeGreaterThan(collectsBefore);
    expect(r.payCalls).toHaveLength(1);
    expect(r.verifyCalls).toEqual([legit]);
  });

  it('shows a pending payment, and Check again settles it without paying', async () => {
    const r = round({
      payWith: () => ({
        outcome: 'pending',
        transactionRef: PAID_TX,
        reason: 'not confirmed in time',
      }),
    });
    const legit = toAgentId('agent-legit');

    r.flow.select(legit);
    r.flow.verify(legit);
    await r.settleAndPass();
    r.flow.pay(legit);
    await r.settlePayment();

    expect(r.lastDrawnFor(legit)?.phase).toBe('payment-pending');
    expect(r.lastDrawnFor(legit)?.payment?.transaction).toBe(PAID_TX);

    r.flow.checkPayment(legit);
    await r.settlePayment();

    // Asked once, paid once — the second ask is a question, not a payment.
    expect(r.statusCalls).toHaveLength(1);
    expect(r.payCalls).toHaveLength(1);
    expect(r.lastDrawnFor(legit)?.phase).toBe('paid-delivered');
  });

  it('shows an unsure payment with no Retry, and never pays again by itself', async () => {
    const r = round({ payWith: () => ({ outcome: 'unsure', reason: 'nothing is known' }) });
    const legit = toAgentId('agent-legit');

    r.flow.select(legit);
    r.flow.verify(legit);
    await r.settleAndPass();
    r.flow.pay(legit);
    await r.settlePayment();

    expect(r.lastDrawnFor(legit)?.phase).toBe('payment-unsure');

    // The rule the fourth outcome exists for: a second press pays nothing,
    // because the money may already have gone.
    r.flow.pay(legit);

    expect(r.payCalls).toHaveLength(1);
  });

  it('lets a failed payment be retried, and the retry go through', async () => {
    let attempts = 0;
    const r = round({
      payWith: () => {
        attempts += 1;
        return attempts === 1
          ? { outcome: 'failed', reason: 'the chain rejected the transaction' }
          : { outcome: 'paid', transactionRef: PAID_TX };
      },
    });
    const legit = toAgentId('agent-legit');

    r.flow.select(legit);
    r.flow.verify(legit);
    await r.settleAndPass();
    r.flow.pay(legit);
    await r.settlePayment();

    expect(r.lastDrawnFor(legit)?.phase).toBe('payment-failed');
    expect(r.lastDrawnFor(legit)?.payment?.reason).toBe('the chain rejected the transaction');

    r.flow.pay(legit);
    await r.settlePayment();

    // The second attempt carried a reference of its own, which is what keeps
    // the server's ledger from refusing it as already attempted.
    expect(r.payCalls).toHaveLength(2);
    expect(r.payCalls[0]).not.toBe(r.payCalls[1]);
    expect(r.lastDrawnFor(legit)?.phase).toBe('paid-delivered');
  });
});

describe('the card a player actually sees, through the real flow', () => {
  it('renders paying, then paid and delivered, with a working payment link', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const card = createAgentCard({ host });
    const r = round();
    const legit = toAgentId('agent-legit');

    // Render whatever the flow draws, which is what the page does.
    const render = () => {
      const drawn = r.lastDrawnFor(legit);
      if (drawn === undefined) return;
      const view = r.views.find((candidate) => candidate?.id === legit);
      const model = cardViewModel({
        slot: view?.slot ?? 0,
        claimed: view?.claimed ?? false,
        offer: castOfferFor('legit', findService(MARKET_DATA) as never),
        decimals: EUDEMO_DECIMALS,
        phase: drawn.phase,
        result: drawn.result,
        paymentError: drawn.payment?.reason ?? null,
        transaction: drawn.payment?.transaction ?? null,
      });
      if (card.shownAgent() === legit) card.update(legit, model);
      else card.showFor(legit, model);
    };

    r.flow.select(legit);
    r.flow.verify(legit);
    await r.settleAndPass();
    render();
    expect(card.element().textContent).toContain('Pay 0.25 EUDemo');

    r.flow.pay(legit);
    render();
    expect(card.element().textContent).toContain('PAYING');
    expect(card.element().textContent).toContain('Paying 0.25 EUDemo · waiting for the chain…');

    await r.settlePayment();
    render();
    expect(card.element().textContent).toContain('PAID');
    expect(card.element().textContent).toContain('Paid · report delivered');

    const link = card.element().querySelector('.vg-ac__link');
    expect(link?.getAttribute('href')).toBe(
      `https://ccdexplorer.io/testnet/transaction/${PAID_TX}`,
    );
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');

    card.dispose();
    host.remove();
  });
});

/**
 * The whole journey, in the order a player clicks it: Verify, Pay, the report
 * delivered, Open report, the report read, Download, Finish round, and a new
 * round after it.
 *
 * The **runtime is real** and the **card flow is real**; so is the panel. What
 * is stood in is the four network ports and the one that reads the report's
 * text — and the page's own assembly step is performed here exactly as
 * `game-page.ts` performs it, through `panelSnapshotFor`, so what this drives
 * is the arrangement and not a rehearsal of it.
 *
 * **Nothing here pays.** The payment port answers; no chain is touched.
 */
describe('from Verify to a finished round, through the panel', () => {
  const REPORT = [
    '# Market data report',
    '',
    '## In short (AI-written)',
    '',
    'EUDemo held **steady** against a `0.25` floor.',
    '',
    '| metric | value |',
    '| --- | --- |',
    '| price | 0.25 EUDemo |',
    '',
  ].join('\n');

  /** The panel the page would build, over this round's own runtime. */
  function panelOver(r: ReturnType<typeof round>, reads: string[]) {
    return createDeliveryPanel({
      ports: {
        readReport: (handle) => {
          reads.push(handle);

          return Promise.resolve({ markdown: REPORT });
        },
        // Exactly what the page does: ask the runtime, and answer the panel.
        finishRound: () => {
          const result = r.runtime.endRound();

          return result.outcome === 'accepted'
            ? { finished: true }
            : {
                finished: false,
                reason: result.outcome === 'refused' ? result.refusal : result.reason,
              };
        },
      },
    });
  }

  it('ends with the report read, the file offered, and a new round possible', async () => {
    document.body.replaceChildren();

    const r = round();
    const legit = toAgentId('agent-legit');
    const slot = r.views.find((view) => view?.id === legit)?.slot ?? 0;

    const host = document.createElement('div');
    document.body.append(host);

    const reads: string[] = [];
    const panel = panelOver(r, reads);
    const card = createAgentCard({
      host,
      reducedMotion: true,
      onOpenReport: (id) => {
        r.flow.openReport(id);
      },
    });

    const render = (): void => {
      const last = r.lastDrawnFor(legit);

      if (last === undefined) {
        return;
      }

      const model = cardViewModel({
        slot,
        claimed: true,
        offer: MARKET_DATA_REPORT_PRICE,
        decimals: EUDEMO_DECIMALS,
        phase: last.phase,
        result: last.result,
        transaction: last.payment?.transaction ?? null,
      });

      if (card.shownAgent() === legit) card.update(legit, model);
      else card.showFor(legit, model);
    };

    // Verify, pay, and let the delivery that follows a payment arrive.
    r.flow.select(legit);
    r.flow.verify(legit);
    await r.settleAndPass();
    r.flow.pay(legit);
    await r.settlePayment();
    render();

    expect(card.element().textContent).toContain('Paid · report delivered');
    expect(card.element().textContent).toContain('Open report');

    // The player's press, on the real card.
    card
      .element()
      .querySelector<HTMLButtonElement>('.vg-ac__button[data-kind="open-report"]')
      ?.click();

    const order = r.reportsOpened[0];
    expect(order).toBeDefined();

    if (order === undefined) {
      throw new Error('Open report reached no order');
    }

    // The page's own assembly, over the real runtime's own state.
    const held = r.runtime.orders()[order];

    if (held === undefined) {
      throw new Error('the runtime holds no such order');
    }

    const snapshot = panelSnapshotFor({
      order: held,
      delivery: r.runtime.deliveries()[order],
      service: findService(MARKET_DATA),
      verdict: r.runtime.findings()[held.agentId] ?? null,
      decimals: EUDEMO_DECIMALS,
    });

    expect(snapshot).not.toBeNull();

    if (snapshot === null) {
      throw new Error('nothing to open');
    }

    panel.open(snapshot);
    for (let i = 0; i < 10; i += 1) await Promise.resolve();

    const panelNode = document.querySelector('.vg-dp');
    expect(panelNode).not.toBeNull();
    const panelText = panelNode?.textContent ?? '';

    // The proof, over the real order the real runtime created.
    expect(panelText).toContain('Market data report');
    expect(panelText).toContain('DELIVERED');
    expect(panelText).toContain('0.25 EUDemo');
    expect(panelText).toContain('Agent #1309');
    expect(panelText).toContain(order);
    expect(panelText).toContain(`${PAID_TX.slice(0, 6)}…${PAID_TX.slice(-4)}`);
    expect(panelNode?.querySelector('.vg-dp__link')?.getAttribute('href')).toBe(
      `https://ccdexplorer.io/testnet/transaction/${PAID_TX}`,
    );

    // The report, rendered as nodes from the handle the runtime offered.
    expect(reads).toEqual([`http://127.0.0.1:8787/delivery/view?delivery=${order}`]);
    expect(panelNode?.querySelector('.vg-dp__report h1')?.textContent).toBe('Market data report');
    expect(panelNode?.querySelector('.vg-dp__report h2')?.textContent).toBe(
      'In short (AI-written)',
    );
    expect(
      [...(panelNode?.querySelectorAll('.vg-dp__report td') ?? [])].map((cell) => cell.textContent),
    ).toEqual(['price', '0.25 EUDemo']);

    // Download: the server's own path, and no filename of ours.
    const download = panelNode?.querySelector<HTMLAnchorElement>('[data-action="download"]');
    expect(download?.getAttribute('href')).toBe(
      `http://127.0.0.1:8787/delivery/download?delivery=${order}`,
    );
    expect(download?.hasAttribute('download')).toBe(false);

    // Finish round: the real runtime ends, and the panel goes with it.
    panelNode?.querySelector<HTMLElement>('[data-action="finish"]')?.click();

    expect(panel.isOpen()).toBe(false);
    expect(document.querySelector('.vg-dp')).toBeNull();
    expect(r.runtime.round().phase).toBe(ROUND_FINISHED);

    // And a new round can start, which is what a freed gate means.
    expect(r.runtime.requestRound()).toEqual({ outcome: 'accepted' });
    expect(r.runtime.chooseService(MARKET_DATA)).toEqual({ outcome: 'accepted' });

    // The order outlived its round, as `round-runtime` requires, so the report
    // is still there to be read.
    expect(r.runtime.deliveries()[order]).toBeDefined();

    panel.dispose();
    card.dispose();
    host.remove();
  });

  /**
   * The second-round check `handoff/obligations.md` has owed since
   * `agent-card-payment`, held by test.
   *
   * It is about the **ledger**, not the round: an order already paid for must
   * not block a fresh one. The by-hand version of this is still owed, because
   * only a browser against the real server settles whether the ledger agrees —
   * but the claim is no longer unasserted.
   */
  it('lets a second round be paid for after the first was finished', async () => {
    document.body.replaceChildren();

    const r = round();
    const legit = toAgentId('agent-legit');

    r.flow.select(legit);
    r.flow.verify(legit);
    await r.settleAndPass();
    r.flow.pay(legit);
    await r.settlePayment();

    const first = Object.keys(r.runtime.orders());
    expect(first).toHaveLength(1);

    const panel = panelOver(r, []);
    panel.open({
      serviceName: 'Market data report',
      proof: [],
      viewHandle: 'http://127.0.0.1:8787/delivery/view?delivery=order-1',
      downloadHandle: 'http://127.0.0.1:8787/delivery/download?delivery=order-1',
    });
    for (let i = 0; i < 10; i += 1) await Promise.resolve();

    document.querySelector<HTMLElement>('[data-action="finish"]')?.click();
    expect(r.runtime.round().phase).toBe(ROUND_FINISHED);

    // A whole second round, through the runtime the page uses.
    expect(r.runtime.requestRound()).toEqual({ outcome: 'accepted' });
    expect(r.runtime.chooseService(MARKET_DATA)).toEqual({ outcome: 'accepted' });

    const again = castAgentFor('legit', legit);
    expect(r.runtime.agentArrives(again)).toEqual({ outcome: 'accepted' });
    expect(r.runtime.pickAgent(legit)).toEqual({ outcome: 'accepted' });
    expect(r.runtime.verifyAgent(legit)).toEqual({ outcome: 'accepted' });
    await r.settleAndPass();

    expect(r.runtime.payAgent(legit, toAmount('250000'))).toEqual({ outcome: 'accepted' });
    await r.settlePayment();

    const both = Object.keys(r.runtime.orders());
    expect(both).toHaveLength(2);
    // Two references, and they are not the same one — which is the whole of
    // "the ledger does not block a fresh round".
    expect(new Set(both).size).toBe(2);

    panel.dispose();
  });
});
