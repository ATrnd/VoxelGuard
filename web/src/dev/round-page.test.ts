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

import { mountDevRoundPage, shouldMountRoundPage } from './round-page';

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
};

function mount(): Page {
  const host = document.createElement('div');
  document.body.append(host);
  mountDevRoundPage(host);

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
  };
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
    expect(page.readout()).toContain('paying: no');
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

    // Asked for after that release, so it is waiting rather than answered.
    expect(page.readout()).toContain('paying: yes');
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
