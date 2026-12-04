/**
 * The entry point, started as a process.
 *
 * The only way to test "it never listens" is to start it and find nothing
 * listening, so these spawn the real entry with a controlled environment. No
 * network: a bad configuration never gets as far as the chain, and the good
 * case only asks for health.
 *
 * **Every case here names its own timeout, and none may rely on the default.**
 * Each one pays for a real process spawn, `tsx` compiling the entry, and the
 * import of the whole server — the Concordium SDK's WASM included — before it
 * can assert anything. That is seconds of work on an idle machine and far more
 * on a busy one, where `npm run check` has eighteen other test files running.
 * Vitest's five-second default is not a budget anybody chose for this, and it
 * made the two refusal cases fail intermittently with `TestTimeoutError`
 * rather than with an assertion. The good case had already been given 30s for
 * exactly this reason; the others simply had not.
 */

import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterEach, describe, expect, it } from 'vitest';

/**
 * A valid configuration that names no real host.
 *
 * `.invalid` is reserved and never resolves, which is the point: these cases
 * only ask for health, so nothing should contact a node — and with no real
 * address anywhere in the standard tests, nothing can.
 */
const GOOD = {
  CCD_NETWORK: 'testnet',
  CCD_NODE_ADDRESS: 'node.voxel-guard.invalid',
  CCD_NODE_PORT: '20000',
  CCD_NODE_TIMEOUT_MS: '5000',
  WEB_ORIGIN: 'http://localhost:5173',
  // Shaped well enough to get past the settings check and nothing more. These
  // are not keys and control no account: this test never pays anything.
  CCD_PLAYER_ACCOUNT: '4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG',
  CCD_PLAYER_SIGNING_KEY: '1'.repeat(64),
  CCD_FACILITATOR_ACCOUNT: '39N2jBEw45qkKLwJ836R43t4nsSwkjUWyruF1jsSbE3b2thNdL',
  CCD_FACILITATOR_SIGNING_KEY: '2'.repeat(64),
  CCD_PAYMENT_CAP_ATOMIC: '5000000',
  AGENT_URL: 'http://127.0.0.1:8788',
  // The age check's two required settings. Its three limits are left out on
  // purpose: each falls back to a finite value, so a server that is given
  // neither still starts — which is itself worth having covered here.
  AGE_MINIMUM_YEARS: '18',
  AGE_IDENTITY_PROVIDERS: '0,1,2,3',
};

/**
 * A port nothing is listening on.
 *
 * Bound on 0 and closed again, so the operating system chooses one that is
 * genuinely free rather than the test hoping a number is. The same approach
 * `payer.test.ts` uses, and for the same reason.
 */
async function freePort(): Promise<number> {
  const probe = createServer();
  await new Promise<void>((resolve) => {
    probe.listen(0, '127.0.0.1', resolve);
  });
  const { port } = probe.address() as AddressInfo;
  await new Promise<void>((resolve) => {
    probe.close(() => {
      resolve();
    });
  });
  return port;
}

let child: ChildProcess | undefined;

/** Start the entry point with exactly this environment, and collect output. */
function start(env: Record<string, string>): {
  readonly process: ChildProcess;
  readonly output: () => string;
} {
  const started = spawn(
    process.execPath,
    ['--import', 'tsx', new URL('index.ts', import.meta.url).pathname],
    {
      // A deliberately bare environment: only PATH (so Node can run) and the
      // settings under test. Nothing inherited that could make it pass by
      // accident.
      env: { PATH: process.env['PATH'] ?? '', ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  child = started;

  let output = '';
  started.stdout?.on('data', (chunk: Buffer) => (output += chunk.toString()));
  started.stderr?.on('data', (chunk: Buffer) => (output += chunk.toString()));
  return { process: started, output: () => output };
}

afterEach(() => {
  child?.kill('SIGKILL');
  child = undefined;
});

describe('a bad configuration', () => {
  it('never listens, and says which settings were wrong', async () => {
    const { process: started, output } = start({ PORT: '8791' });

    const [code] = (await once(started, 'exit')) as [number | null];

    expect(code).not.toBe(0);
    expect(output()).toContain('refusing to start');
    for (const name of ['CCD_NETWORK', 'CCD_NODE_ADDRESS', 'CCD_NODE_PORT', 'WEB_ORIGIN']) {
      expect(output()).toContain(name);
    }
    // Nothing is listening, because it exited before it could.
    await expect(fetch('http://127.0.0.1:8791/health')).rejects.toThrow();
  }, 30000);

  it('refuses without printing what any setting contained', async () => {
    const secret = 'sk_live_AbCdEf0123456789';
    const { process: started, output } = start({ ...GOOD, WEB_ORIGIN: secret });

    await once(started, 'exit');

    expect(output()).toContain('WEB_ORIGIN');
    expect(output()).not.toContain(secret);
  }, 30000);
});

describe('a good configuration', () => {
  it('listens on the local machine and answers health', async () => {
    // **Both ports are picked, not named.** This case starts a real server,
    // and a real server also binds a facilitator on `CCD_FACILITATOR_PORT`,
    // which defaults to 8789. Hard-coding either meant the test failed with
    // `EADDRINUSE` whenever a dev server was already running — which is the
    // normal state while working on the project, so `npm run check` failed for
    // a reason that had nothing to do with the change being checked.
    const port = String(await freePort());
    const { output } = start({
      ...GOOD,
      PORT: port,
      CCD_FACILITATOR_PORT: String(await freePort()),
    });

    // Wait for the line that says it is up, rather than guessing at a delay.
    const deadline = Date.now() + 15000;
    while (!output().includes('listening') && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }

    expect(output()).toContain('listening');
    expect(output()).toContain(port);
    expect(output()).toContain('testnet');
    // The permitted exception is only the port and the network.
    expect(output()).not.toContain('node.voxel-guard.invalid');

    const response = await fetch(`http://127.0.0.1:${port}/health`);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ up: true, network: 'testnet' });
  }, 30000);
});
