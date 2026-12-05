/**
 * What to know before spending anything on anchors: a read-only pre-flight.
 *
 * **It submits nothing and signs nothing.** Every number here comes from
 * reading a file or asking the node a question. Run it as often as you like; it
 * cannot cost a fee and cannot change the record.
 *
 * It exists because the by-hand round in this change spends real CCD and real
 * EUDemo, and every way that round can fail halfway through is something this
 * can answer in advance: settings that will not load, a node that will not
 * answer, an account with nothing to pay a fee with, a record that is already
 * damaged, an index left over from a previous run.
 *
 * It also prints **the exact bytes the next anchor would register**, which is
 * the cheapest possible way to see that an anchor carries a version, a position
 * and two hashes and nothing else — no order reference, no address.
 *
 * It lists **the age check's audit anchors**, newest first, each read back off
 * the chain to say whether the bytes there carry the hash it was recorded
 * under. This is where an audit anchor becomes findable after the fact: the
 * transaction is deliberately absent from the trust-log entry and from
 * `AgeOutcome`, and before this existed the only trace was one line on the
 * error stream. An anchor the chain has not caught up with reads
 * `unconfirmed` and is not a problem — an audit anchor waits for no
 * finalisation by design.
 *
 * Given a transaction it reports what those bytes are and what they cover,
 * whether or not the index has heard of it:
 *
 * ```
 * npm run preflight:anchor --workspace @voxel-guard/server -- <transaction>
 * ```
 *
 * That is the way back from a bare hash in a scrollback to the audit record it
 * covered, and the only way for the anchors written before the index existed —
 * an audit anchor has no back-link, unlike the record's.
 *
 * **Nothing here prints a setting's value.** Not the accounts, not the node
 * address, and certainly not a key: `startup.ts` permits the port and the
 * network and this permits neither. What it prints is chain state, file state
 * and bytes — facts about the world rather than about the configuration. The
 * one exception is a refusal, which names settings and never values, exactly as
 * `describeProblems` already does.
 *
 * Run it with:
 *
 * ```
 * npm run preflight:anchor --workspace @voxel-guard/server
 * ```
 *
 * It is a `*.script.ts`, so `tsconfig.build.json` keeps it out of `dist` — it
 * is typechecked and linted like everything else and ships in nothing. See
 * `scripts.test.ts` for the test that holds that true.
 */

import { readFile } from 'node:fs/promises';

import { AccountAddress } from '@concordium/web-sdk';
import { ConcordiumGRPCNodeClient } from '@concordium/web-sdk/nodejs';
import { VerificationAuditRecordV1, VerificationRequestV1 } from '@concordium/web-sdk/wasm';
import { credentials } from '@grpc/grpc-js';

import { AGE_ANCHOR_INDEX_PATH, createAgeAnchorIndex } from './age-anchor-index.js';
import type { RegisteredData } from './anchor.js';
import { ANCHOR_INDEX_PATH, createAnchorIndex } from './anchor-index.js';
import { anchorBytes, ANCHOR_VERSION, MAX_REGISTER_DATA_BYTES } from './anchor-bytes.js';
import { createStandingReader } from './anchoring.js';
import { createAnchorSubmitter } from './anchor-node.js';
import { createChainClient } from './chain.js';
import { describeProblems, readSettings } from './config.js';
import { createTrustLog, LOG_PATH } from './log.js';
import { EUDEMO_ASSET, MARKET_DATA_REPORT_ATOMIC } from './price.js';

/**
 * The floor the fee-paying account is checked against, in micro CCD.
 *
 * **A guard against an empty account, not a measurement of a fee.** One
 * register-data transaction costs a small fraction of this; the by-hand round
 * records what it actually cost by reading this balance before and after. If
 * that figure ever gets measured properly it belongs in
 * `docs/handoff/concordium.md`, not here.
 */
const FEE_FLOOR_MICRO_CCD = 1_000_000n;

/** How many anchors the by-hand round is budgeted for. */
const PLANNED_ANCHORS = 5;

/**
 * How many audit anchors are listed.
 *
 * Bounded because this reads each one back off the chain, and because an
 * operator looking for the anchor a round just wrote wants the newest few
 * rather than every one ever written. The cap is reported when it bites.
 */
const RECENT_AUDIT_ANCHORS = 5;

/** Micro CCD as a decimal string, without going near a float. */
function ccd(micro: bigint): string {
  const whole = micro / 1_000_000n;
  const fraction = (micro % 1_000_000n).toString().padStart(6, '0');
  return `${whole.toString()}.${fraction}`;
}

/** EUDemo's smallest unit as a decimal string. Six decimals, like CCD. */
function eudemo(atomic: bigint): string {
  return ccd(atomic);
}

function say(label: string, value: string): void {
  console.log(`  ${label.padEnd(34, ' ')} ${value}`);
}

const result = readSettings(process.env);

if (result.outcome !== 'ok') {
  // Names the settings and what each should be. Never a value.
  console.error(describeProblems(result.problems));
  process.exitCode = 1;
} else {
  const settings = result.settings;
  const problems: string[] = [];

  console.log('\nanchor pre-flight — reads only, submits nothing\n');

  // --- the record ----------------------------------------------------------

  const log = createTrustLog(LOG_PATH);
  const head = await log.head();
  const view = await log.read();

  console.log('the record');
  if (head.outcome !== 'ok' || view.outcome !== 'ok') {
    say('state', 'UNREADABLE — fix this before anything else');
    problems.push('the record could not be read');
  } else {
    say('entries', String(view.value.entries.length));
    say(
      'verdict',
      view.value.verdict.outcome === 'intact'
        ? `intact (${String(view.value.verdict.entries)} entries)`
        : `BROKEN at ${String(view.value.verdict.at)}: ${view.value.verdict.problem}`,
    );
    say('head position', String(head.value.seq));
    say('head hash', head.value.hash);
    if (view.value.verdict.outcome !== 'intact') {
      problems.push('the record is broken, so an anchor over it would pin damage');
    }
    if (head.value.seq === 0) {
      problems.push('the record is empty, so there is nothing an anchor could pin yet');
    }
  }

  // --- the index -----------------------------------------------------------

  const index = createAnchorIndex(ANCHOR_INDEX_PATH);
  const latest = await index.latest();

  console.log('\nthe anchor index');
  if (latest.outcome !== 'ok') {
    say('state', `UNREADABLE — ${latest.reason}`);
    problems.push('the anchor index could not be read');
  } else if (latest.value === null) {
    say('anchors', 'none — the next anchor will be the first');
  } else {
    say('latest position', String(latest.value.seq));
    say('latest transaction', latest.value.transaction);
  }

  // --- the age check's audit anchors ---------------------------------------

  // Built once and shared with the standing below. Nothing on it is called
  // here but `registered`, which reads.
  const submitter = createAnchorSubmitter(settings);

  /** What the chain holds for one transaction, in words. */
  const lookUp = async (
    transaction: string,
  ): Promise<
    | { readonly state: 'audit'; readonly hash: string }
    | { readonly state: 'request' }
    | { readonly state: 'other-bytes' }
    | { readonly state: 'not-data' }
    | { readonly state: 'waiting' }
    | { readonly state: 'unknown' }
    | { readonly state: 'unreadable' }
  > => {
    let held: RegisteredData;
    try {
      held = await submitter.registered(transaction);
    } catch (error) {
      // **Only the status code is read, never the message** — a gRPC message
      // can carry an address, and this file prints what it is given. The code
      // is one of a fixed set of names and carries nothing.
      //
      // The node answers `NOT_FOUND` for a transaction it has no record of,
      // which `registered` lets throw because for the record's anchors a throw
      // is something to retry under a deadline. Here it is an answer: a hash
      // from a scrollback that the chain never saw is a different thing from a
      // node that cannot be reached, and telling an operator to check the node
      // when the node is fine would send them the wrong way.
      //
      // The code is the SDK's `RpcError` name rather than `@grpc/grpc-js`'s
      // numeric `status`. Probed by hand against a real node, because the two
      // look alike in the types and only one of them matches.
      if ((error as { readonly code?: unknown }).code === 'NOT_FOUND') {
        return { state: 'unknown' };
      }
      return { state: 'unreadable' };
    }
    if (held.state === 'final-not-data') {
      return { state: 'not-data' };
    }
    if (held.state !== 'final') {
      return { state: 'waiting' };
    }
    try {
      const decoded = VerificationAuditRecordV1.decodeAnchor(held.data);
      if (decoded.type === 'CCDVAA' && decoded.version === 1) {
        return { state: 'audit', hash: Buffer.from(decoded.hash).toString('hex') };
      }
    } catch {
      // Not an audit anchor. Try the other kind before giving up, so the two
      // are told apart rather than both reported as unreadable.
    }
    try {
      const decoded = VerificationRequestV1.decodeAnchor(held.data);
      if (decoded.type === 'CCDVRA') {
        return { state: 'request' };
      }
    } catch {
      // Neither kind.
    }
    return { state: 'other-bytes' };
  };

  console.log('\nthe age check audit anchors');

  const ageIndex = createAgeAnchorIndex(AGE_ANCHOR_INDEX_PATH);
  // One more than is shown, so an older one left out can be said out loud
  // rather than silently dropped.
  const recent = await ageIndex.recent(RECENT_AUDIT_ANCHORS + 1);

  if (recent.outcome !== 'ok') {
    say('state', `UNREADABLE — ${recent.reason}`);
    problems.push('the age anchor index could not be read');
  } else if (recent.value.length === 0) {
    say('audit anchors', 'none have been written');
  } else {
    if (recent.value.length > RECENT_AUDIT_ANCHORS) {
      say('audit anchors', `the newest ${String(RECENT_AUDIT_ANCHORS)}, and older ones not shown`);
    }
    // Newest first, because the one just written is the one being looked for.
    for (const anchor of recent.value.slice(0, RECENT_AUDIT_ANCHORS)) {
      say('audit anchor', `${anchor.at}  ${anchor.transaction}`);
      say('  recorded as covering', anchor.hash);

      const held = await lookUp(anchor.transaction);
      if (held.state === 'audit' && held.hash === anchor.hash) {
        say('  the chain', 'confirmed — the bytes carry that hash');
      } else if (held.state === 'audit') {
        say('  the chain', `CARRIES ANOTHER HASH — ${held.hash}`);
        problems.push('an audit anchor on chain carries a hash it was not recorded under');
      } else if (held.state === 'request') {
        say('  the chain', 'THE OTHER KIND — those bytes are a request anchor');
        problems.push('an audit anchor was recorded for a request anchor');
      } else if (held.state === 'other-bytes' || held.state === 'not-data') {
        say('  the chain', 'NOT AN ANCHOR — those bytes are neither kind');
        problems.push('an audit anchor was recorded for bytes that are neither kind of anchor');
      } else if (held.state === 'waiting') {
        // Never a problem: an audit anchor waits for no finalisation, so one
        // the chain has not caught up with is expected rather than wrong.
        say('  the chain', 'unconfirmed — not in a finalised block yet');
      } else if (held.state === 'unknown') {
        say('  the chain', 'unconfirmed — no record of that transaction');
      } else {
        say('  the chain', 'unconfirmed — the transaction could not be read');
      }
    }
  }

  // --- one anchor, named by hand -------------------------------------------

  // The half that recovers an anchor written before this index existed: an
  // audit anchor has no back-link, unlike the record's, so a hash from a
  // scrollback or an explorer is the only way back to what it covered.
  const asked = process.argv[2];
  if (asked !== undefined) {
    console.log('\nthe anchor you asked about');
    if (!/^[0-9a-f]{64}$/.test(asked)) {
      say('state', 'NOT A TRANSACTION HASH — 64 lowercase hex characters');
    } else {
      say('transaction', asked);
      const held = await lookUp(asked);
      if (held.state === 'audit') {
        say('kind', 'an age audit anchor, version 1');
        say('covers audit record', held.hash);
      } else if (held.state === 'request') {
        say('kind', 'an age request anchor, not an audit anchor');
      } else if (held.state === 'other-bytes') {
        say('kind', 'registered data, but neither kind of age anchor');
      } else if (held.state === 'not-data') {
        say('kind', 'not a registration of data at all');
      } else if (held.state === 'waiting') {
        say('kind', 'submitted, but not in a finalised block yet');
      } else if (held.state === 'unknown') {
        say('kind', 'the chain has no record of that transaction');
      } else {
        say('kind', 'COULD NOT BE READ — is the node reachable?');
      }
    }
  }

  // --- what the next anchor would carry ------------------------------------

  if (head.outcome === 'ok' && head.value.seq > 0 && latest.outcome === 'ok') {
    const bytes = anchorBytes({
      version: ANCHOR_VERSION,
      seq: head.value.seq,
      hash: head.value.hash,
      previous: latest.value?.transaction ?? null,
    });

    console.log('\nthe bytes the next anchor would register');
    if (bytes.outcome !== 'ok') {
      say('state', `REFUSED — ${bytes.reason}`);
      problems.push('the next anchor would not fit in one transaction');
    } else {
      say(
        'length',
        `${String(bytes.value.byteLength)} of ${String(MAX_REGISTER_DATA_BYTES)} bytes`,
      );
      console.log(`\n    ${new TextDecoder().decode(bytes.value)}\n`);
      // Worth looking at rather than taking on trust: a version, a position and
      // two hashes. No order reference, no delivery reference, no address.
    }
  }

  // --- what the by-hand round needs to be out of the way --------------------

  console.log('\nthe by-hand round');

  // A leftover backup is the one thing that stops the tamper demo before it
  // starts: the script refuses to overwrite it, on purpose, because the second
  // run would back up an already-tampered file and lose the good copy.
  // Its **entry count** is reported rather than a command to run. This once
  // said "restore or remove it" about a backup eleven entries shorter than the
  // record, and the restore half of that advice would have lost them. Which way
  // to resolve it depends on which file is ahead, so that is what gets shown.
  const backup = await readFile(`${LOG_PATH}.bak`, 'utf8').then(
    (text) => text.split('\n').filter((line) => line.trim() !== '').length,
    () => null,
  );
  if (backup === null) {
    say('record backup', 'none, as it should be');
  } else {
    const held = view.outcome === 'ok' ? view.value.entries.length : 0;
    say(
      'record backup',
      `IN THE WAY — ${String(backup)} entries against the record's ${String(held)}`,
    );
    problems.push(
      backup >= held
        ? 'a record backup is in the way; it is not shorter, so restoring it is safe'
        : 'a record backup is in the way and is SHORTER than the record — move it aside, never restore it',
    );
  }

  // The round cannot be played without the merchant, and finding that out at
  // the Pay step is a worse way to learn it.
  const reachable = await fetch(`${settings.agentUrl}/health`, {
    signal: AbortSignal.timeout(settings.nodeTimeoutMs),
  }).then(
    (answer) => answer.ok,
    () => false,
  );
  say('merchant agent', reachable ? 'answering' : 'NOT ANSWERING — start it before the round');
  if (!reachable) {
    problems.push('the merchant agent is not answering, so no round can be paid for');
  }

  // --- the chain -----------------------------------------------------------

  console.log('\nthe chain');

  const client = new ConcordiumGRPCNodeClient(
    settings.nodeAddress,
    settings.nodePort,
    credentials.createSsl(),
    { timeout: settings.nodeTimeoutMs },
  );

  try {
    const info = await client.getAccountInfo(
      AccountAddress.fromBase58(settings.facilitatorAccount),
    );
    const micro = info.accountAmount.microCcdAmount;
    say('fee account holds', `${ccd(micro)} CCD`);
    say('anchors budgeted', String(PLANNED_ANCHORS));
    if (micro < FEE_FLOOR_MICRO_CCD) {
      problems.push(`the fee-paying account holds under ${ccd(FEE_FLOOR_MICRO_CCD)} CCD`);
    }
  } catch {
    // The reason is deliberately not read: a gRPC error can carry an address.
    say('fee account holds', 'COULD NOT BE READ — is the node reachable?');
    problems.push('the fee-paying account balance could not be read');
  }

  const chain = createChainClient(settings);
  const holding = await chain.holding(settings.playerAccount, EUDEMO_ASSET);
  if (holding.outcome === 'holds') {
    const atomic = BigInt(holding.atomic);
    say('paying account holds', `${eudemo(atomic)} EUDemo`);
    say('one paid round costs', `${eudemo(BigInt(MARKET_DATA_REPORT_ATOMIC))} EUDemo`);
    if (atomic < BigInt(MARKET_DATA_REPORT_ATOMIC)) {
      problems.push('the paying account cannot afford one round');
    }
  } else {
    say('paying account holds', `COULD NOT BE READ — ${holding.reason}`);
    problems.push('the paying EUDemo balance could not be read');
  }

  // --- the standing, as the page would show it ------------------------------

  if (view.outcome === 'ok') {
    const standing = await createStandingReader({
      index,
      submitter,
      timeoutMs: settings.nodeTimeoutMs,
    }).standing(view.value.entries);

    console.log('\nthe standing right now');
    say('outcome', standing.outcome);
    if (standing.outcome === 'anchored') {
      say('anchored up to', String(standing.seq));
      say('entries beyond it', String(standing.beyond));
    }
    if (standing.outcome === 'contradicted') {
      say('contradicted at', String(standing.seq));
      problems.push('the record is already contradicted — restore it before anchoring');
    }
    if (standing.outcome === 'unconfirmed') {
      say('reason', standing.reason);
    }
  }

  console.log('');
  if (problems.length === 0) {
    console.log('ready: nothing above needs attention before spending.\n');
  } else {
    console.log('NOT ready:');
    for (const problem of problems) {
      console.log(`  - ${problem}`);
    }
    console.log('');
    process.exitCode = 1;
  }
}
