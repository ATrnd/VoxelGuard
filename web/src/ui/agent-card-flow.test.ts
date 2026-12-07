/**
 * The card's part of a round, with every port stood in.
 *
 * The two tests that matter most are the ones the page could never hold: that
 * the robot and the card learn a verdict on the same tick, and that the
 * checking state lasts at least 1200 ms whatever the answer and however fast
 * it arrived.
 */

import { describe, expect, it, vi } from 'vitest';

import {
  toAgentId,
  toOrderRef,
  toRegistryTokenId,
  type AgentId,
  type OrderRef,
  type VerificationResult,
} from '../game/index';

import { createCardFlow, type CardFlowPorts } from './agent-card-flow';
import type { CardPayment } from './agent-card-payment';
import { CHECKING_FLOOR_MS, REFUSED_AFTER_MS } from './agent-card-maths';

const LEGIT = toAgentId('agent-legit');
const VILLAIN = toAgentId('agent-villain');
const STRANGER = toAgentId('agent-stranger');

const PASSED: VerificationResult = {
  outcome: 'passed',
  role: 'legit',
  tokenId: toRegistryTokenId('1309'),
  checks: [{ name: 'on_chain_agent_found', passed: true }],
  issues: [],
};

const CAUGHT: VerificationResult = {
  outcome: 'failed',
  role: 'villain',
  tokenId: toRegistryTokenId('1484'),
  checks: [{ name: 'hash_matches_on_chain', passed: false }],
  issues: [],
};

const UNAVAILABLE: VerificationResult = {
  outcome: 'unavailable',
  reason: 'the registry could not be reached',
};

/** A clock and a timer queue under the test's control. */
function world() {
  let clock = 0;
  const queue: { at: number; run: () => void }[] = [];
  const findings = new Map<AgentId, VerificationResult>();
  const selectable = new Set<AgentId>([LEGIT, VILLAIN, STRANGER]);

  const shown: {
    id: AgentId;
    phase: string;
    result: VerificationResult | null;
    payment: CardPayment | null;
  }[] = [];
  const verdicts: { id: AgentId; verdict: string }[] = [];
  const verified: AgentId[] = [];
  const picked: AgentId[] = [];
  /** Set by a test to make the game refuse the next check. */
  let refuseWith: string | null = null;
  const sentAway: AgentId[] = [];
  const paid: AgentId[] = [];
  const checked: OrderRef[] = [];
  const deliveryRetries: OrderRef[] = [];
  const reportsOpened: OrderRef[] = [];
  const selected: (AgentId | null)[] = [];
  const hides: number[] = [];
  /** What the runtime would report about each agent's payment. */
  const payments = new Map<AgentId, CardPayment>();
  /** Set by a test to make the game refuse the next payment. */
  let refusePayWith: string | null = null;

  const ports: CardFlowPorts = {
    now: () => clock,
    later: (run, afterMs) => {
      const entry = { at: clock + afterMs, run };
      queue.push(entry);
      return () => {
        const at = queue.indexOf(entry);
        if (at >= 0) queue.splice(at, 1);
      };
    },
    canSelect: (id) => selectable.has(id),
    pick: (id) => picked.push(id),
    findingFor: (id) => findings.get(id) ?? null,
    verify: (id) => {
      verified.push(id);
      return refuseWith;
    },
    sendAway: (id) => sentAway.push(id),
    show: (id, phase, result, payment) => shown.push({ id, phase, result, payment }),
    hide: () => hides.push(clock),
    setVerdict: (id, verdict) => verdicts.push({ id, verdict }),
    paymentFor: (id) => payments.get(id) ?? null,
    pay: (id) => {
      paid.push(id);
      return refusePayWith;
    },
    checkPayment: (order) => checked.push(order),
    retryDelivery: (order) => deliveryRetries.push(order),
    openReport: (order) => reportsOpened.push(order),
    setSelected: (id) => selected.push(id),
  };

  function advance(ms: number): void {
    clock += ms;
    const due = queue.filter((entry) => entry.at <= clock);
    for (const entry of due) {
      const at = queue.indexOf(entry);
      if (at >= 0) queue.splice(at, 1);
      entry.run();
    }
  }

  return {
    ports,
    advance,
    answer: (id: AgentId, result: VerificationResult) => findings.set(id, result),
    unselectable: (id: AgentId) => selectable.delete(id),
    clock: () => clock,
    pending: () => queue.length,
    shown,
    verdicts,
    verified,
    picked,
    refuse: (why: string | null) => {
      refuseWith = why;
    },
    sentAway,
    paid,
    checked,
    deliveryRetries,
    selected,
    hides,
    lastShown: () => shown[shown.length - 1],
    /** Make the runtime report this payment state for this agent. */
    reports: (id: AgentId, payment: CardPayment | null) => {
      if (payment === null) {
        payments.delete(id);
      } else {
        payments.set(id, payment);
      }
    },
    refusePay: (why: string | null) => {
      refusePayWith = why;
    },
  };
}

describe('opening a card', () => {
  it('opens for a robot that may be selected, and lights its ring', () => {
    const w = world();
    const flow = createCardFlow(w.ports);

    flow.select(LEGIT);

    expect(flow.openCard()).toBe(LEGIT);
    expect(w.selected).toEqual([LEGIT]);
    expect(w.lastShown()).toMatchObject({ id: LEGIT, phase: 'arrived', result: null });
  });

  it('opens nothing for a robot that may not be selected yet', () => {
    const w = world();
    w.unselectable(LEGIT);
    const flow = createCardFlow(w.ports);

    flow.select(LEGIT);

    expect(flow.openCard()).toBeNull();
    expect(w.shown).toEqual([]);
    expect(w.selected).toEqual([]);
  });

  it('moves to another robot rather than opening a second card', () => {
    const w = world();
    const flow = createCardFlow(w.ports);

    flow.select(LEGIT);
    flow.select(VILLAIN);

    expect(flow.openCard()).toBe(VILLAIN);
    expect(w.selected).toEqual([LEGIT, VILLAIN]);
  });

  it('hides without touching the agent, and clears the ring', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(LEGIT);

    flow.hide();

    expect(flow.openCard()).toBeNull();
    expect(w.hides).toHaveLength(1);
    expect(w.selected).toEqual([LEGIT, null]);
    expect(w.sentAway).toEqual([]);
  });

  it('hides nothing when no card is open', () => {
    const w = world();
    const flow = createCardFlow(w.ports);

    flow.hide();

    expect(w.hides).toEqual([]);
  });
});

describe('verifying', () => {
  it('runs exactly one check per press', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(LEGIT);

    flow.verify(LEGIT);
    flow.verify(LEGIT);

    expect(w.verified).toEqual([LEGIT]);
  });

  it('shows the checking state at once', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(LEGIT);

    flow.verify(LEGIT);

    expect(flow.phaseOf(LEGIT)).toBe('checking');
    expect(w.lastShown()).toMatchObject({ phase: 'checking', result: null });
  });

  it('holds the checking state for the floor even when the answer is instant', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(LEGIT);
    // The answer is already there when the press lands, which is what a
    // stand-in does and what the stranger's real path nearly does.
    w.answer(LEGIT, PASSED);

    flow.verify(LEGIT);

    expect(flow.phaseOf(LEGIT)).toBe('checking');

    w.advance(CHECKING_FLOOR_MS - 1);
    expect(flow.phaseOf(LEGIT)).toBe('checking');

    w.advance(1);
    expect(flow.phaseOf(LEGIT)).toBe('answered');
  });

  it('holds it the same length whatever the answer', () => {
    for (const result of [PASSED, CAUGHT, UNAVAILABLE]) {
      const w = world();
      const flow = createCardFlow(w.ports);
      flow.select(LEGIT);
      w.answer(LEGIT, result);

      flow.verify(LEGIT);
      w.advance(CHECKING_FLOOR_MS - 1);

      expect(flow.phaseOf(LEGIT), result.outcome).toBe('checking');

      w.advance(1);
      expect(flow.phaseOf(LEGIT), result.outcome).toBe('answered');
    }
  });

  it('shows an answer slower than the floor as soon as it lands', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(LEGIT);

    flow.verify(LEGIT);
    w.advance(CHECKING_FLOOR_MS + 500);
    expect(flow.phaseOf(LEGIT)).toBe('checking');

    w.answer(LEGIT, PASSED);
    flow.settle();

    expect(flow.phaseOf(LEGIT)).toBe('answered');
  });

  it('reveals nothing to the card while it is still checking', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(LEGIT);
    w.answer(LEGIT, PASSED);

    flow.verify(LEGIT);

    // Every draw before the floor passes is handed no answer at all, so there
    // is nothing in the model that could leak.
    for (const drawn of w.shown) {
      if (drawn.phase === 'checking') {
        expect(drawn.result).toBeNull();
      }
    }
  });
});

describe('a verdict reaching the robot and the card', () => {
  it('tells both from one answer, on one tick', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(LEGIT);
    w.answer(LEGIT, PASSED);
    flow.verify(LEGIT);
    const drawnBefore = w.shown.length;

    w.advance(CHECKING_FLOOR_MS);

    // One verdict out, one redraw, and the redraw carries the same answer.
    expect(w.verdicts).toEqual([{ id: LEGIT, verdict: 'passed' }]);
    expect(w.shown.length).toBe(drawnBefore + 1);
    expect(w.lastShown()).toMatchObject({ id: LEGIT, phase: 'answered', result: PASSED });
  });

  it('tells the robot a failure, and the card the same one', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(VILLAIN);
    w.answer(VILLAIN, CAUGHT);
    flow.verify(VILLAIN);

    w.advance(CHECKING_FLOOR_MS);

    expect(w.verdicts).toEqual([{ id: VILLAIN, verdict: 'failed' }]);
    expect(w.lastShown()).toMatchObject({ result: CAUGHT });
  });

  it('tells the robot nothing it can change on when a check could not run', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(LEGIT);
    w.answer(LEGIT, UNAVAILABLE);
    flow.verify(LEGIT);

    w.advance(CHECKING_FLOOR_MS);

    // `unavailable` is the verdict that leaves a robot exactly as it was.
    expect(w.verdicts).toEqual([{ id: LEGIT, verdict: 'unavailable' }]);
  });

  it('becomes refused 1200 ms after a failure, and nothing else changes', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(VILLAIN);
    w.answer(VILLAIN, CAUGHT);
    flow.verify(VILLAIN);
    w.advance(CHECKING_FLOOR_MS);

    expect(flow.phaseOf(VILLAIN)).toBe('answered');

    w.advance(REFUSED_AFTER_MS);

    expect(flow.phaseOf(VILLAIN)).toBe('refused');
    // No second verdict: the robot was told once.
    expect(w.verdicts).toHaveLength(1);
  });

  it('never refuses a pass', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(LEGIT);
    w.answer(LEGIT, PASSED);
    flow.verify(LEGIT);
    w.advance(CHECKING_FLOOR_MS + REFUSED_AFTER_MS * 2);

    expect(flow.phaseOf(LEGIT)).toBe('answered');
  });

  it('updates a card that is not the open one without drawing it', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(VILLAIN);
    w.answer(VILLAIN, CAUGHT);
    flow.verify(VILLAIN);

    // The player moves to another robot while the first is still checking.
    flow.select(LEGIT);
    const drawnBefore = w.shown.length;
    w.advance(CHECKING_FLOOR_MS);

    // The robot still learns its verdict; the card does not draw the agent it
    // is not showing.
    expect(w.verdicts).toEqual([{ id: VILLAIN, verdict: 'failed' }]);
    expect(w.shown.length).toBe(drawnBefore);
  });

  it('shows the verdict when the player comes back to that robot', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(VILLAIN);
    w.answer(VILLAIN, CAUGHT);
    flow.verify(VILLAIN);
    flow.select(LEGIT);
    w.advance(CHECKING_FLOOR_MS);

    flow.select(VILLAIN);

    expect(w.lastShown()).toMatchObject({ id: VILLAIN, phase: 'answered', result: CAUGHT });
  });

  it('brings the card back in the state it was in after a hide', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(LEGIT);
    w.answer(LEGIT, PASSED);
    flow.verify(LEGIT);
    w.advance(CHECKING_FLOOR_MS);

    flow.hide();
    flow.select(LEGIT);

    expect(w.lastShown()).toMatchObject({ phase: 'answered', result: PASSED });
  });
});

describe('paying', () => {
  it('reports a pay request once, for a passed agent', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(LEGIT);
    w.answer(LEGIT, PASSED);
    flow.verify(LEGIT);
    w.advance(CHECKING_FLOOR_MS);

    flow.pay(LEGIT);

    expect(w.paid).toEqual([LEGIT]);
  });

  it('reports nothing for an agent that failed', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(VILLAIN);
    w.answer(VILLAIN, CAUGHT);
    flow.verify(VILLAIN);
    w.advance(CHECKING_FLOOR_MS);

    flow.pay(VILLAIN);

    expect(w.paid).toEqual([]);
  });

  it('reports nothing for an agent nobody has verified', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(LEGIT);

    flow.pay(LEGIT);

    expect(w.paid).toEqual([]);
  });

  it('reports nothing when the check could not be completed', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(LEGIT);
    w.answer(LEGIT, UNAVAILABLE);
    flow.verify(LEGIT);
    w.advance(CHECKING_FLOOR_MS);

    flow.pay(LEGIT);

    expect(w.paid).toEqual([]);
  });
});

describe('sending an agent away', () => {
  it('sends it once and takes its card with it', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(LEGIT);

    flow.sendAway(LEGIT);

    expect(w.sentAway).toEqual([LEGIT]);
    expect(flow.openCard()).toBeNull();
    expect(w.selected).toEqual([LEGIT, null]);
  });

  it('refuses while that agent is being checked', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(LEGIT);
    flow.verify(LEGIT);

    flow.sendAway(LEGIT);

    expect(w.sentAway).toEqual([]);
    expect(flow.openCard()).toBe(LEGIT);
  });

  it('leaves another agent’s open card alone', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(LEGIT);

    flow.sendAway(VILLAIN);

    expect(w.sentAway).toEqual([VILLAIN]);
    expect(flow.openCard()).toBe(LEGIT);
  });
});

describe('a round ending', () => {
  it('closes the card and forgets every state', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(LEGIT);
    w.answer(LEGIT, PASSED);
    flow.verify(LEGIT);
    w.advance(CHECKING_FLOOR_MS);

    flow.reset();

    expect(flow.openCard()).toBeNull();
    expect(flow.phaseOf(LEGIT)).toBe('arrived');
  });

  it('leaves no timer behind to fire into the next round', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(VILLAIN);
    w.answer(VILLAIN, CAUGHT);
    flow.verify(VILLAIN);

    flow.reset();
    const verdictsBefore = w.verdicts.length;
    w.advance(CHECKING_FLOOR_MS + REFUSED_AFTER_MS);

    expect(w.pending()).toBe(0);
    expect(w.verdicts).toHaveLength(verdictsBefore);
  });

  it('leaves nothing behind when disposed either', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(STRANGER);
    w.answer(STRANGER, CAUGHT);
    flow.verify(STRANGER);

    flow.dispose();
    w.advance(CHECKING_FLOOR_MS + REFUSED_AFTER_MS);

    expect(w.pending()).toBe(0);
    expect(w.verdicts).toEqual([]);
  });
});

describe('the ports it is given', () => {
  it('asks the game to verify rather than checking anything itself', () => {
    const verify = vi.fn();
    const w = world();
    const flow = createCardFlow({ ...w.ports, verify });
    flow.select(LEGIT);

    flow.verify(LEGIT);

    expect(verify).toHaveBeenCalledExactlyOnceWith(LEGIT);
  });
});

describe('the round’s pick step, which a card is the only thing that takes', () => {
  it('picks the agent before verifying it', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(LEGIT);

    flow.verify(LEGIT);

    // The order is the point: `openspec/specs/round-steps` fixes pick before
    // verify, and skipping it is what had every Verify refused out-of-order.
    expect(w.picked).toEqual([LEGIT]);
    expect(w.verified).toEqual([LEGIT]);
  });

  it('picks each agent as it is verified, in whatever order they are clicked', () => {
    const w = world();
    const flow = createCardFlow(w.ports);

    for (const id of [STRANGER, LEGIT, VILLAIN]) {
      flow.select(id);
      flow.verify(id);
      w.answer(id, PASSED);
      flow.settle();
      w.advance(CHECKING_FLOOR_MS);
    }

    expect(w.picked).toEqual([STRANGER, LEGIT, VILLAIN]);
    expect(w.verified).toEqual([STRANGER, LEGIT, VILLAIN]);
  });
});

describe('a check the game refuses to start', () => {
  it('says the check could not be completed, and offers Try again', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(LEGIT);
    w.refuse('out-of-order');

    flow.verify(LEGIT);

    // Never left on checking, which is the whole of the by-hand bug.
    expect(flow.phaseOf(LEGIT)).toBe('answered');
    expect(w.lastShown()).toMatchObject({
      phase: 'answered',
      result: { outcome: 'unavailable', reason: 'out-of-order' },
    });
  });

  it('leaves the robot exactly as it was', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(LEGIT);
    w.refuse('out-of-order');

    flow.verify(LEGIT);

    // `unavailable` is the one verdict that changes no robot.
    expect(w.verdicts).toEqual([{ id: LEGIT, verdict: 'unavailable' }]);
  });

  it('reveals nothing about the agent', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(VILLAIN);
    // An answer is already on record, and a refused press must not show it.
    w.answer(VILLAIN, CAUGHT);
    w.refuse('out-of-order');

    flow.verify(VILLAIN);

    expect(w.lastShown()?.result).toMatchObject({ outcome: 'unavailable' });
  });

  it('takes Try again, and shows the real answer when it is accepted', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(LEGIT);
    w.refuse('out-of-order');
    flow.verify(LEGIT);
    expect(w.lastShown()?.result).toMatchObject({ outcome: 'unavailable' });

    // Try again: the refusal is forgotten and the check runs for real.
    w.refuse(null);
    w.answer(LEGIT, PASSED);
    flow.verify(LEGIT);
    w.advance(CHECKING_FLOOR_MS);

    expect(flow.phaseOf(LEGIT)).toBe('answered');
    expect(w.lastShown()?.result).toEqual(PASSED);
  });

  it('treats a port that throws as a check that could not be run', () => {
    const w = world();
    const flow = createCardFlow({
      ...w.ports,
      verify: () => {
        throw new Error('the runtime blew up');
      },
    });
    flow.select(LEGIT);

    flow.verify(LEGIT);

    expect(flow.phaseOf(LEGIT)).toBe('answered');
    expect(w.lastShown()).toMatchObject({
      result: { outcome: 'unavailable', reason: 'the runtime blew up' },
    });
  });

  it('never refuses after a refusal, because nothing failed', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(LEGIT);
    w.refuse('out-of-order');

    flow.verify(LEGIT);
    w.advance(REFUSED_AFTER_MS * 2);

    // The REFUSED pill follows a failed verdict, and an outage is not one.
    expect(flow.phaseOf(LEGIT)).toBe('answered');
  });
});

describe('paying from the card', () => {
  const ORDER = toOrderRef('ord-20261206-120000-abcdefghij');
  const TX = '53576190aa99fe1a559723b20bcb4866c515ea7e7d5a1aaf57377926b5d058c7';

  /** A passed legit agent with its card open, ready to pay. */
  function passed() {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(LEGIT);
    w.answer(LEGIT, PASSED);
    flow.verify(LEGIT);
    w.advance(CHECKING_FLOOR_MS);
    return { w, flow };
  }

  it('starts one real payment per press, and shows paying', () => {
    const { w, flow } = passed();

    flow.pay(LEGIT);

    expect(w.paid).toEqual([LEGIT]);

    // The runtime now names this agent as the one being paid.
    w.reports(LEGIT, { phase: 'paying', transaction: null, reason: null, order: null });
    flow.settle();

    expect(flow.phaseOf(LEGIT)).toBe('answered');
    expect(w.lastShown()?.phase).toBe('paying');
  });

  it('cannot be pressed twice while a payment is running', () => {
    const { w, flow } = passed();

    flow.pay(LEGIT);
    w.reports(LEGIT, { phase: 'paying', transaction: null, reason: null, order: null });

    flow.pay(LEGIT);

    expect(w.paid).toEqual([LEGIT]);
  });

  it('pays nothing for an agent that did not pass', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(VILLAIN);
    w.answer(VILLAIN, CAUGHT);
    flow.verify(VILLAIN);
    w.advance(CHECKING_FLOOR_MS);

    flow.pay(VILLAIN);

    expect(w.paid).toEqual([]);
  });

  it('pays nothing for an agent whose check could not be run', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(LEGIT);
    w.answer(LEGIT, UNAVAILABLE);
    flow.verify(LEGIT);
    w.advance(CHECKING_FLOOR_MS);

    flow.pay(LEGIT);

    expect(w.paid).toEqual([]);
  });

  it('shows a refused payment as a failure rather than a card left spinning', () => {
    const { w, flow } = passed();
    w.refusePay('payment-already-running');

    flow.pay(LEGIT);

    // The refusal is the answer to the press, so the card says so at once.
    expect(w.lastShown()?.phase).toBe('payment-failed');
    expect(w.lastShown()?.payment?.reason).toBe('payment-already-running');
  });

  it('shows a failure the runtime announced, with its reason', () => {
    const { w, flow } = passed();
    flow.pay(LEGIT);

    flow.paymentFailed(LEGIT, 'the chain rejected the transaction');

    expect(w.lastShown()?.phase).toBe('payment-failed');
    expect(w.lastShown()?.payment?.reason).toBe('the chain rejected the transaction');
  });

  it('lets a failed payment be retried, under a reference of its own', () => {
    const { w, flow } = passed();
    flow.pay(LEGIT);
    flow.paymentFailed(LEGIT, 'the chain rejected the transaction');

    flow.pay(LEGIT);

    // Twice asked, and the runtime mints the second reference — the card never
    // names one, which is what keeps the ledger from refusing the retry.
    expect(w.paid).toEqual([LEGIT, LEGIT]);
  });

  it('never pays again over a payment that has not finished', () => {
    const { w, flow } = passed();
    flow.pay(LEGIT);
    // The one case this rule exists for: the money may already have gone.
    w.reports(LEGIT, {
      phase: 'payment-unsure',
      transaction: null,
      reason: 'nothing is known',
      order: ORDER,
    });

    flow.pay(LEGIT);

    expect(w.paid).toEqual([LEGIT]);
  });

  it('an order outranks a failure left over from an earlier attempt', () => {
    const { w, flow } = passed();
    flow.pay(LEGIT);
    flow.paymentFailed(LEGIT, 'the chain rejected the transaction');
    flow.pay(LEGIT);

    // The second attempt went through. The old words must not decide the row.
    w.reports(LEGIT, {
      phase: 'paid-delivered',
      transaction: TX,
      reason: null,
      order: ORDER,
    });
    flow.settle();

    expect(w.lastShown()?.phase).toBe('paid-delivered');
  });
});

describe('Check again, which never pays', () => {
  const ORDER = toOrderRef('ord-20261206-120000-abcdefghij');

  function pendingCard(kind: 'payment-pending' | 'payment-unsure') {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(LEGIT);
    w.answer(LEGIT, PASSED);
    flow.verify(LEGIT);
    w.advance(CHECKING_FLOOR_MS);
    flow.pay(LEGIT);
    w.reports(LEGIT, {
      phase: kind,
      transaction: null,
      reason: 'not confirmed in time',
      order: ORDER,
    });
    flow.settle();
    return { w, flow };
  }

  it.each(['payment-pending', 'payment-unsure'] as const)('asks about a %s once', (kind) => {
    const { w, flow } = pendingCard(kind);
    const paidBefore = w.paid.length;

    flow.checkPayment(LEGIT);

    expect(w.checked).toEqual([ORDER]);
    // The whole point: asking is not paying.
    expect(w.paid).toHaveLength(paidBefore);
  });

  it('asks about nothing when there is no unresolved payment', () => {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(LEGIT);
    w.answer(LEGIT, PASSED);
    flow.verify(LEGIT);
    w.advance(CHECKING_FLOOR_MS);

    flow.checkPayment(LEGIT);

    expect(w.checked).toEqual([]);
  });

  it('asks about nothing on a paid card', () => {
    const { w, flow } = pendingCard('payment-pending');
    w.reports(LEGIT, {
      phase: 'paid-delivered',
      transaction: null,
      reason: null,
      order: ORDER,
    });

    flow.checkPayment(LEGIT);

    expect(w.checked).toEqual([]);
  });
});

describe('the delivery on a paid card', () => {
  const ORDER = toOrderRef('ord-20261206-120000-abcdefghij');

  function paidCard(phase: 'paid-delivering' | 'paid-delivered' | 'paid-delivery-failed') {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(LEGIT);
    w.answer(LEGIT, PASSED);
    flow.verify(LEGIT);
    w.advance(CHECKING_FLOOR_MS);
    flow.pay(LEGIT);
    w.reports(LEGIT, { phase, transaction: null, reason: null, order: ORDER });
    flow.settle();
    return { w, flow };
  }

  it.each(['paid-delivering', 'paid-delivered', 'paid-delivery-failed'] as const)(
    'shows %s',
    (phase) => {
      const { w } = paidCard(phase);

      expect(w.lastShown()?.phase).toBe(phase);
    },
  );

  it('asks for the delivery again, and pays nothing', () => {
    const { w, flow } = paidCard('paid-delivery-failed');
    const paidBefore = w.paid.length;

    flow.retryDelivery(LEGIT);

    expect(w.deliveryRetries).toEqual([ORDER]);
    expect(w.paid).toHaveLength(paidBefore);
  });

  it('asks for nothing when the delivery has not failed', () => {
    const { w, flow } = paidCard('paid-delivered');

    flow.retryDelivery(LEGIT);

    expect(w.deliveryRetries).toEqual([]);
  });
});

describe('Send away, and money in flight', () => {
  const ORDER = toOrderRef('ord-20261206-120000-abcdefghij');

  function withPayment(phase: CardPayment['phase']) {
    const w = world();
    const flow = createCardFlow(w.ports);
    flow.select(LEGIT);
    w.answer(LEGIT, PASSED);
    flow.verify(LEGIT);
    w.advance(CHECKING_FLOOR_MS);
    w.reports(LEGIT, { phase, transaction: null, reason: null, order: ORDER });
    return { w, flow };
  }

  it.each([
    ['paying', false],
    ['payment-pending', false],
    ['payment-unsure', false],
    ['payment-failed', true],
    ['paid-delivering', true],
    ['paid-delivered', true],
    ['paid-delivery-failed', true],
  ] as const)('%s allows Send away: %s', (phase, allowed) => {
    const { w, flow } = withPayment(phase);

    flow.sendAway(LEGIT);

    expect(w.sentAway.length === 1).toBe(allowed);
  });
});
