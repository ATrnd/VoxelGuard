/**
 * Recording, and the guarantee that it cannot cost the server anything.
 *
 * The centre of this file is `/pay`. Recording a payment runs after real money
 * has moved, so it is held to the strongest version of the rule and probed in
 * every failing direction a log has: refusing the payload, rejecting, throwing
 * before it returns a promise, and never answering at all. In each case `/pay`
 * must answer exactly what it would have answered, just as quickly.
 *
 * **No network and no spend.** The payment service is a stand-in that returns a
 * fixed outcome and counts being asked; nothing here reaches the chain, the
 * facilitator or the agent.
 */

import { mkdtemp, rm } from 'node:fs/promises';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';

import type {
  LogEntry,
  LogPayload,
  PaymentOutcome,
  PaymentRequest,
  RegistryTokenId,
  VerificationResult,
} from '@voxel-guard/shared-types';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { BadgeCheck } from './badge-check.js';
import type { ChainClient } from './chain.js';
import type { Settings } from './config.js';
import { DELIVERY_PARAM, type DeliveryService, type ServedForm } from './delivery.js';
import { createHttpServer, createRequestHandler, LISTEN_ADDRESS, LOG_ROUTE } from './http.js';
import { createTrustLog, type LogOutcome, type TrustLog } from './log.js';
import type { PaymentService } from './payment.js';
import { createKeepReport } from './paying.js';
import {
  createRecorder,
  deliveryKept,
  deliveryNotKept,
  deliveryRefused,
  deliveryServed,
  paymentRecorded,
  type Recorder,
  verificationRecorded,
} from './recording.js';
import type { ReportStore } from './report-store.js';

const SETTINGS: Settings = {
  port: 0,
  network: 'testnet',
  nodeAddress: 'grpc.testnet.concordium.com',
  nodePort: 20000,
  nodeTimeoutMs: 5000,
  webOrigin: 'http://localhost:5173',
  registryUrl: 'https://agent-registry-mcp.concordium.com/mcp',
  registryTimeoutMs: 15000,
  anchorFinalizationTimeoutMs: 60000,
  ageMinimumYears: 18,
  ageIdentityProviders: [0, 1, 2, 3],
  ageAnchorTimeoutMs: 30000,
  ageMaxChecksInFlight: 8,
  ageSessionTtlMs: 900000,
  // Never used by these tests, and deliberately not key-shaped.
  playerAccount: 'the-paying-account',
  playerSigningKey: 'not-a-key',
  facilitatorAccount: 'the-fee-paying-account',
  facilitatorSigningKey: 'not-a-key',
  paymentCapAtomic: '5000000',
  facilitatorPort: 8789,
  agentUrl: 'http://127.0.0.1:8788',
};

const CHAIN: ChainClient = {
  check: () => Promise.resolve({ reachable: true, nodeVersion: '10.0.11', blockHeight: '1' }),
  settlement: () => Promise.reject(new Error('this test must not ask about a transaction')),
  holding: () => Promise.reject(new Error('this test must not ask about a balance')),
};

const REGISTRY_TOKEN_ID = '1309' as RegistryTokenId;

const PASSED: VerificationResult = {
  outcome: 'passed',
  role: 'legit',
  tokenId: REGISTRY_TOKEN_ID,
  checks: [
    { name: 'on_chain_agent_found', passed: true },
    { name: 'badge_well_formed', passed: true },
  ],
  issues: [],
};

const BADGES: BadgeCheck = {
  check: () => Promise.resolve(PASSED),
  // The registry's numeric id, which is what `get_agent_wallet` is keyed by —
  // not the base58 token address an agent claims.
  establish: () => Promise.resolve({ result: PASSED, tokenId: REGISTRY_TOKEN_ID }),
};

const PAID: PaymentOutcome = { outcome: 'paid', transaction: 'a'.repeat(64) };

/** 15-30 base58 characters, which is what `/pay` and `/verify` both require. */
const LEGIT_ADDRESS = 'JyP9USAPxy4jtXQMrtKT9';

const PAY_REQUEST: PaymentRequest = {
  order: 'order-1',
  claimedToken: LEGIT_ADDRESS,
  amountAtomic: '1000000',
};

/** A payment service that answers a fixed outcome and counts being asked. */
function paymentsThatAnswer(outcome: PaymentOutcome): PaymentService & { calls: number } {
  const service = {
    calls: 0,
    pay: () => {
      service.calls += 1;
      return Promise.resolve(outcome);
    },
    statusOf: () => Promise.resolve(outcome),
    resolveOutstanding: () => Promise.resolve([]),
  };
  return service;
}

/** A log that records into memory, so a test can read what was written. */
function logInMemory(): Pick<TrustLog, 'record'> & { written: LogPayload[] } {
  const written: LogPayload[] = [];
  return {
    written,
    record: (payload: LogPayload): Promise<LogOutcome<LogEntry>> => {
      written.push(payload);
      return Promise.resolve({
        outcome: 'ok',
        value: {
          seq: written.length,
          prev: '0'.repeat(64),
          source: 'server-observed',
          payload,
          hash: 'f'.repeat(64),
        },
      });
    },
  };
}

/** Every way a log can let the server down. */
const BROKEN_LOGS: readonly {
  readonly name: string;
  readonly log: Pick<TrustLog, 'record'>;
}[] = [
  {
    name: 'refuses the payload',
    log: { record: () => Promise.resolve({ outcome: 'refused', reason: 'no' }) },
  },
  {
    name: 'says it is unavailable',
    log: { record: () => Promise.resolve({ outcome: 'unavailable', reason: 'no' }) },
  },
  {
    name: 'rejects',
    log: { record: () => Promise.reject(new Error('the disk is on fire')) },
  },
  {
    name: 'throws before returning a promise',
    log: {
      record: () => {
        throw new Error('the disk is on fire');
      },
    },
  },
  {
    name: 'never answers at all',
    log: { record: () => new Promise<never>(() => undefined) },
  },
];

/** A request the handler can read, without a socket. */
function fakeRequest(method: string, url: string, body: string): IncomingMessage {
  // Buffers, not strings: `readBody` concatenates them as buffers.
  const stream = Readable.from([Buffer.from(body, 'utf8')]);
  return Object.assign(stream, {
    method,
    url,
    headers: { origin: SETTINGS.webOrigin },
  }) as unknown as IncomingMessage;
}

/** A response this test owns, so it can see exactly when the answer was written. */
function fakeResponse(): {
  readonly state: { ended: boolean; status: number; body: string };
  readonly response: ServerResponse;
} {
  const state = { ended: false, status: 0, body: '' };
  const response = {
    setHeader: () => response,
    writeHead: (status: number) => {
      state.status = status;
      return response;
    },
    end: (chunk?: string) => {
      state.body = chunk ?? '';
      state.ended = true;
      return response;
    },
  };
  return { state, response: response as unknown as ServerResponse };
}

let running: Server | undefined;

async function serve(
  payments?: PaymentService,
  deliveries?: DeliveryService,
  recorder?: Recorder,
  trustLog?: Pick<TrustLog, 'read'>,
): Promise<string> {
  const server = createHttpServer(
    SETTINGS,
    CHAIN,
    BADGES,
    payments,
    deliveries,
    recorder,
    trustLog,
  );
  running = server;
  await new Promise<void>((resolve) => {
    server.listen(0, LISTEN_ADDRESS, resolve);
  });
  return `http://${LISTEN_ADDRESS}:${String((server.address() as AddressInfo).port)}`;
}

afterEach(async () => {
  const server = running;
  running = undefined;
  if (server !== undefined) {
    await new Promise<void>((resolve) => {
      server.close(() => {
        resolve();
      });
    });
  }
});

describe('what an entry says about what happened', () => {
  it('records a verdict with its checks, and never a role', () => {
    const payload = verificationRecorded(LEGIT_ADDRESS, PASSED);

    expect(payload).toEqual({
      kind: 'verification',
      claimedToken: LEGIT_ADDRESS,
      outcome: 'passed',
      checks: PASSED.checks,
    });
    expect(JSON.stringify(payload)).not.toContain('legit');
    expect(JSON.stringify(payload)).not.toContain('role');
    // A verdict now names the agent the registry answered about, and the
    // record still does not: the entry carries the claim that was made, which
    // is all the server knows it was asked about.
    expect(JSON.stringify(payload)).not.toContain('tokenId');
    expect(JSON.stringify(payload)).not.toContain(REGISTRY_TOKEN_ID);
  });

  it('records a failed verdict without naming villain or stranger', () => {
    const payload = verificationRecorded(LEGIT_ADDRESS, {
      outcome: 'failed',
      role: 'villain',
      tokenId: REGISTRY_TOKEN_ID,
      checks: [{ name: 'badge_well_formed', passed: false }],
      issues: [{ field: 'badge', severity: 'error', message: 'bad' }],
    });

    const written = JSON.stringify(payload);
    expect(written).not.toContain('villain');
    expect(written).not.toContain('stranger');
    expect(payload).toMatchObject({ outcome: 'failed' });
  });

  it('records an outage with its reason and no checks', () => {
    const payload = verificationRecorded(LEGIT_ADDRESS, {
      outcome: 'unavailable',
      reason: 'the registry could not be reached',
    });

    expect(payload).toEqual({
      kind: 'verification',
      claimedToken: LEGIT_ADDRESS,
      outcome: 'unavailable',
      reason: 'the registry could not be reached',
    });
    expect(payload).not.toHaveProperty('checks');
  });

  it('records a claim that named no token as naming none', () => {
    expect(verificationRecorded(null, PASSED)).toMatchObject({ claimedToken: null });
  });

  it('records a payment that went through with its transaction', () => {
    expect(paymentRecorded(PAY_REQUEST, PAID)).toEqual({
      kind: 'payment',
      order: 'order-1',
      amountAtomic: '1000000',
      outcome: 'paid',
      transaction: 'a'.repeat(64),
    });
  });

  it('records a pending payment with both its transaction and its reason', () => {
    const payload = paymentRecorded(PAY_REQUEST, {
      outcome: 'pending',
      transaction: 'b'.repeat(64),
      reason: 'not confirmed in time',
    });

    expect(payload).toMatchObject({ outcome: 'pending', transaction: 'b'.repeat(64) });
  });

  it('records the outcomes that moved nothing with a reason and no transaction', () => {
    for (const outcome of ['failed', 'refused', 'unknown'] as const) {
      const payload = paymentRecorded(PAY_REQUEST, { outcome, reason: 'nothing was signed' });

      expect(payload).toMatchObject({ outcome, reason: 'nothing was signed' });
      expect(payload).not.toHaveProperty('transaction');
    }
  });

  it('records a delivery by its order and form, never by its reference', () => {
    expect(deliveryKept('order-1')).toEqual({ kind: 'delivery', order: 'order-1', what: 'kept' });
    expect(deliveryServed('order-1', 'download')).toEqual({
      kind: 'delivery',
      order: 'order-1',
      what: 'served',
      form: 'download',
    });
    expect(deliveryRefused('order-9', 'nothing was bought')).toMatchObject({ what: 'refused' });
    expect(deliveryNotKept('order-1', 'the report store failed')).toMatchObject({
      what: 'not-kept',
    });

    for (const payload of [deliveryKept('order-1'), deliveryServed('order-1', 'view')]) {
      expect(payload).not.toHaveProperty('deliveryRef');
    }
  });
});

describe('the recorder itself', () => {
  it('returns before the append finishes, and never throws', () => {
    for (const { log } of BROKEN_LOGS) {
      const said: string[] = [];
      const recorder = createRecorder(log, (message) => said.push(message));

      expect(() => recorder.note(deliveryKept('order-1'))).not.toThrow();
    }
  });

  it('reports a refusal through its own sink, naming no value from the payload', async () => {
    const said: string[] = [];
    const recorder = createRecorder(
      { record: () => Promise.resolve({ outcome: 'refused', reason: 'carrying a URL' }) },
      (message) => said.push(message),
    );

    recorder.note(deliveryRefused('order-secret-1', 'http://127.0.0.1:4000/x'));
    await recorder.drained();

    expect(said).toHaveLength(1);
    expect(said[0]).toContain('carrying a URL');
    expect(said[0]).not.toContain('order-secret-1');
    expect(said[0]).not.toContain('127.0.0.1');
  });

  it('reports a log that rejects, and one that throws outright', async () => {
    for (const name of ['rejects', 'throws before returning a promise']) {
      const broken = BROKEN_LOGS.find((entry) => entry.name === name);
      const said: string[] = [];
      const recorder = createRecorder(broken?.log ?? logInMemory(), (m) => said.push(m));

      recorder.note(deliveryKept('order-1'));
      await recorder.drained();

      expect(said).toEqual(['the log failed while recording an entry']);
    }
  });

  it('waits for what it has started when it is drained', async () => {
    let finish = (): void => undefined;
    const log: Pick<TrustLog, 'record'> = {
      record: () =>
        new Promise((resolve) => {
          finish = () => resolve({ outcome: 'unavailable', reason: 'slow' });
        }),
    };
    const said: string[] = [];
    const recorder = createRecorder(log, (message) => said.push(message));

    recorder.note(deliveryKept('order-1'));
    expect(said).toEqual([]);

    const drained = recorder.drained();
    finish();
    await drained;

    expect(said).toHaveLength(1);
  });
});

describe('a payment is never put at risk by recording it', () => {
  it('records the payment the server made, after it answered', async () => {
    const log = logInMemory();
    const payments = paymentsThatAnswer(PAID);
    const recorder = createRecorder(log, () => undefined);
    const base = await serve(payments, undefined, recorder);

    const response = await fetch(`${base}/pay`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(PAY_REQUEST),
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(PAID);
    await recorder.drained();
    expect(log.written).toEqual([paymentRecorded(PAY_REQUEST, PAID)]);
  });

  /**
   * The guarantee, in every failing direction a log has — including one that
   * never answers at all, which is the case that would hang the request if the
   * answer waited on the record.
   */
  for (const { name, log } of BROKEN_LOGS) {
    it(`answers exactly the same when the log ${name}`, async () => {
      const said: string[] = [];
      const payments = paymentsThatAnswer(PAID);
      const recorder = createRecorder(log, (message) => said.push(message));
      const base = await serve(payments, undefined, recorder);

      const started = Date.now();
      const response = await fetch(`${base}/pay`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(PAY_REQUEST),
      });
      const answer: unknown = await response.json();

      expect(response.status).toBe(200);
      expect(answer).toEqual(PAID);
      expect(payments.calls).toBe(1);
      // Not merely eventual: the answer is not waiting behind the append.
      expect(Date.now() - started).toBeLessThan(2000);
    });
  }

  /**
   * The ordering, proven directly rather than inferred.
   *
   * Driven through `createRequestHandler` with a response this test owns, so it
   * can ask the one question that matters: at the moment `record` was reached,
   * had the answer already been written? A recorder that ran first, or an
   * answer that waited on the append, both make this false.
   */
  it('has already written the answer by the time the append starts', async () => {
    const { state, response } = fakeResponse();
    let endedWhenRecorded: boolean | undefined;
    const log: Pick<TrustLog, 'record'> = {
      record: (payload) => {
        endedWhenRecorded = state.ended;
        return Promise.resolve({
          outcome: 'ok',
          value: {
            seq: 1,
            prev: '0'.repeat(64),
            source: 'server-observed',
            payload,
            hash: 'f'.repeat(64),
          },
        });
      },
    };
    const recorder = createRecorder(log, () => undefined);
    const handle = createRequestHandler(
      SETTINGS,
      CHAIN,
      BADGES,
      paymentsThatAnswer(PAID),
      undefined,
      recorder,
    );

    handle(fakeRequest('POST', '/pay', JSON.stringify(PAY_REQUEST)), response);
    while (!state.ended) {
      await new Promise((resolve) => setImmediate(resolve));
    }
    await recorder.drained();

    expect(state.status).toBe(200);
    expect(endedWhenRecorded).toBe(true);
  });

  it('records nothing when the request never became a payment', async () => {
    const log = logInMemory();
    const recorder = createRecorder(log, () => undefined);
    const base = await serve(paymentsThatAnswer(PAID), undefined, recorder);

    const response = await fetch(`${base}/pay`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ order: 'order-1', surprise: true }),
    });

    expect(response.status).toBe(400);
    await recorder.drained();
    expect(log.written).toEqual([]);
  });
});

describe('a verification and a delivery are not put at risk either', () => {
  it('records the verification the server answered, with its checks', async () => {
    const log = logInMemory();
    const recorder = createRecorder(log, () => undefined);
    const base = await serve(undefined, undefined, recorder);

    const response = await fetch(`${base}/verify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ claimedToken: LEGIT_ADDRESS }),
    });

    await expect(response.json()).resolves.toEqual(PASSED);
    await recorder.drained();
    expect(log.written).toEqual([verificationRecorded(LEGIT_ADDRESS, PASSED)]);
  });

  it('answers a verification the same when the log never answers', async () => {
    const hanging = BROKEN_LOGS[BROKEN_LOGS.length - 1];
    const recorder = createRecorder(hanging?.log ?? logInMemory(), () => undefined);
    const base = await serve(undefined, undefined, recorder);

    const response = await fetch(`${base}/verify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ claimedToken: LEGIT_ADDRESS }),
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(PASSED);
  });

  it('records a served form, and a refusal, by their order', async () => {
    const log = logInMemory();
    const recorder = createRecorder(log, () => undefined);
    const served: ServedForm = {
      outcome: 'served',
      contentType: 'text/markdown; charset=utf-8',
      body: '# a report',
      filename: null,
    };
    const deliveries: DeliveryService = {
      answer: () => Promise.resolve({ outcome: 'failed', reason: 'nothing was bought' }),
      serve: (reference) =>
        Promise.resolve(
          reference === 'order-1' ? served : { outcome: 'missing', reason: 'nothing was bought' },
        ),
    };
    const base = await serve(undefined, deliveries, recorder);

    await fetch(`${base}/delivery/view?${DELIVERY_PARAM}=order-1`);
    await fetch(`${base}/delivery/view?${DELIVERY_PARAM}=order-9`);
    await recorder.drained();

    expect(log.written).toEqual([
      deliveryServed('order-1', 'view'),
      deliveryRefused('order-9', 'nothing was bought'),
    ]);
  });
});

describe('keeping a report, which happens after the money has moved', () => {
  // `readReport` insists the answer names the order it belongs to.
  const REPORT_ANSWER = { order: 'order-1', markdown: '# a report', json: '{}' };

  function storeThat(outcome: Awaited<ReturnType<ReportStore['keep']>>): ReportStore {
    return {
      find: () => Promise.resolve({ outcome: 'ok', value: null }),
      keep: () => Promise.resolve(outcome),
    };
  }

  it('records that it was kept, and still answers kept', async () => {
    const log = logInMemory();
    const recorder = createRecorder(log, () => undefined);
    const keep = createKeepReport(storeThat({ outcome: 'ok', value: undefined }), recorder);

    await expect(keep('order-1', REPORT_ANSWER)).resolves.toEqual({ outcome: 'kept' });
    await recorder.drained();
    expect(log.written).toEqual([deliveryKept('order-1')]);
  });

  it('records that it was not kept, which is the expensive failure', async () => {
    const log = logInMemory();
    const recorder = createRecorder(log, () => undefined);
    const keep = createKeepReport(
      storeThat({ outcome: 'unavailable', reason: 'the store could not be written' }),
      recorder,
    );

    await expect(keep('order-1', REPORT_ANSWER)).resolves.toEqual({ outcome: 'not-kept' });
    await recorder.drained();
    expect(log.written).toEqual([deliveryNotKept('order-1', 'the store could not be written')]);
  });

  it('still answers the same when every way of recording fails', async () => {
    for (const { log } of BROKEN_LOGS) {
      const recorder = createRecorder(log, () => undefined);
      const keep = createKeepReport(storeThat({ outcome: 'ok', value: undefined }), recorder);

      await expect(keep('order-1', REPORT_ANSWER)).resolves.toEqual({ outcome: 'kept' });
    }
  });

  it('answers the same with no recorder at all', async () => {
    const keep = createKeepReport(storeThat({ outcome: 'ok', value: undefined }));

    await expect(keep('order-1', REPORT_ANSWER)).resolves.toEqual({ outcome: 'kept' });
  });
});

describe('a round of server work, end to end, into a real file', () => {
  let directory: string;
  let path: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'voxel-guard-round-'));
    path = join(directory, '.log.jsonl');
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  /**
   * Everything the server does in a round, against the real log module and a
   * real file — only the chain, the registry and the agent are stood in.
   *
   * This is the test that would catch a payload the chain refuses, or an order
   * of entries that does not verify, neither of which the unit tests above can
   * see because they record into memory.
   */
  it('leaves one unbroken chain of what it witnessed', async () => {
    const trustLog = createTrustLog(path);
    const said: string[] = [];
    const recorder = createRecorder(trustLog, (message) => said.push(message));
    const served: ServedForm = {
      outcome: 'served',
      contentType: 'text/markdown; charset=utf-8',
      body: '# a report',
      filename: null,
    };
    const deliveries: DeliveryService = {
      answer: () => Promise.resolve({ outcome: 'failed', reason: 'nothing was bought' }),
      serve: (reference) =>
        Promise.resolve(
          reference === 'order-1' ? served : { outcome: 'missing', reason: 'nothing was bought' },
        ),
    };
    const base = await serve(paymentsThatAnswer(PAID), deliveries, recorder, trustLog);

    // A verification, a payment, both forms handed over, and one refusal.
    await fetch(`${base}/verify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ claimedToken: LEGIT_ADDRESS }),
    });
    await fetch(`${base}/pay`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(PAY_REQUEST),
    });
    await fetch(`${base}/delivery/view?${DELIVERY_PARAM}=order-1`);
    await fetch(`${base}/delivery/download?${DELIVERY_PARAM}=order-1`);
    await fetch(`${base}/delivery/view?${DELIVERY_PARAM}=order-9`);
    await recorder.drained();

    const read = await trustLog.read();
    expect(read.outcome).toBe('ok');
    if (read.outcome !== 'ok') {
      return;
    }

    expect(said).toEqual([]);
    expect(read.value.verdict).toEqual({ outcome: 'intact', entries: 5 });
    expect(read.value.entries.map((entry) => entry.payload)).toEqual([
      verificationRecorded(LEGIT_ADDRESS, PASSED),
      paymentRecorded(PAY_REQUEST, PAID),
      deliveryServed('order-1', 'view'),
      deliveryServed('order-1', 'download'),
      deliveryRefused('order-9', 'nothing was bought'),
    ]);
    expect(read.value.entries.map((entry) => entry.source)).toEqual(
      Array.from({ length: 5 }, () => 'server-observed'),
    );

    // Nothing a round produces may carry an address, a URL or a role.
    const written = JSON.stringify(read.value.entries);
    expect(written).not.toContain('://');
    expect(written).not.toContain('legit');
    expect(written).not.toContain('role');
  });

  it('answers the record over its own route, verdict included', async () => {
    const trustLog = createTrustLog(path);
    const recorder = createRecorder(trustLog, () => undefined);
    const base = await serve(paymentsThatAnswer(PAID), undefined, recorder, trustLog);

    await fetch(`${base}/pay`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(PAY_REQUEST),
    });
    await recorder.drained();

    const answer: unknown = await (await fetch(`${base}${LOG_ROUTE}`)).json();

    expect(answer).toMatchObject({ verdict: { outcome: 'intact', entries: 1 } });
  });
});
