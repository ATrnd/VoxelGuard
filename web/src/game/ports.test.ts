import { describe, expect, it } from 'vitest';

import type { DeliveryResult } from './delivery';
import type { PaymentResult } from './payment';

describe('payment outcomes', () => {
  it('report a transaction reference when paid', () => {
    const paid: PaymentResult = { outcome: 'paid', transactionRef: 'tx-abc123' };

    expect(paid.outcome).toBe('paid');
    expect(typeof paid.transactionRef).toBe('string');
  });

  it('report a failure as a value, with nothing thrown', () => {
    const failed: PaymentResult = { outcome: 'failed', reason: 'insufficient funds' };

    expect(failed.outcome).toBe('failed');
    expect(failed.reason).toBe('insufficient funds');
    expect(Object.keys(failed).sort()).toEqual(['outcome', 'reason']);
  });

  it('round-trip through JSON unchanged', () => {
    const results: readonly PaymentResult[] = [
      { outcome: 'paid', transactionRef: 'tx-abc123' },
      { outcome: 'failed', reason: 'insufficient funds' },
    ];

    results.forEach((result) => {
      expect(JSON.parse(JSON.stringify(result))).toEqual(result);
    });
  });
});

describe('delivery outcomes', () => {
  it('carry a reference plus what the player needs to view and download it', () => {
    const delivered: DeliveryResult = {
      outcome: 'delivered',
      delivery: {
        deliveryRef: 'delivery-7',
        viewHandle: 'view-token-7',
        downloadHandle: 'download-token-7',
      },
    };

    expect(delivered.outcome).toBe('delivered');
    expect(Object.keys(delivered.delivery).sort()).toEqual([
      'deliveryRef',
      'downloadHandle',
      'viewHandle',
    ]);
  });

  it('say nothing about what the delivery contains or its format', () => {
    const delivered: DeliveryResult = {
      outcome: 'delivered',
      delivery: {
        deliveryRef: 'delivery-7',
        viewHandle: 'view-token-7',
        downloadHandle: 'download-token-7',
      },
    };

    // No field names a content type, file name, size, extension or format.
    expect(Object.keys(delivered.delivery).join(' ')).not.toMatch(
      /content|mime|type|format|filename|extension|size|bytes/i,
    );
  });

  it('report a failure as a value, with nothing thrown', () => {
    const failed: DeliveryResult = { outcome: 'failed', reason: 'report not ready' };

    expect(failed.outcome).toBe('failed');
    expect(failed.reason).toBe('report not ready');
  });

  it('round-trip through JSON unchanged', () => {
    const results: readonly DeliveryResult[] = [
      {
        outcome: 'delivered',
        delivery: {
          deliveryRef: 'delivery-7',
          viewHandle: 'view-token-7',
          downloadHandle: 'download-token-7',
        },
      },
      { outcome: 'failed', reason: 'report not ready' },
    ];

    results.forEach((result) => {
      expect(JSON.parse(JSON.stringify(result))).toEqual(result);
    });
  });
});
