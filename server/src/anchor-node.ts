/**
 * The real register-data path: the only place in the server that signs
 * something which is not a payment.
 *
 * It implements the two-method `AnchorSubmitter` seam from `anchor.ts` and
 * holds no judgement at all — no deadline, no comparison, no decision about
 * what anything means. Everything worth probing lives behind that seam and is
 * tested without a node; what is left here is the SDK call sequence, which only
 * a real testnet can confirm. That is `anchor.network.test.ts`, run by hand.
 *
 * **It holds the fee-paying key and never shows it.** The key reaches
 * `buildBasicAccountSigner` and nothing else: nothing here logs, throws with,
 * or returns any part of it, and a thrown SDK error is turned into one of our
 * own reasons by the caller before anybody sees it.
 *
 * `chain.ts` states that it neither sends nor signs anything and that when the
 * server did hold a key, that module still would not be where it is used. This
 * is where it is used instead.
 *
 * Reuses what the research proved — `Transaction.registerData` with a
 * `DataBlob`, signed with `buildBasicAccountSigner`, read back with
 * `getBlockItemStatus` — and adds nothing to it but the narrowing.
 */

import {
  AccountAddress,
  buildBasicAccountSigner,
  DataBlob,
  TransactionExpiry,
  TransactionHash,
  TransactionKindString,
  TransactionStatusEnum,
  TransactionSummaryType,
} from '@concordium/web-sdk';
import { ConcordiumGRPCNodeClient } from '@concordium/web-sdk/nodejs';
import { Transaction } from '@concordium/web-sdk/transactions';
import { credentials } from '@grpc/grpc-js';

import type { AnchorSubmitter, RegisteredData } from './anchor.js';
import type { Settings } from './config.js';

/**
 * How long a submitted anchor stays valid if it never reaches a block.
 *
 * Five minutes, as the research used. Long enough that a slow block does not
 * waste the fee, short enough that an anchor cannot be resurrected much later
 * against a record that has moved on.
 */
const EXPIRY_SECONDS = 300;

/** Hex from the chain back into the bytes that were registered. */
function bytesFromHex(hex: string): Uint8Array {
  return Uint8Array.from(Buffer.from(hex, 'hex'));
}

/**
 * A plain copy into a fresh `ArrayBuffer`, which is what `DataBlob` takes.
 *
 * Copied rather than handed `bytes.buffer`: a `Uint8Array`'s underlying buffer
 * may be a `SharedArrayBuffer` and may be longer than the view onto it, so
 * passing it through would be both a type error and, for a subarray, the wrong
 * bytes. The research hit this and solved it the same way.
 */
function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export function createAnchorSubmitter(settings: Settings): AnchorSubmitter {
  // Built once, as `chain.ts` builds its own: a client holds a connection, and
  // anchoring is not a reason to make a new one every time.
  const client = new ConcordiumGRPCNodeClient(
    settings.nodeAddress,
    settings.nodePort,
    credentials.createSsl(),
    { timeout: settings.nodeTimeoutMs },
  );

  const sender = AccountAddress.fromBase58(settings.facilitatorAccount);
  const signer = buildBasicAccountSigner(settings.facilitatorSigningKey);

  return {
    submit: async (data: Uint8Array): Promise<string> => {
      // The nonce is read here, inside the signing queue's hold — which is the
      // whole reason that queue exists. Reading it outside would be reading a
      // number another signing could already have taken.
      const nonce = await client.getNextAccountNonce(sender);

      const signable = Transaction.registerData({ data: new DataBlob(toArrayBuffer(data)) })
        .addMetadata({
          sender,
          nonce: nonce.nonce,
          expiry: TransactionExpiry.fromEpochSeconds(
            Math.floor(Date.now() / 1000) + EXPIRY_SECONDS,
          ),
        })
        .build();

      // `signAndFinalize` finalises the *transaction object* for submission. It
      // is not the chain's finalisation — that is waited for separately, under
      // our own deadline, by whoever called this.
      const signed = await Transaction.signAndFinalize(signable, signer);
      return (await client.sendTransaction(signed)).toString();
    },

    registered: async (transaction: string): Promise<RegisteredData> => {
      const status = await client.getBlockItemStatus(TransactionHash.fromHexString(transaction));
      if (status.status !== TransactionStatusEnum.Finalized) {
        // Received or Committed: on its way, not yet the chain's final word.
        return { state: 'waiting' };
      }

      const summary = status.outcome.summary;
      // Null when this SDK cannot read what the node sent. Unreadable is not
      // "it is not ours", so it stays waiting and the deadline decides — the
      // same reading `chain.ts` takes of the same field.
      if (summary === null) {
        return { state: 'waiting' };
      }
      // The SDK's own enum members rather than the string literals they happen
      // to carry: lint refuses an enum compared against a bare string, and
      // rightly — the literal would silently stop matching if a member's value
      // were ever changed.
      if (
        summary.type !== TransactionSummaryType.AccountTransaction ||
        summary.transactionType !== TransactionKindString.RegisterData
      ) {
        return { state: 'final-not-data' };
      }

      return { state: 'final', data: bytesFromHex(summary.dataRegistered.data) };
    },
  };
}
