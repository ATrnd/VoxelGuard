/**
 * The verification port, against a stubbed `fetch`.
 *
 * Nothing here touches the network. Two things are under test: that a reply is
 * believed only when it is shaped like a result, and that every way of not
 * getting one is an outage rather than a verdict or a throw.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  toAgentId,
  toAgentTokenId,
  UNESTABLISHED_ROLE,
  type Agent,
  type VerificationResult,
} from '../game/index';

import { asVerificationResult, createVerificationPort } from './verification';

const SETTINGS = { serverUrl: 'http://127.0.0.1:8787', timeoutMs: 5000 } as const;
const ADDRESS = 'JyP9USAPxy4jtXQMrtKT9';

function anAgent(claimed: string | null = ADDRESS): Agent {
  return {
    id: toAgentId('agent-legit'),
    displayName: 'Marketa the merchant',
    claimedService: 'market data report',
    claimedTokenId: claimed === null ? null : toAgentTokenId(claimed),
    roleKnowledge: UNESTABLISHED_ROLE,
  };
}

const PASSED = {
  outcome: 'passed',
  role: 'legit',
  tokenId: '1309',
  checks: [{ name: 'hash_matches_on_chain', passed: true }],
  issues: [],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

/** Replace `fetch`, recording what was asked. */
function stubFetch(answer: Response | Error): { readonly calls: RequestInit[] } {
  const calls: RequestInit[] = [];
  vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
    calls.push(init);
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer.clone());
  });
  return { calls };
}

function bodyOf(init: RequestInit | undefined): string {
  return typeof init?.body === 'string' ? init.body : '';
}

let errors: string[];

beforeEach(() => {
  errors = [];
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    errors.push(args.map(String).join(' '));
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('believing a reply only when it is shaped like one', () => {
  it('accepts a passed verdict with its checks and the agent it names', () => {
    expect(asVerificationResult(PASSED)).toEqual({
      outcome: 'passed',
      role: 'legit',
      tokenId: '1309',
      checks: [{ name: 'hash_matches_on_chain', passed: true }],
      issues: [],
    });
  });

  it.each(['villain', 'stranger'])('accepts a failed verdict revealing %s', (role) => {
    const result = asVerificationResult({
      outcome: 'failed',
      role,
      tokenId: '1484',
      checks: [{ name: 'hash_matches_on_chain', passed: false }],
      issues: [{ field: 'metadata_hash', severity: 'error', message: 'does not match' }],
    });

    expect(result).toMatchObject({ outcome: 'failed', role, tokenId: '1484' });
  });

  it('takes a verdict that names nobody as naming nobody', () => {
    const result = asVerificationResult({ ...PASSED, tokenId: null });

    expect(result).toMatchObject({ outcome: 'passed', tokenId: null });
  });

  it('reads a verdict from a server too old to name an agent', () => {
    // An older server simply does not send the field. That is an ordinary
    // thing and not a reply we refuse — an id is not what makes a verdict
    // usable, so a missing one reads as "nobody was named".
    const withoutTheField = {
      outcome: PASSED.outcome,
      role: PASSED.role,
      checks: PASSED.checks,
      issues: PASSED.issues,
    };

    expect(asVerificationResult(withoutTheField)).toMatchObject({
      outcome: 'passed',
      tokenId: null,
    });
  });

  it('accepts an unavailable answer', () => {
    expect(asVerificationResult({ outcome: 'unavailable', reason: 'the node was down' })).toEqual({
      outcome: 'unavailable',
      reason: 'the node was down',
    });
  });

  it.each([
    ['not an object', 'hello'],
    ['null', null],
    ['an array', []],
    ['an unknown outcome', { outcome: 'maybe', role: 'legit', checks: [], issues: [] }],
    ['no outcome at all', { role: 'legit', checks: [], issues: [] }],
    [
      'passed with a role other than legit',
      { outcome: 'passed', role: 'villain', checks: [], issues: [] },
    ],
    ['failed revealing legit', { outcome: 'failed', role: 'legit', checks: [], issues: [] }],
    ['a verdict with no role', { outcome: 'passed', checks: [], issues: [] }],
    ['unavailable carrying a role', { outcome: 'unavailable', reason: 'down', role: 'legit' }],
    // An outage that names an agent is refused for the same reason as one
    // carrying a role: there must be nothing in it to work an identity out of.
    ['unavailable naming an agent', { outcome: 'unavailable', reason: 'down', tokenId: '1309' }],
    [
      'unavailable naming nobody, explicitly',
      { outcome: 'unavailable', reason: 'down', tokenId: null },
    ],
    ['unavailable with no reason', { outcome: 'unavailable' }],
    [
      'a verdict whose named agent is not text',
      { outcome: 'passed', role: 'legit', tokenId: 1309, checks: [], issues: [] },
    ],
    [
      'checks that are not an array',
      { outcome: 'passed', role: 'legit', checks: 'all', issues: [] },
    ],
    [
      'a check without a name',
      { outcome: 'passed', role: 'legit', checks: [{ passed: true }], issues: [] },
    ],
    [
      'a check whose pass is not a boolean',
      { outcome: 'passed', role: 'legit', checks: [{ name: 'x', passed: 'yes' }], issues: [] },
    ],
    [
      'an issue missing its message',
      {
        outcome: 'failed',
        role: 'villain',
        checks: [],
        issues: [{ field: 'f', severity: 'error' }],
      },
    ],
  ])('refuses %s', (_label, body) => {
    expect(asVerificationResult(body)).toBeNull();
  });

  it('ignores an unknown extra field, so a newer server stays compatible', () => {
    const result = asVerificationResult({ ...PASSED, somethingNew: { added: 'later' } });

    expect(result).toMatchObject({ outcome: 'passed', role: 'legit' });
  });

  it('never repairs a contradiction into a verdict', () => {
    // The game's types make this unrepresentable; accepting it would import the
    // contradiction rather than refuse it.
    expect(
      asVerificationResult({ outcome: 'passed', role: 'villain', checks: [], issues: [] }),
    ).toBeNull();
    expect(
      asVerificationResult({ outcome: 'failed', role: 'legit', checks: [], issues: [] }),
    ).toBeNull();
  });
});

describe('what is sent', () => {
  it('sends the claimed token and nothing else', async () => {
    const { calls } = stubFetch(jsonResponse(PASSED));

    await createVerificationPort(SETTINGS).verify(anAgent());

    expect(JSON.parse(bodyOf(calls[0])) as unknown).toEqual({ claimedToken: ADDRESS });
  });

  it('keeps everything else about the agent in the browser', async () => {
    const { calls } = stubFetch(jsonResponse(PASSED));

    await createVerificationPort(SETTINGS).verify(anAgent());

    const sent = bodyOf(calls[0]);
    expect(sent).not.toContain('Marketa');
    expect(sent).not.toContain('agent-legit');
    expect(sent).not.toContain('market data report');
    // And nothing that could look like the asker supplying the answer.
    expect(sent).not.toContain('role');
    expect(sent).not.toContain('outcome');
  });

  it('sends null for an agent that claims no token', async () => {
    const { calls } = stubFetch(
      jsonResponse({ outcome: 'failed', role: 'stranger', checks: [], issues: [] }),
    );

    const result = await createVerificationPort(SETTINGS).verify(anAgent(null));

    expect(JSON.parse(bodyOf(calls[0])) as unknown).toEqual({ claimedToken: null });
    expect(result).toMatchObject({ outcome: 'failed', role: 'stranger' });
  });

  it('posts to the configured server', async () => {
    vi.stubGlobal('fetch', (url: string) => {
      expect(url).toBe('http://127.0.0.1:8787/verify');
      return Promise.resolve(jsonResponse(PASSED));
    });

    await createVerificationPort(SETTINGS).verify(anAgent());
  });
});

describe('a verdict that arrives', () => {
  it('comes through unchanged, checks and issues included', async () => {
    const villain = {
      outcome: 'failed',
      role: 'villain',
      tokenId: '1484',
      checks: [
        { name: 'on_chain_agent_found', passed: true },
        { name: 'hash_matches_on_chain', passed: false },
      ],
      issues: [{ field: 'metadata_hash', severity: 'error', message: 'does not match' }],
    };
    stubFetch(jsonResponse(villain));

    const result = await createVerificationPort(SETTINGS).verify(anAgent());

    expect(result).toEqual(villain);
  });
});

describe('every way of not getting an answer is an outage', () => {
  const reasonOf = (result: VerificationResult): string =>
    result.outcome === 'unavailable' ? result.reason : `UNEXPECTED ${result.outcome}`;

  it('reports nothing listening as unreachable', async () => {
    stubFetch(new TypeError('Failed to fetch'));

    const result = await createVerificationPort(SETTINGS).verify(anAgent());

    expect(reasonOf(result)).toBe('the verification service could not be reached');
    expect(result).not.toHaveProperty('role');
  });

  it('reports a timeout as a timeout', async () => {
    const timeout = new Error('The operation timed out');
    timeout.name = 'TimeoutError';
    stubFetch(timeout);

    const result = await createVerificationPort(SETTINGS).verify(anAgent());

    expect(reasonOf(result)).toBe('the verification service did not answer in time');
  });

  it('gives up on a server that never answers, rather than waiting forever', async () => {
    // A `fetch` that only settles when the signal aborts — which is what a
    // server that accepted the connection and then went quiet looks like.
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => {
          const aborted = new Error('aborted');
          aborted.name = 'TimeoutError';
          reject(aborted);
        });
      });
    });

    // A real but tiny timeout: `AbortSignal.timeout` is native, so this proves
    // the signal is actually wired rather than merely passed.
    const result = await createVerificationPort({ ...SETTINGS, timeoutMs: 20 }).verify(anAgent());

    expect(result).toEqual({
      outcome: 'unavailable',
      reason: 'the verification service did not answer in time',
    });
  });

  it.each([
    [500, 'the verification service reported a problem'],
    [404, 'the verification service reported a problem'],
    [503, 'the verification service reported a problem'],
  ])('reports a %s as a problem', async (status, reason) => {
    stubFetch(jsonResponse({ error: 'something went wrong' }, status));

    const result = await createVerificationPort(SETTINGS).verify(anAgent());

    expect(reasonOf(result)).toBe(reason);
  });

  it('reports a body that is not JSON as unexpected', async () => {
    stubFetch(new Response('<html>oh dear</html>', { status: 200 }));

    const result = await createVerificationPort(SETTINGS).verify(anAgent());

    expect(reasonOf(result)).toBe('the verification service answered with something unexpected');
  });

  it('reports a reply that fails validation as unexpected', async () => {
    stubFetch(jsonResponse({ outcome: 'passed', role: 'villain' }));

    const result = await createVerificationPort(SETTINGS).verify(anAgent());

    expect(reasonOf(result)).toBe('the verification service answered with something unexpected');
    expect(result).not.toHaveProperty('role');
  });

  it('never throws, whatever happens', async () => {
    stubFetch(new Error('something nobody predicted'));

    await expect(createVerificationPort(SETTINGS).verify(anAgent())).resolves.toMatchObject({
      outcome: 'unavailable',
    });
  });
});

describe('a request we got wrong', () => {
  it('is an outage to the game and a loud report to the developer', async () => {
    stubFetch(
      jsonResponse({ error: 'the request may contain only claimedToken; unexpected: role' }, 400),
    );

    const result = await createVerificationPort(SETTINGS).verify(anAgent());

    expect(result).toMatchObject({
      outcome: 'unavailable',
      reason: 'the verification request was rejected',
    });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('rejected by the server (400)');
    // The server's own words, so the mistake is obvious.
    expect(errors[0]).toContain('unexpected: role');
  });

  it('is distinguishable from an ordinary outage', async () => {
    stubFetch(new TypeError('Failed to fetch'));

    await createVerificationPort(SETTINGS).verify(anAgent());

    // Nothing was reported: an unreachable service is not our bug.
    expect(errors).toEqual([]);
  });

  it('reports nothing about how the browser is configured', async () => {
    stubFetch(jsonResponse({ error: 'claimedToken is not a badge token address' }, 400));

    await createVerificationPort(SETTINGS).verify(anAgent());

    expect(errors[0]).not.toContain('127.0.0.1');
    expect(errors[0]).not.toContain('8787');
  });
});
