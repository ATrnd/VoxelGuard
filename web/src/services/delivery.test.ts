/**
 * The browser's delivery port, and the one job only it can do.
 *
 * The server answers where each form is *relative to itself*, because it is
 * never told its own public address. This port knows that address, so turning
 * those paths into handles a browser can open is its own work and nobody
 * else's — the mapping group at the bottom is where that is held.
 *
 * `fetch` is replaced rather than a server started: these are about what the
 * port does with an answer. The real socket work is the server's own route
 * tests, and the by-hand round in section 6.
 */

import type { DeliveryAnswer } from '@voxel-guard/shared-types';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { toOrderRef } from '../game/index';

import { asDeliveryAnswer, asDeliveryResult, createDeliveryPort } from './delivery';

const SETTINGS = { serverUrl: 'http://127.0.0.1:8787', timeoutMs: 5000 };
const ORDER = toOrderRef('ord_7Q2XK9');

const SERVED = {
  deliveryRef: 'ord_7Q2XK9',
  viewPath: '/delivery/view?delivery=ord_7Q2XK9',
  downloadPath: '/delivery/download?delivery=ord_7Q2XK9',
};

function answering(body: unknown, status = 200): typeof fetch {
  return vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status })));
}

/** The body of the one request that was made, as the object that was sent. */
function sentBody(fetcher: typeof fetch): Record<string, unknown> {
  const init = vi.mocked(fetcher).mock.calls[0]?.[1];
  const body = init?.body;
  return JSON.parse(typeof body === 'string' ? body : '{}') as Record<string, unknown>;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

function portWith(fetcher: typeof fetch) {
  vi.stubGlobal('fetch', fetcher);
  return createDeliveryPort(SETTINGS);
}

describe('a delivery that arrived', () => {
  it('is delivered, carrying a reference and both handles', async () => {
    const port = portWith(answering({ outcome: 'delivered', delivery: SERVED }));

    await expect(port.collect(ORDER)).resolves.toEqual({
      outcome: 'delivered',
      delivery: {
        deliveryRef: 'ord_7Q2XK9',
        viewHandle: 'http://127.0.0.1:8787/delivery/view?delivery=ord_7Q2XK9',
        downloadHandle: 'http://127.0.0.1:8787/delivery/download?delivery=ord_7Q2XK9',
      },
    });
  });

  it('sends only the order', async () => {
    const fetcher = answering({ outcome: 'delivered', delivery: SERVED });
    const port = portWith(fetcher);

    await port.collect(ORDER);

    // What was bought and what it cost were settled when the payment was
    // made. Restating any of it would offer the server a chance to be told
    // what it holds.
    expect(Object.keys(sentBody(fetcher))).toEqual(['order']);
    expect(sentBody(fetcher)['order']).toBe(ORDER);
  });

  it('asks the delivery route, and buys nothing', async () => {
    const fetcher = answering({ outcome: 'delivered', delivery: SERVED });
    const port = portWith(fetcher);

    await port.collect(ORDER);

    const [url] = vi.mocked(fetcher).mock.calls[0] ?? [];
    expect(url).toBe('http://127.0.0.1:8787/delivery');
    // One request, to the one route. Nothing here pays for anything.
    expect(vi.mocked(fetcher).mock.calls).toHaveLength(1);
  });
});

describe('a delivery that did not arrive', () => {
  it('is a failure carrying the server’s reason', async () => {
    const port = portWith(
      answering({ outcome: 'failed', reason: 'nothing was bought for that order' }),
    );

    await expect(port.collect(ORDER)).resolves.toEqual({
      outcome: 'failed',
      reason: 'nothing was bought for that order',
    });
  });

  it('is a failure, never a throw, when the service cannot be reached', async () => {
    const port = portWith(vi.fn(() => Promise.reject(new TypeError('fetch failed'))));

    await expect(port.collect(ORDER)).resolves.toMatchObject({ outcome: 'failed' });
  });

  it('says it timed out rather than that it could not be reached', async () => {
    const timeout = Object.assign(new Error('timed out'), { name: 'TimeoutError' });
    const port = portWith(vi.fn(() => Promise.reject(timeout)));

    const result = await port.collect(ORDER);
    if (result.outcome !== 'failed') {
      throw new Error('expected a failure');
    }

    expect(result.reason).toContain('in time');
  });

  it('is a failure when the server reports a problem', async () => {
    const port = portWith(answering({ error: 'this server cannot deliver' }, 503));

    await expect(port.collect(ORDER)).resolves.toMatchObject({ outcome: 'failed' });
  });

  it('is a failure when the request was rejected, and says so where a developer looks', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const port = portWith(answering({ error: 'the request may contain only order' }, 400));

    const result = await port.collect(ORDER);

    // A silent 400 looks like flaky delivery forever.
    expect(result).toMatchObject({ outcome: 'failed' });
    expect(logged).toHaveBeenCalled();
    logged.mockRestore();
  });

  it('is a failure when the answer is not one', async () => {
    for (const body of [null, 'a string', [], { outcome: 'maybe' }, {}]) {
      const port = portWith(answering(body));

      await expect(port.collect(ORDER)).resolves.toMatchObject({ outcome: 'failed' });
    }
  });

  it('is a failure when the body is not JSON at all', async () => {
    const port = portWith(vi.fn(() => Promise.resolve(new Response('not json'))));

    await expect(port.collect(ORDER)).resolves.toMatchObject({ outcome: 'failed' });
  });
});

describe('reading an answer', () => {
  it('accepts a delivery carrying everything it needs', () => {
    expect(asDeliveryAnswer({ outcome: 'delivered', delivery: SERVED })).toEqual({
      outcome: 'delivered',
      delivery: SERVED,
    });
  });

  it('refuses a delivery missing either form, rather than filling it in', () => {
    // A handle that is the empty string is a link to nowhere, and the player
    // would find that out by clicking it.
    const missingView = { ...SERVED, viewPath: '' };
    const missingDownload = { ...SERVED, downloadPath: '' };
    const missingRef = { ...SERVED, deliveryRef: '' };

    for (const delivery of [missingView, missingDownload, missingRef]) {
      expect(asDeliveryAnswer({ outcome: 'delivered', delivery })).toBeNull();
    }
  });

  it('refuses a delivery whose forms are not text', () => {
    expect(
      asDeliveryAnswer({ outcome: 'delivered', delivery: { ...SERVED, viewPath: 7 } }),
    ).toBeNull();
  });

  it('refuses a delivery with no delivery in it', () => {
    expect(asDeliveryAnswer({ outcome: 'delivered' })).toBeNull();
    expect(asDeliveryAnswer({ outcome: 'delivered', delivery: 'somewhere' })).toBeNull();
  });

  it('accepts a failure carrying a reason, and refuses one without', () => {
    expect(asDeliveryAnswer({ outcome: 'failed', reason: 'nope' })).toEqual({
      outcome: 'failed',
      reason: 'nope',
    });
    expect(asDeliveryAnswer({ outcome: 'failed' })).toBeNull();
  });
});

describe('turning the server’s paths into handles', () => {
  it('resolves both against where the server is', () => {
    const answer: DeliveryAnswer = { outcome: 'delivered', delivery: SERVED };

    const result = asDeliveryResult('http://127.0.0.1:8787', answer);
    if (result.outcome !== 'delivered') {
      throw new Error('expected a delivery');
    }

    // Absolute, so a browser can simply open them. This is the one piece of
    // interpretation anybody does, and it belongs here because this is the
    // layer that knows where the server is.
    expect(result.delivery.viewHandle).toBe(
      'http://127.0.0.1:8787/delivery/view?delivery=ord_7Q2XK9',
    );
    expect(result.delivery.downloadHandle).toBe(
      'http://127.0.0.1:8787/delivery/download?delivery=ord_7Q2XK9',
    );
  });

  it('resolves the same way whether or not the server url ends in a slash', () => {
    const answer: DeliveryAnswer = { outcome: 'delivered', delivery: SERVED };

    const withSlash = asDeliveryResult('http://127.0.0.1:8787/', answer);
    const without = asDeliveryResult('http://127.0.0.1:8787', answer);

    expect(withSlash).toEqual(without);
  });

  it('keeps the query the server put on the path', () => {
    const answer: DeliveryAnswer = { outcome: 'delivered', delivery: SERVED };

    const result = asDeliveryResult(SETTINGS.serverUrl, answer);
    if (result.outcome !== 'delivered') {
      throw new Error('expected a delivery');
    }

    expect(new URL(result.delivery.viewHandle).searchParams.get('delivery')).toBe('ord_7Q2XK9');
  });

  it('passes a failure through untouched', () => {
    const answer: DeliveryAnswer = { outcome: 'failed', reason: 'nothing was bought' };

    expect(asDeliveryResult(SETTINGS.serverUrl, answer)).toEqual({
      outcome: 'failed',
      reason: 'nothing was bought',
    });
  });

  it('hands the core handles it never has to interpret', () => {
    // The core treats all three as opaque text. What this asserts is that it
    // *can*: nothing it receives still needs resolving against anything.
    const result = asDeliveryResult(SETTINGS.serverUrl, {
      outcome: 'delivered',
      delivery: SERVED,
    });
    if (result.outcome !== 'delivered') {
      throw new Error('expected a delivery');
    }

    for (const handle of [result.delivery.viewHandle, result.delivery.downloadHandle]) {
      expect(() => new URL(handle)).not.toThrow();
    }
  });
});
