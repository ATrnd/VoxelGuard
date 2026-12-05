/**
 * The server's entry point: read the settings, refuse if they are wrong, and
 * otherwise listen on the local machine.
 *
 * The environment is already populated by the time this runs — Node loads the
 * env file itself via `--env-file`, so nothing here opens a file.
 */

import { AGE_ANCHOR_INDEX_PATH, createAgeAnchorIndex } from './age-anchor-index.js';
import { createAgeAnchoring } from './age-anchoring.js';
import { createAgeGate } from './age-gate.js';
import { createAgeChecker } from './age-proof-node.js';
import { createAgeJudging, createAgeRequests } from './age-proof.js';
import { createAgeNonces } from './age-claims.js';
import { ANCHOR_INDEX_PATH, createAnchorIndex } from './anchor-index.js';
import { createAnchorSubmitter } from './anchor-node.js';
import { createAnchorWriter } from './anchor.js';
import { createAnchoring, createStandingReader } from './anchoring.js';
import { createBadgeCheck } from './badge-check.js';
import { createChainClient } from './chain.js';
import { describeProblems, readSettings } from './config.js';
import { createDeliveryService } from './delivery.js';
import { createHttpServer, LISTEN_ADDRESS } from './http.js';
import { createTrustLog, LOG_PATH } from './log.js';
import { createPaying } from './paying.js';
import { createRecorder } from './recording.js';
import { createRegistryClient } from '@voxel-guard/concordium-registry';
import { startupLine } from './startup.js';

const result = readSettings(process.env);

if (result.outcome !== 'ok') {
  // Names the settings and what each should be. Never a value — the problem
  // type has nowhere to hold one.
  console.error(describeProblems(result.problems));
  process.exitCode = 1;
} else {
  const settings = result.settings;
  const chain = createChainClient(settings);
  const registry = createRegistryClient(settings);
  const badges = createBadgeCheck(registry);

  // The record, and the one thing allowed to write to it. A failure to record
  // is reported here and never to a caller, because an entry is worth strictly
  // less than the work it describes — see `recording.ts`.
  const trustLog = createTrustLog(LOG_PATH);
  const recorder = createRecorder(trustLog, (message) => {
    console.error(message);
  });

  const paying = await createPaying(settings, chain, badges, registry, recorder);

  // Anchoring the record on the chain, where its holder cannot rewrite it.
  //
  // The submitter and the index are built once; the writer shares the *very
  // same* signing queue the facilitator uses, because two transactions signed
  // at once from the fee-paying account would claim one nonce and a payment
  // must never be the one that loses.
  //
  // A failure to anchor is reported here and never to a caller, for the reason
  // a failure to record is: an anchor is worth strictly less than the payment
  // it attests to — see `anchoring.ts`.
  const anchorIndex = createAnchorIndex(ANCHOR_INDEX_PATH);
  const anchorSubmitter = createAnchorSubmitter(settings);
  const anchorWriter = createAnchorWriter({
    log: trustLog,
    index: anchorIndex,
    submitter: anchorSubmitter,
    queue: paying.signingQueue,
    finalizationTimeoutMs: settings.anchorFinalizationTimeoutMs,
  });
  const anchors = {
    writer: anchorWriter,
    standing: createStandingReader({
      index: anchorIndex,
      submitter: anchorSubmitter,
      timeoutMs: settings.nodeTimeoutMs,
    }),
    afterPayment: createAnchoring(anchorWriter, (message) => {
      console.error(message);
    }),
  };

  // The age check. Every transaction it writes — the request anchor before the
  // wallet sees a request, and the audit anchor after a pass — goes through the
  // *very same* signing queue the facilitator and the record's anchors use, for
  // the same reason: one nonce, one transaction at a time, and a payment is
  // never the one that loses.
  //
  // The gate holds sessions in memory and nowhere else, so a restart locks
  // everything. A failure to anchor an audit record is reported here and never
  // to a player: they proved their age, and a notarisation that did not go out
  // is the server's problem.
  const ageGate = createAgeGate({
    maxInFlight: settings.ageMaxChecksInFlight,
    sessionTtlMs: settings.ageSessionTtlMs,
  });
  const age = {
    gate: ageGate,
    proof: {
      ...createAgeRequests({
        network: settings.network,
        minimumAge: settings.ageMinimumYears,
        identityProviders: settings.ageIdentityProviders,
        submitter: anchorSubmitter,
        queue: paying.signingQueue,
        newSession: ageGate.mint,
        newNonce: createAgeNonces(),
        anchorTimeoutMs: settings.ageAnchorTimeoutMs,
      }),
      judge: createAgeJudging({
        checker: createAgeChecker(settings),
        timeoutMs: settings.nodeTimeoutMs,
        auditAnchoring: createAgeAnchoring({
          submitter: anchorSubmitter,
          queue: paying.signingQueue,
          report: (message) => {
            console.error(message);
          },
          // Its own file, never the record's index: a standing is decided from
          // anchors of the record's head alone. See `age-anchor-index.ts`.
          index: createAgeAnchorIndex(AGE_ANCHOR_INDEX_PATH),
        }).anchor,
      }),
    },
    recorder,
  };

  // Anything a previous run left in flight is settled by reading the chain,
  // never by submitting again. Done before listening, so no new payment can
  // race a record that is still being resolved.
  await paying.payments.resolveOutstanding();

  // Serving out of the very store the paying side writes into, so a delivery
  // can only ever answer for something that was really bought.
  const server = createHttpServer(
    settings,
    chain,
    badges,
    paying.payments,
    createDeliveryService(paying.reports),
    recorder,
    trustLog,
    anchors,
    age,
  );

  server.listen(settings.port, LISTEN_ADDRESS, () => {
    // The port and the network are the only setting values permitted here, and
    // `startupLine` is where that rule is tested.
    console.log(startupLine(settings));
  });
}
