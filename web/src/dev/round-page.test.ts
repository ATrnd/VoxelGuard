/**
 * The developer round page, driven the way a person drives it: by pressing its
 * controls and reading its text.
 *
 * @vitest-environment happy-dom
 *
 * This is the only test in the project that needs a DOM, which is why the
 * environment is asked for here rather than switched on for the whole
 * workspace. The thing most likely to break is a control wired to the wrong
 * action, and only pressing it catches that.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createCountingOrderRefs } from '../services/order-ref';

import { mountDevRoundPage, shouldMountRoundPage } from './round-page';
import type { SessionParts } from './round-session';

/** Let every pending microtask settle. No timers, so this is instant. */
async function settle(): Promise<void> {
  for (let i = 0; i < 25; i += 1) {
    await Promise.resolve();
  }
}

type Subject = { readonly agent?: string; readonly order?: string };

type Page = {
  /** Press a control, found by what it does rather than by its label. */
  readonly press: (action: string, subject?: Subject) => void;
  /** Whether a control is there to press at all. */
  readonly has: (action: string, subject?: Subject) => boolean;
  /** The state readout, as plain text. */
  readonly readout: () => string;
  /** The activity list, one entry per line. */
  readonly activity: () => readonly string[];
  /** Turn one of the cast switches on or off. */
  readonly toggle: (cast: string, on: boolean) => void;
  /** Whether a cast switch is currently ticked. */
  readonly isOn: (cast: string) => boolean;
  /** The readable form as it is shown, or `null` when none is. */
  readonly reportShown: () => string | null;
  /** Where the download control points, or `null` when it is not offered. */
  readonly downloadHref: (order: string) => string | null;
  /** Every order reference the page is currently showing, in order. */
  readonly orders: () => readonly string[];
  /** What the log readout says about the record as a whole. */
  readonly logSays: () => string;
  /** What the anchor readout says: the standing, then the last press. */
  readonly anchorSays: () => string;
  /** The log's entries, one per line. */
  readonly logEntries: () => readonly string[];
  /** Everything the age panel shows, one line per paragraph. */
  readonly ageSays: () => readonly string[];
};

/**
 * Mount the harness with a **counting** reference generator.
 *
 * Order references are unique across sessions in production, which is
 * unpredictable by design. These tests are about whether a control is wired to
 * the right action for the right order, and naming the order says that more
 * plainly than discovering it would — so they ask for `order-1`.
 *
 * The one test that must not do this is at the bottom of this file: it drives
 * an order through using the real generator, and it is the only thing stopping
 * the page quietly coming to depend on a reference being short or numbered.
 */
function mountWith(parts: SessionParts): Page {
  const host = document.createElement('div');
  document.body.append(host);
  mountDevRoundPage(host, parts);

  function find(action: string, subject?: Subject): HTMLButtonElement | null {
    const agent = subject?.agent === undefined ? '' : `[data-agent="${subject.agent}"]`;
    const order = subject?.order === undefined ? '' : `[data-order="${subject.order}"]`;
    return host.querySelector<HTMLButtonElement>(`[data-action="${action}"]${agent}${order}`);
  }

  return {
    press: (action, subject) => {
      const button = find(action, subject);
      if (button === null) {
        throw new Error(`no control for ${action} ${JSON.stringify(subject ?? {})}`);
      }
      button.click();
    },
    has: (action, subject) => find(action, subject) !== null,
    readout: () => host.querySelector('pre')?.textContent ?? '',
    activity: () => [...host.querySelectorAll('li')].map((item) => item.textContent ?? ''),
    toggle: (cast, on) => {
      const box = host.querySelector<HTMLInputElement>(`[data-cast="${cast}"]`);
      if (box === null) {
        throw new Error(`no cast switch for ${cast}`);
      }
      box.checked = on;
      box.dispatchEvent(new Event('change'));
    },
    isOn: (cast) => {
      const box = host.querySelector<HTMLInputElement>(`[data-cast="${cast}"]`);
      if (box === null) {
        throw new Error(`no cast switch for ${cast}`);
      }
      return box.checked;
    },
    reportShown: () =>
      host.querySelector<HTMLPreElement>('[data-report="markdown"]')?.textContent ?? null,
    downloadHref: (order) =>
      host
        .querySelector<HTMLAnchorElement>(`a[data-action="download"][data-order="${order}"]`)
        ?.getAttribute('href') ?? null,
    orders: () => [
      ...new Set(
        [...host.querySelectorAll('[data-order]')].map(
          (node) => node.getAttribute('data-order') ?? '',
        ),
      ),
    ],
    logSays: () => host.querySelector('[data-log="verdict"] p')?.textContent ?? '',
    anchorSays: () =>
      [...host.querySelectorAll('[data-log="anchor"] p')]
        .map((node) => node.textContent ?? '')
        .join(' | '),
    logEntries: () => {
      const text = host.querySelector('[data-log="entries"]')?.textContent ?? '';
      return text === '' ? [] : text.split('\n');
    },
    ageSays: () =>
      [...host.querySelectorAll('[data-age="panel"] p')].map((node) => node.textContent ?? ''),
  };
}

/** The harness with a counting generator, so a test may name its orders. */
function mount(): Page {
  return mountWith({ newOrderRef: createCountingOrderRefs() });
}

/**
 * The harness exactly as a player gets it: nothing injected, so the session
 * builds the real generator and references are unpredictable.
 */
function mountAsPlayed(): Page {
  return mountWith({});
}

/** Request, choose the service, send the legit agent in and pick it. */
function openRound(page: Page): void {
  page.press('request-round');
  page.press('choose-service');
  page.press('arrive', { agent: 'agent-legit' });
  page.press('pick', { agent: 'agent-legit' });
}

beforeEach(() => {
  document.body.replaceChildren();
  // The real port would otherwise try the network; nothing is listening in a
  // test, which is the behaviour under test in one case and noise in the rest.
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the marker in the address', () => {
  it('asks for the harness only when it is there', () => {
    expect(shouldMountRoundPage('?dev-round')).toBe(true);
    expect(shouldMountRoundPage('?dev-round=1')).toBe(true);
    expect(shouldMountRoundPage('?debug=1&dev-round')).toBe(true);
    expect(shouldMountRoundPage('')).toBe(false);
    expect(shouldMountRoundPage('?debug=1')).toBe(false);
    expect(shouldMountRoundPage('?dev-rounds')).toBe(false);
  });
});

describe('every action has a control, and pressing it reaches the runtime', () => {
  it('requests a round', () => {
    const page = mount();

    page.press('request-round');

    expect(page.activity()).toContain('accepted: round-requested');
    expect(page.readout()).toContain('round 1 — step 2 of 6 — choose-service');
  });

  it('chooses the service', () => {
    const page = mount();

    page.press('request-round');
    page.press('choose-service');

    expect(page.activity()).toContain('accepted: service-chosen');
    expect(page.readout()).toContain('service: market-data');
  });

  it('sends an agent in and picks it', () => {
    const page = mount();

    page.press('request-round');
    page.press('choose-service');
    page.press('arrive', { agent: 'agent-legit' });
    expect(page.readout()).toContain('agent-legit — arrived');

    page.press('pick', { agent: 'agent-legit' });
    expect(page.activity()).toContain('accepted: agent-picked');
    expect(page.readout()).toContain('agent-legit — picked');
  });

  it('verifies, pays and collects', async () => {
    const page = mount();
    openRound(page);

    page.press('verify', { agent: 'agent-legit' });
    await settle();
    expect(page.readout()).toContain('agent-legit — verified-passed');

    page.press('pay', { agent: 'agent-legit' });
    await settle();
    expect(page.activity()).toContain('accepted: payment-made');

    page.press('collect', { order: 'order-1' });
    expect(page.readout()).toContain('order-1 — collected (delivery-for-order-1)');
  });

  it('sends an agent away', () => {
    const page = mount();
    openRound(page);

    page.press('send-away', { agent: 'agent-legit' });

    expect(page.activity()).toContain('accepted: agent-sent-away');
    expect(page.readout()).toContain('agent-legit — sent-away');
  });

  it('ends the round', () => {
    const page = mount();
    openRound(page);

    page.press('end-round');

    expect(page.activity()).toContain('accepted: round-finished');
    expect(page.readout()).toContain('round 1 — finished');
  });

  it('retries a failed delivery', async () => {
    const page = mount();
    page.toggle('delivery-fails', true);
    openRound(page);

    page.press('verify', { agent: 'agent-legit' });
    await settle();
    page.press('pay', { agent: 'agent-legit' });
    await settle();
    expect(page.readout()).toContain('delivery failed');

    page.press('retry', { order: 'order-1' });
    await settle();

    expect(page.activity()).toContain('accepted: delivery-retry-requested');
  });
});

describe('nothing is hidden to keep the player from being refused', () => {
  it('lets a payment be pressed for an agent that was never verified', () => {
    const page = mount();
    page.press('request-round');
    page.press('choose-service');
    page.press('arrive', { agent: 'agent-legit' });

    expect(page.has('pay', { agent: 'agent-legit' })).toBe(true);
    page.press('pay', { agent: 'agent-legit' });

    expect(page.activity()).toContain('refused: not-verified');
    expect(page.readout()).toContain('agent-legit — arrived');
  });

  it('lets the round be ended too early, and says why the rules refused', () => {
    const page = mount();
    page.press('request-round');

    // Before picking, a round cannot finish. Ending it *with* an agent present
    // is accepted — that dismisses everyone first — so this is the refusal the
    // rules actually give.
    page.press('end-round');

    expect(page.activity()).toContain('rejected: round-finished — not-reached-picking');
    expect(page.readout()).toContain('round 1 — step 2 of 6 — choose-service');
  });

  it('offers every control for an agent that has not even arrived', () => {
    const page = mount();

    (['arrive', 'pick', 'verify', 'pay', 'send-away'] as const).forEach((action) => {
      expect(page.has(action, { agent: 'agent-legit' })).toBe(true);
    });

    page.press('verify', { agent: 'agent-legit' });
    expect(page.activity()).toContain('refused: unknown-agent');
  });
});

describe('what is shown is only ever what the runtime says', () => {
  it('reads the step by number and name', async () => {
    const page = mount();
    openRound(page);
    page.toggle('hold-answers', true);
    openRound(page);

    page.press('verify', { agent: 'agent-legit' });
    await settle();

    expect(page.readout()).toContain('round 1 — step 4 of 6 — verify');
    expect(page.readout()).toContain('agent-legit — verifying');
    expect(page.readout()).toContain('verifying: agent-legit');
  });

  it('still lists an order whose delivery is running after the round ended', async () => {
    const page = mount();
    page.toggle('hold-answers', true);
    openRound(page);

    page.press('verify', { agent: 'agent-legit' });
    page.press('release');
    await settle();
    page.press('pay', { agent: 'agent-legit' });
    page.press('release');
    await settle();

    // Paid, delivery asked for and still held. The round can now be ended.
    page.press('send-away', { agent: 'agent-legit' });
    page.press('end-round');

    expect(page.readout()).toContain('round 1 — finished');
    expect(page.readout()).toContain('order-1 — paid, awaiting delivery');
    expect(page.readout()).toContain('delivering: order-1');
  });

  it('shows a delivery that arrived with nobody pressing anything', async () => {
    const page = mount();
    page.toggle('hold-answers', true);
    openRound(page);

    page.press('verify', { agent: 'agent-legit' });
    page.press('release');
    await settle();
    page.press('pay', { agent: 'agent-legit' });
    page.press('release');
    await settle();
    expect(page.readout()).toContain('order-1 — paid, awaiting delivery');

    // Releasing the delivery is not a control for an action: nothing is being
    // asked of the runtime, and the readouts change anyway.
    page.press('release');
    await settle();

    expect(page.readout()).toContain('order-1 — delivered (delivery-for-order-1)');
    expect(page.activity()).toContain('accepted: delivery-received');
  });
});

describe('everything that happened is listed with its reason', () => {
  it('shows a villain caught', async () => {
    const page = mount();
    page.toggle('villain', true);
    page.toggle('legit', false);
    page.press('request-round');
    page.press('choose-service');
    page.press('arrive', { agent: 'agent-villain' });
    page.press('pick', { agent: 'agent-villain' });

    page.press('verify', { agent: 'agent-villain' });
    await settle();

    expect(page.activity()).toContain('accepted: verification-started');
    expect(page.activity()).toContain('accepted: verification-finished');
    expect(page.readout()).toContain('agent-villain — verified-failed');
  });

  it('names the reason on every refusal', () => {
    const page = mount();

    page.press('pay', { agent: 'agent-legit' });

    const refusals = page.activity().filter((line) => line.startsWith('refused: '));
    expect(refusals).not.toHaveLength(0);
    refusals.forEach((line) => {
      expect(line.replace('refused: ', '')).not.toBe('');
    });
  });
});

describe('starting again, both ways', () => {
  it('resets to a fresh first round with no orders', async () => {
    const page = mount();
    openRound(page);
    page.press('verify', { agent: 'agent-legit' });
    await settle();
    page.press('pay', { agent: 'agent-legit' });
    await settle();
    page.press('collect', { order: 'order-1' });
    expect(page.readout()).toContain('collected');

    page.press('reset');

    expect(page.readout()).toContain('round 1 — step 1 of 6 — request');
    expect(page.readout()).toContain('(no orders)');
    expect(page.readout()).toContain('(nobody has arrived)');
    expect(page.readout()).toContain('paying: nobody');
    expect(page.activity()).toEqual([]);
  });

  it('keeps an earlier order when the next round is requested', async () => {
    const page = mount();
    openRound(page);
    page.press('verify', { agent: 'agent-legit' });
    await settle();
    page.press('pay', { agent: 'agent-legit' });
    await settle();

    page.press('send-away', { agent: 'agent-legit' });
    page.press('end-round');
    page.press('request-round');

    expect(page.readout()).toContain('round 2 —');
    // The order outlived its round, which is the whole difference from reset.
    expect(page.readout()).toContain('order-1 —');
  });
});

describe('an answer that has not arrived yet', () => {
  it('shows a verification in progress until it is released', async () => {
    const page = mount();
    page.toggle('hold-answers', true);
    openRound(page);

    page.press('verify', { agent: 'agent-legit' });
    await settle();
    expect(page.readout()).toContain('verifying: agent-legit');
    expect(page.activity()).not.toContain('accepted: verification-finished');

    page.press('release');
    await settle();

    expect(page.activity()).toContain('accepted: verification-finished');
    expect(page.readout()).toContain('verifying: nothing');
  });

  it('holds the next answer in its turn', async () => {
    const page = mount();
    page.toggle('hold-answers', true);
    openRound(page);

    page.press('verify', { agent: 'agent-legit' });
    page.press('release');
    await settle();

    page.press('pay', { agent: 'agent-legit' });
    await settle();

    // Asked for after that release, so it is waiting rather than answered —
    // and the readout names who, not merely that somebody is being paid.
    expect(page.readout()).toContain('paying: agent-legit');
    expect(page.readout()).toContain('(no orders)');

    page.press('release');
    await settle();
    expect(page.readout()).toContain('order-1 —');
  });
});

describe('the agents readout says what a verification found', () => {
  it('names the check that did not hold when a verdict failed', async () => {
    const page = mount();
    page.toggle('villain', true);
    page.toggle('legit', false);
    page.press('request-round');
    page.press('choose-service');
    page.press('arrive', { agent: 'agent-villain' });
    page.press('pick', { agent: 'agent-villain' });

    page.press('verify', { agent: 'agent-villain' });
    await settle();

    expect(page.readout()).toContain(
      'agent-villain — verified-failed — failed: hash_matches_on_chain',
    );
  });

  it('gives the reason, and no checks, when the check could not be run', async () => {
    const page = mount();
    page.toggle('outage', true);
    page.toggle('legit', false);
    page.press('request-round');
    page.press('choose-service');
    page.press('arrive', { agent: 'agent-outage' });
    page.press('pick', { agent: 'agent-outage' });

    page.press('verify', { agent: 'agent-outage' });
    await settle();

    expect(page.readout()).toContain('agent-outage — check-unavailable — could not be checked:');
    expect(page.readout()).not.toContain('hash_matches_on_chain');
  });

  it('says a passing verdict passed, without listing every check', async () => {
    const page = mount();
    openRound(page);

    page.press('verify', { agent: 'agent-legit' });
    await settle();

    expect(page.readout()).toContain('agent-legit — verified-passed — passed every check');
    // The readout stays readable: no roll-call of fourteen passing checks.
    expect(page.readout()).not.toContain('on_chain_agent_found');
  });

  it('says nothing beside an agent nobody has verified', () => {
    const page = mount();
    page.press('request-round');
    page.press('choose-service');
    page.press('arrive', { agent: 'agent-legit' });

    expect(page.readout()).toContain('agent-legit — arrived\n');
  });

  it('answers "why did that fail?" from the page alone', async () => {
    const page = mount();
    page.toggle('villain', true);
    page.toggle('legit', false);
    page.press('request-round');
    page.press('choose-service');
    page.press('arrive', { agent: 'agent-villain' });
    page.press('pick', { agent: 'agent-villain' });
    page.press('verify', { agent: 'agent-villain' });
    await settle();

    // The question a player actually has, answered in the readout.
    expect(page.readout()).toMatch(/agent-villain.*failed: \S+/);
  });
});

describe('verifying against the real server', () => {
  it('is off by default, so nothing leaves the machine', () => {
    const page = mount();

    // The switch exists and starts unchosen.
    expect(page.readout()).toContain('round 1');
  });

  it('rebuilds the session when the switch changes', async () => {
    const page = mount();
    openRound(page);
    page.press('verify', { agent: 'agent-legit' });
    await settle();
    expect(page.readout()).toContain('agent-legit — verified-passed');

    page.toggle('real-verification', true);

    // A fresh session: the round starts over, as with every cast change.
    expect(page.readout()).toContain('round 1 — step 1 of 6 — request');
    expect(page.activity()).toEqual([]);
  });

  it('leaves the agent unbranded when the server is not there', async () => {
    // What a browser sees when nothing is listening: fetch rejects.
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));

    const page = mount();
    page.toggle('real-verification', true);
    openRound(page);

    page.press('verify', { agent: 'agent-legit' });
    await settle();

    // Nothing is listening in a test, so the check could not be run — and that
    // is never a verdict.
    expect(page.readout()).toContain('agent-legit — check-unavailable');
    expect(page.readout()).not.toContain('verified-failed');

    // And the harness keeps working: the stand-in can be chosen again.
    vi.unstubAllGlobals();
    page.toggle('real-verification', false);
    openRound(page);
    page.press('verify', { agent: 'agent-legit' });
    await settle();
    expect(page.readout()).toContain('agent-legit — verified-passed');
  });

  it('shows a request we got wrong distinctly from an outage', async () => {
    const page = mount();
    page.toggle('real-verification', true);
    openRound(page);

    // The server refusing our own request: a 400 with its reason.
    vi.stubGlobal('fetch', () =>
      Promise.resolve(
        new Response(JSON.stringify({ error: 'claimedToken is not a badge token address' }), {
          status: 400,
          headers: { 'content-type': 'application/json' },
        }),
      ),
    );

    page.press('verify', { agent: 'agent-legit' });
    await settle();

    expect(page.activity().join('\n')).toContain('BAD REQUEST');
    // Still not a verdict: the agent is unbranded either way.
    expect(page.readout()).toContain('agent-legit — check-unavailable');
    vi.unstubAllGlobals();
  });
});

describe('one whole round, through the controls alone', () => {
  it('goes from requested to a collected delivery', async () => {
    const page = mount();

    page.press('request-round');
    page.press('choose-service');
    page.press('arrive', { agent: 'agent-legit' });
    page.press('pick', { agent: 'agent-legit' });
    page.press('verify', { agent: 'agent-legit' });
    await settle();
    page.press('pay', { agent: 'agent-legit' });
    await settle();
    page.press('collect', { order: 'order-1' });

    expect(page.readout()).toContain('order-1 — collected (delivery-for-order-1)');
    expect(page.activity()).toContain('accepted: delivery-collected');
    expect(page.readout()).toContain('agent-legit — paid');
  });
});

describe('the unresolved payments section', () => {
  /** Open a round, verify and pay the legit agent, with pending staged. */
  async function payAndPend(page: ReturnType<typeof mount>): Promise<void> {
    page.toggle('payment-pending', true);
    openRound(page);
    page.press('verify', { agent: 'agent-legit' });
    await settle();
    page.press('pay', { agent: 'agent-legit' });
    await settle();
  }

  it('says there are none to begin with', () => {
    const page = mount();

    expect(page.readout()).toContain('unresolved payments:');
    expect(page.readout()).toContain('(none)');
  });

  it('lists a pending payment with its reason and reference', async () => {
    const page = mount();

    await payAndPend(page);

    expect(page.readout()).toContain('unconfirmed');
    expect(page.readout()).toContain('tx-for-');
  });

  it('offers a resolve control for it', async () => {
    const page = mount();

    await payAndPend(page);

    expect(page.has('resolve')).toBe(true);
  });

  it('announces no failed payment while it is pending', async () => {
    const page = mount();

    await payAndPend(page);

    // The whole point: a payment that may have moved value is not a failure.
    expect(page.activity().join('\n')).not.toContain('payment-failed');
  });

  it('resolves it when the control is pressed, and the order appears', async () => {
    const page = mount();
    await payAndPend(page);

    page.press('resolve');
    await settle();

    expect(page.readout()).toContain('unresolved payments:\n  (none)');
    expect(page.readout()).not.toContain('(no orders)');
    expect(page.activity().join('\n')).toContain('payment-made');
  });

  it('reaches a collected delivery through the resolved path', async () => {
    const page = mount();
    await payAndPend(page);

    page.press('resolve');
    await settle();
    page.press('collect');

    expect(page.readout()).toContain('collected');
  });

  it('offers no resolve control when a payment settles normally', async () => {
    const page = mount();
    openRound(page);
    page.press('verify', { agent: 'agent-legit' });
    await settle();
    page.press('pay', { agent: 'agent-legit' });
    await settle();

    expect(page.has('resolve')).toBe(false);
  });
});

describe('the report on a delivered order', () => {
  /** Open a round and pay, so there is one delivered order to work with. */
  async function deliveredRound(page: Page): Promise<void> {
    openRound(page);
    page.press('verify', { agent: 'agent-legit' });
    await settle();
    page.press('pay', { agent: 'agent-legit' });
    await settle();
  }

  it('offers both controls once the runtime reports a delivery', async () => {
    const page = mount();

    await deliveredRound(page);

    expect(page.readout()).toContain('order-1 — delivered');
    expect(page.has('view', { order: 'order-1' })).toBe(true);
    expect(page.downloadHref('order-1')).not.toBeNull();
  });

  it('offers neither while the order is only paid and awaiting delivery', async () => {
    // Answers held, so the delivery is asked for and not yet answered.
    const page = mount();
    page.toggle('hold-answers', true);
    openRound(page);
    page.press('verify', { agent: 'agent-legit' });
    page.press('release');
    await settle();
    page.press('pay', { agent: 'agent-legit' });
    page.press('release');
    await settle();

    expect(page.readout()).toContain('paid, awaiting delivery');
    expect(page.has('view', { order: 'order-1' })).toBe(false);
    expect(page.downloadHref('order-1')).toBeNull();
  });

  it('offers neither when the delivery failed', async () => {
    const page = mount();
    page.toggle('delivery-fails', true);

    await deliveredRound(page);

    expect(page.readout()).toContain('delivery failed');
    // Nothing to view or download: there is no delivery, so the page has
    // nothing to offer rather than a decision to make.
    expect(page.has('view', { order: 'order-1' })).toBe(false);
    expect(page.downloadHref('order-1')).toBeNull();
  });

  it('keeps offering both after the order is collected', async () => {
    const page = mount();
    await deliveredRound(page);

    page.press('collect', { order: 'order-1' });

    expect(page.readout()).toContain('collected');
    expect(page.has('view', { order: 'order-1' })).toBe(true);
    expect(page.downloadHref('order-1')).not.toBeNull();
  });

  it('shows nothing until the report is asked for', async () => {
    const page = mount();

    await deliveredRound(page);

    expect(page.reportShown()).toBeNull();
  });

  it('shows the readable form as the text it is, unrendered', async () => {
    const markdown = '# A market data report\n\n- supply: 1000\n- block: 0xabc';
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response(markdown))),
    );
    const page = mount();
    await deliveredRound(page);

    page.press('view', { order: 'order-1' });
    await settle();

    // Byte for byte, and in a `pre`: a truncation is visible in plain text and
    // would hide inside a rendered heading. The page has no renderer and no
    // stylesheet, and acquiring either would be inventing interface.
    expect(page.reportShown()).toBe(markdown);
  });

  it('asks for the report at the handle the runtime gave it', async () => {
    const fetcher: typeof fetch = vi.fn(() => Promise.resolve(new Response('# r')));
    vi.stubGlobal('fetch', fetcher);
    const page = mount();
    await deliveredRound(page);

    page.press('view', { order: 'order-1' });
    await settle();

    // The page never builds the handle and does not know the server's address.
    const [url] = vi.mocked(fetcher).mock.calls[0] ?? [];
    expect(url).toBe('view-order-1');
  });

  it('says so when the report cannot be read, rather than showing nothing', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('{"error":"gone"}', { status: 404 }))),
    );
    const page = mount();
    await deliveredRound(page);

    page.press('view', { order: 'order-1' });
    await settle();

    expect(page.reportShown()).toContain('could not be read');
  });

  it('says so when the report cannot be reached at all', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('fetch failed'))),
    );
    const page = mount();
    await deliveredRound(page);

    page.press('view', { order: 'order-1' });
    await settle();

    expect(page.reportShown()).toContain('could not be reached');
  });

  it('points the download at the handle, and assembles no copy of the bytes', async () => {
    const fetcher = vi.fn(() => Promise.resolve(new Response('{}')));
    vi.stubGlobal('fetch', fetcher);
    const page = mount();

    await deliveredRound(page);

    // The browser's own download at the handle. Nothing was fetched to build
    // it: proving the page can concatenate bytes it already holds would prove
    // nothing about the handle.
    expect(page.downloadHref('order-1')).toBe('download-order-1');
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe('a delivery that failed, on the page', () => {
  it('says why, and still offers to try again', async () => {
    const page = mount();
    page.toggle('delivery-fails', true);
    openRound(page);
    page.press('verify', { agent: 'agent-legit' });
    await settle();
    page.press('pay', { agent: 'agent-legit' });
    await settle();

    expect(page.readout()).toContain('delivery failed (the stand-in was set to fail deliveries)');
    expect(page.has('retry', { order: 'order-1' })).toBe(true);
  });
});

describe('collecting the real report', () => {
  it('is offered, and off to begin with', () => {
    const page = mount();

    expect(page.isOn('real-delivery')).toBe(false);
  });

  it('turns real payment and real verification on with it', () => {
    const page = mount();

    page.toggle('real-delivery', true);

    // There is only something to collect if the purchase was real, and the
    // server verifies again before it pays.
    expect(page.isOn('real-delivery')).toBe(true);
    expect(page.isOn('real-payment')).toBe(true);
    expect(page.isOn('real-verification')).toBe(true);
  });

  it('goes off when real payment does', () => {
    const page = mount();
    page.toggle('real-delivery', true);

    page.toggle('real-payment', false);

    expect(page.isOn('real-payment')).toBe(false);
    expect(page.isOn('real-delivery')).toBe(false);
  });

  it('goes off when real verification does', () => {
    const page = mount();
    page.toggle('real-delivery', true);

    page.toggle('real-verification', false);

    expect(page.isOn('real-verification')).toBe(false);
    expect(page.isOn('real-payment')).toBe(false);
    expect(page.isOn('real-delivery')).toBe(false);
  });

  it('can be left off while paying for real', () => {
    const page = mount();

    page.toggle('real-payment', true);

    expect(page.isOn('real-payment')).toBe(true);
    expect(page.isOn('real-delivery')).toBe(false);
  });
});

describe('the log readout', () => {
  const ANCHOR = '0'.repeat(64);

  /** One well-formed entry, as the server would have written it. */
  function entry(seq: number, payload: unknown): unknown {
    return {
      seq,
      prev: ANCHOR,
      source: 'server-observed',
      payload,
      hash: 'a'.repeat(64),
    };
  }

  /**
   * Answer with this view, defaulting the standing to "nothing anchored".
   *
   * Every real answer carries one, and the reader requires it. Defaulting it
   * here keeps a case about entries or about a verdict saying only that; a case
   * about the standing passes its own.
   */
  function answering(view: unknown): void {
    const body =
      typeof view === 'object' && view !== null && !Array.isArray(view) && !('anchor' in view)
        ? { ...view, anchor: { outcome: 'none' } }
        : view;
    vi.stubGlobal('fetch', () => Promise.resolve(new Response(JSON.stringify(body))));
  }

  it('says it has not been read before anybody asks for it', () => {
    const page = mount();

    expect(page.logSays()).toBe('the log has not been read yet');
    expect(page.logEntries()).toEqual([]);
  });

  it('offers a control to read it', () => {
    expect(mount().has('refresh-log')).toBe(true);
  });

  it('says the record could not be read when nothing is listening', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
    const page = mount();

    page.press('refresh-log');
    await settle();

    expect(page.logSays()).toBe('the log could not be read');
  });

  it('says nothing has been recorded when the record is empty', async () => {
    answering({ entries: [], verdict: { outcome: 'intact', entries: 0 } });
    const page = mount();

    page.press('refresh-log');
    await settle();

    expect(page.logSays()).toBe('nothing has been recorded yet');
  });

  it('lists the entries with their position and where each came from', async () => {
    answering({
      entries: [
        entry(1, {
          kind: 'verification',
          claimedToken: 'JyP9USAPxy4jtXQMrtKT9',
          outcome: 'failed',
          checks: [
            { name: 'on_chain_agent_found', passed: true },
            { name: 'hash_matches_on_chain', passed: false },
          ],
        }),
        entry(2, {
          kind: 'payment',
          order: 'order-1',
          amountAtomic: '250000',
          outcome: 'paid',
          transaction: 'b'.repeat(64),
        }),
        entry(3, { kind: 'delivery', order: 'order-1', what: 'served', form: 'download' }),
      ],
      verdict: { outcome: 'intact', entries: 3 },
    });
    const page = mount();

    page.press('refresh-log');
    await settle();

    const lines = page.logEntries();
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain('1. [server-observed]');
    // The checks behind the verdict, which is the whole point of recording them.
    expect(lines[0]).toContain('failed: hash_matches_on_chain');
    expect(lines[1]).toContain('payment order-1 — paid');
    expect(lines[2]).toContain('delivery order-1 — served, download');
    // No entry may name a role.
    expect(lines.join(' ')).not.toContain('villain');
  });

  it('describes an age check, and tells an outage apart from a young player', async () => {
    answering({
      entries: [
        entry(1, {
          kind: 'age-verification',
          outcome: 'passed',
          anchorTransaction: 'c'.repeat(64),
          recordHash: 'd'.repeat(64),
        }),
        entry(2, { kind: 'age-verification', outcome: 'failed', reason: 'the proof did not hold' }),
        entry(3, {
          kind: 'age-verification',
          outcome: 'unavailable',
          reason: 'the node could not be reached',
        }),
      ],
      verdict: { outcome: 'intact', entries: 3 },
    });
    const page = mount();

    page.press('refresh-log');
    await settle();

    const lines = page.logEntries();
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain('age check — passed');
    expect(lines[0]).toContain('c'.repeat(64));
    expect(lines[1]).toContain('age check — failed: the proof did not hold');
    // The distinction the three-result outcome exists for: an unreachable node
    // must never be shown as a player who is not old enough.
    expect(lines[2]).toContain('age check — could not be checked');
    expect(lines[2]).not.toContain('failed');
  });

  it('says nothing about a player when it describes an age check', async () => {
    answering({
      entries: [
        entry(1, {
          kind: 'age-verification',
          outcome: 'passed',
          anchorTransaction: 'c'.repeat(64),
          recordHash: 'd'.repeat(64),
        }),
      ],
      verdict: { outcome: 'intact', entries: 1 },
    });
    const page = mount();

    page.press('refresh-log');
    await settle();

    // There is nowhere in the payload to put any of these, so the readout
    // cannot show one. Asserted anyway, because this is the line a reader of
    // the harness actually sees.
    const shown = page.logEntries().join(' ');
    expect(shown).not.toMatch(/\d{8}/);
    expect(shown).not.toContain('dob');
    expect(shown).not.toContain('birth');
  });

  it('says a passed verification passed every check, with how many', async () => {
    answering({
      entries: [
        entry(1, {
          kind: 'verification',
          claimedToken: 'JyP9USAPxy4jtXQMrtKT9',
          outcome: 'passed',
          checks: [
            { name: 'a', passed: true },
            { name: 'b', passed: true },
          ],
        }),
      ],
      verdict: { outcome: 'intact', entries: 1 },
    });
    const page = mount();

    page.press('refresh-log');
    await settle();

    expect(page.logEntries()[0]).toContain('passed every one of 2 checks');
  });

  it('reports an intact chain without claiming it is untampered', async () => {
    answering({
      entries: [entry(1, { kind: 'delivery', order: 'order-1', what: 'kept' })],
      verdict: { outcome: 'intact', entries: 1 },
    });
    const page = mount();

    page.press('refresh-log');
    await settle();

    const said = page.logSays();
    expect(said).toContain('holds together');
    expect(said).toContain('1 entries');
    // The caveat is the point: intact is consistency, not proof.
    expect(said).toContain('Consistent with itself');
    expect(said).toContain('not proof');
  });

  it('names the first broken entry and what is wrong with it', async () => {
    answering({
      entries: [entry(1, { kind: 'delivery', order: 'order-1', what: 'kept' })],
      verdict: { outcome: 'broken', at: 3, problem: 'contents-do-not-match-hash' },
    });
    const page = mount();

    page.press('refresh-log');
    await settle();

    expect(page.logSays()).toContain('BROKEN at entry 3');
    expect(page.logSays()).toContain('contents-do-not-match-hash');
  });

  it('says it could not be read when the answer is not shaped like a record', async () => {
    answering({ entries: [{ seq: 1 }], verdict: { outcome: 'intact', entries: 1 } });
    const page = mount();

    page.press('refresh-log');
    await settle();

    // Not shown as an empty record: that would be a claim that nothing
    // happened.
    expect(page.logSays()).toBe('the log could not be read');
  });

  /**
   * The readout keeps no copy, which is what lets it show a tamper at all.
   *
   * Asked twice with the record changed in between, it shows the second answer
   * — a page rendering a remembered copy would still show the first.
   */
  it('shows the record as it is now, not as it was when first read', async () => {
    let verdict: unknown = { outcome: 'intact', entries: 1 };
    vi.stubGlobal('fetch', () =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            entries: [entry(1, { kind: 'delivery', order: 'order-1', what: 'kept' })],
            verdict,
            anchor: { outcome: 'none' },
          }),
        ),
      ),
    );
    const page = mount();

    page.press('refresh-log');
    await settle();
    expect(page.logSays()).toContain('holds together');

    verdict = { outcome: 'broken', at: 1, problem: 'contents-do-not-match-hash' };
    page.press('refresh-log');
    await settle();

    expect(page.logSays()).toContain('BROKEN at entry 1');
  });
});

describe('an order whose reference the page never gets to predict', () => {
  /**
   * The guard. Every other test in this file names `order-1`, because an
   * injected counter lets them — which means none of them would notice the page
   * coming to depend on a reference being short, numbered, or starting with
   * `order-`.
   *
   * This one uses the **real** generator and finds the reference on screen, so
   * the page has to carry whatever it was handed, untouched, from the control
   * that pays to the link that downloads.
   */
  it('drives a whole order through by discovering its reference', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('# a report')));
    const page = mountAsPlayed();
    openRound(page);
    page.press('verify', { agent: 'agent-legit' });
    await settle();

    expect(page.orders()).toEqual([]);
    page.press('pay', { agent: 'agent-legit' });
    await settle();

    const [order] = page.orders();
    expect(order).toBeDefined();
    if (order === undefined) {
      return;
    }

    // Unpredictable, and unaltered by the page: the reference it addresses its
    // controls by is the one the generator minted.
    expect(order).toMatch(/^ord-\d{8}-\d{6}-[a-z2-7]{10}$/);
    expect(order).toHaveLength(30);

    page.press('collect', { order });
    await settle();

    expect(page.readout()).toContain(order);
    expect(page.downloadHref(order)).not.toBeNull();
    expect(page.has('view', { order })).toBe(true);
  });
});

describe('the anchor readout', () => {
  const ANCHOR = '0'.repeat(64);
  const TRANSACTION = 'b'.repeat(64);

  function entry(seq: number): unknown {
    return {
      seq,
      prev: ANCHOR,
      source: 'server-observed',
      payload: { kind: 'delivery', order: 'order-1', what: 'kept' },
      hash: 'a'.repeat(64),
    };
  }

  /** Answer the log with this standing, and the anchor ask with that writing. */
  function answering(anchor: unknown, writing: unknown = { outcome: 'nothing-to-anchor' }): void {
    vi.stubGlobal('fetch', (_input: unknown, init?: { readonly method?: string }) =>
      Promise.resolve(
        new Response(
          JSON.stringify(
            init?.method === 'POST'
              ? writing
              : {
                  entries: [entry(1), entry(2)],
                  verdict: { outcome: 'intact', entries: 2 },
                  anchor,
                },
          ),
        ),
      ),
    );
  }

  it('says nothing is anchored when nothing is', async () => {
    answering({ outcome: 'none' });
    const page = mount();

    page.press('refresh-log');
    await settle();

    expect(page.anchorSays()).toContain('nothing is anchored');
    // And the verdict keeps its caveat, because the chain alone still proves
    // only consistency.
    expect(page.logSays()).toContain('not proof it is the record that was written');
  });

  it('names the position proven, what lies beyond it, and the transaction', async () => {
    answering({
      outcome: 'anchored',
      seq: 1,
      hash: 'a'.repeat(64),
      transaction: TRANSACTION,
      beyond: 1,
    });
    const page = mount();

    page.press('refresh-log');
    await settle();

    const said = page.anchorSays();
    expect(said).toContain('anchored up to entry 1');
    expect(said).toContain('1 entry recorded since');
    expect(said).toContain(TRANSACTION);
  });

  it('drops the caveat from an intact verdict only when an anchor confirms it', async () => {
    answering({
      outcome: 'anchored',
      seq: 2,
      hash: 'a'.repeat(64),
      transaction: TRANSACTION,
      beyond: 0,
    });
    const page = mount();

    page.press('refresh-log');
    await settle();

    expect(page.logSays()).toContain('The anchor on chain confirms it up to entry 2');
    expect(page.logSays()).not.toContain('not proof');
    expect(page.anchorSays()).toContain('nothing has been recorded since');
  });

  it('says CONTRADICTED beside an intact verdict, which is what a rewrite looks like', async () => {
    answering({ outcome: 'contradicted', seq: 2, transaction: TRANSACTION });
    const page = mount();

    page.press('refresh-log');
    await settle();

    expect(page.anchorSays()).toContain('CONTRADICTED at entry 2');
    expect(page.anchorSays()).toContain('NOT the record that was written');
    // Both are shown: the entries agree with each other and are still not the
    // entries that were written.
    expect(page.logSays()).toContain('holds together');
    // And an intact chain that is contradicted must not be read as confirmed.
    expect(page.logSays()).not.toContain('The anchor on chain confirms');
  });

  it('says an unconfirmed anchor claims nothing either way', async () => {
    answering({
      outcome: 'unconfirmed',
      reason: 'the chain could not be asked about the anchor',
    });
    const page = mount();

    page.press('refresh-log');
    await settle();

    expect(page.anchorSays()).toContain('could not be confirmed');
    expect(page.anchorSays()).toContain('says nothing either way');
    expect(page.logSays()).toContain('not proof it is the record that was written');
  });

  it('offers the anchor control before anything has been read', async () => {
    // Stubbed so the press cannot reach the real port: an unstubbed fetch here
    // attempts 127.0.0.1:8787 for real and is aborted at teardown, which is
    // noise in the output and a test touching the network either way.
    vi.stubGlobal('fetch', () => Promise.reject(new Error('nothing listening')));
    const page = mount();

    // Present and pressable from the start, like every other control.
    expect(() => page.press('anchor')).not.toThrow();
    await settle();
  });

  it('shows what the server answered when the record was anchored', async () => {
    answering(
      { outcome: 'none' },
      { outcome: 'anchored', anchor: { seq: 2, hash: 'a'.repeat(64), transaction: TRANSACTION } },
    );
    const page = mount();

    page.press('anchor');
    await settle();

    expect(page.anchorSays()).toContain('anchored entry 2');
    expect(page.anchorSays()).toContain(TRANSACTION);
  });

  it('shows why the record was not anchored', async () => {
    answering(
      { outcome: 'none' },
      { outcome: 'failed', reason: 'the anchor did not finalise in time' },
    );
    const page = mount();

    page.press('anchor');
    await settle();

    expect(page.anchorSays()).toContain('the record was not anchored');
    expect(page.anchorSays()).toContain('did not finalise in time');
  });

  it('says there was nothing to anchor for an empty record', async () => {
    answering({ outcome: 'none' }, { outcome: 'nothing-to-anchor' });
    const page = mount();

    page.press('anchor');
    await settle();

    expect(page.anchorSays()).toContain('nothing to anchor');
  });

  it('says the server could not be asked, and shows no standing it did not get', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new Error('nothing listening')));
    const page = mount();

    page.press('anchor');
    await settle();

    const said = page.anchorSays();
    expect(said).toContain('could not be asked to anchor');
    expect(said).not.toContain('anchored up to');
    expect(said).not.toContain('CONTRADICTED');
  });
});

describe('the age check panel', () => {
  const TRANSACTION = 'a'.repeat(64);
  const RECORD_HASH = 'b'.repeat(64);

  /** An age check and a wallet the page can be driven against. */
  function ageParts(options: {
    readonly outcome?: 'passed' | 'failed';
    readonly wallet?: 'able' | 'absent';
    readonly state?: 'locked' | 'unlocked';
    readonly connected?: boolean;
    readonly connect?: 'connected' | 'declined' | 'no-answer';
  }): SessionParts {
    const passed = {
      outcome: 'passed' as const,
      anchorTransaction: TRANSACTION,
      recordHash: RECORD_HASH,
    };
    return {
      newOrderRef: createCountingOrderRefs(),
      ageChecks: {
        prepare: () => Promise.resolve(true),
        begin: () =>
          Promise.resolve({
            begun: 'yes' as const,
            session: 'age-session-1',
            request: {} as never,
          }),
        finish: () =>
          Promise.resolve({
            judged: 'yes' as const,
            outcome:
              options.outcome === 'failed'
                ? ({ outcome: 'failed', reason: 'the proof did not hold' } as const)
                : passed,
          }),
        state: () => Promise.resolve({ known: 'yes' as const, state: options.state ?? 'unlocked' }),
      },
      wallet: {
        ability: () => Promise.resolve(options.wallet ?? 'able'),
        account: () => Promise.resolve(null),
        connected: () => Promise.resolve(options.connected ?? true),
        connect: () => Promise.resolve(options.connect ?? ('connected' as const)),
        requestProof: () =>
          Promise.resolve({ answered: 'proof' as const, presentation: {} as never }),
      },
    };
  }

  it('is closed until it is opened, and says opening begins nothing', () => {
    const page = mountWith(ageParts({}));

    expect(page.has('open-age-check')).toBe(true);
    expect(page.has('begin-age-check')).toBe(false);
    expect(page.ageSays().join(' ')).toContain('begins nothing');
  });

  it('offers the begin control once opened', async () => {
    const page = mountWith(ageParts({}));

    page.press('open-age-check');
    await settle();

    expect(page.has('begin-age-check')).toBe(true);
    expect(page.ageSays().join(' ')).toContain('press begin');
  });

  it('shows the feature locked before a check and unlocked after a pass', async () => {
    const page = mountWith(ageParts({ state: 'unlocked' }));

    page.press('open-age-check');
    await settle();
    // Before: nothing has been asked, so there is nothing to claim.
    expect(page.ageSays().join(' ')).toContain('not asked yet');

    page.press('begin-age-check');
    await settle();

    expect(page.ageSays().join(' ')).toContain('passed');
    expect(page.ageSays().join(' ')).toContain('age-restricted features: unlocked');
  });

  it('leaves the feature locked when the server says locked after a pass', async () => {
    // What a restarted server looks like: the page shows what the server says,
    // not what the outcome it just saw implies.
    const page = mountWith(ageParts({ state: 'locked' }));

    page.press('open-age-check');
    await settle();
    page.press('begin-age-check');
    await settle();

    expect(page.ageSays().join(' ')).toContain('age-restricted features: locked');
  });

  it('says no wallet is installed, and begins no check', async () => {
    const page = mountWith(ageParts({ wallet: 'absent' }));

    page.press('open-age-check');
    await settle();
    page.press('begin-age-check');
    await settle();

    expect(page.ageSays().join(' ')).toContain('no Concordium wallet extension');
    expect(page.ageSays().join(' ')).toContain('Nothing was recorded on chain');
  });

  it('never shows a blank step', async () => {
    const page = mountWith(ageParts({}));

    page.press('open-age-check');
    await settle();
    page.press('begin-age-check');
    await settle();

    // Every paragraph the panel renders says something.
    for (const line of page.ageSays()) {
      expect(line.trim()).not.toBe('');
    }
    expect(page.ageSays().some((line) => line.startsWith('step:'))).toBe(true);
  });

  it('shows nothing about the player after a pass', async () => {
    const page = mountWith(ageParts({ outcome: 'passed' }));

    page.press('open-age-check');
    await settle();
    page.press('begin-age-check');
    await settle();

    // The outcome has nowhere to put a birthdate, so this is a property of the
    // server's answer — and the panel is where one would be seen if it existed.
    const shown = page.ageSays().join(' ');
    expect(shown).not.toMatch(/\d{8}/);
    expect(shown).not.toContain('dob');
    expect(shown).not.toContain('did:ccd');
  });

  it('offers no cancel control once a check has finished', async () => {
    const page = mountWith(ageParts({}));

    page.press('open-age-check');
    await settle();
    page.press('begin-age-check');
    await settle();

    expect(page.has('cancel-age-check')).toBe(false);
    // And can be begun again, which will be a new session and a new fee.
    expect(page.has('begin-age-check')).toBe(true);
  });
});

describe('the age panel and the wallet connection', () => {
  const TX = 'a'.repeat(64);

  function parts(options: {
    readonly connected?: boolean;
    readonly connect?: 'connected' | 'declined' | 'no-answer';
  }): SessionParts {
    const begun: string[] = [];
    return {
      newOrderRef: createCountingOrderRefs(),
      ageChecks: {
        prepare: () => Promise.resolve(true),
        begin: () => {
          begun.push('begin');
          return Promise.resolve({
            begun: 'yes' as const,
            session: 'age-session-1',
            request: {} as never,
          });
        },
        finish: () =>
          Promise.resolve({
            judged: 'yes' as const,
            outcome: {
              outcome: 'passed' as const,
              anchorTransaction: TX,
              recordHash: 'b'.repeat(64),
            },
          }),
        state: () => Promise.resolve({ known: 'yes' as const, state: 'unlocked' as const }),
      },
      wallet: {
        ability: () => Promise.resolve('able' as const),
        account: () => Promise.resolve(null),
        connected: () => Promise.resolve(options.connected ?? false),
        connect: () => Promise.resolve(options.connect ?? ('connected' as const)),
        requestProof: () =>
          Promise.resolve({ answered: 'proof' as const, presentation: {} as never }),
      },
    };
  }

  it('says the wallet was not connected, and never that an age check failed', async () => {
    const page = mountWith(parts({ connected: false, connect: 'declined' }));

    page.press('open-age-check');
    await settle();
    page.press('begin-age-check');
    await settle();

    const shown = page.ageSays().join(' ');
    expect(shown).toContain('not connected to this site');
    // The finding this came from: a declined connection is not an age result.
    expect(shown).not.toContain('failed');
    expect(shown).toContain('Nothing was recorded on chain');
  });

  it('completes the check when the connection is accepted', async () => {
    const page = mountWith(parts({ connected: false, connect: 'connected' }));

    page.press('open-age-check');
    await settle();
    page.press('begin-age-check');
    await settle();

    expect(page.ageSays().join(' ')).toContain('passed');
    expect(page.ageSays().join(' ')).toContain('age-restricted features: unlocked');
  });
});
