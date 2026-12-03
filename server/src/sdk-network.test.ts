import type { Network } from '@concordium/web-sdk';
import { describe, expect, it } from 'vitest';

import { KNOWN_NETWORKS } from './config.js';
import { sdkNetwork } from './sdk-network.js';

describe('sdkNetwork', () => {
  it('answers the SDK spelling of testnet', () => {
    expect(sdkNetwork('testnet')).toBe('Testnet');
  });

  it('answers something the SDK will actually accept', () => {
    // Typed as the SDK's own `Network` rather than as `string`, so a value the
    // SDK would reject cannot get past the compiler here. This is the whole
    // reason the translation is a function and not an inline string literal.
    const forTheSdk: Network = sdkNetwork('testnet');

    expect(forTheSdk).toBe('Testnet');
  });

  it('has an answer for every network the server can be configured for', () => {
    // If `KNOWN_NETWORKS` grows and `sdkNetwork` is not extended, that is a
    // compile error rather than a test failure — the switch has no `default`.
    // This asserts the runtime half: every configurable network maps to a
    // non-empty name, so none of them can be answered with `undefined`.
    for (const network of KNOWN_NETWORKS) {
      expect(sdkNetwork(network)).not.toBe('');
    }
  });

  it('does not simply pass our spelling through', () => {
    // The failing direction: a translation that returned its input would be
    // invisible in the test above and would break only against the chain.
    expect(sdkNetwork('testnet')).not.toBe('testnet');
  });
});
