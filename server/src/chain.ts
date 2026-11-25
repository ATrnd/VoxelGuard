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

/** The one way the rest of the server may ask about the chain. */
export type ChainClient = {
  readonly check: () => Promise<ChainStatus>;
};

/** Short, written by us, and never built from a setting's value. */
const TIMED_OUT = 'the node did not answer in time';
const UNREACHABLE = 'the node could not be reached';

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
};

/**
 * A client over any reader, with the waiting and the failure handling that the
 * status endpoint depends on.
 */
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
    },
    settings.nodeTimeoutMs,
  );
}
