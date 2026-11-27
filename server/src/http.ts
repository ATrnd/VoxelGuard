/**
 * The HTTP server: two paths, one allowed origin, and nothing else.
 *
 * Built on `node:http` deliberately — two endpoints and a one-origin CORS reply
 * do not need a framework, and x402's merchant side is reachable without one
 * when the payment work arrives.
 *
 * See openspec/specs/server-runtime.
 */

import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

import { health, status } from './answers.js';
import { claimProblemOf, type BadgeCheck } from './badge-check.js';
import type { ChainClient } from './chain.js';
import type { Settings } from './config.js';

/**
 * The only address this server is ever offered on.
 *
 * A constant, not a setting: it will hold the facilitator key later, and no
 * environment variable should be able to put it on the network. Widening this
 * is an edit somebody makes on purpose.
 */
export const LISTEN_ADDRESS = '127.0.0.1';

const JSON_TYPE = 'application/json; charset=utf-8';

function writeJson(response: ServerResponse, code: number, body: unknown): void {
  const text = JSON.stringify(body);
  response.writeHead(code, {
    'content-type': JSON_TYPE,
    'content-length': Buffer.byteLength(text),
  });
  response.end(text);
}

/**
 * Tell the browser about the one origin allowed, and only when that is the
 * origin asking.
 *
 * Never `*`: a wildcard would let any page on the machine call a server that
 * will later hold a key. An origin we do not know is simply not answered with a
 * permission, which is what makes the browser refuse it.
 */
function applyCors(request: IncomingMessage, response: ServerResponse, settings: Settings): void {
  if (request.headers.origin === settings.webOrigin) {
    response.setHeader('access-control-allow-origin', settings.webOrigin);
    response.setHeader('vary', 'origin');
  }
}

/** The most a verification request may be. Anything longer is refused unread. */
const MAX_BODY_BYTES = 4096;

/**
 * Read a verification request, or say what was wrong with it.
 *
 * The body may carry **exactly one** field, `claimedToken`, whose value is a
 * token address or `null`. Anything else is **rejected rather than ignored**: a
 * request carrying a `role` or an `outcome` is somebody misunderstanding who
 * decides, and quietly dropping it would hide that. A player can never send in
 * a verdict.
 */
export function readVerifyRequest(
  body: string,
): { readonly claimedToken: string | null } | { readonly rejected: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return { rejected: 'the request body is not JSON' };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { rejected: 'the request body must be an object' };
  }

  const keys = Object.keys(parsed);
  const unexpected = keys.filter((key) => key !== 'claimedToken');
  if (unexpected.length > 0) {
    // Named, so the mistake is obvious — these are field names the sender
    // chose, never values.
    return {
      rejected: `the request may contain only claimedToken; unexpected: ${unexpected.join(', ')}`,
    };
  }
  if (!keys.includes('claimedToken')) {
    return { rejected: 'the request must say what the agent claims, or null' };
  }

  const claimed = (parsed as { readonly claimedToken: unknown }).claimedToken;
  if (claimed === null) {
    return { claimedToken: null };
  }
  if (typeof claimed !== 'string') {
    return { rejected: 'claimedToken must be a token address or null' };
  }
  if (claimProblemOf(claimed) !== null) {
    return { rejected: 'claimedToken is not a badge token address' };
  }
  return { claimedToken: claimed };
}

/** Read the whole body, giving up if it is implausibly long. */
async function readBody(request: IncomingMessage): Promise<string | null> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    const buffer = chunk as Buffer;
    size += buffer.length;
    if (size > MAX_BODY_BYTES) {
      return null;
    }
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/** The path, without the query, and without a trailing slash. */
function pathOf(request: IncomingMessage): string {
  const url = new URL(request.url ?? '/', `http://${LISTEN_ADDRESS}`);
  return url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : url.pathname;
}

/**
 * Handle one request.
 *
 * Exported so the tests can drive it without a socket, and so the routing is
 * one function somebody can read in full.
 */
export function createRequestHandler(
  settings: Settings,
  chain: ChainClient,
  badges: BadgeCheck,
): (request: IncomingMessage, response: ServerResponse) => void {
  return (request, response) => {
    applyCors(request, response, settings);

    if (request.method === 'OPTIONS') {
      // The preflight. Only the methods the server has, and only the headers a
      // browser would need to send.
      response.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
      response.setHeader('access-control-allow-headers', 'content-type');
      response.writeHead(204);
      response.end();
      return;
    }

    const path = pathOf(request);

    if (request.method === 'POST' && path === '/verify') {
      void (async () => {
        const body = await readBody(request);
        if (body === null) {
          writeJson(response, 413, { error: 'the request body is too large' });
          return;
        }

        const read = readVerifyRequest(body);
        if ('rejected' in read) {
          // A rejected request is plainly not a verification result: it has an
          // `error`, and no outcome. Nothing downstream can confuse the two.
          writeJson(response, 400, { error: read.rejected });
          return;
        }

        // The verdict is the server's own. The badge check answers with a
        // value whatever happens, so there is nothing here to catch.
        writeJson(response, 200, await badges.check(read.claimedToken));
      })();
      return;
    }

    if (request.method !== 'GET') {
      writeJson(response, 405, { error: 'method not allowed' });
      return;
    }

    if (path === '/health') {
      writeJson(response, 200, health(settings));
      return;
    }

    if (path === '/status') {
      // The chain answers with a value either way, so there is nothing here to
      // catch: an unreachable node is part of the answer, not a failure.
      void status(settings, chain).then(
        (answer) => {
          writeJson(response, 200, answer);
        },
        () => {
          // Unreachable by the chain client's contract, which never rejects.
          // Kept so a future client breaking that contract cannot hang a
          // request forever.
          writeJson(response, 500, { error: 'status could not be determined' });
        },
      );
      return;
    }

    writeJson(response, 404, { error: 'not found' });
  };
}

/** Build the server. Listening is the caller's business. */
export function createHttpServer(
  settings: Settings,
  chain: ChainClient,
  badges: BadgeCheck,
): Server {
  return createServer(createRequestHandler(settings, chain, badges));
}
