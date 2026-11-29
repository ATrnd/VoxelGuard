/**
 * The payer, against a merchant that is not there.
 *
 * **Why this case needs its own file.** Until the merchant moved out, it was
 * started by this process for the duration of one payment, so "the merchant is
 * not running" was close to unreachable as a state. It is now the normal
 * consequence of forgetting to start the agent, and the thing a person sees is
 * whatever reason this module produces.
 *
 * So what is proven here is that it is a *refusal with a readable reason*, and
 * specifically not a timeout: a payment that hangs for thirty seconds and then
 * says nothing useful is how an operator ends up reading the x402 library's
 * source to discover they forgot a process.
 *
 * The rest of the payer is exercised over a real socket by the round trip in
 * the agent's workspace, which is where the merchant it talks to now lives.
 */

import type { x402Client } from '@x402/core/client';
import { createServer } from 'node:http';

import { describe, expect, it } from 'vitest';

import { listenFacilitator } from './facilitator.js';
import { buy } from './payer.js';

/**
 * A client that must never be consulted.
 *
 * When nothing is listening, the refusal happens on the first request — before
 * any payload is built. Any call on this is a bug in that ordering, which is
 * worth failing loudly rather than tolerating.
 */
function clientThatMustNotBeUsed(): x402Client {
  return new Proxy(
    {},
    {
      get: (_target, property) => {
        throw new Error(`the payer consulted the client (.${String(property)}) with no merchant`);
      },
    },
  ) as x402Client;
}

/** A URL on loopback with nothing listening behind it. */
async function urlWithNothingBehindIt(): Promise<string> {
  // Bound, then closed: the port is real and certain to be free, which is more
  // reliable than picking a number and hoping.
  const listening = await listenFacilitator(createServer(), 0);
  const { url } = listening;
  await listening.close();
  return `${url}/report`;
}

describe('buying from an agent that is not running', () => {
  it('is refused, not left to time out', async () => {
    const resourceUrl = await urlWithNothingBehindIt();

    const bought = await buy(clientThatMustNotBeUsed(), resourceUrl);

    expect(bought.outcome).toBe('refused');
  });

  it('gives a reason that names the agent and says what to do', async () => {
    const resourceUrl = await urlWithNothingBehindIt();

    const bought = await buy(clientThatMustNotBeUsed(), resourceUrl);
    if (bought.outcome !== 'refused') {
      throw new Error('expected a refusal when nothing is listening');
    }

    // The operator has three services to think about. The reason has to say
    // which one, or it is not actionable.
    expect(bought.reason).toContain('agent');
    expect(bought.reason).toContain('running');
  });

  it('never signs anything, because there was nothing to sign for', async () => {
    const resourceUrl = await urlWithNothingBehindIt();

    // The proxy client throws on any access, so reaching a refusal at all is
    // the assertion: no payload was built and no signature exists.
    await expect(buy(clientThatMustNotBeUsed(), resourceUrl)).resolves.toMatchObject({
      outcome: 'refused',
    });
  });

  it('refuses the same way when the agent answers but sells nothing there', async () => {
    // The other half of a wrong `AGENT_URL`: something is listening, but not a
    // merchant charging for this path. The agent answers 404 for a path it
    // sells nothing at, which is why a mistyped path is loud rather than paid.
    const listening = await listenFacilitator(
      createServer((_request, response) => {
        response.writeHead(404, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ error: 'no such resource' }));
      }),
      0,
    );

    try {
      const bought = await buy(clientThatMustNotBeUsed(), `${listening.url}/report`);
      if (bought.outcome !== 'refused') {
        throw new Error('expected a refusal when nothing is sold at that path');
      }
      expect(bought.reason).toContain('did not demand a payment');
    } finally {
      await listening.close();
    }
  });
});
