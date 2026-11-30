import { describe, expect, it } from 'vitest';

import { describeProblems, type Environment, readSettings } from './config.js';

/**
 * The agent's settings.
 *
 * Every required setting is probed absent *and* malformed, because those are
 * different mistakes with the same consequence, and a reader fixing one wants
 * to be told which they made.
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

/** `COMPLETE` with one name removed. */
function without(name: string): Environment {
  const rest: Record<string, string | undefined> = { ...COMPLETE };
  delete rest[name];
  return rest;
}

/** `COMPLETE` with one name replaced. */
function withValue(name: string, value: string): Environment {
  return { ...COMPLETE, [name]: value };
}

/** The names a refusal complained about. */
function rejected(env: Environment): readonly string[] {
  const result = readSettings(env);
  return result.outcome === 'invalid' ? result.problems.map((problem) => problem.name) : [];
}

describe('a complete environment', () => {
  it('is accepted', () => {
    const result = readSettings(COMPLETE);
    expect(result.outcome).toBe('ok');
  });

  it('is read into the settings the agent runs on', () => {
    const result = readSettings(COMPLETE);
    if (result.outcome !== 'ok') {
      throw new Error('expected the complete environment to be accepted');
    }
    expect(result.settings).toEqual({
      port: 8788,
      tokenId: '1309',
      agentUrl: 'http://127.0.0.1:8788',
      facilitatorUrl: 'http://127.0.0.1:8789',
      network: 'testnet',
      nodeAddress: 'grpc.testnet.concordium.com',
      nodePort: 20000,
      nodeTimeoutMs: 5000,
      registryUrl: 'https://registry.example.com/mcp',
      registryTimeoutMs: 15000,
      summaryTimeoutMs: 10000,
    });
  });
});

describe('the settings with no default', () => {
  const REQUIRED = [
    'AGENT_TOKEN_ID',
    'AGENT_URL',
    'AGENT_FACILITATOR_URL',
    'CCD_NETWORK',
    'CCD_NODE_ADDRESS',
    'CCD_NODE_PORT',
  ];

  for (const name of REQUIRED) {
    it(`refuses to run without ${name}`, () => {
      expect(rejected(without(name))).toContain(name);
    });

    it(`counts ${name} present but blank as absent`, () => {
      expect(rejected(withValue(name, '   '))).toContain(name);
    });
  }

  it('names every missing setting at once, not just the first', () => {
    const names = rejected({});
    for (const name of REQUIRED) {
      expect(names).toContain(name);
    }
  });
});

describe('the settings with a default', () => {
  const OPTIONAL = [
    ['AGENT_PORT', 8788],
    ['CCD_NODE_TIMEOUT_MS', 5000],
    ['AGENT_SUMMARY_TIMEOUT_MS', 10000],
  ] as const;

  for (const [name] of OPTIONAL) {
    it(`runs without ${name}`, () => {
      expect(readSettings(without(name)).outcome).toBe('ok');
    });
  }

  it('runs without CCD_REGISTRY_URL', () => {
    expect(readSettings(without('CCD_REGISTRY_URL')).outcome).toBe('ok');
  });

  it('runs without CCD_REGISTRY_TIMEOUT_MS', () => {
    expect(readSettings(without('CCD_REGISTRY_TIMEOUT_MS')).outcome).toBe('ok');
  });

  it('falls back to the documented default rather than to nothing', () => {
    const result = readSettings(without('AGENT_SUMMARY_TIMEOUT_MS'));
    if (result.outcome !== 'ok') {
      throw new Error('expected an absent optional setting to be accepted');
    }
    expect(result.settings.summaryTimeoutMs).toBe(10000);
  });

  it('still refuses a default-carrying setting that is present and malformed', () => {
    // An absent optional setting is fine; a nonsense one is a typo, and
    // silently using the default would hide it.
    expect(rejected(withValue('AGENT_PORT', 'eight thousand'))).toContain('AGENT_PORT');
    expect(rejected(withValue('AGENT_SUMMARY_TIMEOUT_MS', '-1'))).toContain(
      'AGENT_SUMMARY_TIMEOUT_MS',
    );
  });
});

describe('a malformed setting', () => {
  const MALFORMED: readonly (readonly [string, string])[] = [
    ['AGENT_PORT', '0'],
    ['AGENT_PORT', '70000'],
    ['AGENT_PORT', '8788.5'],
    ['AGENT_TOKEN_ID', 'thirteen-oh-nine'],
    ['AGENT_TOKEN_ID', '-1309'],
    ['AGENT_TOKEN_ID', '13.09'],
    ['AGENT_URL', 'not-a-url'],
    ['AGENT_URL', 'http://127.0.0.1:8788/'],
    ['AGENT_URL', 'http://127.0.0.1:8788/report'],
    ['AGENT_FACILITATOR_URL', 'https://127.0.0.1:8789'],
    ['CCD_NETWORK', 'mainnet'],
    ['CCD_NODE_ADDRESS', 'https://grpc.testnet.concordium.com'],
    ['CCD_NODE_ADDRESS', 'grpc.testnet.concordium.com/path'],
    ['CCD_NODE_PORT', 'twenty thousand'],
    ['CCD_NODE_TIMEOUT_MS', '0'],
    ['CCD_NODE_TIMEOUT_MS', '600000'],
    ['CCD_REGISTRY_URL', 'http://registry.example.com/mcp'],
    ['CCD_REGISTRY_TIMEOUT_MS', 'fifteen seconds'],
  ];

  for (const [name, value] of MALFORMED) {
    it(`refuses ${name} when it is nonsense`, () => {
      expect(rejected(withValue(name, value))).toContain(name);
    });
  }

  it('accepts exponent notation, because it is the same whole number', () => {
    // Measured rather than assumed: `Number('1e4')` is 10000, an integer in
    // range, so it is accepted. Worth pinning — it looks like it should be
    // rejected, and a reader who assumes it is would be writing a check that
    // never fires. The same holds for surrounding whitespace, which is trimmed.
    const result = readSettings(withValue('CCD_REGISTRY_TIMEOUT_MS', '1e4'));
    if (result.outcome !== 'ok') {
      throw new Error('expected exponent notation to be read as a whole number');
    }
    expect(result.settings.registryTimeoutMs).toBe(10000);
  });
});

describe('the agent is not reachable from off the machine', () => {
  it('refuses a URL pointing anywhere but loopback', () => {
    // A payment conversation on a network is a different thing from three
    // processes on one machine, and this setting is where that would start.
    expect(rejected(withValue('AGENT_URL', 'http://10.0.0.7:8788'))).toContain('AGENT_URL');
    expect(rejected(withValue('AGENT_FACILITATOR_URL', 'http://example.com:8789'))).toContain(
      'AGENT_FACILITATOR_URL',
    );
  });

  it('accepts localhost as well as 127.0.0.1', () => {
    expect(readSettings(withValue('AGENT_URL', 'http://localhost:8788')).outcome).toBe('ok');
  });
});

describe('the agent holds no Concordium key', () => {
  it('has nowhere to put an account or a signing key', () => {
    const result = readSettings({
      ...COMPLETE,
      CCD_PLAYER_ACCOUNT: '4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG',
      CCD_PLAYER_SIGNING_KEY: 'a'.repeat(64),
      CCD_FACILITATOR_SIGNING_KEY: 'b'.repeat(64),
    });
    if (result.outcome !== 'ok') {
      throw new Error('expected the extra names to be ignored, not rejected');
    }
    // Offered a key, the settings have no field it could land in. The merchant
    // role signs nothing, and this is what keeps that true by construction.
    const asText = JSON.stringify(result.settings);
    expect(asText).not.toContain('a'.repeat(64));
    expect(asText).not.toContain('b'.repeat(64));
    expect(asText).not.toContain('4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG');
  });
});

describe('a refusal', () => {
  it('names the settings it rejected', () => {
    const text = describeProblems([
      { name: 'AGENT_TOKEN_ID', expected: 'a whole number' },
      { name: 'AGENT_URL', expected: 'a loopback http URL' },
    ]);
    expect(text).toContain('AGENT_TOKEN_ID');
    expect(text).toContain('AGENT_URL');
    expect(text).toContain('2 setting(s)');
  });

  it('never carries a value, because a problem has nowhere to hold one', () => {
    // The failing direction: a real-shaped secret is put in the environment and
    // the refusal is searched for it. A `Problem` has a name and an
    // expectation, so this cannot be made to fail by carelessness downstream —
    // only by adding a field.
    const secret = 'c'.repeat(64);
    const result = readSettings({
      ...COMPLETE,
      AGENT_TOKEN_ID: secret,
      AGENT_URL: `http://127.0.0.1:8788/${secret}`,
    });
    if (result.outcome !== 'invalid') {
      throw new Error('expected a malformed environment to be refused');
    }
    const text = describeProblems(result.problems);
    expect(text).not.toContain(secret);
    expect(JSON.stringify(result.problems)).not.toContain(secret);
  });
});

describe('the Anthropic API key', () => {
  /** A real-shaped key. A placeholder: nothing here is a working key. */
  const KEY = 'sk-ant-notarealkey-000000000000000000000000';

  it('is optional — the agent starts without one', () => {
    // No key means no summary, and a report without a summary is complete. An
    // absent key is a configuration choice, not a reason to refuse to start.
    expect(readSettings(COMPLETE).outcome).toBe('ok');
    expect(rejected(COMPLETE)).not.toContain('ANTHROPIC_API_KEY');
  });

  it('leaves the setting absent when no key is given', () => {
    const result = readSettings(COMPLETE);
    if (result.outcome !== 'ok') {
      throw new Error('expected the complete environment to be accepted');
    }
    expect(result.settings.anthropicApiKey).toBeUndefined();
  });

  it('is carried when one is given', () => {
    const result = readSettings(withValue('ANTHROPIC_API_KEY', KEY));
    if (result.outcome !== 'ok') {
      throw new Error('expected a configured key to be accepted');
    }
    expect(result.settings.anthropicApiKey).toBe(KEY);
  });

  it.each(['', '   ', '\n'])('treats %o as no key at all', (blank) => {
    const result = readSettings(withValue('ANTHROPIC_API_KEY', blank));
    if (result.outcome !== 'ok') {
      throw new Error('expected a blank key to be accepted as absent');
    }
    // Blank rather than absent is the shape a half-finished `.env` has. It must
    // mean no summary, not an empty key handed to the SDK.
    expect(result.settings.anthropicApiKey).toBeUndefined();
  });

  it('is never named in a refusal, even when something else is wrong', () => {
    // The failing direction: a key is configured, something unrelated is
    // broken, and the refusal is searched for the key.
    const result = readSettings({
      ...withValue('ANTHROPIC_API_KEY', KEY),
      CCD_NODE_PORT: 'not-a-port',
    });
    if (result.outcome !== 'invalid') {
      throw new Error('expected a malformed environment to be refused');
    }
    const text = describeProblems(result.problems);
    expect(text).not.toContain(KEY);
    expect(JSON.stringify(result.problems)).not.toContain(KEY);
    expect(result.problems.map((problem) => problem.name)).toEqual(['CCD_NODE_PORT']);
  });
});
