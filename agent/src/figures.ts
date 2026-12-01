/**
 * The figures a report is made of, and the block each was read at.
 *
 * **Every figure carries its block, by construction.** A figure without the
 * block it was read at is an assertion; with one, a reader can ask the same
 * node the same question and get the same answer. That is the whole claim the
 * report makes, so the types do not allow a bare figure: a section is either
 * present *with* a `readAt`, or absent.
 *
 * **One unreadable section does not fail the report.** Each is optional and
 * read independently, so a node that answers about the token but not about the
 * recent window still produces a report — missing the section it could not
 * read, rather than a page of zeros or nothing at all.
 *
 * **Which figures these are was decided by measuring, not by listing what the
 * SDK offers.** A live probe found that per-block transaction counts, sizes and
 * energy costs are all zero on testnet, and that the transactions-per-block
 * average reads `2.3e-28` — scientific-notation noise in a document a person is
 * meant to read. Those are gone. What replaced them is the two figures that are
 * genuinely not zero: how fast blocks are produced, and how many distinct
 * validators produced them. See `design.md`.
 *
 * See openspec/changes/merchant-agent/specs/market-data-report/spec.md.
 */

import { Cbor, TokenId } from '@concordium/web-sdk';
import { ConcordiumGRPCNodeClient } from '@concordium/web-sdk/nodejs';
import { credentials } from '@grpc/grpc-js';

import type { Settings } from './config.js';
import { EUDEMO_ASSET } from './price.js';

/** Anything read from the chain, with the block it was read at. */
export type Attributed<T> = T & {
  /** The block this section's figures were read at. */
  readonly readAt: string;
};

/** How the chain itself is doing. Scale and credibility, not activity. */
export type ChainFigures = {
  /** Blocks produced so far. Text, because heights are `bigint`. */
  readonly bestHeight: string;
  /** Blocks the chain considers irreversible. */
  readonly finalizedHeight: string;
  /** How many blocks are produced but not yet final. Usually one or two. */
  readonly awaitingFinalization: string;
  /**
   * How many finalizations **this node** has seen since it started.
   *
   * **Not a chain-lifetime total, however much the name suggests one.** The
   * SDK documents it only as "Number of finalizations", and it sits beside
   * `blocksReceivedCount` and `blocksVerifiedCount`, which are node-session
   * counters by nature — a node that joined yesterday cannot have *received*
   * every historical block.
   *
   * Measured rather than assumed: against the live testnet node this read
   * 52,379 while `blocksReceivedCount` read 52,450 and the finalized height
   * read 51,548,018. A chain-lifetime figure would be the order of the height;
   * 0.1% of it is a node that has been up for about fifty thousand blocks.
   *
   * It therefore **goes backwards** whenever the node restarts or a different
   * one answers, which is how this was found: a report read 52,070 where a
   * sample eight days earlier read 3,577,021. The figure is honest; the label
   * calling it "rounds completed" was not, so the label changed.
   */
  readonly finalizationCount: string;
  /** When this chain started, as an ISO date. */
  readonly genesis: string;
  /** Which protocol version it is running. */
  readonly protocolVersion: string;
};

/** EUDemo itself: what the player paid with. */
export type TokenFigures = {
  /** The token id, as the chain spells it. */
  readonly id: string;
  /** How many decimal places one token divides into. */
  readonly decimals: number;
  /** The whole supply, in the smallest unit, as text. */
  readonly totalSupplyAtomic: string;
  /** Whether transfers are currently stopped. */
  readonly paused: boolean;
  /** Whether more supply can be created. */
  readonly mintable: boolean;
  /** Whether supply can be destroyed. */
  readonly burnable: boolean;
  /** Whether holders must be approved first. */
  readonly allowList: boolean;
  /** Whether a blocked-holder list is in use. */
  readonly denyList: boolean;
  /** The account that governs the token, base58. */
  readonly governanceAccount: string;
};

/** The recent window: the only part of the report about activity. */
export type WindowFigures = {
  /** How many blocks were looked at. */
  readonly width: number;
  /** The oldest block in the window, by height. */
  readonly fromHeight: string;
  /** The newest, by height. */
  readonly toHeight: string;
  /** How many seconds the window covers. */
  readonly seconds: number;
  /** Seconds between blocks, averaged over the window. */
  readonly secondsPerBlock: number;
  /** How many distinct validators produced these blocks. */
  readonly validators: number;
  /** Transactions in the window. Zero on an idle testnet, and that is honest. */
  readonly transactions: number;
};

/**
 * Everything a report can state, each part optional.
 *
 * Optional is the requirement, not a convenience: a section that could not be
 * read is **left out**, because including it bare would mean a figure with no
 * block behind it.
 */
export type ReportFigures = {
  readonly chain?: Attributed<ChainFigures>;
  readonly token?: Attributed<TokenFigures>;
  readonly window?: Attributed<WindowFigures>;
};

/**
 * The one way the report asks for figures.
 *
 * Each answers `null` rather than throwing, so one unreadable section cannot
 * take the report down with it.
 */
export type FigureSource = {
  readonly chain: () => Promise<Attributed<ChainFigures> | null>;
  readonly token: () => Promise<Attributed<TokenFigures> | null>;
  readonly window: (width: number) => Promise<Attributed<WindowFigures> | null>;
};

/**
 * How many blocks the recent window covers.
 *
 * Twenty, decided by measurement. Read in parallel the width is nearly free —
 * flat at about 190 ms for widths one to twenty, where serial reads cost about
 * 100 ms a block. Width forty was refused by the node with `UNAVAILABLE`, which
 * is why the reads are bounded rather than simply fanned out.
 */
export const WINDOW_WIDTH = 20;

/**
 * The most block reads to have in flight at once.
 *
 * The node is within its rights to refuse a wide fan-out, and did at forty.
 * This is what keeps a wider window a configuration change rather than an
 * outage.
 */
export const MAX_CONCURRENT_BLOCK_READS = 10;

/** Gather every section, independently, and keep whatever answered. */
export async function gatherFigures(
  source: FigureSource,
  width: number = WINDOW_WIDTH,
): Promise<ReportFigures> {
  // Settled rather than awaited in sequence: three independent questions, and
  // one failing must not prevent the other two being asked.
  const [chain, token, window] = await Promise.all([
    source.chain(),
    source.token(),
    source.window(width),
  ]);

  return {
    ...(chain === null ? {} : { chain }),
    ...(token === null ? {} : { token }),
    ...(window === null ? {} : { window }),
  };
}

/** Run `work` over `items`, at most `limit` at a time, in order. */
async function inBatches<T, R>(
  items: readonly T[],
  limit: number,
  work: (item: T) => Promise<R>,
): Promise<R[]> {
  const done: R[] = [];
  for (let at = 0; at < items.length; at += limit) {
    const batch = items.slice(at, at + limit);
    done.push(...(await Promise.all(batch.map(work))));
  }
  return done;
}

/** Decode the module state's flags, which arrive CBOR-encoded. */
function flagsFrom(moduleState: Parameters<typeof Cbor.decode>[0]): Record<string, unknown> {
  const decoded = Cbor.decode(moduleState);
  return typeof decoded === 'object' && decoded !== null
    ? (decoded as Record<string, unknown>)
    : {};
}

/** A Concordium account address: 50 base58 characters. */
function looksLikeAccount(value: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{50}$/.test(value);
}

/**
 * The base58 address of whatever the module state calls the governance account.
 *
 * **Measured against a live node, after a wrong guess.** The decoded value is a
 * `CborAccountAddress` whose own `.address` is an `AccountAddress` *object*, not
 * a string — so reading `.address` and expecting text yields nothing, which is
 * how this first rendered as "Governed by: unknown". `String(…)` on the
 * wrapper gives the base58.
 *
 * The result is shape-checked rather than trusted, because `String()` on an
 * object that is not an address cheerfully returns `[object Object]`, and
 * printing that in a report would be worse than omitting the row.
 */
function governanceAccountFrom(flags: Record<string, unknown>): string {
  // Typed as something that stringifies itself, rather than passed to
  // `String()`: lint rightly objects to stringifying an unknown object, and the
  // objection is the same one the shape check below answers.
  const governance = flags.governanceAccount as { readonly toString: () => string } | null;
  if (governance === null || governance === undefined) {
    return 'unknown';
  }
  const asText = governance.toString();
  return looksLikeAccount(asText) ? asText : 'unknown';
}

/** The real thing, over a gRPC connection to the configured node. */
export function createFigureSource(settings: Settings, width: number = WINDOW_WIDTH): FigureSource {
  const client = new ConcordiumGRPCNodeClient(
    settings.nodeAddress,
    settings.nodePort,
    credentials.createSsl(),
    { timeout: settings.nodeTimeoutMs },
  );

  /** Every read is wrapped: an unreadable section is `null`, never a throw. */
  const orNull = async <T>(ask: () => Promise<T>): Promise<T | null> => {
    try {
      return await ask();
    } catch {
      // Deliberately not read. A library message could carry an address, and
      // the report states figures or says nothing.
      return null;
    }
  };

  return {
    chain: () =>
      orNull(async () => {
        const status = await client.getConsensusStatus();
        return {
          readAt: status.lastFinalizedBlock.toString(),
          bestHeight: status.bestBlockHeight.toString(),
          finalizedHeight: status.lastFinalizedBlockHeight.toString(),
          awaitingFinalization: (
            status.bestBlockHeight - status.lastFinalizedBlockHeight
          ).toString(),
          finalizationCount: status.finalizationCount.toString(),
          genesis: status.genesisTime.toISOString(),
          protocolVersion: status.protocolVersion.toString(),
        };
      }),

    token: () =>
      orNull(async () => {
        const status = await client.getConsensusStatus();
        const info = await client.getTokenInfo(
          TokenId.fromString(EUDEMO_ASSET),
          status.lastFinalizedBlock,
        );
        const flags = flagsFrom(info.state.moduleState);

        return {
          readAt: status.lastFinalizedBlock.toString(),
          id: info.id.toString(),
          decimals: info.state.decimals,
          // Text, not a number: `JSON.stringify` throws on a `bigint`, and an
          // atomic supply can exceed what a `number` holds exactly.
          totalSupplyAtomic: info.state.totalSupply.value.toString(),
          paused: flags.paused === true,
          mintable: flags.mintable === true,
          burnable: flags.burnable === true,
          allowList: flags.allowList === true,
          denyList: flags.denyList === true,
          governanceAccount: governanceAccountFrom(flags),
        };
      }),

    window: (requested: number) =>
      orNull(async () => {
        const status = await client.getConsensusStatus();
        const top = status.lastFinalizedBlockHeight;
        const steps = Array.from({ length: Math.min(requested, width) }, (_value, back) =>
          BigInt(back),
        );

        const blocks = await inBatches(steps, MAX_CONCURRENT_BLOCK_READS, async (back) => {
          const hashes = await client.getBlocksAtHeight(top - back);
          const hash = hashes[0];
          if (hash === undefined) {
            return null;
          }
          const info = await client.getBlockInfo(hash);
          return {
            height: info.blockHeight,
            time: info.blockSlotTime,
            baker: String(info.blockBaker),
            transactions: info.transactionCount,
          };
        });

        const read = blocks.filter((block) => block !== null);
        const newest = read[0];
        const oldest = read[read.length - 1];
        if (newest === undefined || oldest === undefined || read.length < 2) {
          // One block cannot establish a rate, and a rate is most of why this
          // section exists. Better absent than meaningless.
          return null;
        }

        const seconds = (newest.time.getTime() - oldest.time.getTime()) / 1000;

        return {
          readAt: status.lastFinalizedBlock.toString(),
          width: read.length,
          fromHeight: oldest.height.toString(),
          toHeight: newest.height.toString(),
          seconds,
          // Rounded to one place: the honest precision of a wall-clock
          // difference over a handful of blocks.
          secondsPerBlock: Math.round((seconds / (read.length - 1)) * 10) / 10,
          validators: new Set(read.map((block) => block.baker)).size,
          transactions: read.reduce((total, block) => total + Number(block.transactions), 0),
        };
      }),
  };
}
