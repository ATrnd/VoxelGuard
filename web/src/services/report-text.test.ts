/**
 * Reading a bought report's text, and the one thing this port decides.
 *
 * Everything else about a delivery is settled by the time a handle exists: the
 * report was bought at payment time and the server already holds it. What is
 * left is a `GET` that must answer with a value however badly it goes, and a
 * judgement about whether a handle is one we will fetch at all.
 *
 * `fetch` is replaced rather than a server started. The real socket work is the
 * server's own route tests; what the browser does with an answer is here.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { createReportTextPort, isOwnServerHandle } from './report-text';

const SETTINGS = { serverUrl: 'http://127.0.0.1:8787', timeoutMs: 5000 };
const HANDLE = 'http://127.0.0.1:8787/delivery/view?delivery=ord_7Q2XK9';
const REPORT = '# Market data report\n\nEUDemo is trading sideways.\n';

function serving(body: string, status = 200): typeof fetch {
  return vi.fn(() =>
    Promise.resolve(new Response(body, { status, headers: { 'content-type': 'text/markdown' } })),
  );
}

/** A fetch that must not happen. Any call is the failure being tested for. */
function neverFetches(): typeof fetch {
  return vi.fn(() => {
    throw new Error('fetch was attempted');
  });
}

function throwing(error: Error): typeof fetch {
  return vi.fn(() => Promise.reject(error));
}

function timeoutError(): Error {
  const error = new Error('timed out');
  error.name = 'TimeoutError';
  return error;
}

function portWith(fetcher: typeof fetch) {
  vi.stubGlobal('fetch', fetcher);
  return createReportTextPort(SETTINGS);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('a report the server serves', () => {
  it('comes back as its markdown, unaltered', async () => {
    const port = portWith(serving(REPORT));

    await expect(port.read(HANDLE)).resolves.toEqual({ markdown: REPORT });
  });

  it('is asked for with a GET and no body', async () => {
    const fetcher = serving(REPORT);
    await portWith(fetcher).read(HANDLE);

    const [url, init] = vi.mocked(fetcher).mock.calls[0] ?? [];
    expect(url).toBe(HANDLE);
    expect(init?.method).toBe('GET');
    expect(init?.body).toBeUndefined();
  });

  it('is never parsed as JSON, so a report that looks like markup stays text', async () => {
    const hostile = '<script>alert(1)</script>\n\n# Still a report\n';
    const port = portWith(serving(hostile));

    await expect(port.read(HANDLE)).resolves.toEqual({ markdown: hostile });
  });
});

describe('a report that does not arrive', () => {
  it('is a failure, not an exception, when the server answers badly', async () => {
    const port = portWith(serving('nope', 500));

    await expect(port.read(HANDLE)).resolves.toEqual({
      failed: 'the server could not serve the report',
    });
  });

  it('says it timed out when it timed out', async () => {
    const port = portWith(throwing(timeoutError()));

    await expect(port.read(HANDLE)).resolves.toEqual({
      failed: 'the report did not arrive in time',
    });
  });

  it('says it could not be reached for anything else', async () => {
    const port = portWith(throwing(new TypeError('Failed to fetch')));

    await expect(port.read(HANDLE)).resolves.toEqual({
      failed: 'the report could not be reached',
    });
  });

  it('calls an empty body a failure rather than an empty report', async () => {
    const port = portWith(serving('   \n  '));

    await expect(port.read(HANDLE)).resolves.toEqual({
      failed: 'the server served an empty report',
    });
  });

  it('never throws, whatever happens', async () => {
    const port = portWith(throwing(new Error('boom')));

    await expect(port.read(HANDLE)).resolves.toHaveProperty('failed');
  });
});

/**
 * The handle is a string that arrived over the network. Fetching wherever it
 * points would be a decision nobody made on purpose, so each of these is
 * refused *without a request being attempted* — which is what the throwing
 * stand-in proves.
 */
describe('a handle this game will not fetch', () => {
  const refused = 'that is not an address this game will fetch a report from';

  it.each([
    ['a relative path', '/delivery/view?delivery=ord_7Q2XK9'],
    ['another host', 'http://example.com/delivery/view?delivery=ord_7Q2XK9'],
    ['another port', 'http://127.0.0.1:9999/delivery/view?delivery=ord_7Q2XK9'],
    ['a javascript handle', 'javascript:alert(1)'],
    ['a data handle', 'data:text/markdown,%23%20hi'],
    ['nothing at all', ''],
    ['not a URL', 'not a url'],
  ])('refuses %s without fetching', async (_what, handle) => {
    const port = portWith(neverFetches());

    await expect(port.read(handle)).resolves.toEqual({ failed: refused });
  });

  it('accepts the server`s own origin over http and https', () => {
    expect(isOwnServerHandle('http://127.0.0.1:8787', HANDLE)).toBe(true);
    expect(isOwnServerHandle('https://reports.example', 'https://reports.example/x')).toBe(true);
  });

  it('refuses a handle that is not a string at all', () => {
    expect(isOwnServerHandle(SETTINGS.serverUrl, null)).toBe(false);
    expect(isOwnServerHandle(SETTINGS.serverUrl, 42)).toBe(false);
  });

  it('refuses everything when the server address itself is nonsense', () => {
    expect(isOwnServerHandle('not a url', HANDLE)).toBe(false);
  });
});
