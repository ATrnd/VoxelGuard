/**
 * The agent really does sell at the URL this server builds, over a real socket.
 *
 * **Not part of `npm run check` or the pre-commit hook** —
 * `vitest.config.mjs` excludes `*.network.test.ts`, and only
 * `npm run test:network` runs it. It needs the agent process running:
 * `npm run dev:agent`.
 *
 * **It spends nothing, and cannot.** A purchase needs a payment signature, and
 * nothing here builds one — every request below is a bare `GET`, so the most
 * that can happen is the agent answering `402` with its terms. No payer client
 * is constructed, so there is no key in this file's reach at all.
 *
 * What it is for: `paying.test.ts` asserts the shape of the URL the server
 * buys from, against nothing. This asserts that the agent on the other end
 * agrees — the path it sells at, the parameter it reads the order from, the
 * wallet it wants paying, and the price it charges. Those four are the whole
 * of the agreement between the two processes, and three of them are duplicated
 * literals rather than shared code, because `shared-types` ships no JavaScript
 * and the agent may not import the server.
 *
 * Getting any of them wrong used to cost a real purchase to discover. The
 * `agent-delivery` by-hand round found the order parameter working for real;
 * this is the version of that finding which costs nothing to repeat.
 */

import { CONCORDIUM_TESTNET_CAIP2 } from '@x402/concordium';
import { decodePaymentRequiredHeader } from '@x402/core/http';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { readSettings } from './config.js';
import { createPayeeLookup } from './payee.js';
import { PAYMENT_REQUIRED_HEADER } from './payer.js';
import { reportUrlFor } from './paying.js';
import { EUDEMO_ASSET, MARKET_DATA_REPORT_ATOMIC } from './price.js';
import { createRegistryClient } from '@voxel-guard/concordium-registry';

/** The order this asks about. Never paid for, so naming it costs nothing. */
const ORDER = 'live-sells-probe';

/** Agent 1309, the legit merchant this server is configured to buy from. */
const AGENT_TOKEN_ID = '1309';

/** The settings, or a failure that says which are missing and never a value. */
function settings() {
  const read = readSettings(process.env);
  if (read.outcome !== 'ok') {
    throw new Error(
      `settings incomplete: ${read.problems.map((problem) => problem.name).join(', ')}`,
    );
  }
  return read.settings;
}

/** Ask the agent for a report, paying nothing. */
async function askUnpaid(order: string = ORDER): Promise<Response> {
  const url = reportUrlFor(settings().agentUrl, order);
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (response.status === 503) {
    throw new Error('the agent answered 503 — it is running but not ready yet');
  }
  return response;
}

/** The terms the agent states in its `402`. */
function termsFrom(response: Response) {
  const header = response.headers.get(PAYMENT_REQUIRED_HEADER);
  if (header === null) {
    throw new Error('the agent demanded a payment without stating its terms');
  }
  const [accepted] = decodePaymentRequiredHeader(header).accepts;
  if (accepted === undefined) {
    throw new Error('the agent stated terms with nothing acceptable in them');
  }
  return accepted;
}

describe('the agent sells at the URL the server builds', () => {
  it('answers a bare request for that URL with a demand for payment', async () => {
    const response = await askUnpaid();

    // `402`, not `404`: a wrong path is answered "no such resource", so this
    // passing means the path the server buys from is the path the agent sells.
    expect(response.status).toBe(402);
  });

  it('reads the order from the parameter the server sends it', async () => {
    // The agent refuses a paid request naming no order — but only after
    // verifying, so price discovery still works without one. Both are asked
    // here, and the demand must be identical: the order is what is bought, not
    // part of what it costs.
    const withOrder = termsFrom(await askUnpaid());
    const withoutOrder = termsFrom(
      await fetch(`${settings().agentUrl}/report`, { signal: AbortSignal.timeout(15000) }),
    );

    expect(withOrder.payTo).toBe(withoutOrder.payTo);
    expect(withOrder.amount).toBe(withoutOrder.amount);
    expect(withOrder.asset).toBe(withoutOrder.asset);
  });

  it('keeps an order reference intact through the query it is sent in', async () => {
    const awkward = 'live-probe_1-2';
    const url = new URL(reportUrlFor(settings().agentUrl, awkward));

    expect(url.pathname).toBe('/report');
    expect(url.searchParams.get('order')).toBe(awkward);
    expect((await askUnpaid(awkward)).status).toBe(402);
  });
});

describe('what the agent asks to be paid', () => {
  it('names the wallet the registry gives for agent 1309, not its own setting', async () => {
    // Established from the registry here, and by the agent from the registry
    // there. Two processes asking the same question of the same source is what
    // makes this worth a live run: neither is reading the other's answer.
    const payee = await createPayeeLookup(createRegistryClient(settings())).find(AGENT_TOKEN_ID);
    if (payee.outcome !== 'wallet') {
      throw new Error('the registry gave no payment wallet for agent 1309');
    }

    expect(termsFrom(await askUnpaid()).payTo).toBe(payee.account);
  });

  it('charges its own price, in EUDemo, on Concordium testnet', async () => {
    const terms = termsFrom(await askUnpaid());

    // The price is stated by the agent and merely *checked* by the server: a
    // disagreement is refused loudly rather than reconciled, so this is the
    // cheap way to find one. Compared against the library's own network id
    // rather than a literal, because that is what both halves compute from.
    expect(terms.amount).toBe(MARKET_DATA_REPORT_ATOMIC);
    expect(terms.asset).toBe(EUDEMO_ASSET);
    expect(terms.network).toBe(CONCORDIUM_TESTNET_CAIP2);
    expect(terms.scheme).toBe('exact');
  });

  it('names this server’s own facilitator as the fee payer', async () => {
    // The third party in the agreement. Proves the agent is asking *our*
    // facilitator to sponsor the fee rather than some other one — which is
    // also why the facilitator runs on a fixed port it can be configured with.
    //
    // Compared as a boolean so a mismatch reports `false` rather than printing
    // an account from the settings.
    const terms = termsFrom(await askUnpaid());
    const feePayer = (terms.extra as { readonly feePayer?: string } | undefined)?.feePayer;

    expect(feePayer === settings().facilitatorAccount).toBe(true);
  });

  it('hands over nothing for a request that pays nothing', async () => {
    const response = await askUnpaid();
    const body: unknown = await response.json();

    // No report in a `402`, in either of its forms.
    expect(JSON.stringify(body)).not.toContain('markdown');
    expect(JSON.stringify(body)).not.toContain('"json"');
  });
});

describe('this check cannot spend anything', () => {
  it('leaves the agent still demanding payment afterwards', async () => {
    // The observable form of "nothing was bought". Every request above is a
    // bare `GET`; value moves only on a payment signature, and nothing here
    // builds one — no payer client is constructed in this file, so there is no
    // key within its reach. If any request had somehow unlocked the resource,
    // this one would come back `200` carrying a report.
    const again = await askUnpaid();

    expect(again.status).toBe(402);
    expect(JSON.stringify(await again.json())).not.toContain('markdown');
  });

  it('is excluded from the standard run by the pattern, not by a list', () => {
    // So a second network check is excluded the moment it is named, rather
    // than when somebody remembers to add it.
    const standard = readFileSync(new URL('../vitest.config.mjs', import.meta.url), 'utf8');

    expect(standard).toContain('*.network.test.ts');
  });
});
