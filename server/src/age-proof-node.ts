/**
 * The real checker: an age proof judged against the chain.
 *
 * **This is the only file in the age check that knows a node exists.** Every
 * decision about what a result *means* lives in `age-proof.ts`, behind the
 * {@link AgeChecker} seam, so the mapping that must never call an outage a
 * failure is exercised in tests with no network. What is here is the part that
 * genuinely cannot be: holding a client and calling the library.
 *
 * Shaped after `anchor-node.ts`, which does the same job for the record's
 * anchors, and for the same reason — the client is built once, because a client
 * holds a connection and judging a proof is not a reason to open a new one.
 *
 * **It signs nothing and spends nothing.** Judging only reads: cryptographic
 * parameters, the credentials' public data, the anchor's transaction status.
 * The one transaction a passed check leads to is the audit anchor, which is
 * written elsewhere, through the queue.
 */

import { credentials } from '@grpc/grpc-js';

import { VerificationAuditRecordV1, VerifiablePresentationV1 } from '@concordium/web-sdk/wasm';
import { ConcordiumGRPCNodeClient } from '@concordium/web-sdk/nodejs';

import type { AgeChecked, AgeChecker, ProvenStatement } from './age-proof.js';
import { sdkNetwork } from './sdk-network.js';
import type { Settings } from './config.js';

/**
 * What the audit record is identified by.
 *
 * The record never leaves this process — only its hash does — so this is a
 * label and not a reference anybody can look up. **Deliberately not the
 * session**, which is the one value in an age check that unlocks something: the
 * hash of the record goes into an append-only log, and the record's id is
 * inside the bytes that hash commits to.
 */
const RECORD_ID = 'age-check';

export function createAgeChecker(settings: Settings): AgeChecker {
  // Built once, as `anchor-node.ts` builds its own: a client holds a
  // connection, and judging a proof is not a reason to make a new one.
  const client = new ConcordiumGRPCNodeClient(
    settings.nodeAddress,
    settings.nodePort,
    credentials.createSsl(),
    { timeout: settings.nodeTimeoutMs },
  );

  return {
    /**
     * The cheapest question the chain can be asked.
     *
     * Cryptographic parameters rather than, say, a block: judging needs them
     * anyway, they do not change, and a node that will answer this is a node
     * that is answering. Any failure at all is read as "not answering" — which
     * is the point, because the caller turns that into `unavailable` rather
     * than into an accusation about a player.
     */
    answering: async (): Promise<boolean> => {
      await client.getCryptographicParameters();
      return true;
    },

    check: async (request, presentation): Promise<AgeChecked> => {
      const result = await VerificationAuditRecordV1.createChecked(
        RECORD_ID,
        request,
        VerifiablePresentationV1.fromJSON(presentation),
        client,
        sdkNetwork(settings.network),
      );

      if (result.type === 'failed') {
        // The library's own message is **not** passed on. It can carry a block
        // hash, a credential identifier or an address, and this reason reaches
        // a browser and an append-only record. The caller writes its own.
        return { outcome: 'rejected', reason: 'the library rejected the proof' };
      }

      return {
        outcome: 'checked',
        recordHash: Buffer.from(
          VerificationAuditRecordV1.computeAnchorHash(result.result),
        ).toString('hex'),
        // Encoded by the library rather than rebuilt by us from the hash above.
        // Both are derived from the same record, so they agree by construction
        // — and `age-anchoring.test.ts` asserts that they do.
        auditAnchor: VerificationAuditRecordV1.createAnchor(result.result),
        proven: provenIn(result.result.presentation),
      };
    },
  };
}

/**
 * Every statement the presentation actually proved, flattened.
 *
 * Read from the credentials rather than from the request, because the point of
 * reading them is to find out whether the answer differed from the ask — a
 * disclosed value appears here and nowhere else.
 */
function provenIn(presentation: VerifiablePresentationV1.Type): readonly ProvenStatement[] {
  return presentation.verifiableCredential.flatMap(
    (credential) => credential.credentialSubject.statement,
  );
}
