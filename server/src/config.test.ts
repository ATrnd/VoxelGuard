/**
 * The settings, and the promise that a refusal names them without quoting
 * them.
 *
 * Every case passes an environment in rather than touching `process.env`, so
 * the tests cannot be affected by the machine they run on.
 */

import { describe, expect, it } from 'vitest';

import {
  describeProblems,
  readSettings,
  type Environment,
  type Problem,
  type Settings,
} from './config.js';
import { startupLine } from './startup.js';

const COMPLETE: Environment = {
  PORT: '8787',
  CCD_NETWORK: 'testnet',
  CCD_NODE_ADDRESS: 'grpc.testnet.concordium.com',
  CCD_NODE_PORT: '20000',
  CCD_NODE_TIMEOUT_MS: '5000',
  WEB_ORIGIN: 'http://localhost:5173',
  CCD_PLAYER_ACCOUNT: '4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG',
  CCD_PLAYER_SIGNING_KEY: 'a'.repeat(64),
  CCD_FACILITATOR_ACCOUNT: '39N2jBEw45qkKLwJ836R43t4nsSwkjUWyruF1jsSbE3b2thNdL',
  CCD_FACILITATOR_SIGNING_KEY: 'b'.repeat(64),
  CCD_PAYMENT_CAP_ATOMIC: '5000000',
  CCD_FACILITATOR_PORT: '8789',
  AGENT_URL: 'http://127.0.0.1:8788',
  // The two the age check requires. Its three *limits* are deliberately absent
  // here, so the defaults case below covers them.
  AGE_MINIMUM_YEARS: '18',
  AGE_IDENTITY_PROVIDERS: '0,1,2,3',
};

function withEnv(overrides: Environment): Environment {
  return { ...COMPLETE, ...overrides };
}

/** The settings, or a failure naming what went wrong instead. */
function settingsOf(env: Environment): Settings {
  const result = readSettings(env);
  if (result.outcome !== 'ok') {
    throw new Error(
      `expected settings, got problems: ${result.problems.map((p) => p.name).join()}`,
    );
  }
  return result.settings;
}

function problemsOf(env: Environment): readonly Problem[] {
  const result = readSettings(env);
  if (result.outcome !== 'invalid') {
    throw new Error('expected problems, got settings');
  }
  return result.problems;
}

describe('a complete environment', () => {
  it('reads every setting', () => {
    expect(settingsOf(COMPLETE)).toEqual({
      port: 8787,
      network: 'testnet',
      nodeAddress: 'grpc.testnet.concordium.com',
      nodePort: 20000,
      nodeTimeoutMs: 5000,
      webOrigin: 'http://localhost:5173',
      registryUrl: 'https://agent-registry-mcp.concordium.com/mcp',
      registryTimeoutMs: 15000,
      anchorFinalizationTimeoutMs: 60000,
      playerAccount: '4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG',
      playerSigningKey: 'a'.repeat(64),
      facilitatorAccount: '39N2jBEw45qkKLwJ836R43t4nsSwkjUWyruF1jsSbE3b2thNdL',
      facilitatorSigningKey: 'b'.repeat(64),
      paymentCapAtomic: '5000000',
      facilitatorPort: 8789,
      agentUrl: 'http://127.0.0.1:8788',
      ageMinimumYears: 18,
      ageIdentityProviders: [0, 1, 2, 3],
      ageAnchorTimeoutMs: 30000,
      ageMaxChecksInFlight: 8,
      ageSessionTtlMs: 900000,
    });
  });

  it('applies the defaults when the optional settings are absent', () => {
    const settings = settingsOf({
      CCD_NETWORK: 'testnet',
      CCD_NODE_ADDRESS: 'grpc.testnet.concordium.com',
      CCD_NODE_PORT: '20000',
      WEB_ORIGIN: 'http://localhost:5173',
      CCD_PLAYER_ACCOUNT: COMPLETE.CCD_PLAYER_ACCOUNT,
      CCD_PLAYER_SIGNING_KEY: COMPLETE.CCD_PLAYER_SIGNING_KEY,
      CCD_FACILITATOR_ACCOUNT: COMPLETE.CCD_FACILITATOR_ACCOUNT,
      CCD_FACILITATOR_SIGNING_KEY: COMPLETE.CCD_FACILITATOR_SIGNING_KEY,
      CCD_PAYMENT_CAP_ATOMIC: COMPLETE.CCD_PAYMENT_CAP_ATOMIC,
      AGENT_URL: COMPLETE.AGENT_URL,
      AGE_MINIMUM_YEARS: COMPLETE.AGE_MINIMUM_YEARS,
      AGE_IDENTITY_PROVIDERS: COMPLETE.AGE_IDENTITY_PROVIDERS,
    });

    expect(settings.port).toBe(8787);
    expect(settings.nodeTimeoutMs).toBe(5000);
    expect(settings.registryUrl).toBe('https://agent-registry-mcp.concordium.com/mcp');
    expect(settings.registryTimeoutMs).toBe(15000);
    // The same 60 s the facilitator waits for a settlement, because it is the
    // same wait on the same chain.
    expect(settings.anchorFinalizationTimeoutMs).toBe(60000);
    // The facilitator's port has a default; the agent's URL deliberately does
    // not. Where to find a service the server does not start is not something
    // to guess at.
    expect(settings.facilitatorPort).toBe(8789);
    // Every age-check limit falls back to a finite value. A missing limit must
    // never mean no limit: beginning a check spends a transaction fee, so an
    // unbounded fallback is the one that could empty the fee account.
    expect(settings.ageAnchorTimeoutMs).toBe(30000);
    expect(settings.ageMaxChecksInFlight).toBe(8);
    expect(settings.ageSessionTtlMs).toBe(900000);
  });

  it('takes the anchor deadline from the environment when it is given', () => {
    expect(
      settingsOf(withEnv({ CCD_ANCHOR_FINALIZATION_TIMEOUT_MS: '90000' }))
        .anchorFinalizationTimeoutMs,
    ).toBe(90000);
  });
});

describe('an environment that is wrong', () => {
  it('refuses when a required setting is missing', () => {
    const problems = problemsOf(withEnv({ CCD_NODE_ADDRESS: undefined }));

    expect(problems.map((problem) => problem.name)).toEqual(['CCD_NODE_ADDRESS']);
  });

  it('treats a setting of only whitespace as missing', () => {
    const problems = problemsOf(withEnv({ WEB_ORIGIN: '   ' }));

    expect(problems.map((problem) => problem.name)).toEqual(['WEB_ORIGIN']);
  });

  it.each([
    ['not-a-number', 'CCD_NODE_PORT'],
    ['0', 'CCD_NODE_PORT'],
    ['65536', 'CCD_NODE_PORT'],
    ['20000.5', 'CCD_NODE_PORT'],
  ])('refuses a port of %s', (value, name) => {
    expect(problemsOf(withEnv({ [name]: value })).map((p) => p.name)).toEqual([name]);
  });

  it('refuses a network nobody configured, so health can never name one', () => {
    const problems = problemsOf(withEnv({ CCD_NETWORK: 'mainnet' }));

    expect(problems.map((problem) => problem.name)).toEqual(['CCD_NETWORK']);
    expect(problems[0]?.expected).toContain('testnet');
  });

  it.each(['grpc://node.example.com', 'node.example.com/path', 'node example com'])(
    'refuses a node address of %s',
    (value) => {
      expect(problemsOf(withEnv({ CCD_NODE_ADDRESS: value })).map((p) => p.name)).toEqual([
        'CCD_NODE_ADDRESS',
      ]);
    },
  );

  it.each(['localhost:5173', 'http://localhost:5173/', 'not an origin'])(
    'refuses a web origin of %s',
    (value) => {
      expect(problemsOf(withEnv({ WEB_ORIGIN: value })).map((p) => p.name)).toEqual(['WEB_ORIGIN']);
    },
  );

  it.each([
    ['not a URL', 'nonsense'],
    ['plain http, which is refused', 'http://registry.example.com/mcp'],
  ])('refuses a registry URL that is %s', (_label, value) => {
    expect(problemsOf(withEnv({ CCD_REGISTRY_URL: value })).map((p) => p.name)).toEqual([
      'CCD_REGISTRY_URL',
    ]);
  });

  it('refuses a registry timeout that is not a number of milliseconds', () => {
    expect(problemsOf(withEnv({ CCD_REGISTRY_TIMEOUT_MS: 'soon' })).map((p) => p.name)).toEqual([
      'CCD_REGISTRY_TIMEOUT_MS',
    ]);
  });

  it.each([
    ['not a number', 'soon'],
    ['zero, which would wait for nothing', '0'],
    ['negative', '-1'],
    ['not whole', '1500.5'],
    ['longer than the five minutes allowed', '300001'],
  ])('refuses an anchor deadline that is %s', (_label, value) => {
    expect(
      problemsOf(withEnv({ CCD_ANCHOR_FINALIZATION_TIMEOUT_MS: value })).map((p) => p.name),
    ).toEqual(['CCD_ANCHOR_FINALIZATION_TIMEOUT_MS']);
  });

  it('names the anchor deadline without repeating what it was given', () => {
    const problems = problemsOf(
      withEnv({ CCD_ANCHOR_FINALIZATION_TIMEOUT_MS: 'nine thousand and one' }),
    );

    expect(problems).toHaveLength(1);
    expect(problems[0]?.name).toBe('CCD_ANCHOR_FINALIZATION_TIMEOUT_MS');
    expect(JSON.stringify(problems)).not.toContain('nine thousand');
  });

  it('names every missing setting at once, not only the first', () => {
    const problems = problemsOf({
      CCD_NODE_ADDRESS: 'grpc.testnet.concordium.com',
    });

    // Every required setting, and only the required ones: the three age-check
    // limits are absent here too and are *not* in this list, because each
    // falls back to a finite value rather than refusing to start.
    expect(problems.map((problem) => problem.name).sort()).toEqual([
      'AGENT_URL',
      'AGE_IDENTITY_PROVIDERS',
      'AGE_MINIMUM_YEARS',
      'CCD_FACILITATOR_ACCOUNT',
      'CCD_FACILITATOR_SIGNING_KEY',
      'CCD_NETWORK',
      'CCD_NODE_PORT',
      'CCD_PAYMENT_CAP_ATOMIC',
      'CCD_PLAYER_ACCOUNT',
      'CCD_PLAYER_SIGNING_KEY',
      'WEB_ORIGIN',
    ]);
  });
});

describe('a refusal never reports what a setting contained', () => {
  const SECRET = 'sk_live_51H8xqRtPzZ9mNvEaBcDeFgHiJkLmNoPq';

  it('has nowhere to put a value, by construction', () => {
    const problems = problemsOf(withEnv({ WEB_ORIGIN: SECRET }));

    expect(problems).toHaveLength(1);
    // The whole problem, serialised: name and expectation, nothing else.
    expect(Object.keys(problems[0] ?? {}).sort()).toEqual(['expected', 'name']);
    expect(JSON.stringify(problems)).not.toContain(SECRET);
  });

  it('is absent from what the server would print', () => {
    const problems = problemsOf(
      withEnv({ WEB_ORIGIN: SECRET, CCD_NETWORK: SECRET, CCD_NODE_PORT: SECRET }),
    );
    const printed = describeProblems(problems);

    expect(printed).not.toContain(SECRET);
    // It still says everything useful: which settings, and what they must be.
    expect(printed).toContain('WEB_ORIGIN');
    expect(printed).toContain('CCD_NETWORK');
    expect(printed).toContain('CCD_NODE_PORT');
    expect(printed).toContain('expected');
  });

  it('does not leak a value through a partial match either', () => {
    const problems = problemsOf(withEnv({ CCD_NODE_ADDRESS: `https://${SECRET}` }));
    const printed = describeProblems(problems);

    expect(printed).not.toContain(SECRET);
    expect(printed).not.toContain(SECRET.slice(0, 12));
  });
});

describe('the paying settings', () => {
  const NAMES = [
    'CCD_PLAYER_ACCOUNT',
    'CCD_PLAYER_SIGNING_KEY',
    'CCD_FACILITATOR_ACCOUNT',
    'CCD_FACILITATOR_SIGNING_KEY',
    'CCD_PAYMENT_CAP_ATOMIC',
  ] as const;

  it.each(NAMES)('refuses to start when %s is absent', (name) => {
    const problems = problemsOf(withEnv({ [name]: undefined }));

    expect(problems.map((problem) => problem.name)).toEqual([name]);
  });

  it.each(NAMES)('refuses to start when %s is present but empty', (name) => {
    const problems = problemsOf(withEnv({ [name]: '   ' }));

    expect(problems.map((problem) => problem.name)).toEqual([name]);
  });

  it('refuses an account that is not 50 base58 characters', () => {
    // Among the refused: a badge token address, which is a different and much
    // shorter thing. Pasting one here is the mistake worth catching.
    for (const wrong of ['JyP9USAPxy4jtXQMrtKT9', 'not base58 at all', '0'.repeat(50)]) {
      expect(problemsOf(withEnv({ CCD_PLAYER_ACCOUNT: wrong })).map((p) => p.name)).toEqual([
        'CCD_PLAYER_ACCOUNT',
      ]);
    }
  });

  it('refuses a signing key that is not 64 hex characters', () => {
    for (const wrong of ['a'.repeat(63), 'a'.repeat(65), `${'a'.repeat(62)}zz`]) {
      expect(problemsOf(withEnv({ CCD_PLAYER_SIGNING_KEY: wrong })).map((p) => p.name)).toEqual([
        'CCD_PLAYER_SIGNING_KEY',
      ]);
    }
  });

  it('accepts a signing key in either case', () => {
    expect(
      settingsOf(withEnv({ CCD_PLAYER_SIGNING_KEY: 'AbCd'.repeat(16) })).playerSigningKey,
    ).toBe('AbCd'.repeat(16));
  });

  it('refuses a cap that is not a whole number above zero', () => {
    for (const wrong of ['0', '0000', '-1', '1.5', '1e6', '5 000 000', '']) {
      expect(problemsOf(withEnv({ CCD_PAYMENT_CAP_ATOMIC: wrong })).map((p) => p.name)).toEqual([
        'CCD_PAYMENT_CAP_ATOMIC',
      ]);
    }
  });

  it('keeps the cap as text, so nothing does arithmetic on money', () => {
    expect(settingsOf(withEnv({ CCD_PAYMENT_CAP_ATOMIC: '100000000' })).paymentCapAtomic).toBe(
      '100000000',
    );
  });

  it('names every wrong paying setting in one attempt', () => {
    const problems = problemsOf(
      withEnv({
        CCD_PLAYER_ACCOUNT: 'too short',
        CCD_PLAYER_SIGNING_KEY: 'nope',
        CCD_FACILITATOR_ACCOUNT: undefined,
        CCD_FACILITATOR_SIGNING_KEY: 'nope',
        CCD_PAYMENT_CAP_ATOMIC: '0',
      }),
    );

    expect(problems.map((problem) => problem.name).sort()).toEqual([...NAMES].sort());
  });
});

describe('a signing key', () => {
  // Shaped like a real key, so a substring check is meaningful. Not one.
  const KEY = 'feed'.repeat(16);

  it('is absent from the problems when it is malformed', () => {
    const problems = problemsOf(withEnv({ CCD_PLAYER_SIGNING_KEY: `${KEY}trailing` }));

    expect(problems).toHaveLength(1);
    expect(Object.keys(problems[0] ?? {}).sort()).toEqual(['expected', 'name']);
    expect(JSON.stringify(problems)).not.toContain(KEY);
  });

  it('is absent from what the server would print', () => {
    const printed = describeProblems(
      problemsOf(
        withEnv({
          CCD_PLAYER_SIGNING_KEY: `${KEY}x`,
          CCD_FACILITATOR_SIGNING_KEY: `${KEY}y`,
        }),
      ),
    );

    expect(printed).not.toContain(KEY);
    // Not even a recognisable piece of it.
    expect(printed).not.toContain(KEY.slice(0, 16));
    // It still names what has to be fixed.
    expect(printed).toContain('CCD_PLAYER_SIGNING_KEY');
    expect(printed).toContain('CCD_FACILITATOR_SIGNING_KEY');
  });

  it('is absent from the startup line when the settings are good', () => {
    const settings = settingsOf(withEnv({ CCD_PLAYER_SIGNING_KEY: KEY }));

    // The closed list in startup.ts is the port and the network, so a key
    // cannot appear — this asserts it rather than trusting it.
    expect(startupLine(settings)).not.toContain(KEY);
    expect(startupLine(settings)).not.toContain(settings.playerAccount);
  });
});
