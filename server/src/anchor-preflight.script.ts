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
import { credentials } from '@grpc/grpc-js';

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
      submitter: createAnchorSubmitter(settings),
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
