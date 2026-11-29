/**
 * The registry client's protocol handling, against a stubbed `fetch`.
 *
 * Nothing here touches the network. The point of these cases is that **every**
 * protocol surprise is an outage with a reason, never a throw and never a
 * verdict.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { createRegistryClient, type RegistrySettings } from './registry.js';

const SETTINGS: RegistrySettings = {
  registryUrl: 'https://registry.invalid/mcp',
  network: 'testnet',
  registryTimeoutMs: 5000,
};

const ADDRESS = 'JyP9USAPxy4jtXQMrtKT9';

/**
 * A badge report, as the registry returns it: JSON inside a JSON-RPC result.
 *
 * `echo` means "answer whatever id was asked", which is what a real server
 * does — so these cases do not depend on how the client numbers its requests.
 */
type ToolAnswer = { readonly echo: true; readonly payload: unknown };

function toolResponse(payload: unknown): ToolAnswer {
  return { echo: true, payload };
}

function envelopeFor(id: unknown, payload: unknown): Response {
  return new Response(
    JSON.stringify({
      jsonrpc: '2.0',
      id,
      result: { content: [{ type: 'text', text: JSON.stringify(payload) }] },
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );
}

/** The same, framed as an event stream. */
function streamFor(id: unknown, payload: unknown, lines: 1 | 2 = 1): Response {
  const message = JSON.stringify({
    jsonrpc: '2.0',
    id,
    result: { content: [{ type: 'text', text: JSON.stringify(payload) }] },
  });
  // Several `data:` lines are joined with a newline, so a server splits a
  // message between tokens — never inside a string, which would not survive
  // the join. Here: just after the first comma.
  const at = message.indexOf(',') + 1;
  const data =
    lines === 1
      ? `: a comment\n\nevent: ping\ndata: {}\n\ndata: ${message}\n\n`
      : `data: ${message.slice(0, at)}\ndata: ${message.slice(at)}\n\n`;
  return new Response(data, { status: 200, headers: { 'content-type': 'text/event-stream' } });
}

function initializeResponse(
  headers: Record<string, string> = {},
  version = '2024-11-05',
): Response {
  return new Response(
    JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      result: { protocolVersion: version, serverInfo: { name: 'registry', version: '0.1.0' } },
    }),
    { status: 200, headers: { 'content-type': 'application/json', ...headers } },
  );
}

/** Replace `fetch` with a queue of answers, recording what was sent. */
function stubFetch(answers: readonly (Response | Error | ToolAnswer)[]): {
  readonly calls: RequestInit[];
} {
  const calls: RequestInit[] = [];
  let next = 0;
  vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
    calls.push(init);
    const answer = answers[Math.min(next, answers.length - 1)] ?? new Error('no answer queued');
    next += 1;
    if (answer instanceof Error) {
      return Promise.reject(answer);
    }
    if (answer instanceof Response) {
      return Promise.resolve(answer.clone());
    }
    const asked = JSON.parse(bodyOf(init)) as { readonly id?: unknown };
    return Promise.resolve(envelopeFor(asked.id, answer.payload));
  });
  return { calls };
}

function headerOf(init: RequestInit | undefined, name: string): string | undefined {
  const headers = (init?.headers ?? {}) as Record<string, string>;
  return headers[name];
}

/** The body this client always sends: a JSON string. */
function bodyOf(init: RequestInit | undefined): string {
  return typeof init?.body === 'string' ? init.body : '';
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('the handshake', () => {
  it('initializes, says it is initialized, then calls the tool', async () => {
    const { calls } = stubFetch([
      initializeResponse(),
      new Response('', { status: 202 }),
      toolResponse({ badge_valid: true }),
    ]);

    const answer = await createRegistryClient(SETTINGS).checkBadge(ADDRESS);

    expect(answer).toEqual({ ok: true, payload: { badge_valid: true } });
    const methods = calls.map((call) => JSON.parse(bodyOf(call)) as { method?: string });
    expect(methods.map((m) => m.method)).toEqual([
      'initialize',
      'notifications/initialized',
      'tools/call',
    ]);
  });

  it('shakes hands once, not per verification', async () => {
    const { calls } = stubFetch([
      initializeResponse(),
      new Response('', { status: 202 }),
      toolResponse({ badge_valid: true }),
      toolResponse({ badge_valid: true }),
    ]);
    const client = createRegistryClient(SETTINGS);

    await client.checkBadge(ADDRESS);
    await client.checkBadge(ADDRESS);

    const initializes = calls.filter((call) => bodyOf(call).includes('"method":"initialize"'));
    expect(initializes).toHaveLength(1);
  });

  it('is an outage when the registry will not start a conversation', async () => {
    stubFetch([new Response('no', { status: 500 })]);

    const answer = await createRegistryClient(SETTINGS).checkBadge(ADDRESS);

    expect(answer).toEqual({
      ok: false,
      reason: 'the agent registry would not start a conversation',
    });
  });
});

describe('the session id', () => {
  it('is sent on later requests when one was issued', async () => {
    const { calls } = stubFetch([
      initializeResponse({ 'mcp-session-id': 'session-abc' }),
      new Response('', { status: 202 }),
      toolResponse({ badge_valid: true }),
    ]);

    await createRegistryClient(SETTINGS).checkBadge(ADDRESS);

    expect(headerOf(calls[0], 'mcp-session-id')).toBeUndefined();
    expect(headerOf(calls[2], 'mcp-session-id')).toBe('session-abc');
  });

  it('is not invented when none was issued', async () => {
    const { calls } = stubFetch([
      initializeResponse(),
      new Response('', { status: 202 }),
      toolResponse({ badge_valid: true }),
    ]);

    await createRegistryClient(SETTINGS).checkBadge(ADDRESS);

    expect(headerOf(calls[2], 'mcp-session-id')).toBeUndefined();
  });
});

describe('the protocol version', () => {
  it('declares what the registry negotiated, not what was asked for', async () => {
    const { calls } = stubFetch([
      initializeResponse({}, '2024-11-05'),
      new Response('', { status: 202 }),
      toolResponse({ badge_valid: true }),
    ]);

    await createRegistryClient(SETTINGS).checkBadge(ADDRESS);

    const asked = JSON.parse(bodyOf(calls[0])) as { params: { protocolVersion: string } };
    expect(asked.params.protocolVersion).toBe('2025-06-18');
    // Negotiated down, and followed rather than contradicted.
    expect(headerOf(calls[2], 'mcp-protocol-version')).toBe('2024-11-05');
  });
});

describe('either response framing', () => {
  it('reads a JSON body', async () => {
    stubFetch([
      initializeResponse(),
      new Response('', { status: 202 }),
      toolResponse({ badge_valid: true }),
    ]);

    await expect(createRegistryClient(SETTINGS).checkBadge(ADDRESS)).resolves.toEqual({
      ok: true,
      payload: { badge_valid: true },
    });
  });

  it('reads an event stream, including one with other events first', async () => {
    // The tool call is the client's second numbered request.
    stubFetch([
      initializeResponse(),
      new Response('', { status: 202 }),
      streamFor(2, { badge_valid: false }),
    ]);

    await expect(createRegistryClient(SETTINGS).checkBadge(ADDRESS)).resolves.toEqual({
      ok: true,
      payload: { badge_valid: false },
    });
  });

  it('reads an event stream whose message spans several data lines', async () => {
    stubFetch([
      initializeResponse(),
      new Response('', { status: 202 }),
      streamFor(2, { badge_valid: true }, 2),
    ]);

    // Joined with a newline, which JSON tolerates inside the document.
    await expect(createRegistryClient(SETTINGS).checkBadge(ADDRESS)).resolves.toEqual({
      ok: true,
      payload: { badge_valid: true },
    });
  });
});

describe('every protocol surprise is an outage, never a throw or a verdict', () => {
  const outage = (reason: string) => ({ ok: false, reason });

  it.each([
    [
      'a JSON-RPC error member',
      new Response(JSON.stringify({ jsonrpc: '2.0', id: 2, error: { message: 'nope' } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
      'the agent registry answered with something unexpected',
    ],
    [
      'an id that does not match the request',
      new Response(
        JSON.stringify({ jsonrpc: '2.0', id: 999, result: { content: [{ text: '{}' }] } }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
      'the agent registry answered with something unexpected',
    ],
    [
      'a result with no content',
      new Response(JSON.stringify({ jsonrpc: '2.0', id: 2, result: {} }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
      'the agent registry answered with something unexpected',
    ],
    [
      'prose instead of JSON, at 200',
      new Response('config error: `1484` is neither a token address nor an account address', {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
      'the agent registry answered with something unexpected',
    ],
    [
      'a payload that is prose inside a valid envelope',
      new Response(
        JSON.stringify({ jsonrpc: '2.0', id: 2, result: { content: [{ text: 'not json' }] } }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
      'the agent registry answered with something unexpected',
    ],
    [
      'an unparseable event stream',
      new Response('data: {oh dear\n\n', {
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
      }),
      'the agent registry answered with something unexpected',
    ],
    ['a 503', new Response('busy', { status: 503 }), 'the agent registry could not be reached'],
  ])('reports %s as an outage', async (_label, response, reason) => {
    stubFetch([initializeResponse(), new Response('', { status: 202 }), response]);

    await expect(createRegistryClient(SETTINGS).checkBadge(ADDRESS)).resolves.toEqual(
      outage(reason),
    );
  });

  it('reports a rejecting fetch as an outage rather than throwing', async () => {
    stubFetch([new Error('getaddrinfo ENOTFOUND registry.invalid')]);

    await expect(createRegistryClient(SETTINGS).checkBadge(ADDRESS)).resolves.toEqual(
      outage('the agent registry could not be reached'),
    );
  });

  it('gives up when the registry is slower than we will wait', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', () => new Promise<Response>(() => undefined));

    const pending = createRegistryClient(SETTINGS).checkBadge(ADDRESS);
    await vi.advanceTimersByTimeAsync(5000);

    await expect(pending).resolves.toEqual(outage('the agent registry did not answer in time'));
  });
});

describe('a dropped session', () => {
  it('shakes hands again once and asks once more', async () => {
    const { calls } = stubFetch([
      initializeResponse({ 'mcp-session-id': 'first' }),
      new Response('', { status: 202 }),
      new Response('gone', { status: 404 }),
      initializeResponse({ 'mcp-session-id': 'second' }),
      new Response('', { status: 202 }),
      toolResponse({ badge_valid: true }),
    ]);

    const answer = await createRegistryClient(SETTINGS).checkBadge(ADDRESS);

    expect(answer).toEqual({ ok: true, payload: { badge_valid: true } });
    const initializes = calls.filter((call) => bodyOf(call).includes('"method":"initialize"'));
    expect(initializes).toHaveLength(2);
    // The retried call carries the new session.
    expect(headerOf(calls[5], 'mcp-session-id')).toBe('second');
  });

  it('gives up as an outage when it happens twice', async () => {
    stubFetch([
      initializeResponse(),
      new Response('', { status: 202 }),
      new Response('gone', { status: 404 }),
      initializeResponse(),
      new Response('', { status: 202 }),
      new Response('gone again', { status: 404 }),
    ]);

    const answer = await createRegistryClient(SETTINGS).checkBadge(ADDRESS);

    expect(answer).toEqual({
      ok: false,
      reason: 'the agent registry answered with something unexpected',
    });
  });
});
