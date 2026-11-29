import { afterEach, describe, expect, it } from 'vitest';

import { HEALTH_PATH, listen, RESOURCE_PATH } from './http.js';
import type { RequestHandler } from './merchant.js';
import { NOT_READY_REASONS, type ReadinessKeeper } from './ready.js';
import { createAgentServer, NOT_READY_STATUS } from './serve.js';

/**
 * What the agent answers, over a real socket.
 *
 * Over a socket rather than by calling the handler, because the thing being
 * checked is what an operator and a payer actually receive — a status code and
 * a body. An in-process call would pass while the agent answered on a path
 * nobody requests.
 */

const started: Array<() => Promise<void>> = [];

afterEach(async () => {
  for (const close of started.splice(0)) {
    await close();
  }
});

/** A readiness that reports whatever it was built with, and never changes. */
function readinessThatSays(
  state: Parameters<typeof fixedKeeper>[0],
): ReadinessKeeper & { readonly served: () => number } {
  return fixedKeeper(state);
}

function fixedKeeper(
  state:
    | { readonly ready: true; readonly handler: RequestHandler }
    | { readonly ready: false; readonly reason: string },
): ReadinessKeeper & { readonly served: () => number } {
  let served = 0;
  const wrapped =
    state.ready === true
      ? {
          ready: true as const,
          handler: ((request, response) => {
            served += 1;
            state.handler(request, response);
          }) satisfies RequestHandler,
        }
      : state;

  return {
    state: () => wrapped,
    attempt: () => Promise.resolve(wrapped),
    start: () => undefined,
    stop: () => undefined,
    served: () => served,
  };
}

/** A merchant handler that answers recognisably. */
function merchantThatAnswers(): RequestHandler {
  return (_request, response) => {
    response.writeHead(402, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ error: 'payment required' }));
  };
}

async function agentAt(keeper: ReadinessKeeper): Promise<string> {
  const listening = await listen(createAgentServer(keeper), 0);
  started.push(listening.close);
  return listening.url;
}

describe('the health check', () => {
  it('answers while the agent cannot sell, which is the point of it', async () => {
    const url = await agentAt(
      readinessThatSays({ ready: false, reason: NOT_READY_REASONS.unreachable }),
    );

    const response = await fetch(`${url}${HEALTH_PATH}`);

    // Something is listening and explaining itself. A connection refused would
    // have told the operator nothing about which process to look at.
    expect(response.status).toBe(NOT_READY_STATUS);
    expect(await response.json()).toEqual({
      ready: false,
      reason: NOT_READY_REASONS.unreachable,
    });
  });

  it('answers 200 only when it really is ready', async () => {
    const url = await agentAt(readinessThatSays({ ready: true, handler: merchantThatAnswers() }));

    const response = await fetch(`${url}${HEALTH_PATH}`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ready: true });
  });

  it('names no secret', async () => {
    // Reasons are a closed set belonging to this project, so there is no path
    // by which a library's message — which could carry an address or a key —
    // reaches a health answer.
    const url = await agentAt(
      readinessThatSays({ ready: false, reason: NOT_READY_REASONS.unreachable }),
    );

    const body = await (await fetch(`${url}${HEALTH_PATH}`)).text();

    expect(Object.values(NOT_READY_REASONS)).toContain(
      (JSON.parse(body) as { readonly reason: string }).reason,
    );
  });
});

describe('asking to buy while not ready', () => {
  it('is refused, and not with a payment demand', async () => {
    const url = await agentAt(
      readinessThatSays({ ready: false, reason: NOT_READY_REASONS.unreachable }),
    );

    const response = await fetch(`${url}${RESOURCE_PATH}`);

    // The distinction that matters: `402` would invite the payer to sign a
    // payment the merchant could not settle. Being unable to trade is not the
    // same problem as being unpaid.
    expect(response.status).toBe(NOT_READY_STATUS);
    expect(response.status).not.toBe(402);
  });

  it('says it is a readiness problem, in words', async () => {
    const url = await agentAt(
      readinessThatSays({ ready: false, reason: NOT_READY_REASONS.unreachable }),
    );

    const body = (await (await fetch(`${url}${RESOURCE_PATH}`)).json()) as {
      readonly error: string;
      readonly ready: boolean;
    };

    expect(body.ready).toBe(false);
    expect(body.error).toBe(NOT_READY_REASONS.unreachable);
  });

  it('hands over nothing', async () => {
    const keeper = readinessThatSays({
      ready: false,
      reason: NOT_READY_REASONS.unreachable,
    });
    const url = await agentAt(keeper);

    const body = await (await fetch(`${url}${RESOURCE_PATH}`)).text();

    expect(body).not.toContain('market data report');
  });
});

describe('asking to buy once ready', () => {
  it('reaches the merchant, which answers for itself', async () => {
    const keeper = readinessThatSays({ ready: true, handler: merchantThatAnswers() });
    const url = await agentAt(keeper);

    const response = await fetch(`${url}${RESOURCE_PATH}`);

    expect(response.status).toBe(402);
    expect(keeper.served()).toBe(1);
  });

  it('does not inspect or rewrite what the merchant said', async () => {
    const keeper = readinessThatSays({ ready: true, handler: merchantThatAnswers() });
    const url = await agentAt(keeper);

    const body = await (await fetch(`${url}${RESOURCE_PATH}`)).json();

    expect(body).toEqual({ error: 'payment required' });
  });
});

describe('any other path', () => {
  it('is a 404, whether ready or not', async () => {
    const ready = await agentAt(readinessThatSays({ ready: true, handler: merchantThatAnswers() }));
    const notReady = await agentAt(
      readinessThatSays({ ready: false, reason: NOT_READY_REASONS.starting }),
    );

    expect((await fetch(`${ready}/report-please`)).status).toBe(404);
    expect((await fetch(`${notReady}/anything`)).status).toBe(404);
  });
});

describe('where it listens', () => {
  it('is loopback', async () => {
    const url = await agentAt(readinessThatSays({ ready: true, handler: merchantThatAnswers() }));

    expect(url.startsWith('http://127.0.0.1:')).toBe(true);
  });
});
