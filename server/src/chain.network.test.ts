/**
 * The one check that really calls the Concordium testnet.
 *
 * **Not part of `npm run check` or the pre-commit hook** — `vitest.config.ts`
 * excludes `*.network.test.ts`, and only `npm run test:network` runs it. Run it
 * by hand when you want to know the testnet still answers, and expect it to
 * fail when the testnet is down.
 *
 * It is also the thing that would notice a Node upgrade breaking the SDK's
 * WASM bindings or its gRPC stack, which no stand-in can tell you.
 */

import { describe, expect, it } from 'vitest';

import { createChainClient } from './chain.js';
import type { Settings } from './config.js';

const TESTNET: Settings = {
  port: 0,
  network: 'testnet',
  nodeAddress: 'grpc.testnet.concordium.com',
  nodePort: 20000,
  nodeTimeoutMs: 20000,
  webOrigin: 'http://localhost:5173',
  registryUrl: 'https://agent-registry-mcp.concordium.com/mcp',
  registryTimeoutMs: 15000,
  anchorFinalizationTimeoutMs: 60000,
  ageMinimumYears: 18,
  ageIdentityProviders: [0, 1, 2, 3],
  ageAnchorTimeoutMs: 30000,
  ageMaxChecksInFlight: 8,
  ageSessionTtlMs: 900000,
  // Paying: never used by these tests, and deliberately not key-shaped, so a
  // grep for anything resembling a real key finds nothing here.
  playerAccount: 'the-paying-account',
  playerSigningKey: 'not-a-key',
  facilitatorAccount: 'the-fee-paying-account',
  facilitatorSigningKey: 'not-a-key',
  paymentCapAtomic: '5000000',
  facilitatorPort: 8789,
  agentUrl: 'http://127.0.0.1:8788',
};

describe('the real Concordium testnet', () => {
  it('answers with its version and a chain height', async () => {
    const status = await createChainClient(TESTNET).check();

    expect(status.reachable).toBe(true);
    if (!status.reachable) {
      return;
    }

    expect(status.nodeVersion).not.toBe('');
    // Text, because the chain's height is a bigint — and a real, growing number.
    expect(status.blockHeight).toMatch(/^\d+$/);
    expect(BigInt(status.blockHeight)).toBeGreaterThan(0n);
  });

  it('reports a host that does not exist as unavailable, not a crash', async () => {
    const status = await createChainClient({
      ...TESTNET,
      nodeAddress: 'node.invalid.concordium.example',
      nodeTimeoutMs: 4000,
    }).check();

    expect(status.reachable).toBe(false);
    if (!status.reachable) {
      expect(status.reason).not.toBe('');
    }
  });
});
