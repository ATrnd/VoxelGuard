/**
 * Asking the Concordium node one read-only question.
 *
 * The whole chain is behind {@link ChainClient}: one method, answering with a
 * value whether the node replied or not. **It never throws.** That is the same
 * shape the game core already uses for its ports — a failure is a value — and
 * it is what lets the status endpoint be tested without a network.
 *
 * Nothing here sends, signs or submits anything. The server holds no key yet,
 * and when it does, this module still will not be where it is used.
 *
 * See openspec/specs/server-runtime.
 */

import {
  AccountAddress,
  isSuccessTransaction,
  TransactionHash,
  TransactionStatusEnum,
} from '@concordium/web-sdk';
import { ConcordiumGRPCNodeClient } from '@concordium/web-sdk/nodejs';
import { credentials } from '@grpc/grpc-js';

import type { Settings } from './config.js';

/** What the node said, or why it did not. */
export type ChainStatus =
  | {
      readonly reachable: true;
      readonly nodeVersion: string;
      /**
       * How far the chain has got, as text: the height is a `bigint`, which
       * JSON cannot hold, and nobody should be doing arithmetic on it here.
       */
      readonly blockHeight: string;
    }
  | { readonly reachable: false; readonly reason: string };

/**
 * What the chain says about one transaction.
 *
 * Three answers, and the third is the one that matters: **could not confirm is
 * not the same as did not happen.** A transaction that is still pending, or a
 * node that cannot be reached, must never be reported as a payment that
 * failed — the money may well have moved.
 */
export type Settlement =
  | { readonly outcome: 'settled' }
  | { readonly outcome: 'not-settled'; readonly reason: string }
  | { readonly outcome: 'could-not-confirm'; readonly reason: string };

/** What the chain says an account holds of one token. */
export type Holding =
  | { readonly outcome: 'holds'; readonly atomic: string }
  | { readonly outcome: 'could-not-read'; readonly reason: string };

/** The one way the rest of the server may ask about the chain. */
export type ChainClient = {
  readonly check: () => Promise<ChainStatus>;
  /**
   * Whether the chain records this transaction as successful.
   *
   * Asked instead of trusting whoever submitted it: a facilitator reporting
   * `success` is a claim, and the chain is the fact.
   */
  readonly settlement: (transactionHash: string) => Promise<Settlement>;
  /** What an account holds of a protocol-level token, in its smallest unit. */
  readonly holding: (account: string, tokenId: string) => Promise<Holding>;
};

/** Short, written by us, and never built from a setting's value. */
const TIMED_OUT = 'the node did not answer in time';
const UNREACHABLE = 'the node could not be reached';
const NOT_YET_FINAL = 'the transaction is not final yet';
const REJECTED_ON_CHAIN = 'the chain rejected the transaction';
const NOT_ON_CHAIN = 'the chain has no record of the transaction';

/**
 * Give up after `ms`, whatever the caller is waiting on.
 *
 * The SDK takes a timeout of its own and it is passed, but "the library has an
 * option" is a weaker promise than "this function returns within the time", and
 * the status endpoint needs the stronger one.
 */
function giveUpAfter(ms: number): {
  readonly expired: Promise<'timeout'>;
  readonly stop: () => void;
} {
  let timer: NodeJS.Timeout | undefined;
  const expired = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => {
      resolve('timeout');
    }, ms);
  });
  return {
    expired,
    stop: () => {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
    },
  };
}

/**
 * Turn whatever went wrong into a short reason.
 *
 * Deliberately does not include the thrown value: a gRPC error can carry the
 * address it tried, and a reason is for a person reading a status page, not a
 * stack trace. The distinction worth making to a reader is "it timed out"
 * against "it did not answer".
 */
function reasonFor(error: unknown): string {
  const text = error instanceof Error ? error.message.toLowerCase() : '';
  return text.includes('deadline') || text.includes('timeout') ? TIMED_OUT : UNREACHABLE;
}

/**
 * The two read-only questions this module asks, and nothing else.
 *
 * Narrower than the SDK's client on purpose: it is the seam the timeout and the
 * reason-mapping are tested through, so those are exercised for real rather
 * than stood in for. A stand-in `ChainClient` would only test the stand-in.
 */
export type NodeReader = {
  readonly bestBlockHeight: () => Promise<bigint>;
  readonly peerVersion: () => Promise<string>;
  /** A transaction's state, reduced to what a settlement decision needs. */
  readonly transaction: (transactionHash: string) => Promise<NodeTransaction>;
  /**
   * An account's holding of a token in its smallest unit, or `null` when the
   * account holds none of it.
   */
  readonly tokenBalance: (account: string, tokenId: string) => Promise<string | null>;
};

/**
 * A transaction, as little of it as this server needs.
 *
 * Deliberately not the SDK's `BlockItemStatus`: the seam exists so a test can
 * answer without a network, and a stand-in should not have to build a block
 * summary to say "it failed".
 */
export type NodeTransaction =
  | { readonly state: 'final'; readonly succeeded: boolean }
  | { readonly state: 'pending' }
  | { readonly state: 'absent' };

/**
 * A client over any reader, with the waiting and the failure handling that the
 * status endpoint depends on.
 */
/**
 * Race any question against our own deadline, and never leave a timer behind.
 *
 * Extracted when the second and third questions arrived: "the library has an
 * option" is a weaker promise than "this function returns within the time", and
 * that promise should be made in one place rather than three.
 */
async function within<T>(
  timeoutMs: number,
  ask: () => Promise<T>,
  onTimeout: () => T,
  onError: (error: unknown) => T,
): Promise<T> {
  const deadline = giveUpAfter(timeoutMs);
  try {
    const answered = await Promise.race([ask(), deadline.expired]);
    return answered === 'timeout' ? onTimeout() : answered;
  } catch (error) {
    return onError(error);
  } finally {
    // Nothing should keep the process alive because somebody asked once.
    deadline.stop();
  }
}

export function chainClientOver(reader: NodeReader, timeoutMs: number): ChainClient {
  return {
    check: async (): Promise<ChainStatus> => {
      const deadline = giveUpAfter(timeoutMs);
      try {
        const answered = await Promise.race([
          (async (): Promise<ChainStatus> => {
            const [blockHeight, nodeVersion] = await Promise.all([
              reader.bestBlockHeight(),
              reader.peerVersion(),
            ]);
            return { reachable: true, nodeVersion, blockHeight: blockHeight.toString() };
          })(),
          deadline.expired,
        ]);

        return answered === 'timeout' ? { reachable: false, reason: TIMED_OUT } : answered;
      } catch (error) {
        return { reachable: false, reason: reasonFor(error) };
      } finally {
        // Nothing should keep the process alive because somebody asked for
        // status once.
        deadline.stop();
      }
    },

    settlement: (transactionHash: string): Promise<Settlement> =>
      within<Settlement>(
        timeoutMs,
        async () => {
          const found = await reader.transaction(transactionHash);
          switch (found.state) {
            case 'final':
              // The only two verdicts the chain is entitled to give.
              return found.succeeded
                ? { outcome: 'settled' }
                : { outcome: 'not-settled', reason: REJECTED_ON_CHAIN };
            case 'pending':
              // Submitted and not final. Unknown, never failed.
              return { outcome: 'could-not-confirm', reason: NOT_YET_FINAL };
            case 'absent':
              // No record *yet*. A transaction can be absent for a moment
              // after submission, so this is still unknown rather than a
              // failure — the deadline above is what stops the waiting.
              return { outcome: 'could-not-confirm', reason: NOT_ON_CHAIN };
          }
        },
        () => ({ outcome: 'could-not-confirm', reason: TIMED_OUT }),
        (error) => ({ outcome: 'could-not-confirm', reason: reasonFor(error) }),
      ),

    holding: (account: string, tokenId: string): Promise<Holding> =>
      within<Holding>(
        timeoutMs,
        async () => {
          const balance = await reader.tokenBalance(account, tokenId);
          // Holding none of a token is a real answer of zero, not an outage.
          return { outcome: 'holds', atomic: balance ?? '0' };
        },
        () => ({ outcome: 'could-not-read', reason: TIMED_OUT }),
        (error) => ({ outcome: 'could-not-read', reason: reasonFor(error) }),
      ),
  };
}

/** Read the node's version and the chain's height, through the real SDK. */
export function createChainClient(settings: Settings): ChainClient {
  // Built once: the client holds the connection, and a status request is not a
  // reason to make another.
  const client = new ConcordiumGRPCNodeClient(
    settings.nodeAddress,
    settings.nodePort,
    credentials.createSsl(),
    { timeout: settings.nodeTimeoutMs },
  );

  return chainClientOver(
    {
      bestBlockHeight: async () => (await client.getConsensusStatus()).bestBlockHeight,
      peerVersion: async () => (await client.getNodeInfo()).peerVersion,

      transaction: async (transactionHash: string): Promise<NodeTransaction> => {
        const status = await client.getBlockItemStatus(
          TransactionHash.fromHexString(transactionHash),
        );

        if (status.status !== TransactionStatusEnum.Finalized) {
          // Received or Committed: on its way, not yet the chain's final word.
          return { state: 'pending' };
        }

        const summary = status.outcome.summary;
        // `summary` is `Upward<…>`: null when this SDK cannot read what the
        // node sent. Unreadable is not "it failed", so it stays pending and
        // the caller's deadline decides.
        if (summary === null) {
          return { state: 'pending' };
        }

        // The SDK's own predicate rather than a string comparison: a summary
        // can be an account creation or an update, which have no transaction
        // kind at all, and "not failed" is the wrong way to read those.
        return { state: 'final', succeeded: isSuccessTransaction(summary) };
      },

      tokenBalance: async (account: string, tokenId: string): Promise<string | null> => {
        const info = await client.getAccountInfo(AccountAddress.fromBase58(account));
        const held = (info.accountTokens ?? []).find((token) => String(token.id) === tokenId);
        // Absent means the account holds none of this token — including the
        // case of an allow-list token it was never added to.
        return held === undefined ? null : held.state.balance.value.toString();
      },
    },
    settings.nodeTimeoutMs,
  );
}
