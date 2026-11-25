/**
 * The HTTP layer, tested for what is its own: paths, methods and headers.
 *
 * Each case starts a real server on an ephemeral port and calls it with
 * `fetch`, so the routing and the headers are exercised as a browser would meet
 * them — but on the loopback address only, and with a stand-in for the chain so
 * nothing reaches the network.
 */

import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterEach, describe, expect, it } from 'vitest';

import type { ChainClient } from './chain.js';
import type { Settings } from './config.js';
import { createHttpServer, LISTEN_ADDRESS } from './http.js';

const SETTINGS: Settings = {
  port: 0,
  network: 'testnet',
  nodeAddress: 'grpc.testnet.concordium.com',
  nodePort: 20000,
  nodeTimeoutMs: 5000,
  webOrigin: 'http://localhost:5173',
};

const REACHABLE: ChainClient = {
  check: () =>
    Promise.resolve({ reachable: true, nodeVersion: '10.0.11', blockHeight: '51289239' }),
};

const UNREACHABLE: ChainClient = {
  check: () => Promise.resolve({ reachable: false, reason: 'the node could not be reached' }),
};

let running: Server | undefined;

/** Start on a port the operating system picks, and return its base URL. */
async function serve(chain: ChainClient = REACHABLE): Promise<string> {
  const server = createHttpServer(SETTINGS, chain);
  running = server;
  await new Promise<void>((resolve) => {
    // Port 0: the OS picks a free one, so tests never collide.
    server.listen(0, LISTEN_ADDRESS, resolve);
  });
  const address = server.address() as AddressInfo;
  return `http://${LISTEN_ADDRESS}:${String(address.port)}`;
}

afterEach(async () => {
  const server = running;
  running = undefined;
  if (server !== undefined) {
    await new Promise<void>((resolve) => {
      server.close(() => {
        resolve();
      });
    });
  }
});

describe('the two endpoints', () => {
  it('answers health with JSON', async () => {
    const base = await serve();

    const response = await fetch(`${base}/health`);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    await expect(response.json()).resolves.toEqual({ up: true, network: 'testnet' });
  });

  it('answers status with the chain included', async () => {
    const base = await serve();

    const response = await fetch(`${base}/status`);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      up: true,
      network: 'testnet',
      chain: { reachable: true, nodeVersion: '10.0.11', blockHeight: '51289239' },
    });
  });

  it('keeps answering when the chain is unreachable', async () => {
    const base = await serve(UNREACHABLE);

    const status = await fetch(`${base}/status`);
    const body = (await status.json()) as { up: boolean; chain: { reachable: boolean } };

    expect(status.status).toBe(200);
    expect(body.up).toBe(true);
    expect(body.chain.reachable).toBe(false);

    // And the server is still there afterwards.
    await expect(fetch(`${base}/health`).then((r) => r.status)).resolves.toBe(200);
  });

  it('ignores a trailing slash and a query', async () => {
    const base = await serve();

    await expect(fetch(`${base}/health/`).then((r) => r.status)).resolves.toBe(200);
    await expect(fetch(`${base}/health?verbose=1`).then((r) => r.status)).resolves.toBe(200);
  });
});

describe('anything else', () => {
  it('is a 404', async () => {
    const base = await serve();

    const response = await fetch(`${base}/secrets`);

    expect(response.status).toBe(404);
  });

  it('refuses a method the server does not have', async () => {
    const base = await serve();

    const response = await fetch(`${base}/health`, { method: 'POST' });

    expect(response.status).toBe(405);
  });
});

describe('only one origin may call it from a browser', () => {
  it('allows the configured origin', async () => {
    const base = await serve();

    const response = await fetch(`${base}/health`, {
      headers: { origin: 'http://localhost:5173' },
    });

    expect(response.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
  });

  it('does not allow any other origin', async () => {
    const base = await serve();

    const response = await fetch(`${base}/health`, {
      headers: { origin: 'http://evil.example.com' },
    });

    expect(response.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('is never a wildcard', async () => {
    const base = await serve();

    for (const origin of ['http://localhost:5173', 'http://evil.example.com', '']) {
      const response = await fetch(`${base}/health`, {
        ...(origin === '' ? {} : { headers: { origin } }),
      });
      expect(response.headers.get('access-control-allow-origin')).not.toBe('*');
    }
  });

  it('answers the preflight with the methods it has', async () => {
    const base = await serve();

    const response = await fetch(`${base}/status`, {
      method: 'OPTIONS',
      headers: { origin: 'http://localhost:5173' },
    });

    expect(response.status).toBe(204);
    expect(response.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
    expect(response.headers.get('access-control-allow-methods')).toBe('GET, OPTIONS');
  });
});

describe('what the answers never contain', () => {
  it('says nothing about how the server is configured', async () => {
    const base = await serve();

    const text = await fetch(`${base}/status`).then((r) => r.text());

    expect(text).not.toContain('grpc.testnet.concordium.com');
    expect(text).not.toContain('5000');
    expect(text).not.toContain('localhost:5173');
  });
});
