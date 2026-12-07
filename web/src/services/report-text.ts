/**
 * Reading a bought report's readable form, by asking our server for it.
 *
 * `POST /delivery` answers with two paths and nothing else — the markdown lives
 * behind `GET /delivery/view` and the JSON behind `GET /delivery/download`, and
 * the form is the path rather than a parameter. So a panel that wants to show
 * the report has to fetch it, and this is the one place that does.
 *
 * **It never throws**, for the same reason the delivery port does not: the
 * panel has a couldn't-load state to draw, and a state is easier to get right
 * than a catch.
 *
 * **It spends nothing and buys nothing.** The report was bought when the order
 * was paid for; this is a `GET` of something the server already holds.
 *
 * One thing worth knowing before the by-hand round: this request is
 * **cross-origin**. There is no Vite proxy, the server is on another port, and
 * the server grants CORS to the single exact string in `WEB_ORIGIN` — so
 * `http://localhost:5173` and `http://127.0.0.1:5173` are not
 * interchangeable here.
 */

import type { ReportTextPort, ReportTextResult } from '../shared/index';

/** Short, written here, and never built from a response body. */
const REASONS = {
  unreachable: 'the report could not be reached',
  timedOut: 'the report did not arrive in time',
  problem: 'the server could not serve the report',
  empty: 'the server served an empty report',
  refused: 'that is not an address this game will fetch a report from',
} as const;

export type ReportTextSettings = {
  /** Where the server is. Passed in, so this module reads no environment. */
  readonly serverUrl: string;
  readonly timeoutMs: number;
};

function failed(reason: string): ReportTextResult {
  return { failed: reason };
}

/**
 * Will we fetch this handle at all?
 *
 * The handles come from our own server today, so this guards nothing that has
 * gone wrong. It is here because the panel's input is a string that arrived
 * over the network, and fetching wherever it points would be a decision nobody
 * made on purpose. Only `http` and `https` on the configured server's own
 * origin, which rules out `javascript:`, `data:`, another host and another
 * port in one comparison rather than four.
 */
export function isOwnServerHandle(serverUrl: string, handle: unknown): handle is string {
  if (typeof handle !== 'string' || handle === '') {
    return false;
  }

  let asked: URL;
  let server: URL;
  try {
    // No base: a relative path must be refused rather than resolved, because
    // resolving it would invent an origin the server never answered with.
    asked = new URL(handle);
    server = new URL(serverUrl);
  } catch {
    return false;
  }

  return (
    (asked.protocol === 'http:' || asked.protocol === 'https:') && asked.origin === server.origin
  );
}

export function createReportTextPort(settings: ReportTextSettings): ReportTextPort {
  return {
    read: async (handle: string): Promise<ReportTextResult> => {
      if (!isOwnServerHandle(settings.serverUrl, handle)) {
        return failed(REASONS.refused);
      }

      let response: Response;
      try {
        response = await fetch(handle, {
          method: 'GET',
          signal: AbortSignal.timeout(settings.timeoutMs),
        });
      } catch (error) {
        const timedOut = error instanceof Error && error.name === 'TimeoutError';
        return failed(timedOut ? REASONS.timedOut : REASONS.unreachable);
      }

      if (!response.ok) {
        return failed(REASONS.problem);
      }

      let markdown: string;
      try {
        // Text, never `json()` and never parsed as anything: what comes back is
        // the report's own markdown, and it is untrusted from here on.
        markdown = await response.text();
      } catch {
        return failed(REASONS.problem);
      }

      return markdown.trim() === '' ? failed(REASONS.empty) : { markdown };
    },
  };
}
