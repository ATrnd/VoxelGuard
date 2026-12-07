/**
 * The card's part of a round: which agent's card is open, what state it is in,
 * and when a verdict is allowed to show.
 *
 * This exists because `game-page.ts` cannot be tested. It is the composition
 * root, it builds a real renderer, and `game-page.source.test.ts` reads it as
 * text — so anything with a rule in it has to live somewhere a test can reach,
 * and the page is left as wiring.
 *
 * Two rules are the whole reason it is not a handful of flags on the page:
 *
 * - **A verdict reaches the robot and the card from one answer, on one tick.**
 *   `agents`' own requirement. Here that is literally one call site: `reveal`
 *   sets the agent's verdict and redraws its card together, so neither can
 *   show a verdict the other does not.
 * - **The checking state is held for at least 1200 ms from the press.** The
 *   real answer arrives at once, and an agent that claimed nothing is decided
 *   without the registry being asked at all — so it answers measurably faster
 *   than a real badge check, and the time taken would hint at the answer
 *   before the answer did.
 *
 * See `docs/visual-spec/07-agent-card.md` decisions 2, 3, 4, 6, 7, 8 and 13.
 */

import type { AgentId, AgentVerdict, OrderRef, VerificationResult } from '../game/index';

import { CHECKING_FLOOR_MS, REFUSED_AFTER_MS } from './agent-card-maths';
import type { CardPayment } from './agent-card-payment';
import type { CardPhase } from './agent-card-view';

/** Everything the flow needs from the world, so none of it is reached for. */
export interface CardFlowPorts {
  /** Milliseconds, monotonic enough for a floor. */
  readonly now: () => number;
  /** Run this later. Returns a cancel, so a hidden card leaves no timer. */
  readonly later: (run: () => void, afterMs: number) => () => void;
  /** Whether this agent may be selected at all — it has arrived and is staying. */
  readonly canSelect: (id: AgentId) => boolean;
  /**
   * Pick this agent, which is the step the round puts before verifying.
   *
   * Attempted rather than required: a pick is refused for an agent that is not
   * newly arrived — one already judged, or one whose check could not be
   * completed — and in both of those cases {@link CardFlowPorts.verify} is the
   * right answer about whether a check may start. So nothing is reported from
   * here; the verification's own answer is what the card acts on.
   */
  readonly pick: (id: AgentId) => void;
  /** The round's answer for this agent, or `null` while there is none. */
  readonly findingFor: (id: AgentId) => VerificationResult | null;
  /**
   * Start the game's real verification of this agent.
   *
   * Answers `null` when the game accepted it, or why it did not. A refusal is
   * never a verdict — the card shows that the check could not be completed and
   * offers Try again, exactly as it does for an outage.
   */
  readonly verify: (id: AgentId) => string | null;
  /** Send this agent away, through the game's own action. */
  readonly sendAway: (id: AgentId) => void;
  /**
   * Where this agent's payment has got to, or `null` if it has none.
   *
   * The decision itself is `cardPaymentOf`, which is pure and tested on its
   * own; this port is how the flow is handed its answer.
   */
  readonly paymentFor: (id: AgentId) => CardPayment | null;
  /**
   * Start a real payment for this agent. Answers `null` when the game accepted
   * it, or why it did not.
   *
   * A refusal is reported the same way a refused check is: the player is told,
   * and nothing pretends a payment is running.
   */
  readonly pay: (id: AgentId) => string | null;
  /**
   * Ask again what happened to this order's payment. **Never pays.**
   *
   * Goes to the runtime's own resolve action, which reads the chain through
   * `/payment-status` and submits nothing.
   */
  readonly checkPayment: (order: OrderRef) => void;
  /** Ask for this order's delivery again. Never pays. */
  readonly retryDelivery: (order: OrderRef) => void;
  /**
   * Open the delivery panel for this order. **Pays nothing and asks for no
   * delivery** — the report has already arrived, and this only puts it on the
   * screen.
   */
  readonly openReport: (order: OrderRef) => void;
  /** Draw this agent's card in this state. */
  readonly show: (
    id: AgentId,
    phase: CardPhase,
    result: VerificationResult | null,
    payment: CardPayment | null,
  ) => void;
  /** Take the card off the screen. */
  readonly hide: () => void;
  /** Tell the robots what this agent's verdict is. */
  readonly setVerdict: (id: AgentId, verdict: AgentVerdict) => void;
  /** Which agent's ring is lit, or `null` for none. */
  readonly setSelected: (id: AgentId | null) => void;
}

export interface CardFlow {
  /** The player clicked a robot or its marker. */
  select(id: AgentId): void;
  /** × or Escape. The agent stays exactly as it is. */
  hide(): void;
  /** The Verify or Try again button. */
  verify(id: AgentId): void;
  /** The Pay button, after a pass — and Retry, which is the same action. */
  pay(id: AgentId): void;
  /** The Check again button, on a pending or unsure payment. */
  checkPayment(id: AgentId): void;
  /** The Try again button on a paid card whose report did not arrive. */
  retryDelivery(id: AgentId): void;
  /** Open the delivered report for this agent's order. Pays nothing. */
  openReport(id: AgentId): void;
  /**
   * The Try again button, whichever one it is.
   *
   * Two states offer a button with that label — a check that could not be
   * completed, and a paid card whose report has not arrived — and they mean
   * entirely different things. Routed here rather than in the page, because the
   * page cannot be tested and getting this wrong would ask for a delivery
   * instead of a verification, or the other way about.
   */
  tryAgain(id: AgentId): void;
  /**
   * A payment for this agent failed, with this reason.
   *
   * Told rather than read, because the runtime announces a failure and keeps it
   * nowhere — the round does not record a payment that did not go through, and
   * that is correct. Whoever heard the announcement has the only copy.
   */
  paymentFailed(id: AgentId, reason: string): void;
  /** The Send away button. */
  sendAway(id: AgentId): void;
  /** The runtime said something changed; look for an answer we are waiting on. */
  settle(): void;
  /** A round ended, or the cast went home. */
  reset(): void;
  /** Which agent's card is open, or `null`. */
  openCard(): AgentId | null;
  phaseOf(id: AgentId): CardPhase;
  dispose(): void;
}

/** What a finished answer means for the robot. */
function verdictOf(result: VerificationResult): AgentVerdict {
  return result.outcome === 'unavailable' ? 'unavailable' : result.outcome;
}

export function createCardFlow(ports: CardFlowPorts): CardFlow {
  let open: AgentId | null = null;
  const phases = new Map<AgentId, CardPhase>();
  /** When each in-flight check was pressed, for the floor. */
  const pressedAt = new Map<AgentId, number>();
  /** Timers in flight, so nothing fires after a reset. */
  const cancels = new Set<() => void>();
  /**
   * Checks the game refused to start, and why.
   *
   * Kept here because the round has no finding for a check that never ran, and
   * the card still has to say something. It says the same thing it says for an
   * outage, because that is what happened: nothing was decided.
   */
  const couldNotStart = new Map<AgentId, VerificationResult>();
  /**
   * Why each agent's last payment failed.
   *
   * Kept here for the same reason `couldNotStart` is: the runtime announces a
   * payment failure and records nothing, because a payment that did not go
   * through is not the round's payment. The card still has to say what
   * happened, so the only copy of the words lives with whoever heard them.
   */
  const failures = new Map<AgentId, string>();

  function timer(run: () => void, afterMs: number): void {
    let cancel: () => void = () => undefined;

    cancel = ports.later(() => {
      cancels.delete(cancel);
      run();
    }, afterMs);

    cancels.add(cancel);
  }

  function clearTimers(): void {
    for (const cancel of cancels) cancel();
    cancels.clear();
  }

  function phaseOf(id: AgentId): CardPhase {
    return phases.get(id) ?? 'arrived';
  }

  function draw(id: AgentId): void {
    if (open !== id) {
      return;
    }

    const payment = paymentOf(id);
    const phase = payment?.phase ?? phaseOf(id);
    // A card in `arrived` or `checking` is shown no answer at all, even when
    // one has already landed: there is nothing in the model that could leak,
    // because it is never given one to leak.
    // A check that could not be started outranks an older finding, because it
    // is the answer to the press the player just made. It is cleared the
    // moment another check starts, so a successful Try again shows its own
    // answer rather than this one.
    const result =
      phase === 'arrived' || phase === 'checking'
        ? null
        : (couldNotStart.get(id) ?? ports.findingFor(id) ?? null);

    ports.show(id, phase, result, payment);
  }

  /**
   * This agent's payment row, if it is on one.
   *
   * A payment row outranks the verification phase whenever there is one: the
   * card is still showing a passed agent's rows and facts underneath, and the
   * payment is the newer thing that happened to it. The failure reason is the
   * flow's own, because nothing else keeps it.
   */
  function paymentOf(id: AgentId): CardPayment | null {
    const reported = ports.paymentFor(id);

    if (reported !== null) {
      return reported;
    }

    // Only once the runtime has nothing to say: an order, a running payment or
    // an unresolved one all outrank a reason left over from an earlier attempt.
    const failure = failures.get(id);

    return failure === undefined
      ? null
      : Object.freeze({
          phase: 'payment-failed' as const,
          transaction: null,
          reason: failure,
          order: null,
        });
  }

  /**
   * The one place a verdict becomes visible.
   *
   * Both halves happen here, in this order and in one tick: the robot is told,
   * then the card is redrawn. Nothing else in this module sets a verdict, so
   * the two cannot come apart.
   */
  function reveal(id: AgentId, result: VerificationResult): void {
    phases.set(id, 'answered');
    pressedAt.delete(id);
    ports.setVerdict(id, verdictOf(result));
    draw(id);

    // A failure becomes a refusal after the game's existing 1200 ms, and
    // nothing else about the card changes.
    if (result.outcome === 'failed') {
      timer(() => {
        if (phaseOf(id) !== 'answered') {
          return;
        }
        phases.set(id, 'refused');
        draw(id);
      }, REFUSED_AFTER_MS);
    }
  }

  /**
   * A check the game would not start, shown as a check that could not be
   * completed.
   *
   * Not a verdict, and not a card left spinning: a refusal is the one outcome
   * that used to leave "Checking on chain…" on screen for ever, which is how
   * a by-hand round found that the page was skipping the round's pick step.
   * `unavailable` is also the verdict that leaves a robot exactly as it was,
   * so nothing about the agent is revealed by having asked.
   */
  function couldNotBeRun(id: AgentId, reason: string): void {
    couldNotStart.set(id, Object.freeze({ outcome: 'unavailable', reason }));
    reveal(id, Object.freeze({ outcome: 'unavailable', reason }));
  }

  function settle(): void {
    for (const [id, phase] of phases) {
      if (phase !== 'checking') {
        continue;
      }

      const result = ports.findingFor(id);

      if (result === null) {
        continue;
      }

      const pressed = pressedAt.get(id);
      const waited = pressed === undefined ? CHECKING_FLOOR_MS : ports.now() - pressed;
      const remaining = CHECKING_FLOOR_MS - waited;

      if (remaining <= 0) {
        reveal(id, result);
        continue;
      }

      // Held, not discarded: the answer is already in the findings and is shown
      // the moment the floor passes. A slower answer than the floor is shown as
      // soon as it lands, because this only runs when one is there.
      timer(() => {
        const settled = ports.findingFor(id);

        if (settled !== null && phaseOf(id) === 'checking') {
          reveal(id, settled);
        }
      }, remaining);
    }

    // And redraw the open card, because a payment answer is also something the
    // runtime announces by saying its state changed. Without this the card
    // would be a notice behind on every payment row: the verification loop
    // above only looks at agents still checking, and a payment never touches
    // that phase at all.
    if (open !== null) {
      draw(open);
    }
  }

  return {
    select(id: AgentId): void {
      if (!ports.canSelect(id)) {
        return;
      }

      open = id;
      ports.setSelected(id);
      draw(id);
    },

    hide(): void {
      if (open === null) {
        return;
      }

      // The agent is untouched: only the card goes, and with it the ring.
      open = null;
      ports.hide();
      ports.setSelected(null);
    },

    verify(id: AgentId): void {
      if (phaseOf(id) === 'checking') {
        return;
      }

      phases.set(id, 'checking');
      pressedAt.set(id, ports.now());
      couldNotStart.delete(id);
      draw(id);

      // The round puts picking an agent before verifying it, and a card is the
      // only thing that picks one. Attempted rather than required: for an
      // agent the round will not re-pick — one already judged, or one whose
      // check could not be completed — the verification's own answer is the
      // one that decides, and it is read next.
      let refused: string | null;

      try {
        ports.pick(id);
        refused = ports.verify(id);
      } catch (error) {
        refused = error instanceof Error ? error.message : 'the check could not be started';
      }

      if (refused !== null) {
        couldNotBeRun(id, refused);
        return;
      }

      // An answer may already be there — a stand-in answers synchronously —
      // so the floor is applied from here rather than waited for.
      settle();
    },

    pay(id: AgentId): void {
      const result = ports.findingFor(id);

      // Nothing but a pass may ask. The button is already disabled after a
      // fail; this is the half that does not depend on the button.
      if (result === null || result.outcome !== 'passed') {
        return;
      }

      // Not twice, and not over a payment that has not finished. The second
      // half matters more than it looks: an unsure payment offers Check again
      // precisely so that paying again is not the next thing a player does.
      const payment = paymentOf(id);

      if (payment !== null && payment.phase !== 'payment-failed') {
        return;
      }

      // A failure is cleared on the press, not on the answer: leaving it would
      // let the old reason decide the row for the instant before the runtime
      // reports a payment running.
      failures.delete(id);

      const refused = ports.pay(id);

      if (refused !== null) {
        failures.set(id, refused);
      }

      draw(id);
    },

    checkPayment(id: AgentId): void {
      const payment = paymentOf(id);

      // Only a payment that is actually unresolved can be asked about, and
      // only through the runtime's resolve action — which reads the chain and
      // submits nothing.
      if (
        payment === null ||
        payment.order === null ||
        (payment.phase !== 'payment-pending' && payment.phase !== 'payment-unsure')
      ) {
        return;
      }

      ports.checkPayment(payment.order);
    },

    retryDelivery(id: AgentId): void {
      const payment = paymentOf(id);

      if (payment === null || payment.order === null || payment.phase !== 'paid-delivery-failed') {
        return;
      }

      ports.retryDelivery(payment.order);
    },

    /**
     * Open the report, and only for an order whose report has arrived.
     *
     * The phase is checked rather than trusted, exactly as `retryDelivery`
     * checks its own: a press on a card whose delivery has since failed must
     * not open a panel over a report that is not there.
     */
    openReport(id: AgentId): void {
      const payment = paymentOf(id);

      if (payment === null || payment.order === null || payment.phase !== 'paid-delivered') {
        return;
      }

      ports.openReport(payment.order);
    },

    tryAgain(id: AgentId): void {
      if (paymentOf(id)?.phase === 'paid-delivery-failed') {
        this.retryDelivery(id);
        return;
      }

      this.verify(id);
    },

    paymentFailed(id: AgentId, reason: string): void {
      failures.set(id, reason);
      draw(id);
    },

    sendAway(id: AgentId): void {
      const phase = paymentOf(id)?.phase ?? phaseOf(id);

      // Not while busy, which is the button's own rule said again here — and
      // "busy" now includes a payment that has not finished, so a player
      // cannot walk away from money in flight.
      if (
        phase === 'checking' ||
        phase === 'paying' ||
        phase === 'payment-pending' ||
        phase === 'payment-unsure'
      ) {
        return;
      }

      ports.sendAway(id);
      phases.delete(id);
      pressedAt.delete(id);
      couldNotStart.delete(id);
      failures.delete(id);

      if (open === id) {
        open = null;
        ports.hide();
        ports.setSelected(null);
      }
    },

    settle,

    reset(): void {
      clearTimers();
      phases.clear();
      pressedAt.clear();
      couldNotStart.clear();
      failures.clear();

      if (open !== null) {
        open = null;
        ports.hide();
        ports.setSelected(null);
      }
    },

    openCard: () => open,
    phaseOf,

    dispose(): void {
      clearTimers();
      phases.clear();
      pressedAt.clear();
      couldNotStart.clear();
      failures.clear();
      open = null;
    },
  };
}
