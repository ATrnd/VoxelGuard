/**
 * The game page's own chrome, and that it is the game page's alone.
 *
 * `index.html` cannot be imported, and the four values in it are the one part of
 * the brief that has to be right *before* the first paint — a background
 * applied from a module flashes the browser's white first. So it is read as
 * text, the way `services/wallet.source.test.ts` reads the wallet port.
 *
 * The game page is `index.html`, the root URL, and that is the whole point of
 * the arrangement: the page the player opens needs no filename typed. It used
 * to be `game.html` while the harness held the root; the harness now has
 * `dev.html` of its own, and the guards that kept *that* page plain moved with
 * it to `dev-page.source.test.ts`. The chrome below must stay on this page and
 * off that one, which is the pair of assertions the two files make together.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const WEB = fileURLToPath(new URL('..', import.meta.url));

async function page(name: string): Promise<string> {
  return readFile(`${WEB}${name}`, 'utf8');
}

/**
 * The page's code with its comments taken out.
 *
 * Needed by every assertion that says a word is **absent**: `service-window`
 * learned that a source test grepping for a bare word finds the word in prose,
 * and this file's own module explains at length what it does not do. The first
 * run of the panel-state assertion below failed on a comment saying "Finish
 * round".
 */
/**
 * A page's markup with its comments taken out.
 *
 * The same trap as `pageCode` below, in the other language: this page's chrome
 * carries a comment explaining that it must not be on `dev.html`, and an
 * assertion that the word is absent finds it there. A comment is prose, not a
 * way in.
 */
async function pageMarkup(name: string): Promise<string> {
  return (await page(name)).replaceAll(/<!--[\s\S]*?-->/g, '');
}

async function pageCode(): Promise<string> {
  const source = await readFile(`${WEB}src/game-page.ts`, 'utf8');

  return source.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/.*$/gm, '');
}

describe('index.html, the game page at the root URL', () => {
  it('exists, so this test is about something', async () => {
    expect(await page('index.html')).toContain('<!doctype html>');
  });

  it('is the one page there is no filename to type for', async () => {
    // The root document is the game's, so `/` opens the game. Which file the
    // server maps `/` to is Vite's, and only a browser proves it — what can be
    // held here is that the root document is this one and the game page has no
    // second address to be reached at instead.
    expect(await page('index.html')).toContain('/src/game-page.ts');
    await expect(page('game.html')).rejects.toThrow();
  });

  it("carries the brief's page chrome", async () => {
    const html = await page('index.html');

    for (const value of ['margin: 0', 'height: 100%', 'background: #14171f', 'overflow: hidden']) {
      expect(html, `index.html must set ${value}`).toContain(value);
    }
    // On html, body and the element the view is mounted into — all three, as
    // the brief says, or the page can still scroll or show white at an edge.
    expect(html).toMatch(/html,\s*body,\s*#game\s*\{/);
  });

  it('loads the composition root and nothing else', async () => {
    const html = await page('index.html');

    expect(html).toContain('<script type="module" src="/src/game-page.ts"></script>');
    expect(html).toContain('<div id="game"></div>');
    expect(html).not.toContain('/src/main.ts');
    expect(html).not.toContain('/src/dev-page.ts');
  });

  it('brings in no stylesheet', async () => {
    const html = await page('index.html');

    // `web` does have a stylesheet now — the service window's — but it arrives
    // through `import './service-window.css'`, so Vite bundles and fingerprints
    // it and the page keeps no link of its own. The chrome above stays four
    // lines of page setup, not a design system arriving by the side door, and
    // it stays the only thing that must be right before the first paint.
    expect(html).not.toContain('rel="stylesheet"');
    expect(html).not.toContain('.css');
  });

  it('has no way into the harness', async () => {
    const markup = await pageMarkup('index.html');

    // The harness's spec forbids the real interface reaching it. On this page
    // there is not even a marker to type — which is also why `?dev-round` on
    // the root URL does nothing at all: there is no code here to read it.
    expect(markup).not.toContain('dev-round');
    expect(markup).not.toContain('/src/dev');
    expect(markup).not.toContain('dev.html');
  });
});

describe('game-page.ts', () => {
  it('opens the service window on the gate’s click', async () => {
    const source = await readFile(`${WEB}src/game-page.ts`, 'utf8');

    // Read as text for the same reason as the HTML: the composition root runs on
    // import, needs a canvas and three, and building all of that to assert four
    // lines of wiring would test the harness and not the wiring.
    expect(source).toContain('onGateClicked');
    expect(source).toContain('serviceWindow.open()');
  });

  it('makes the gate busy while the window is open, and free again after', async () => {
    const source = await readFile(`${WEB}src/game-page.ts`, 'utf8');

    // Spec 03b decision 14, and the whole reason the gate has a third state.
    expect(source).toContain("scene.setGateState('service-window-open')");
    expect(source).toContain("scene.setGateState('free')");
  });

  it('takes the window’s words from the window’s own module', async () => {
    const source = await readFile(`${WEB}src/game-page.ts`, 'utf8');

    // So the caption-bar change inherits the wording rather than inventing it
    // twice. The assertion that nothing here may start a round was true until
    // the robots arrived; starting one is now this file's job, and what that
    // looks like is asserted below instead.
    expect(source).toContain('MESSAGES.chose(name)');
    expect(source).toContain('MESSAGES.notAvailable(name)');
  });

  it('starts a round through the runtime when a service is chosen', async () => {
    const source = await readFile(`${WEB}src/game-page.ts`, 'utf8');

    // The brief: agents appear when a service is chosen, using the game's
    // existing round runtime for the cast and its arrival. So the page asks
    // the runtime rather than keeping a round of its own.
    expect(source).toContain('createRoundRuntime');
    expect(source).toContain('runtime.requestRound()');
    expect(source).toContain('runtime.chooseService(id)');
    expect(source).toContain('runtime.agentArrives(agent)');
    // Amber means a round is running, which this page now has.
    expect(source).toContain("scene.setGateState('round-running')");
  });

  it('reads the cast size from the service rather than naming it', async () => {
    const source = await readFile(`${WEB}src/game-page.ts`, 'utf8');

    // `buildCastPlan` sizes itself from the service it is given and throws if
    // the service and the kinds disagree, so the window's promise and the
    // number of robots cannot drift apart. A count typed here would be the
    // third copy the obligation at `services.ts:49` warns about.
    expect(source).toContain('buildCastPlan(service');
    expect(source).toContain('findService(id)');
    expect(source).not.toContain('MARKET_DATA_REPORT_AGENT_COUNT');
    expect(source).not.toMatch(/agentCount\s*[:=]\s*\d/);
  });

  it('hands the cast over as plain values, deciding no look of its own', async () => {
    const source = await readFile(`${WEB}src/game-page.ts`, 'utf8');

    // The look comes from `appearanceOf`, in `game`, so the table that decides
    // it exists once. A hex or a look name here would be a second opinion.
    expect(source).toContain('appearanceOf(view)');
    expect(source).toContain('scene.setAgents(');
    for (const forbidden of ['#b9bcc0', '#2667ff', '#f2c94c', "'villain'", "'verified'"]) {
      expect(source, `game-page.ts must not decide ${forbidden}`).not.toContain(forbidden);
    }
  });

  it('opens a card on a selection, through the flow that holds the rules', async () => {
    const source = await readFile(`${WEB}src/game-page.ts`, 'utf8');

    expect(source).toContain('onAgentSelected');
    expect(source).toContain('agent selected');
    expect(source).toContain('flow.select');
  });

  it('asks the scene whether a robot has arrived rather than timing it here', async () => {
    const source = await readFile(`${WEB}src/game-page.ts`, 'utf8');

    // The scene owns the walk's clock. A second copy of the timing here is how
    // a card would open on a robot still stepping out of the portal.
    expect(source).toContain('scene.hasArrived');
    expect(source).not.toContain('WALK_IN');
  });

  it('takes the round’s pick step before verifying', async () => {
    const source = await readFile(`${WEB}src/game-page.ts`, 'utf8');

    // The bug a by-hand round found: without this, every Verify is refused
    // `out-of-order`, because `round-steps` puts picking an agent third and
    // `round-runtime` never picks on a caller's behalf. Held here as well as
    // by `agent-card-round.test.ts`, which drives the real runtime.
    expect(source).toContain('runtime.pickAgent');
    expect(source.indexOf('runtime.pickAgent')).toBeLessThan(source.indexOf('runtime.verifyAgent'));
  });

  it('runs the game’s real verification, deciding nothing itself', async () => {
    const source = await readFile(`${WEB}src/game-page.ts`, 'utf8');

    expect(source).toContain('runtime.verifyAgent');
    // No stand-in, and no verdict reached on this page: the result is read
    // from the runtime's own findings.
    expect(source).toContain('runtime.findings');
    expect(source).not.toContain('fake');
  });

  it('pays for real, through the runtime and nothing else', async () => {
    const source = await readFile(`${WEB}src/game-page.ts`, 'utf8');

    // This assertion was `not.toContain` until 2026-12-06, when the payment
    // was wired. Inverted rather than deleted: it is the one line that says
    // which direction this page is allowed to go, and the next person to
    // change it should see that it was deliberate both times.
    expect(source).toContain('runtime.payAgent');
    expect(source).not.toContain('pay requested');
    // Asking about a payment goes through the runtime's resolve action, which
    // reads the chain and submits nothing.
    expect(source).toContain('runtime.resolvePayment');
    expect(source).toContain('runtime.retryDelivery');
    expect(source).not.toContain('fake');
  });

  it('reads what is in flight, so one card of three can show PAYING', async () => {
    const source = await readFile(`${WEB}src/game-page.ts`, 'utf8');

    // The page read `inFlight` nowhere before this change. It has to now: the
    // paying row belongs to the agent the runtime names, and nothing else can
    // say which that is.
    expect(source).toContain('runtime.inFlight()');
  });

  it('decides no payment row itself', async () => {
    const source = await readFile(`${WEB}src/game-page.ts`, 'utf8');

    // Every row name belongs to `agent-card-payment.ts`, which is pure and
    // tested directly. This page hands it three values and renders the answer.
    // Both of `agent-card`'s by-hand bugs lived in wiring this file carries, so
    // the rule is that reasoning does not come back here.
    expect(source).toContain('cardPaymentOf');
    for (const phase of [
      'paying',
      'payment-pending',
      'payment-unsure',
      'paid-delivering',
      'paid-delivered',
      'paid-delivery-failed',
    ]) {
      expect(source, `${phase} must not be decided by the page`).not.toContain(`'${phase}'`);
    }

    // `payment-failed` is left out of that list because it is two things: a
    // card phase *and* one of the game's fifteen event types. The page must
    // name the event — that is how a failure's words reach the flow at all,
    // since the runtime keeps them nowhere — and must not name the phase. So
    // the check is that every mention is the event.
    const mentions = source.match(/'payment-failed'/g) ?? [];
    expect(mentions).toHaveLength(1);
    expect(source).toContain("notice.event.type === 'payment-failed'");
  });

  it('gives each agent its own offer, formed where the kind is known', async () => {
    const source = await readFile(`${WEB}src/game-page.ts`, 'utf8');

    expect(source).toContain('castOfferFor');
    // Decision 14's own rule: no price is typed here, and no kind is read to
    // choose one — the offer is formed with the cast and read off the agent.
    expect(source).not.toContain('100000');
    expect(source).not.toContain('250000');
    expect(source).not.toMatch(/disguised|claims-nothing/);
  });

  it('is where the robot and its card meet, and the only place', async () => {
    const source = await readFile(`${WEB}src/game-page.ts`, 'utf8');
    const cardModule = await readFile(`${WEB}src/ui/agent-card.ts`, 'utf8');

    expect(source).toContain('scene.cardAnchor');
    expect(source).toContain('placeCard');
    // The card may not reach the scene itself; lint forbids it, and this says
    // so in the one file that can see both.
    expect(cardModule).not.toMatch(/from\s+['"]\.\.\/scene/);
  });

  it('drops a sent-away agent from the cast rather than flagging it', async () => {
    const source = await readFile(`${WEB}src/game-page.ts`, 'utf8');
    const port = source.slice(source.indexOf('sendAway: (id)'));
    const body = port.slice(0, port.indexOf('\n    },'));

    // `game/cast.ts`: "an agent the player sent away is an agent no longer in
    // the list". Keeping it listed and flagged is what had a departed robot
    // resurrected and replaying its exit whenever another was sent away.
    expect(body).toContain('cast.filter');
    expect(body).not.toContain('leaving.add');
  });

  it('clears the floor before forming a new cast', async () => {
    const source = await readFile(`${WEB}src/game-page.ts`, 'utf8');
    const chosen = source.slice(source.indexOf('onServiceChosen'));

    // The scene forgets a departure once it stops being told about it, so an
    // empty list has to reach it before the same three ids arrive again.
    expect(chosen.indexOf('showCast()')).toBeLessThan(chosen.indexOf('for (const entry of plan)'));
  });

  it('sends the robots home because the round ended, not because it decided to', async () => {
    const source = await readFile(`${WEB}src/game-page.ts`, 'utf8');

    // Read from the runtime's own phase, so the robots leave because the round
    // ended rather than because this file thought it had.
    expect(source).toContain('ROUND_FINISHED');
    expect(source).toContain('runtime.subscribe');
    expect(source).toContain('sendEveryoneHome');
  });

  it('builds the delivery panel, and assembles what it shows in a pure function', async () => {
    const source = await readFile(`${WEB}src/game-page.ts`, 'utf8');

    expect(source).toContain('createDeliveryPanel');
    expect(source).toContain('createReportTextPort');
    // The snapshot is assembled by the module that is tested, not here. Both
    // of `agent-card`'s by-hand bugs lived in wiring a source test can only
    // read, so what this file is allowed to do is hand values over.
    expect(source).toContain('panelSnapshotFor');
    expect(source).toContain('runtime.deliveries()');
    expect(source).toContain('runtime.findings()');
    expect(source).toContain('panel.open(');
  });

  it('names no panel state of its own', async () => {
    const source = await pageCode();

    // The four rows of the brief's state table belong to the panel's own view
    // model. A page that knows one of them by name is a page that has started
    // deciding what the panel shows.
    for (const state of ["'loading'", "'showing'", "'could-not-load'", "'downloaded'"]) {
      expect(source, `${state} is named in the page`).not.toContain(state);
    }
    // And none of the panel's texts, for the same reason the card's are banned.
    for (const text of ['Download report', 'Downloaded', 'Finish round', 'Loading your report']) {
      expect(source, `${text} is typed into the page`).not.toContain(text);
    }
  });

  /**
   * `handoff/next.md` §0a: nothing on this page could end a round, because a
   * finish calls `flow.reset()` and would hide a delivered card on the same
   * tick. The panel's Finish round is the answer, and this is the assertion
   * that keeps it the only one.
   */
  it('ends a round in exactly one place, and only from the panel', async () => {
    const source = await pageCode();
    const calls = source.match(/runtime\.endRound\s*\(/g) ?? [];

    expect(calls).toHaveLength(1);
    // That one call is inside the panel's own `finishRound` port.
    expect(source).toMatch(/finishRound:[\s\S]{0,400}?runtime\.endRound\(\)/);
  });

  it('closes the panel only after the round agreed to end', async () => {
    const source = await pageCode();

    // The page answers the panel; the panel decides what to do with the
    // answer. So the page must not be closing anything itself here.
    expect(source).not.toContain('panel.close(');
    expect(source).toContain('finished: false');
  });

  it('builds the real ports, with no stand-in on the player’s path', async () => {
    const source = await readFile(`${WEB}src/game-page.ts`, 'utf8');

    // "Design for features, not for the demo: no demo-only screens or code
    // paths." The runtime needs four ports; these are the real ones, and the
    // server address comes from the one module that reads the environment.
    expect(source).toContain('createVerificationPort');
    expect(source).toContain('createPaymentPort');
    expect(source).toContain('createDeliveryPort');
    expect(source).toContain('createOrderRefs()');
    expect(source).toContain('serverUrl()');
    expect(source).not.toContain('fake');
    expect(source).not.toContain('127.0.0.1');
  });

  it('builds the age check once, and hands it to the window as ports', async () => {
    const source = await pageCode();

    expect(source).toContain('createAgeFlow');
    expect(source.match(/createAgeFlow\(/g)).toHaveLength(1);
    expect(source).toContain('createAgeCheckPort');
    expect(source).toContain('createWalletPort');
    // The lock reaches the flow through the window, which is the only way a
    // `ui` module can: `eslint.config.mjs` does not let it import `services`.
    expect(source).toContain('ageLock');
    expect(source).toContain('showAgeLock');
  });

  it('names no age-lock state, step or message of its own', async () => {
    const source = await pageCode();

    // The whole of the brief's States table is `ageLockView`'s, which is tested
    // without a browser. A state named here would be a second decision in the
    // one file that cannot be instantiated in a test — which is exactly where
    // both of `agent-card`'s by-hand bugs lived.
    for (const state of ['explaining', 'proving', 'message']) {
      expect(source, state).not.toContain(`'${state}'`);
    }
    // `'unlocked'` is deliberately **not** in that list, and the reason is
    // worth keeping: the page does compare that word, against the server's own
    // `GateState`, which is a different thing that happens to share a name with
    // one of the card's states. What matters is that the page passes the
    // comparison on as a boolean and never names the card's state —
    // `gateUnlocked` is the field, and the card decides what it means.
    expect(source).toContain('gateUnlocked');
    expect(source).not.toContain('ageLockView');
    for (const step of ['preparing', 'recording', 'checking']) {
      expect(source, step).not.toContain(`'${step}'`);
    }
    for (const word of ['18+', 'Prove I', 'Try again', 'Not now', 'Install Concordium']) {
      expect(source, word).not.toContain(word);
    }
  });

  it('reads no outcome field to decide an unlock', async () => {
    const source = await pageCode();

    // `answerOf` is the one place an `AgeOutcome` is read, and it lives beside
    // the flow. A page comparing `outcome === 'passed'` would be the browser
    // deciding a thing `age-gate` says is earned from the server and never
    // claimed.
    expect(source).toContain('answerOf(');
    expect(source).not.toContain("outcome === 'passed'");
    expect(source).not.toContain('.anchorTransaction');
    expect(source).not.toContain('.recordHash');
  });

  it('requests no connection on load, and asks the wallet for nothing', async () => {
    const source = await pageCode();

    // Building the flow asks nothing of anybody; the first thing that can reach
    // the wallet is a control. So the page must call neither `connect` nor
    // `ability` at the top level — the only wallet call it makes by itself is
    // the account, which shows no prompt and is read after something connected.
    expect(source).not.toContain('ageWallet.connect(');
    expect(source).not.toContain('ageWallet.ability(');
    expect(source).toContain('ageWallet.account()');
    expect(source).toContain('ageFlow.connectWallet()');
  });

  it('expands the card before it begins anything, so reading costs nothing', async () => {
    const source = await pageCode();

    // The first press on a locked card opens the explanation and starts the
    // proof library downloading. `open` calls no route, mints no session and
    // spends nothing; `begin` is what writes an anchor, and it is behind a
    // second press.
    expect(source).toContain('ageFlow.open()');
    expect(source).toContain('ageExpanded = true');
    const expand = source.indexOf('ageExpanded = true');
    const open = source.indexOf('ageFlow.open()');
    const begin = source.indexOf('ageFlow.begin()');

    expect(expand).toBeGreaterThan(-1);
    expect(open).toBeGreaterThan(expand);
    expect(begin).toBeGreaterThan(open);
  });

  it('is the only file where the view and the window meet', async () => {
    const source = await readFile(`${WEB}src/game-page.ts`, 'utf8');
    const windowSource = await readFile(`${WEB}src/ui/service-window.ts`, 'utf8');

    expect(source).toContain("from './scene/index'");
    expect(source).toContain("from './ui/service-window'");
    // `eslint.config.mjs:32` enforces this, and this says why it matters: the
    // window must never learn what a camera is. Matched against the import
    // statements rather than the file's text, because the prose says "no three"
    // and a substring check cannot tell the two apart.
    const imports = [...windowSource.matchAll(/^\s*import\s[^\n]*?'([^']+)'/gm)].map(
      (match) => match[1] ?? '',
    );

    expect(imports.length).toBeGreaterThan(0);
    expect(imports.filter((specifier) => specifier.startsWith('../scene/'))).toStrictEqual([]);
    expect(imports.filter((specifier) => /^three(\/|$)/.test(specifier))).toStrictEqual([]);
  });
});

describe('the page the harness mounts into', () => {
  it('is no longer this one', async () => {
    // These two assertions used to live here as `describe('index.html')`,
    // guarding the page the harness shared: plain, no chrome, no colour. The
    // harness moved to `dev.html` and they moved with it, in full, to
    // `dev-page.source.test.ts`. This is the pointer, so the move is visible
    // from the place they left rather than looking like a deletion.
    const html = await page('index.html');

    expect(html).not.toContain('<div id="app"></div>');
    expect(html).not.toContain('/src/main.ts');
  });
});
