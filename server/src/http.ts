/**
 * The HTTP server: a few paths, one allowed origin, and nothing else.
 *
 * Built on `node:http` deliberately — two endpoints and a one-origin CORS reply
 * do not need a framework, and x402's merchant side is reachable without one
 * when the payment work arrives.
 *
 * See openspec/specs/server-runtime.
 */

import type { VerifiablePresentationV1 } from '@concordium/web-sdk/wasm';
import type { AgeSessionRef, PaymentRequest } from '@voxel-guard/shared-types';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

import type { AgeGate } from './age-gate.js';
import type { AgeProof } from './age-proof.js';
import type { AnchorWriter } from './anchor.js';
import type { Anchoring, AnchorStandingReader } from './anchoring.js';
import { health, status } from './answers.js';
import { claimProblemOf, type BadgeCheck } from './badge-check.js';
import type { ChainClient } from './chain.js';
import type { Settings } from './config.js';
import {
  DELIVERY_PARAM,
  DELIVERY_PATH,
  DOWNLOAD_PATH,
  VIEW_PATH,
  type DeliveryService,
  type ServedForm,
} from './delivery.js';
import type { TrustLog } from './log.js';
import type { PaymentService } from './payment.js';
import {
  ageVerificationRecorded,
  deliveryRefused,
  deliveryServed,
  paymentRecorded,
  type Recorder,
  verificationRecorded,
} from './recording.js';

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

/**
 * The most a request carrying an identifier may be. Anything longer is refused
 * unread.
 *
 * Ample for the bodies it guards: one token address, one order reference, one
 * session reference. It is **not** a size anybody chose for a zero-knowledge
 * proof — see {@link MAX_PROOF_BODY_BYTES}.
 */
const MAX_BODY_BYTES = 4096;

/**
 * The most a request carrying a proof may be.
 *
 * A `VerifiablePresentationV1` carries the echoed request, the credential DIDs,
 * the commitments and the range proof itself, hex-encoded — single-digit
 * kilobytes for one statement over one attribute. {@link MAX_BODY_BYTES} is
 * just short of that, which is how a real proof came back **413** on the first
 * attempt at `age-proof-browser` §4.2: the proof route had inherited a cap
 * sized for an order reference, and every stand-in proof was small enough that
 * no test noticed.
 *
 * 64 KiB is about an order of magnitude of headroom — enough for several
 * statements, a longer issuer list or a larger proof encoding. It is not larger
 * because `readBody` buffers before anything parses or authenticates, so this
 * cap times `ageMaxChecksInFlight` bounds what an unauthenticated caller can
 * make the server hold; at 64 KiB that product is kilobytes.
 */
const MAX_PROOF_BODY_BYTES = 65536;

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

/**
 * Where the record is read.
 *
 * `GET`, because reading the record changes nothing — and because a browser
 * being able to open it is the point: anybody holding the file can check it,
 * and the harness is only the first reader.
 */
export const LOG_ROUTE = '/log';

/**
 * Where the record is anchored on demand.
 *
 * `POST`, because it signs and submits a transaction and spends a fee — the
 * opposite of {@link LOG_ROUTE}, which only reads.
 */
export const ANCHOR_ROUTE = '/anchor';

/**
 * Where an age check begins, finishes, and is asked about.
 *
 * All three are `POST`, including the one that only reads. A session reference
 * is what an unlocked feature is asked for, so it must not travel in a URL —
 * from there it lands in access logs, in a referrer header and in anybody's
 * shoulder view. `/payment-status` is already this shape for the same reason,
 * so this follows the server's own precedent rather than inventing one.
 */
export const AGE_BEGIN_ROUTE = '/age-check/begin';
export const AGE_FINISH_ROUTE = '/age-check/finish';
export const AGE_STATE_ROUTE = '/age-check/state';

/** Paths that exist, but only for POST. Reached by a GET, they are a 405. */
const POST_ONLY_PATHS: readonly string[] = [
  '/verify',
  '/pay',
  '/payment-status',
  DELIVERY_PATH,
  ANCHOR_ROUTE,
  AGE_BEGIN_ROUTE,
  AGE_FINISH_ROUTE,
  AGE_STATE_ROUTE,
];

/** The only fields a paying request may carry. */
const PAY_FIELDS = ['order', 'claimedToken', 'amountAtomic'] as const;

/**
 * Read a paying request, or say what was wrong with it.
 *
 * **Exactly three fields**, and anything else is rejected rather than ignored.
 * The rejected list is what matters here, not the accepted one: a request
 * carrying a `payTo`, an `account`, a `key`, a `transaction`, an `outcome` or a
 * `role` is somebody trying to decide something that is not theirs to decide,
 * and quietly dropping it would hide that. The payee comes from the registry
 * and the keys come from the settings; neither can arrive from outside, because
 * there is nowhere to put them.
 */
export function readPayRequest(body: string): PaymentRequest | { readonly rejected: string } {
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
  const unexpected = keys.filter((key) => !(PAY_FIELDS as readonly string[]).includes(key));
  if (unexpected.length > 0) {
    // Field names the sender chose, never values.
    return {
      rejected: `the request may contain only ${PAY_FIELDS.join(', ')}; unexpected: ${unexpected.join(', ')}`,
    };
  }

  const missing = PAY_FIELDS.filter((field) => !keys.includes(field));
  if (missing.length > 0) {
    return { rejected: `the request must say ${missing.join(', ')}` };
  }

  const { order, claimedToken, amountAtomic } = parsed as Record<string, unknown>;
  if (typeof order !== 'string' || order.trim() === '') {
    return { rejected: 'order must say which order is being paid for' };
  }
  if (typeof claimedToken !== 'string' || claimProblemOf(claimedToken) !== null) {
    return { rejected: 'claimedToken is not a badge token address' };
  }
  if (typeof amountAtomic !== 'string' || !/^\d{1,20}$/.test(amountAtomic)) {
    return { rejected: "amountAtomic must be a whole number of EUDemo's smallest unit" };
  }

  return { order, claimedToken, amountAtomic };
}

/**
 * Read a request asking about an order's payment, or say what was wrong.
 *
 * **Exactly one field.** The rejected list is the point: a request carrying a
 * `transaction`, an `outcome`, an `amount`, an `account` or a `key` is somebody
 * trying to tell the server what it should say, and the whole value of this
 * endpoint is that the answer comes from the ledger and the chain.
 */
export function readPaymentStatusRequest(
  body: string,
): { readonly order: string } | { readonly rejected: string } {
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
  const unexpected = keys.filter((key) => key !== 'order');
  if (unexpected.length > 0) {
    // Field names the sender chose, never values.
    return {
      rejected: `the request may contain only order; unexpected: ${unexpected.join(', ')}`,
    };
  }

  const { order } = parsed as { readonly order: unknown };
  if (typeof order !== 'string' || order.trim() === '') {
    return { rejected: 'order must say which order is being asked about' };
  }

  return { order };
}

/**
 * Read a request naming an age-check session, or say what was wrong.
 *
 * **Exactly one field**, and anything else is rejected rather than ignored. The
 * rejected list is the point, as it is for a paying request: a body carrying an
 * `outcome`, a `passed`, an `unlocked`, a `state` or a `verdict` is somebody
 * trying to decide the one thing this whole change exists to decide in the
 * server. A caller does not get to assert that it proved its age.
 */
export function readAgeSessionRequest(
  body: string,
): { readonly session: string } | { readonly rejected: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return { rejected: 'the request body is not JSON' };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { rejected: 'the request body must be an object' };
  }

  const unexpected = Object.keys(parsed).filter((key) => key !== 'session');
  if (unexpected.length > 0) {
    // Field names the sender chose, never values.
    return {
      rejected: `the request may contain only session; unexpected: ${unexpected.join(', ')}`,
    };
  }

  const { session } = parsed as { readonly session: unknown };
  if (typeof session !== 'string' || session.trim() === '') {
    return { rejected: 'session must say which age check is being asked about' };
  }

  return { session };
}

/**
 * Read a request finishing an age check, or say what was wrong.
 *
 * **Exactly two fields**: the session, and the presentation the wallet
 * produced. The presentation is passed through as it arrived — its shape is the
 * library's business, and this is not the place to start interpreting a proof.
 * What is checked here is that an `outcome` cannot be smuggled alongside it.
 */
export function readAgeFinishRequest(
  body: string,
): { readonly session: string; readonly presentation: unknown } | { readonly rejected: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return { rejected: 'the request body is not JSON' };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { rejected: 'the request body must be an object' };
  }

  const unexpected = Object.keys(parsed).filter(
    (key) => key !== 'session' && key !== 'presentation',
  );
  if (unexpected.length > 0) {
    return {
      rejected: `the request may contain only session and presentation; unexpected: ${unexpected.join(', ')}`,
    };
  }

  const { session, presentation } = parsed as {
    readonly session: unknown;
    readonly presentation: unknown;
  };
  if (typeof session !== 'string' || session.trim() === '') {
    return { rejected: 'session must say which age check is being finished' };
  }
  if (typeof presentation !== 'object' || presentation === null) {
    return { rejected: 'presentation must be the proof the wallet produced' };
  }

  return { session, presentation };
}

/**
 * Read a request asking for an order's delivery, or say what was wrong.
 *
 * **Exactly one field.** The rejected list is the point: a request carrying an
 * `outcome`, a `delivery`, a `deliveryRef`, a `report`, a `markdown`, a `json`
 * or an `account` is somebody trying to tell the server what it holds, and the
 * whole value of this endpoint is that the answer comes from what was actually
 * bought. Collecting a delivery is not a thing a player gets to assert.
 */
export function readDeliveryRequest(
  body: string,
): { readonly order: string } | { readonly rejected: string } {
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
  const unexpected = keys.filter((key) => key !== 'order');
  if (unexpected.length > 0) {
    // Field names the sender chose, never values.
    return {
      rejected: `the request may contain only order; unexpected: ${unexpected.join(', ')}`,
    };
  }

  const { order } = parsed as { readonly order: unknown };
  if (typeof order !== 'string' || order.trim() === '') {
    return { rejected: 'order must say which order’s delivery is being asked for' };
  }

  return { order };
}

/**
 * Read the whole body, giving up if it is longer than this route allows.
 *
 * **The limit is required and has no default**, which is the point rather than
 * an oversight: a default is exactly how `/age-check/finish` came to be capped
 * at a size chosen for an order reference. A route added later has to say what
 * its own largest legitimate body is, and cannot quietly inherit an answer from
 * a route that takes an identifier.
 */
async function readBody(request: IncomingMessage, limit: number): Promise<string | null> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    const buffer = chunk as Buffer;
    size += buffer.length;
    if (size > limit) {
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

/** One query parameter, or the empty string when it is absent. */
function paramOf(request: IncomingMessage, name: string): string {
  const url = new URL(request.url ?? '/', `http://${LISTEN_ADDRESS}`);
  return url.searchParams.get(name) ?? '';
}

/** Serve one form of a report, or say why it cannot be served. */
function writeForm(response: ServerResponse, served: ServedForm): void {
  if (served.outcome === 'missing') {
    writeJson(response, 404, { error: served.reason });
    return;
  }
  if (served.outcome === 'unavailable') {
    // Not a 404: something was bought and the server cannot read it, which is
    // a different thing to tell somebody who paid.
    writeJson(response, 503, { error: served.reason });
    return;
  }

  const headers: Record<string, string> = {
    'content-type': served.contentType,
    'content-length': String(Buffer.byteLength(served.body)),
  };

  if (served.filename !== null) {
    // **The header is what makes the browser save rather than display.** The
    // handle is cross-origin from the dev page, which makes an anchor's
    // `download` attribute inert, so this is the only thing doing that job.
    headers['content-disposition'] = `attachment; filename="${served.filename}"`;
  }

  response.writeHead(200, headers);
  response.end(served.body);
}

/**
 * Read an anchoring request, or say what was wrong with it.
 *
 * **It carries nothing.** Everything that gets anchored comes from the record
 * the server holds, so there is no field a caller could usefully send — and a
 * caller sending one is trying to decide something that is not theirs to
 * decide. An empty body and `{}` are both accepted; anything with a field in it
 * is rejected rather than ignored, as `readPayRequest` rejects rather than
 * drops.
 */
export function readAnchorRequest(
  body: string,
): Record<string, never> | { readonly rejected: string } {
  if (body.trim() === '') {
    return {};
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return { rejected: 'the request body is not JSON' };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { rejected: 'the request body is not an object' };
  }
  const extra = Object.keys(parsed);
  if (extra.length > 0) {
    return {
      rejected: `an anchoring request carries nothing, and this one carries ${extra.join(', ')}`,
    };
  }
  return {};
}

/**
 * What the server needs in order to anchor and to say where it stands.
 *
 * One object rather than three more positional parameters: the handler already
 * takes seven, and three more would make the call site unreadable. They arrive
 * together because they are one capability — a server either anchors or it does
 * not.
 */
export type AnchorParts = {
  /** Anchors on demand, for `POST /anchor`. */
  readonly writer: AnchorWriter;
  /** What the chain says about the record, for `GET /log`. */
  readonly standing: AnchorStandingReader;
  /** Anchors after a paid order, and never in front of its answer. */
  readonly afterPayment: Anchoring;
};

/**
 * Everything the age check needs, or nothing.
 *
 * One optional argument rather than three, for the reason {@link AnchorParts}
 * is one: a server with a gate but no way to judge, or a way to judge but no
 * gate, is not a thing worth being able to build. Absent, every age-restricted
 * feature is locked and the three routes say the server does not do age checks.
 */
export type AgeParts = {
  readonly gate: AgeGate;
  readonly proof: AgeProof;
  /** Noted after the answer, never in front of it. */
  readonly recorder?: Recorder;
};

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
  payments?: PaymentService,
  deliveries?: DeliveryService,
  recorder?: Recorder,
  trustLog?: Pick<TrustLog, 'read'>,
  anchors?: AnchorParts,
  age?: AgeParts,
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
        const body = await readBody(request, MAX_BODY_BYTES);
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
        const verdict = await badges.check(read.claimedToken);
        writeJson(response, 200, verdict);
        // After the answer, never in front of it. `note` returns at once.
        recorder?.note(verificationRecorded(read.claimedToken, verdict));
      })();
      return;
    }

    if (request.method === 'POST' && path === '/pay') {
      void (async () => {
        if (payments === undefined) {
          // Nothing is wired to pay with. Said plainly rather than answered
          // with a refusal, which would read as a decision about the payment.
          writeJson(response, 503, { error: 'this server cannot pay' });
          return;
        }

        const body = await readBody(request, MAX_BODY_BYTES);
        if (body === null) {
          writeJson(response, 413, { error: 'the request body is too large' });
          return;
        }

        const read = readPayRequest(body);
        if ('rejected' in read) {
          // A rejected request has an `error` and no outcome, so nothing can
          // mistake it for a payment that was refused.
          writeJson(response, 400, { error: read.rejected });
          return;
        }

        // The outcome is the server's own, established from the registry, the
        // ledger and the chain. Paying answers with a value whatever happens.
        const paid = await payments.pay(read);
        // The answer goes out first. Recording a payment must never be able to
        // delay, change or fail one — see `recording.ts`.
        writeJson(response, 200, paid);
        recorder?.note(paymentRecorded(read, paid));
        if (paid.outcome === 'paid') {
          // After the answer, and only for an order that actually settled. A
          // payment that did not settle has nothing to attest to.
          //
          // **And after the record has caught up.** `note` starts an append and
          // deliberately does not wait for it, so anchoring on the next line
          // read a head that was one entry short: the first real round anchored
          // the delivery and missed the payment it was meant to notarise. The
          // anchor must pin the payment's own entry, so it waits for the append
          // it depends on.
          //
          // Still nothing the caller waits on. The response was written two
          // lines above; this chain is never awaited and both halves swallow
          // their failures, because a payment that succeeded must not be able
          // to become an unhandled rejection — see the same reasoning in
          // `createKeepReport`'s catch in `paying.ts`.
          void (async () => {
            try {
              // Includes the entry noted above: `note` extends the pending
              // promise synchronously before it returns.
              await recorder?.drained();
            } catch {
              // `drained` does not reject. Caught so that a future recorder
              // which does cannot end the process after a payment went through.
            }
            try {
              anchors?.afterPayment.after();
            } catch {
              // `after` promises not to throw and `createAnchoring` keeps that
              // promise, but this is an interface somebody else can implement.
              // Nothing to say to a caller who has already been answered.
            }
          })();
        }
      })();
      return;
    }

    if (request.method === 'POST' && path === '/payment-status') {
      void (async () => {
        if (payments === undefined) {
          writeJson(response, 503, { error: 'this server cannot pay' });
          return;
        }

        const body = await readBody(request, MAX_BODY_BYTES);
        if (body === null) {
          writeJson(response, 413, { error: 'the request body is too large' });
          return;
        }

        const read = readPaymentStatusRequest(body);
        if ('rejected' in read) {
          writeJson(response, 400, { error: read.rejected });
          return;
        }

        // Reads the ledger, and the chain only when the ledger is not final.
        // Submits nothing — that is what makes a separate endpoint from /pay
        // worth having rather than one that sometimes pays.
        writeJson(response, 200, await payments.statusOf(read.order));
      })();
      return;
    }

    if (request.method === 'POST' && path === DELIVERY_PATH) {
      void (async () => {
        if (deliveries === undefined) {
          writeJson(response, 503, { error: 'this server cannot deliver' });
          return;
        }

        const body = await readBody(request, MAX_BODY_BYTES);
        if (body === null) {
          writeJson(response, 413, { error: 'the request body is too large' });
          return;
        }

        const read = readDeliveryRequest(body);
        if ('rejected' in read) {
          // A rejected request has an `error` and no outcome, so nothing can
          // mistake it for a delivery that failed.
          writeJson(response, 400, { error: read.rejected });
          return;
        }

        // Reads what was bought, and nothing else. Buys nothing, submits
        // nothing, and never reaches the agent.
        writeJson(response, 200, await deliveries.answer(read.order));
      })();
      return;
    }

    if (request.method === 'POST' && path === AGE_BEGIN_ROUTE) {
      void (async () => {
        if (age === undefined) {
          writeJson(response, 503, { error: 'this server does not check ages' });
          return;
        }

        // Read and discarded. The body carries nothing the server would use —
        // there is nothing a caller could say about its own age check that the
        // server would believe — so a body proposing a session or an outcome is
        // refused rather than quietly ignored.
        const body = await readBody(request, MAX_BODY_BYTES);
        if (body === null) {
          writeJson(response, 413, { error: 'the request body is too large' });
          return;
        }
        if (body.trim() !== '' && body.trim() !== '{}') {
          writeJson(response, 400, { error: 'the request to begin an age check carries nothing' });
          return;
        }

        // Asked before anything is anchored, because beginning a check spends a
        // transaction fee.
        if (!age.gate.roomToBegin()) {
          writeJson(response, 429, { error: 'too many age checks are in flight' });
          return;
        }

        const begun = await age.proof.begin();
        if (begun.outcome === 'refused') {
          // No session handed out: there is no request to put to a wallet, so
          // there is nothing for a session to name.
          writeJson(response, 503, { error: begun.reason });
          return;
        }

        age.gate.began(begun.session, begun.request);
        writeJson(response, 200, {
          session: begun.session,
          request: begun.request.toJSON(),
        });
      })();
      return;
    }

    if (request.method === 'POST' && path === AGE_FINISH_ROUTE) {
      void (async () => {
        if (age === undefined) {
          writeJson(response, 503, { error: 'this server does not check ages' });
          return;
        }

        // The one route whose body is a proof rather than an identifier, and so
        // the one route read to a different cap.
        const body = await readBody(request, MAX_PROOF_BODY_BYTES);
        if (body === null) {
          // Says neither the cap nor the size received: the cap bounds what an
          // unauthenticated caller may make the server buffer, and is not a
          // figure to publish.
          writeJson(response, 413, { error: 'the request body is too large' });
          return;
        }

        const read = readAgeFinishRequest(body);
        if ('rejected' in read) {
          writeJson(response, 400, { error: read.rejected });
          return;
        }

        // The lookup is what makes a proof answering a request the server never
        // issued refusable — and it happens before the chain is asked anything,
        // so an unknown session costs nothing.
        const found = age.gate.lookup(read.session as AgeSessionRef);
        if (found.found === 'unknown') {
          writeJson(response, 404, { error: 'that age check is not one this server began' });
          return;
        }
        if (found.found === 'judged') {
          writeJson(response, 409, { error: 'that age check has already been judged' });
          return;
        }

        const outcome = await age.proof.judge(
          found.request,
          read.presentation as VerifiablePresentationV1.JSON,
        );
        age.gate.judged(read.session as AgeSessionRef, outcome);
        writeJson(response, 200, outcome);
        // After the answer, never in front of it. `note` returns at once.
        age.recorder?.note(ageVerificationRecorded(outcome));
      })();
      return;
    }

    if (request.method === 'POST' && path === AGE_STATE_ROUTE) {
      void (async () => {
        if (age === undefined) {
          // Locked rather than an error, because that is the true answer: a
          // server that cannot check an age has nothing unlocked.
          writeJson(response, 200, { state: 'locked' });
          return;
        }

        const body = await readBody(request, MAX_BODY_BYTES);
        if (body === null) {
          writeJson(response, 413, { error: 'the request body is too large' });
          return;
        }

        const read = readAgeSessionRequest(body);
        if ('rejected' in read) {
          writeJson(response, 400, { error: read.rejected });
          return;
        }

        // A reference the gate never minted is answered `locked`, exactly as a
        // minted-but-unjudged one is. A caller must not be able to learn which
        // references exist by watching which ones answer differently.
        writeJson(response, 200, { state: age.gate.state(read.session as AgeSessionRef) });
      })();
      return;
    }

    if (request.method === 'POST' && path === ANCHOR_ROUTE) {
      void (async () => {
        if (anchors === undefined) {
          // Nothing is wired to anchor with. Said plainly rather than answered
          // with a failure, which would read as a decision about the record.
          writeJson(response, 503, { error: 'this server does not anchor' });
          return;
        }

        const body = await readBody(request, MAX_BODY_BYTES);
        if (body === null) {
          writeJson(response, 413, { error: 'the request body is too large' });
          return;
        }

        const read = readAnchorRequest(body);
        if ('rejected' in read) {
          writeJson(response, 400, { error: read.rejected });
          return;
        }

        // Answers with a value whatever happens: a node that will not take the
        // transaction is part of the answer, not an exception.
        writeJson(response, 200, await anchors.writer.write());
      })();
      return;
    }

    if (request.method !== 'GET') {
      writeJson(response, 405, { error: 'method not allowed' });
      return;
    }

    if (path === VIEW_PATH || path === DOWNLOAD_PATH) {
      void (async () => {
        if (deliveries === undefined) {
          writeJson(response, 503, { error: 'this server cannot deliver' });
          return;
        }

        // A `GET` so a browser can simply open it: the readable form is shown
        // and the keepable form is saved, neither needing the page to fetch
        // and reassemble bytes it was already handed a handle to.
        const reference = paramOf(request, DELIVERY_PARAM);
        const form = path === VIEW_PATH ? 'view' : 'download';
        const served = await deliveries.serve(reference, form);
        writeForm(response, served);
        // Handing the bytes over is the delivery; the question before it is
        // not. The reference is the order today — see `recording.ts` for what
        // has to change when it stops being.
        recorder?.note(
          served.outcome === 'served'
            ? deliveryServed(reference, form)
            : deliveryRefused(reference, served.reason),
        );
      })();
      return;
    }

    if (path === LOG_ROUTE) {
      void (async () => {
        if (trustLog === undefined) {
          writeJson(response, 503, { error: 'this server keeps no log' });
          return;
        }

        const read = await trustLog.read();
        if (read.outcome !== 'ok') {
          // An unreadable record is an outage, and saying so is the whole
          // point: answering an empty record instead would present a file the
          // server cannot read as a record of nothing having happened.
          writeJson(response, 503, { error: read.reason });
          return;
        }

        // The entries, the verdict and the standing together, never any of
        // them alone — see `LogReadout`. A server with no anchoring wired has
        // anchored nothing, which `none` says exactly.
        //
        // Asking the chain cannot fail this read: the standing degrades to
        // `unconfirmed` and the entries are shown regardless.
        const anchor = (await anchors?.standing.standing(read.value.entries)) ?? {
          outcome: 'none' as const,
        };
        writeJson(response, 200, { ...read.value, anchor });
      })();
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

    if (POST_ONLY_PATHS.includes(path)) {
      // The path exists; the method does not belong to it. Says so, rather
      // than claiming there is nothing here — the same answer a GET-only path
      // gives a POST.
      writeJson(response, 405, { error: 'method not allowed' });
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
  payments?: PaymentService,
  deliveries?: DeliveryService,
  recorder?: Recorder,
  trustLog?: Pick<TrustLog, 'read'>,
  anchors?: AnchorParts,
  age?: AgeParts,
): Server {
  return createServer(
    createRequestHandler(
      settings,
      chain,
      badges,
      payments,
      deliveries,
      recorder,
      trustLog,
      anchors,
      age,
    ),
  );
}
