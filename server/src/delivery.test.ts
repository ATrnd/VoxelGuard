/**
 * Answering for a delivery, and serving the two forms.
 *
 * The property worth the most here is a negative one: **answering a delivery
 * buys nothing.** The store is the service's only dependency, so there is
 * nothing it could reach to spend money with — but that is an argument about
 * the code rather than a test of it, so the store below counts what it was
 * asked and the tests assert on the count.
 *
 * The other weight is on telling three answers apart. "Nothing was bought",
 * "what was bought cannot be read" and "that reference is not one" are three
 * different things to tell somebody who has paid, and collapsing the middle
 * one into the first tells them they never paid.
 */

import type { DeliveryAnswer } from '@voxel-guard/shared-types';

import { describe, expect, it } from 'vitest';

import {
  createDeliveryService,
  DELIVERY_PARAM,
  DELIVERY_REASONS,
  DOWNLOAD_PATH,
  VIEW_PATH,
} from './delivery.js';
import type { Report } from './report.js';
import { STORE_REASONS, type ReportStore, type StoreOutcome } from './report-store.js';

const ORDER = 'ord_7Q2XK9';
const REPORT: Report = {
  markdown: '# A market data report\n\nEUDemo, read at block 0xabc.',
  json: '{"order":"ord_7Q2XK9","figures":[]}',
};

/** A store holding exactly these orders, counting what it was asked. */
function storeHolding(held: Record<string, Report>): ReportStore & { readonly looked: string[] } {
  const looked: string[] = [];
  return {
    looked,
    find: (order: string): Promise<StoreOutcome<Report | null>> => {
      looked.push(order);
      return Promise.resolve({ outcome: 'ok', value: held[order] ?? null });
    },
    keep: () => Promise.resolve({ outcome: 'ok', value: undefined }),
  };
}

/** A store that cannot be read at all. */
function storeThatCannotBeRead(): ReportStore {
  return {
    find: () => Promise.resolve({ outcome: 'unavailable', reason: STORE_REASONS.unreadable }),
    keep: () => Promise.resolve({ outcome: 'ok', value: undefined }),
  };
}

describe('an order that was bought', () => {
  it('is answered with a reference and a way to reach each form', async () => {
    const deliveries = createDeliveryService(storeHolding({ [ORDER]: REPORT }));

    await expect(deliveries.answer(ORDER)).resolves.toEqual<DeliveryAnswer>({
      outcome: 'delivered',
      delivery: {
        deliveryRef: ORDER,
        viewPath: `${VIEW_PATH}?${DELIVERY_PARAM}=${ORDER}`,
        downloadPath: `${DOWNLOAD_PATH}?${DELIVERY_PARAM}=${ORDER}`,
      },
    });
  });

  it('answers the same delivery however often it is asked', async () => {
    const store = storeHolding({ [ORDER]: REPORT });
    const deliveries = createDeliveryService(store);

    const first = await deliveries.answer(ORDER);
    const second = await deliveries.answer(ORDER);

    expect(second).toEqual(first);
  });

  it('answers paths, never an address', async () => {
    // The server is never told its own public address, so nothing it answers
    // may state one. The caller resolves these.
    const deliveries = createDeliveryService(storeHolding({ [ORDER]: REPORT }));

    const answer = await deliveries.answer(ORDER);
    if (answer.outcome !== 'delivered') {
      throw new Error('expected a delivery');
    }

    for (const path of [answer.delivery.viewPath, answer.delivery.downloadPath]) {
      expect(path.startsWith('/')).toBe(true);
      expect(path).not.toContain('://');
      expect(path).not.toContain('127.0.0.1');
      expect(path).not.toContain('localhost');
    }
  });
});

describe('an order nothing was bought for', () => {
  it('is answered with a failure saying so', async () => {
    const deliveries = createDeliveryService(storeHolding({}));

    await expect(deliveries.answer(ORDER)).resolves.toEqual<DeliveryAnswer>({
      outcome: 'failed',
      reason: DELIVERY_REASONS.nothingBought,
    });
  });

  it('distinguishes "could not look" from "was not bought"', async () => {
    const unreadable = createDeliveryService(storeThatCannotBeRead());
    const empty = createDeliveryService(storeHolding({}));

    const couldNotLook = await unreadable.answer(ORDER);
    const notBought = await empty.answer(ORDER);

    // Both are failures, and they must not be the same failure: one of them
    // would be telling somebody who paid that they did not.
    expect(couldNotLook).toEqual<DeliveryAnswer>({
      outcome: 'failed',
      reason: DELIVERY_REASONS.couldNotLook,
    });
    expect(notBought.outcome).toBe('failed');
    expect(couldNotLook).not.toEqual(notBought);
  });

  it('refuses a reference nothing could ever be held for, without looking', async () => {
    const store = storeHolding({});
    const deliveries = createDeliveryService(store);

    const answer = await deliveries.answer('../../.env');

    expect(answer).toEqual<DeliveryAnswer>({
      outcome: 'failed',
      reason: DELIVERY_REASONS.badReference,
    });
    expect(store.looked).toEqual([]);
  });
});

describe('answering a delivery buys nothing', () => {
  it('looks in the store, once, and does nothing else', async () => {
    const store = storeHolding({ [ORDER]: REPORT });

    await createDeliveryService(store).answer(ORDER);

    // The store is the only thing it can reach. One look, and no second one
    // that might have been a purchase.
    expect(store.looked).toEqual([ORDER]);
  });

  it('is built from the store alone, so there is nothing to buy with', () => {
    // The signature is the guarantee: no agent, no payer, no ledger, no chain.
    expect(createDeliveryService.length).toBe(1);
  });
});

describe('serving the readable form', () => {
  it('serves the report’s readable text, as the text it is', async () => {
    const deliveries = createDeliveryService(storeHolding({ [ORDER]: REPORT }));

    const served = await deliveries.serve(ORDER, 'view');
    if (served.outcome !== 'served') {
      throw new Error('expected the readable form to be served');
    }

    expect(served.body).toBe(REPORT.markdown);
    expect(served.contentType).toContain('text/markdown');
  });

  it('is for reading, so it is not offered as a file to save', async () => {
    const deliveries = createDeliveryService(storeHolding({ [ORDER]: REPORT }));

    const served = await deliveries.serve(ORDER, 'view');
    if (served.outcome !== 'served') {
      throw new Error('expected the readable form to be served');
    }

    expect(served.filename).toBeNull();
  });
});

describe('serving the keepable form', () => {
  it('serves the exact bytes that were stored', async () => {
    // Not re-serialised: the bytes are what one-report-per-order pins.
    const deliveries = createDeliveryService(storeHolding({ [ORDER]: REPORT }));

    const served = await deliveries.serve(ORDER, 'download');
    if (served.outcome !== 'served') {
      throw new Error('expected the keepable form to be served');
    }

    expect(served.body).toBe(REPORT.json);
    expect(served.contentType).toContain('application/json');
  });

  it('is offered as a file to save, named after its order', async () => {
    const deliveries = createDeliveryService(storeHolding({ [ORDER]: REPORT }));

    const served = await deliveries.serve(ORDER, 'download');
    if (served.outcome !== 'served') {
      throw new Error('expected the keepable form to be served');
    }

    expect(served.filename).toBe(`voxel-guard-report-${ORDER}.json`);
  });

  it('can only ever name a file it was willing to hold', async () => {
    // The name goes into a header, so a reference carrying a quote or a line
    // break would be a way to write headers. The shape check is what stops
    // that, and it runs before anything is named.
    const deliveries = createDeliveryService(storeHolding({}));

    for (const nasty of ['a"b', 'a\r\nb', 'a/../b', 'a b']) {
      const served = await deliveries.serve(nasty, 'download');

      expect(served).toEqual({ outcome: 'missing', reason: DELIVERY_REASONS.badReference });
    }
  });
});

describe('a reference nothing is held for', () => {
  it('serves nothing, for either form', async () => {
    const deliveries = createDeliveryService(storeHolding({}));

    for (const form of ['view', 'download'] as const) {
      await expect(deliveries.serve(ORDER, form)).resolves.toEqual({
        outcome: 'missing',
        reason: DELIVERY_REASONS.nothingBought,
      });
    }
  });

  it('names nothing else the server holds', async () => {
    const deliveries = createDeliveryService(storeHolding({ ord_other: REPORT }));

    const served = await deliveries.serve(ORDER, 'view');
    if (served.outcome !== 'missing') {
      throw new Error('expected nothing to be served');
    }

    expect(served.reason).not.toContain('ord_other');
    expect(served.reason).not.toContain(REPORT.markdown);
  });

  it('is kept apart from a store that cannot be read', async () => {
    const deliveries = createDeliveryService(storeThatCannotBeRead());

    // Something was bought and cannot be read. Answered as its own thing, so
    // the route can say 503 rather than "there is nothing here".
    await expect(deliveries.serve(ORDER, 'view')).resolves.toEqual({
      outcome: 'unavailable',
      reason: DELIVERY_REASONS.couldNotLook,
    });
  });
});
