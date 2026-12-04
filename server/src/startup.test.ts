/**
 * What the server may and may not say about its settings.
 *
 * The permitted exception is a closed list — the port and the network — so this
 * test is what keeps it closed.
 */

import { describe, expect, it } from 'vitest';

import { describeProblems, readSettings, type Settings } from './config.js';
import { startupLine } from './startup.js';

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

describe('the line it prints when it starts', () => {
  it('says it is listening, with the port and the network', () => {
    const line = startupLine(SETTINGS);

    expect(line).toContain('listening');
    expect(line).toContain('8787');
    expect(line).toContain('testnet');
    expect(line).toContain('127.0.0.1');
  });

  it('contains no setting value but those two', () => {
    const line = startupLine(SETTINGS);

    // Everything else is named only, or not mentioned at all.
    expect(line).not.toContain(SETTINGS.nodeAddress);
    expect(line).not.toContain(String(SETTINGS.nodePort));
    expect(line).not.toContain(String(SETTINGS.nodeTimeoutMs));
    expect(line).not.toContain(SETTINGS.webOrigin);
  });
});

describe('what it prints when it refuses to start', () => {
  it('contains no value at all, not even the port', () => {
    const result = readSettings({
      PORT: '99999',
      CCD_NETWORK: 'mainnet',
      CCD_NODE_ADDRESS: 'https://node.example.com',
      CCD_NODE_PORT: '0',
      WEB_ORIGIN: 'nonsense',
    });
    expect(result.outcome).toBe('invalid');
    if (result.outcome !== 'invalid') {
      return;
    }

    const printed = describeProblems(result.problems);

    for (const value of ['99999', 'mainnet', 'https://node.example.com', 'nonsense']) {
      expect(printed).not.toContain(value);
    }
    // It still names every setting it rejected.
    for (const name of ['PORT', 'CCD_NETWORK', 'CCD_NODE_ADDRESS', 'CCD_NODE_PORT', 'WEB_ORIGIN']) {
      expect(printed).toContain(name);
    }
  });
});
