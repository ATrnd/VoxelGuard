import { afterEach, describe, expect, it } from 'vitest';

import { facilitatorFromLibrary, FIXTURE_PAYEE } from './facilitator.fixture.js';
import { HEALTH_PATH, listen, RESOURCE_PATH } from './http.js';
import type { Deliver } from './deliver.js';
import { createMerchantHandler } from './merchant.js';
import { MARKET_DATA_REPORT_PRICE } from './price.js';
import { createReadiness, NOT_READY_REASONS } from './ready.js';
import { createAgentServer, NOT_READY_STATUS } from './serve.js';

/**
 * A delivery that is never reached in this file.
 *
 * These cases stop at the `402` or at a payment that does not verify, so
 * nothing here ever settles. It refuses rather than handing back a stand-in
 * report, so a case that *did* get through would fail loudly instead of
 * quietly passing on something no chain ever confirmed.
 */
const neverDelivers: Deliver = () =>
  Promise.resolve({
    outcome: 'refused' as const,
    status: 503 as const,
    reason: 'no delivery is wired up in this test',
  });

/**
 * Starting the agent and the facilitator in either order.
 *
 * The real thing this proves, with real sockets: the agent does not need the
 * facilitator to exist first. It starts, serves `/health`, refuses to sell, and
 * then becomes ready on its own once a facilitator turns up — with nothing
 * restarted and nothing having crashed.
 *
 * `ready.test.ts` covers the same logic against a stand-in `connect`. This
 * covers it against the actual x402 handshake, because what fails when there
 * is no facilitator is a library call several layers down, and "it rejects" is
 * an assumption until something has watched it reject.
 */

const started: Array<() => Promise<void>> = [];

afterEach(async () => {
  for (const close of started.splice(0)) {
    await close();
  }
});

/** A port that is certainly free, by binding it and letting it go. */
async function freePort(): Promise<number> {
  const probe = await listen(facilitatorFromLibrary(), 0);
  const port = Number(new URL(probe.url).port);
  await probe.close();
  return port;
}

/** The agent, pointed at a facilitator URL that may or may not answer yet. */
async function agentPointedAt(facilitatorUrl: string): Promise<{
  readonly url: string;
  readonly readiness: ReturnType<typeof createReadiness>;
}> {
  const readiness = createReadiness({
    connect: () =>
      createMerchantHandler({
        payTo: FIXTURE_PAYEE,
        price: MARKET_DATA_REPORT_PRICE,
        facilitatorUrl,
        deliver: neverDelivers,
      }),
    attemptDeadlineMs: 5000,
    retryDelayMs: 20,
  });

  const listening = await listen(createAgentServer(readiness), 0);
  started.push(listening.close);
  started.push(() => {
    readiness.stop();
    return Promise.resolve();
  });

  return { url: listening.url, readiness };
}

describe('the agent started first, with no facilitator', () => {
  it('starts anyway and does not crash', async () => {
    const { url } = await agentPointedAt(`http://127.0.0.1:${String(await freePort())}`);

    // Listening at all is the assertion. A process that required the
    // facilitator would have exited before this request could be made.
    const response = await fetch(`${url}${HEALTH_PATH}`);

    expect(response.status).toBe(NOT_READY_STATUS);
  });

  it('reports not ready, with a reason that names the facilitator', async () => {
    const { url, readiness } = await agentPointedAt(`http://127.0.0.1:${String(await freePort())}`);

    await readiness.attempt();
    const body = (await (await fetch(`${url}${HEALTH_PATH}`)).json()) as {
      readonly ready: boolean;
      readonly reason: string;
    };

    expect(body.ready).toBe(false);
    expect(body.reason).toBe(NOT_READY_REASONS.unreachable);
  });

  it('refuses to sell, and not by demanding payment', async () => {
    const { url, readiness } = await agentPointedAt(`http://127.0.0.1:${String(await freePort())}`);

    await readiness.attempt();
    const response = await fetch(`${url}${RESOURCE_PATH}`);

    expect(response.status).toBe(NOT_READY_STATUS);
    expect(response.status).not.toBe(402);
    expect(await response.text()).not.toContain('market data report');
  });

  it('becomes ready when the facilitator appears, with no restart', async () => {
    const port = await freePort();
    const { url, readiness } = await agentPointedAt(`http://127.0.0.1:${String(port)}`);

    await readiness.attempt();
    expect(readiness.state().ready).toBe(false);

    // The server starts, late. The agent is not touched.
    const facilitator = await listen(facilitatorFromLibrary(), port);
    started.push(facilitator.close);

    await readiness.attempt();

    expect(readiness.state().ready).toBe(true);
    expect((await fetch(`${url}${HEALTH_PATH}`)).status).toBe(200);
    // And it will now actually sell: a `402` is the merchant answering.
    expect((await fetch(`${url}${RESOURCE_PATH}`)).status).toBe(402);
  });
});

describe('the facilitator started first', () => {
  it('leaves the agent ready on its first attempt', async () => {
    const facilitator = await listen(facilitatorFromLibrary(), 0);
    started.push(facilitator.close);

    const { url, readiness } = await agentPointedAt(facilitator.url);
    await readiness.attempt();

    expect(readiness.state().ready).toBe(true);
    expect((await fetch(`${url}${HEALTH_PATH}`)).status).toBe(200);
    expect((await fetch(`${url}${RESOURCE_PATH}`)).status).toBe(402);
  });
});

describe('the facilitator going away again', () => {
  it('leaves an already-ready agent still selling', async () => {
    // Worth pinning rather than assuming: readiness is established once, and
    // the merchant then settles through the facilitator per payment. A
    // facilitator that disappears afterwards makes *settlement* fail, which is
    // the merchant's business to report — it does not retroactively make the
    // agent unready, and the agent does not crash either way.
    const port = await freePort();
    const facilitator = await listen(facilitatorFromLibrary(), port);
    const { url, readiness } = await agentPointedAt(`http://127.0.0.1:${String(port)}`);

    await readiness.attempt();
    expect(readiness.state().ready).toBe(true);

    await facilitator.close();

    expect((await fetch(`${url}${HEALTH_PATH}`)).status).toBe(200);
    // Still a payment demand, because stating a price needs nobody's help.
    expect((await fetch(`${url}${RESOURCE_PATH}`)).status).toBe(402);
  });
});
