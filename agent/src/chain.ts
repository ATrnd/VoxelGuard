/**
 * What the agent reads from the chain, behind one seam that never throws.
 *
 * The agent asks a different question from the server's. The server asks
 * whether a transaction *succeeded*; the agent has to know **who was paid and
 * how much**, because its own answer is "was I paid, for this, in full". So
 * this is its own module rather than a copy of the server's — same discipline,
 * different question.
 *
 * **Three outcomes, and the third is the one that matters.** A node that cannot
 * be read is not a transaction that did not happen. Collapsing them would let
 * an outage read as a refusal to deliver something already paid for.
 *
 * **Nothing here throws.** Every failure is a value, and the deadline is ours
 * rather than the library's — "the SDK has a timeout option" is a weaker
 * promise than "this function returns within the time".
 *
 * See openspec/changes/merchant-agent/specs/merchant-agent/spec.md.
 */

import {
  TransactionEventTag,
  TransactionHash,
  TransactionKindString,
  TransactionStatusEnum,
} from '@concordium/web-sdk';
import { ConcordiumGRPCNodeClient } from '@concordium/web-sdk/nodejs';
import { credentials } from '@grpc/grpc-js';

import type { Settings } from './config.js';

/**
 * One protocol-level token transfer, reduced to what being paid depends on.
 *
 * Amounts are text, in the token's smallest unit. The SDK hands back a
 * `bigint`, and the project's rule is that chain figures are compared as
 * `bigint` and carried as text — `JSON.stringify` throws on a `bigint`, and a
 * `number` cannot hold every atomic amount exactly.
 */
export type TokenTransfer = {
  /** The account the tokens arrived at, base58. */
  readonly to: string;
  /** How much arrived, in the token's smallest unit, as text. */
  readonly amountAtomic: string;
  /** Which token moved, as the chain spells it. */
  readonly tokenId: string;
};

/**
 * What the chain says about one transaction's token transfers.
 *
 * `final` carries the transfers, which may legitimately be empty — a finalized
 * transaction that moved no tokens is a fact, not a failure to read one.
 */
export type TransactionTransfers =
  | {
      readonly outcome: 'final';
      readonly transfers: readonly TokenTransfer[];
      /**
       * The block the transaction was finalized in.
       *
       * Carried because the report states it, and a reader checking the report
       * needs the block to re-read — a figure without the block it was read at
       * is an assertion rather than a fact.
       */
      readonly blockHash: string;
    }
  | { readonly outcome: 'not-final'; readonly reason: string }
  | { readonly outcome: 'could-not-read'; readonly reason: string };

/** The one way the rest of the agent may ask about the chain. */
export type ChainReader = {
  /** The token transfers a transaction made, once the chain is sure of it. */
  readonly transfers: (transactionHash: string) => Promise<TransactionTransfers>;
};

/** Short, written by us, and never built from a library message. */
export const CHAIN_REASONS = {
  timedOut: 'the node did not answer in time',
  unreachable: 'the node could not be reached',
  notYetFinal: 'the transaction is not final yet',
  rejected: 'the chain rejected the transaction',
  absent: 'the chain has no record of the transaction',
  unreadable: 'the chain’s answer could not be read',
} as const;

/**
 * A transaction, as little of it as the agent needs.
 *
 * Deliberately not the SDK's `BlockItemStatus`: the seam exists so a test can
 * answer without a network, and a stand-in should not have to build a block
 * summary to say "it is not final yet".
 *
 * `unreadable` is its own state rather than a flavour of pending, because the
 * SDK returns `null` where it cannot decode what the node sent, and that is a
 * different problem from a transaction still being on its way.
 */
export type NodeTransaction =
  | {
      readonly state: 'final';
      readonly transfers: readonly TokenTransfer[];
      /** The block it was finalized in, as the node reported it. */
      readonly blockHash: string;
    }
  | { readonly state: 'rejected' }
  | { readonly state: 'pending' }
  | { readonly state: 'absent' }
  | { readonly state: 'unreadable' };

/** The node, reduced to the one question the agent asks it. */
export type NodeReader = {
  readonly transaction: (transactionHash: string) => Promise<NodeTransaction>;
};

/** Give up after `ms`, whatever is being waited on. */
function giveUpAfter(ms: number): {
  readonly expired: Promise<'timeout'>;
  readonly stop: () => void;
} {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => {
      resolve('timeout');
    }, ms);
    timer.unref();
  });
  return {
    expired,
    stop: () => {
      clearTimeout(timer);
    },
  };
}

/** Race a question against our own deadline, and never leave a timer behind. */
async function within<T>(
  timeoutMs: number,
  ask: () => Promise<T>,
  onTimeout: () => T,
  onError: () => T,
): Promise<T> {
  const deadline = giveUpAfter(timeoutMs);
  try {
    const answered = await Promise.race([ask(), deadline.expired]);
    return answered === 'timeout' ? onTimeout() : answered;
  } catch {
    // The error itself is deliberately not read. A library message could carry
    // an address, and reasons here are a closed set belonging to this project.
    return onError();
  } finally {
    deadline.stop();
  }
}

/** A chain reader over any node reader, with the deadline and the mapping. */
export function chainReaderOver(reader: NodeReader, timeoutMs: number): ChainReader {
  return {
    transfers: (transactionHash: string): Promise<TransactionTransfers> =>
      within<TransactionTransfers>(
        timeoutMs,
        async () => {
          const transaction = await reader.transaction(transactionHash);
          switch (transaction.state) {
            case 'final':
              return {
                outcome: 'final',
                transfers: transaction.transfers,
                blockHash: transaction.blockHash,
              };
            case 'rejected':
              // The chain's final word, and it is no. This is the one failure
              // that genuinely means no value moved.
              return { outcome: 'not-final', reason: CHAIN_REASONS.rejected };
            case 'pending':
              return { outcome: 'not-final', reason: CHAIN_REASONS.notYetFinal };
            case 'absent':
              return { outcome: 'not-final', reason: CHAIN_REASONS.absent };
            case 'unreadable':
              return { outcome: 'could-not-read', reason: CHAIN_REASONS.unreadable };
          }
        },
        () => ({ outcome: 'could-not-read', reason: CHAIN_REASONS.timedOut }),
        () => ({ outcome: 'could-not-read', reason: CHAIN_REASONS.unreachable }),
      ),
  };
}

/**
 * Read the token transfers out of a finalized transaction's summary.
 *
 * Checked against the pinned `@concordium/web-sdk@12.1.0` rather than recalled:
 * a token transaction's summary carries `events`, each `Upward<TokenEvent>` —
 * `null` where this SDK cannot decode what the node sent — and a transfer event
 * carries `to` and `from` that are themselves `Upward`.
 *
 * **An undecodable event is `unreadable`, never an empty list.** An empty list
 * means "this transaction paid nobody", which would be reported as a payee
 * mismatch; not being able to read the answer must not look like that.
 */
function transfersFromSummary(summary: unknown, blockHash: string): NodeTransaction {
  const asSummary = summary as {
    readonly transactionType?: unknown;
    readonly events?: readonly unknown[];
  };

  // Not a token transaction at all. Finalized, and it moved no tokens — a
  // fact, and the payment check will report it as unpaid rather than unreadable.
  if (asSummary.transactionType !== TransactionKindString.TokenUpdate) {
    return { state: 'final', transfers: [], blockHash };
  }

  const events = asSummary.events ?? [];
  const transfers: TokenTransfer[] = [];

  for (const event of events) {
    if (event === null || event === undefined) {
      return { state: 'unreadable' };
    }

    const tagged = event as {
      readonly tag?: unknown;
      readonly to?: { readonly toJSON?: () => { readonly address?: unknown } } | null;
      readonly amount?: { readonly value?: unknown };
      readonly tokenId?: { readonly toString?: () => string };
    };

    // Mint and burn events share this shape and are not payments.
    if (tagged.tag !== TransactionEventTag.TokenTransfer) {
      continue;
    }

    const to = tagged.to;
    const amount = tagged.amount?.value;
    if (to === null || to === undefined || typeof amount !== 'bigint') {
      return { state: 'unreadable' };
    }

    const address = to.toJSON?.().address;
    if (typeof address !== 'string') {
      return { state: 'unreadable' };
    }

    transfers.push({
      to: address,
      amountAtomic: amount.toString(),
      tokenId: tagged.tokenId?.toString?.() ?? '',
    });
  }

  return { state: 'final', transfers, blockHash };
}

/** The real thing, over a gRPC connection to the configured node. */
export function createChainReader(settings: Settings): ChainReader {
  const client = new ConcordiumGRPCNodeClient(
    settings.nodeAddress,
    settings.nodePort,
    credentials.createSsl(),
    { timeout: settings.nodeTimeoutMs },
  );

  return chainReaderOver(
    {
      transaction: async (transactionHash: string): Promise<NodeTransaction> => {
        const status = await client.getBlockItemStatus(
          TransactionHash.fromHexString(transactionHash),
        );

        if (status.status !== TransactionStatusEnum.Finalized) {
          // Received or Committed: on its way, not the chain's final word.
          return { state: 'pending' };
        }

        const summary = status.outcome.summary;
        // `Upward<…>`: null when this SDK cannot read what the node sent.
        if (summary === null) {
          return { state: 'unreadable' };
        }

        return transfersFromSummary(summary, status.outcome.blockHash.toString());
      },
    },
    settings.nodeTimeoutMs,
  );
}

/** Exported for the tests, which read summaries without a node. */
export { transfersFromSummary };
