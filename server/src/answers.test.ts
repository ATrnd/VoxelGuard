/** What the two endpoints say, tested as data rather than through HTTP. */

import { describe, expect, it } from 'vitest';

import { health, status } from './answers.js';
import type { ChainClient, ChainStatus } from './chain.js';
import type { Settings } from './config.js';

const SETTINGS: Settings = {
  port: 8787,
  network: 'testnet',
  nodeAddress: 'grpc.testnet.concordium.com',
  nodePort: 20000,
  nodeTimeoutMs: 5000,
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

const REACHABLE: ChainStatus = {
  reachable: true,
  nodeVersion: '10.0.11',
  blockHeight: '51289239',
};

function chainThatSays(...answers: readonly ChainStatus[]): ChainClient {
  let next = 0;
  return {
    check: () => {
      const answer = answers[Math.min(next, answers.length - 1)];
      next += 1;
      return Promise.resolve(answer as ChainStatus);
    },
    /** A status answer never asks these. Reaching one is the bug. */
    settlement: () => Promise.reject(new Error('this test must not ask about a transaction')),
    holding: () => Promise.reject(new Error('this test must not ask about a balance')),
  };
}

describe('health', () => {
  it('says the server is up and names the configured network', () => {
    expect(health(SETTINGS)).toEqual({ up: true, network: 'testnet' });
  });

  it('says nothing about how the server is configured', () => {
    const answer = JSON.stringify(health(SETTINGS));

    expect(answer).not.toContain('8787');
    expect(answer).not.toContain('grpc.testnet.concordium.com');
    expect(answer).not.toContain('localhost');
  });
});

describe('status', () => {
  it('reports the version and height when the chain is reachable', async () => {
    const answer = await status(SETTINGS, chainThatSays(REACHABLE));

    expect(answer).toEqual({
      up: true,
      network: 'testnet',
      chain: { reachable: true, nodeVersion: '10.0.11', blockHeight: '51289239' },
    });
  });

  it('still says the server is up when the chain is not', async () => {
    const answer = await status(
      SETTINGS,
      chainThatSays({ reachable: false, reason: 'the node could not be reached' }),
    );

    expect(answer.up).toBe(true);
    expect(answer.network).toBe('testnet');
    expect(answer.chain).toEqual({
      reachable: false,
      reason: 'the node could not be reached',
    });
  });

  it('remembers nothing about an outage once it is over', async () => {
    const chain = chainThatSays(
      { reachable: false, reason: 'the node could not be reached' },
      REACHABLE,
    );

    const during = await status(SETTINGS, chain);
    const after = await status(SETTINGS, chain);

    expect(during.chain.reachable).toBe(false);
    expect(after.chain).toEqual(REACHABLE);
  });

  it('survives JSON unchanged, so it can be served as it is', async () => {
    const answer = await status(SETTINGS, chainThatSays(REACHABLE));

    expect(JSON.parse(JSON.stringify(answer))).toEqual(answer);
  });
});
