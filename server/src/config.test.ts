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

const COMPLETE: Environment = {
  PORT: '8787',
  CCD_NETWORK: 'testnet',
  CCD_NODE_ADDRESS: 'grpc.testnet.concordium.com',
  CCD_NODE_PORT: '20000',
  CCD_NODE_TIMEOUT_MS: '5000',
  WEB_ORIGIN: 'http://localhost:5173',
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
    });
  });

  it('applies the defaults when the optional settings are absent', () => {
    const settings = settingsOf({
      CCD_NETWORK: 'testnet',
      CCD_NODE_ADDRESS: 'grpc.testnet.concordium.com',
      CCD_NODE_PORT: '20000',
      WEB_ORIGIN: 'http://localhost:5173',
    });

    expect(settings.port).toBe(8787);
    expect(settings.nodeTimeoutMs).toBe(5000);
    expect(settings.registryUrl).toBe('https://agent-registry-mcp.concordium.com/mcp');
    expect(settings.registryTimeoutMs).toBe(15000);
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

  it('names all three missing settings at once, not only the first', () => {
    const problems = problemsOf({
      CCD_NODE_ADDRESS: 'grpc.testnet.concordium.com',
    });

    expect(problems.map((problem) => problem.name).sort()).toEqual([
      'CCD_NETWORK',
      'CCD_NODE_PORT',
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
