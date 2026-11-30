/**
 * Everything the agent is, assembled from its settings.
 *
 * Separate from `index.ts` so it can be built and inspected without starting a
 * process: the entry point reads the environment, prints and listens, and this
 * decides what the agent is made of. That split is what lets a test assert the
 * agent binds to loopback without having to run `index.ts` as a subprocess.
 *
 * **Becoming ready is two questions, and this is where both are asked.** Where
 * the agent is paid comes from the registry, and what the facilitator supports
 * comes from the facilitator. Either can be down; neither is fatal. Both are
 * asked inside `connect`, so a failure of either is a not-ready reason that
 * `ready.ts` keeps retrying — and the reason says which one it was.
 *
 * **The wallet is asked every attempt, not cached across them.** An attempt
 * that failed because the registry was down must ask again, or the agent would
 * be permanently not-ready after one bad minute.
 *
 * See openspec/changes/merchant-agent/specs/merchant-agent/spec.md.
 */

import type { Server } from 'node:http';

import { createRegistryClient } from '@voxel-guard/concordium-registry';

import { createChainReader } from './chain.js';
import type { Settings } from './config.js';
import { createDeliver, type Deliver } from './deliver.js';
import { createFigureSource } from './figures.js';
import { createMerchantHandler, type RequestHandler } from './merchant.js';
import { createOwnWalletLookup } from './own-wallet.js';
import { MARKET_DATA_REPORT_PRICE } from './price.js';
import { createReportStore } from './report-store.js';
import { createReadiness, NotReady, NOT_READY_REASONS, type ReadinessKeeper } from './ready.js';
import { createAgentServer } from './serve.js';
import { createClaudeSummaryWriter } from './summary.js';

/** How long one attempt at becoming ready may take. */
const ATTEMPT_DEADLINE_MS = 10000;

/** How long to wait before trying to become ready again. */
const RETRY_DELAY_MS = 2000;

/** The agent, built but not yet listening. */
export type Agent = {
  readonly server: Server;
  readonly readiness: ReadinessKeeper;
  /** Exposed for the tests, which check what is handed over without paying. */
  readonly deliver: Deliver;
};

/**
 * Assemble the agent.
 *
 * Nothing here reaches the network: the registry, the node and Claude are all
 * built as seams and first used when something asks. That is what makes the
 * agent startable in any order.
 */
export function createAgent(settings: Settings): Agent {
  const registry = createRegistryClient(settings);
  const ownWallet = createOwnWalletLookup(registry, settings.tokenId);

  const deliver = createDeliver({
    payment: {
      wallet: ownWallet,
      chain: createChainReader(settings),
      // The agent's own price, never a caller's. `price.ts` is the only thing
      // that builds one, and it builds the explicit atomic form.
      price: MARKET_DATA_REPORT_PRICE,
    },
    report: {
      store: createReportStore(),
      figures: createFigureSource(settings),
      // No key configured means no summary, which is not a failure.
      summary: createClaudeSummaryWriter(settings.anthropicApiKey, settings.summaryTimeoutMs),
    },
    agentTokenId: settings.tokenId,
  });

  const readiness = createReadiness({
    connect: async (): Promise<RequestHandler> => {
      // Asked first, and asked again on every attempt. There is no safe
      // default for "which account counts as me", so a registry that cannot
      // answer means not ready — with a reason that names the registry rather
      // than blaming the facilitator.
      const wallet = await ownWallet.find();
      if (wallet.outcome !== 'wallet') {
        throw new NotReady(NOT_READY_REASONS.noWallet);
      }

      // Asks the facilitator what it supports, and rejects when none answers.
      return await createMerchantHandler({
        payTo: wallet.account,
        price: MARKET_DATA_REPORT_PRICE,
        facilitatorUrl: settings.facilitatorUrl,
        deliver,
      });
    },
    attemptDeadlineMs: ATTEMPT_DEADLINE_MS,
    retryDelayMs: RETRY_DELAY_MS,
  });

  return { server: createAgentServer(readiness), readiness, deliver };
}
