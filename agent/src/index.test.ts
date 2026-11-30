import { afterEach, describe, expect, it } from 'vitest';

import { type Environment, readSettings, type Settings } from './config.js';
import { HEALTH_PATH, LISTEN_ADDRESS, listen, RESOURCE_PATH } from './http.js';
import { NOT_READY_STATUS } from './serve.js';
import { startupLine } from './startup.js';
import { createAgent } from './wire.js';

/**
 * The agent as a whole process: what it binds to, and what it says.
 *
 * The entry point itself is three statements — read, print, listen — so what is
 * tested is `wire.ts`, which decides what the agent is made of, and the address
 * it ends up bound to. **Over a real socket**, because the claim is about what
 * an operator can reach, and an in-process assertion would hold just as well
 * for an agent listening on every interface.
 *
 * Nothing here reaches the network: the registry, the node and Claude are all
 * seams that are first used when something asks, which is also why the agent
 * can be started in any order.
 */

/** A complete, valid environment. Placeholders only — nothing real. */
const COMPLETE: Environment = {
  AGENT_PORT: '8788',
  AGENT_TOKEN_ID: '1309',
  AGENT_URL: 'http://127.0.0.1:8788',
  AGENT_FACILITATOR_URL: 'http://127.0.0.1:8789',
  CCD_NETWORK: 'testnet',
  CCD_NODE_ADDRESS: 'grpc.testnet.concordium.com',
  CCD_NODE_PORT: '20000',
  CCD_NODE_TIMEOUT_MS: '5000',
  CCD_REGISTRY_URL: 'https://registry.example.com/mcp',
  CCD_REGISTRY_TIMEOUT_MS: '15000',
  AGENT_SUMMARY_TIMEOUT_MS: '10000',
};

function settingsFrom(env: Environment): Settings {
  const result = readSettings(env);
  if (result.outcome !== 'ok') {
    throw new Error('expected the test environment to be accepted');
  }
  return result.settings;
}

const started: Array<() => Promise<void>> = [];

afterEach(async () => {
  for (const close of started.splice(0)) {
    await close();
  }
});

describe('where the agent listens', () => {
  it('binds to loopback, not to every interface', async () => {
    const agent = createAgent(settingsFrom(COMPLETE));
    // Port 0 so two test runs cannot clash. The *address* is what is under
    // test, and it is not a setting.
    const listening = await listen(agent.server, 0);
    started.push(listening.close);

    const address = agent.server.address();
    expect(typeof address === 'object' && address !== null && address.address).toBe('127.0.0.1');
    // The failing direction: this is the value that would be there if the
    // address were ever made configurable and left unset.
    expect(typeof address === 'object' && address !== null && address.address).not.toBe('0.0.0.0');
  });

  it('has no setting an address could arrive through', () => {
    const settings = settingsFrom(COMPLETE);

    // Structural rather than vigilant. `AGENT_URL` and the facilitator's URL
    // are where the agent is *reachable* and where it *calls*, not what it
    // binds to — and there is no third field for a bind address.
    expect(Object.keys(settings)).not.toContain('listenAddress');
    expect(Object.keys(settings)).not.toContain('host');
    expect(Object.keys(settings)).not.toContain('bindAddress');
    expect(LISTEN_ADDRESS).toBe('127.0.0.1');
  });

  it('answers on the port it was given', async () => {
    const agent = createAgent(settingsFrom(COMPLETE));
    const listening = await listen(agent.server, 0);
    started.push(listening.close);

    const response = await fetch(`${listening.url}${HEALTH_PATH}`);

    // Not ready — nothing has reached a registry or a facilitator — but
    // listening and answering, which is the point.
    expect(response.status).toBe(NOT_READY_STATUS);
    expect(await response.json()).toMatchObject({ ready: false });
  });

  it('refuses to sell before it is ready, and not by demanding payment', async () => {
    const agent = createAgent(settingsFrom(COMPLETE));
    const listening = await listen(agent.server, 0);
    started.push(listening.close);

    const response = await fetch(`${listening.url}${RESOURCE_PATH}`);

    // A `402` here would invite a payer to pay a merchant that cannot settle.
    expect(response.status).toBe(NOT_READY_STATUS);
    expect(response.status).not.toBe(402);
  });

  it('comes up without a key, a node or a registry being reachable', () => {
    // No key configured, and nothing network-bound touched. If `createAgent`
    // ever reached out while assembling, this case would hang or throw.
    expect(() => createAgent(settingsFrom(COMPLETE))).not.toThrow();
  });
});

describe('what the agent says when it comes up', () => {
  const KEY = 'sk-ant-notarealkey-000000000000000000000000';

  it('names the port, the network and which agent it is', () => {
    const line = startupLine(settingsFrom(COMPLETE));

    expect(line).toContain('127.0.0.1:8788');
    expect(line).toContain('testnet');
    expect(line).toContain('1309');
  });

  it('does not claim to be ready, and says where to ask', () => {
    // It is listening, which is not the same thing. At this moment the
    // readiness answer is almost always no.
    const line = startupLine(settingsFrom(COMPLETE));

    expect(line).not.toContain('ready');
    expect(line).toContain(HEALTH_PATH);
  });

  it('never prints the key, even when one is configured', () => {
    const settings = settingsFrom({ ...COMPLETE, ANTHROPIC_API_KEY: KEY });

    expect(settings.anthropicApiKey).toBe(KEY);
    expect(startupLine(settings)).not.toContain(KEY);
  });

  it('prints no other setting value either', () => {
    const line = startupLine(settingsFrom(COMPLETE));

    // The facilitator's URL and the registry's are the ones that would be
    // tempting to include and are nobody's business on a startup line.
    expect(line).not.toContain('8789');
    expect(line).not.toContain('registry.example.com');
    expect(line).not.toContain('grpc.testnet.concordium.com');
  });
});
