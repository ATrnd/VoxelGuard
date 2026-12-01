/**
 * The report's optional AI summary: a plain reading of the figures.
 *
 * **The one part of a report allowed to be missing.** Every absence here — no
 * key configured, a timeout, a thrown error, a refusal, an answer with no text
 * in it — lands on the same path: the report is delivered without a summary and
 * nothing reports a failure. So this module answers with a value, never throws,
 * and the caller has no error case to forget.
 *
 * **Settings checked against the live API docs on 2026-11-30, not recalled.**
 * The model moved from Opus 5 to Opus 5.5 to Haiku 5.5, and the settings are
 * not a carry-over of either earlier set — the rules differ per model. The
 * reasoning for each is in `design.md`; the short version:
 *
 * - **Adaptive thinking, by omitting the `thinking` field.** Haiku 5.5 *does*
 *   accept `thinking: {type: 'disabled'}` (at `low`, `medium` and `high`; a 400
 *   at `xhigh`/`max`), so turning it off was available, cheaper and faster. It
 *   is refused on purpose: the docs name thinking-off and `low` effort as the
 *   two conditions under which this model "sometimes writes reasoning-like text
 *   in the reply that users see", and the remedy they give is exactly adaptive
 *   thinking at `medium` effort. Reasoning narration in a player-facing report
 *   is a defect, not a saving.
 * - **`effort: 'medium'`, set explicitly** even though it is this model's
 *   default, so a reader sees the level and a future default change cannot move
 *   it silently.
 * - **`max_tokens` leaves room for thinking**, which counts toward it on this
 *   model. A ceiling sized for the prose alone can stop the reply after a
 *   thinking block and before any text.
 * - **Never `budget_tokens`, `temperature`, `top_p` or `top_k`.** The first is a
 *   400 on this model; the other three are to be omitted.
 * - **No prompt caching.** The minimum cacheable prefix is 512 tokens on this
 *   model and this prompt is well under it, so `cache_control` would do nothing
 *   — and nothing is returned to say so, both cache counters simply stay at
 *   zero. Recorded here so nobody adds it expecting a hit.
 *
 * **A refusal is not retried.** This model answers `200` with
 * `stop_reason: 'refusal'`, has no server-side fallback, and re-sending a
 * declined request "usually returns another refusal" — so a retry would spend a
 * second slice of a player's wait to arrive at the same place.
 *
 * See openspec/changes/merchant-agent/specs/market-data-report/spec.md.
 */

import Anthropic from '@anthropic-ai/sdk';

import type { ReportFigures } from './figures.js';

/**
 * The model that writes the summary.
 *
 * Claude Haiku 5.5, released 2026-10-07. The right tier for the job: a few
 * sentences about figures a reader can already see, produced while a player
 * waits for a delivery.
 */
export const SUMMARY_MODEL = 'claude-haiku-5-5';

/** The effort level, set rather than defaulted. See the note above. */
export const SUMMARY_EFFORT = 'medium';

/**
 * The ceiling on one summary.
 *
 * Generous for three sentences, because thinking counts toward `max_tokens` on
 * this model: a ceiling sized for the prose alone can stop the reply after a
 * thinking block and before any text. The ceiling is not what is billed.
 */
export const SUMMARY_MAX_TOKENS = 2048;

/**
 * How the summary is labelled wherever it appears.
 *
 * The label is not decoration. A report's whole claim is that every figure
 * names the block it was read at; AI prose makes no such claim, so it has to be
 * impossible to mistake one for the other.
 */
export const SUMMARY_LABEL = 'Written by AI';

/** What the summary is asked to be, and nothing more. */
export const SUMMARY_SYSTEM = [
  'You write a short note for the top of a market data report about the',
  'Concordium testnet blockchain. The report already shows the reader every',
  'figure you are given.',
  '',
  'Write two or three sentences of plain English that a person who knows',
  'nothing about blockchains can follow. Say what the figures amount to. Use',
  'only the figures given. Round large numbers in words rather than repeating',
  'them digit for digit.',
  '',
  'Output the note itself and nothing else: no heading, no preamble, no bullet',
  'points, no markdown, and no tags.',
].join('\n');

/**
 * One summary request, as it goes to the API.
 *
 * Named so a test can hold the exact object the SDK is handed, rather than a
 * paraphrase of it. That is what makes "the request carries no `thinking`
 * field" an assertion about what leaves the process.
 */
export type SummaryRequest = Anthropic.MessageCreateParamsNonStreaming;

/**
 * The seam: the one call this module makes against the API.
 *
 * Deliberately the SDK's own signature rather than a wrapper of our own, so the
 * stand-in in the tests stands in for the real thing exactly.
 */
export type MessagesCreate = (
  body: SummaryRequest,
  options?: { readonly timeout?: number },
) => Promise<Anthropic.Message>;

/**
 * Asking for a summary.
 *
 * `null` for every kind of absence — not configured, too slow, refused, failed,
 * or answered without text. The caller treats them all the same because they
 * all mean the same thing: deliver the report without a summary.
 */
export type SummaryWriter = {
  readonly write: (figures: ReportFigures) => Promise<string | null>;
};

/** A writer for an agent with no AI access configured. Always `null`. */
export const NO_SUMMARY: SummaryWriter = {
  write: () => Promise.resolve(null),
};

/**
 * The figures as the prompt states them.
 *
 * **Deliberately not the whole of `ReportFigures`.** Two kinds of field are
 * left out, and leaving them out is what makes the no-secrets property hold by
 * construction rather than by review:
 *
 * - **Every identifier** — block hashes (`readAt`) and the token's governance
 *   account. An account address is an account address whether or not it is one
 *   of ours, and the summary's job is the numbers, not the references.
 * - **Everything about the purchase.** The order, the transaction, the amount
 *   and the agent's wallet never reach this function: it takes figures, and the
 *   purchase is not one of them.
 */
function promptLines(figures: ReportFigures): readonly string[] {
  const lines: string[] = [];

  if (figures.chain !== undefined) {
    const chain = figures.chain;
    lines.push(
      'The chain:',
      `- blocks produced so far: ${chain.bestHeight}`,
      `- blocks finalized, meaning irreversible: ${chain.finalizedHeight}`,
      `- blocks produced but not yet finalized: ${chain.awaitingFinalization}`,
      // Named as a node observation here too. What is sent to be summarised
      // must not say "completed" either, or the summary would be invited to
      // read it as a chain-lifetime total.
      `- finalizations seen by this node: ${chain.finalizationCount}`,
      `- the chain has been running since: ${chain.genesis.slice(0, 10)}`,
      `- protocol version: ${chain.protocolVersion}`,
      '',
    );
  }

  if (figures.token !== undefined) {
    const token = figures.token;
    lines.push(
      `The token the reader paid with, ${token.id}:`,
      `- total supply, in the smallest unit: ${token.totalSupplyAtomic}`,
      `- decimal places: ${String(token.decimals)}`,
      `- transfers paused: ${token.paused ? 'yes' : 'no'}`,
      `- more supply can be minted: ${token.mintable ? 'yes' : 'no'}`,
      `- supply can be burned: ${token.burnable ? 'yes' : 'no'}`,
      `- holders must be on an approved list: ${token.allowList ? 'yes' : 'no'}`,
      `- a blocked-holder list is in use: ${token.denyList ? 'yes' : 'no'}`,
      '',
    );
  }

  if (figures.window !== undefined) {
    const window = figures.window;
    lines.push(
      `Recent activity, over the last ${String(window.width)} finalized blocks:`,
      `- seconds covered: ${String(window.seconds)}`,
      `- seconds between blocks, on average: ${window.secondsPerBlock.toFixed(1)}`,
      `- distinct validators that produced them: ${String(window.validators)}`,
      `- transactions in that window: ${String(window.transactions)}`,
      '',
    );
  }

  return lines;
}

/** The prompt for one summary. Exported so a test can read what goes out. */
export function buildSummaryPrompt(figures: ReportFigures): string {
  const lines = promptLines(figures);
  if (lines.length === 0) {
    return '';
  }
  return ['Here are the figures from the report:', '', ...lines].join('\n').trimEnd();
}

/** The request for one summary. Exported so a test can read what goes out. */
export function buildSummaryRequest(prompt: string): SummaryRequest {
  // Written as one literal, with no conditional fields, so that what the API is
  // asked for can be read off the page. Note what is absent and is meant to be:
  // `thinking` (omitted, which is adaptive on this model), `budget_tokens`,
  // `temperature`, `top_p`, `top_k`, and `cache_control`.
  return {
    model: SUMMARY_MODEL,
    max_tokens: SUMMARY_MAX_TOKENS,
    output_config: { effort: SUMMARY_EFFORT },
    system: SUMMARY_SYSTEM,
    messages: [{ role: 'user', content: prompt }],
  };
}

/** The text of an answer, or `null` if it carried none. */
function textOf(message: Anthropic.Message): string | null {
  // Blocks are selected by `type`, never by position: adaptive thinking means a
  // response can start with a thinking block, so `content[0]` is not the answer.
  const text = message.content
    .filter((block): block is Anthropic.TextBlock => block.type === 'text')
    .map((block) => block.text.trim())
    .filter((part) => part !== '')
    .join('\n\n');
  return text === '' ? null : text;
}

/** Everything a writer needs. */
export type SummaryWriterDeps = {
  readonly create: MessagesCreate;
  /** How long one summary may take, in milliseconds. */
  readonly timeoutMs: number;
};

/**
 * A writer over the one API call, with our own deadline around it.
 *
 * **The deadline is ours as well as the SDK's.** The per-request `timeout` is
 * passed too, but "the library has an option" is a weaker promise than "this
 * function returns within the time", and what is being protected is a player
 * waiting on a delivery.
 */
export function createSummaryWriter(deps: SummaryWriterDeps): SummaryWriter {
  return {
    write: async (figures) => {
      const prompt = buildSummaryPrompt(figures);
      if (prompt === '') {
        // Nothing was readable, so there is nothing to summarise. Asking anyway
        // would invite the model to write prose with no figures behind it.
        return null;
      }

      let timer: NodeJS.Timeout | undefined;
      const deadline = new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), deps.timeoutMs);
      });

      try {
        const answered = (async (): Promise<string | null> => {
          const message = await deps.create(buildSummaryRequest(prompt), {
            timeout: deps.timeoutMs,
          });
          // Checked *before* the content is read, and not retried. A refusal is
          // a `200` on this model, so code that goes straight to the content
          // would read an empty or partial answer as a real one.
          if (message.stop_reason === 'refusal') {
            return null;
          }
          return textOf(message);
        })();

        // Whichever is first. A thrown request resolves to `null` rather than
        // escaping: a failed summary is not a failed delivery.
        return await Promise.race([answered.catch(() => null), deadline]);
      } finally {
        // Cleared on every path, including the one where the request won. An
        // uncleared timer would hold the process open for the rest of the
        // deadline after the work was already done.
        clearTimeout(timer);
      }
    },
  };
}

/**
 * A writer backed by the real API, or none if no key is configured.
 *
 * `null` in, `NO_SUMMARY` out: an agent without a key is not broken, it just
 * serves reports without summaries. The key reaches this function and the SDK
 * and goes nowhere else — not into the prompt, not into a log, not into a
 * report.
 */
export function createClaudeSummaryWriter(
  apiKey: string | undefined,
  timeoutMs: number,
): SummaryWriter {
  if (apiKey === undefined) {
    return NO_SUMMARY;
  }
  const client = new Anthropic({
    apiKey,
    timeout: timeoutMs,
    // No retries. The SDK retries twice by default, which on a short deadline
    // spends a player's wait rather than the summary's own budget — and the
    // fallback, a report with no summary, is free and immediate.
    maxRetries: 0,
  });
  return createSummaryWriter({
    create: (body, options) => client.messages.create(body, options),
    timeoutMs,
  });
}
