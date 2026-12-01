import type Anthropic from '@anthropic-ai/sdk';

import { describe, expect, it, vi } from 'vitest';

import type { Attributed, ChainFigures, ReportFigures, TokenFigures } from './figures.js';
import type { WindowFigures } from './figures.js';
import {
  buildSummaryPrompt,
  buildSummaryRequest,
  createSummaryWriter,
  NO_SUMMARY,
  SUMMARY_EFFORT,
  SUMMARY_MAX_TOKENS,
  SUMMARY_MODEL,
  SUMMARY_SYSTEM,
  type MessagesCreate,
  type SummaryRequest,
} from './summary.js';

/**
 * The optional AI summary.
 *
 * Two kinds of case, and the second is the point of the module:
 *
 * 1. **What leaves the process.** The request is asserted field by field —
 *    including the fields that must be *absent*, because on this model the
 *    absent ones are the decisions. `thinking` omitted is adaptive thinking;
 *    present-and-disabled would be a documented route to reasoning-like text in
 *    a player's report. Absence is not provable by reading the code once, so it
 *    is asserted on the object actually handed to the SDK.
 * 2. **Every absence is benign.** No key, a timeout, a thrown error, a refusal,
 *    an answer with no text: each returns `null`, and `null` means the report is
 *    delivered without a summary. There is deliberately no sixth outcome.
 */

const CHAIN: Attributed<ChainFigures> = {
  readAt: 'c'.repeat(64),
  bestHeight: '14820311',
  finalizedHeight: '14820310',
  awaitingFinalization: '1',
  finalizationCount: '14812044',
  genesis: '2022-06-13T00:00:00.000Z',
  protocolVersion: '8',
};

const TOKEN: Attributed<TokenFigures> = {
  readAt: 'd'.repeat(64),
  id: 'EUDemo',
  decimals: 6,
  totalSupplyAtomic: '18700000000',
  paused: false,
  mintable: true,
  burnable: true,
  allowList: true,
  denyList: false,
  governanceAccount: '37SGSzmnnJ6uqoGG8igaobY3H8WG3dKzy1F36zC71ArJBWFDRL',
};

const WINDOW: Attributed<WindowFigures> = {
  readAt: 'e'.repeat(64),
  width: 20,
  fromHeight: '14820291',
  toHeight: '14820310',
  seconds: 40,
  secondsPerBlock: 2,
  validators: 7,
  transactions: 0,
};

const FIGURES: ReportFigures = { chain: CHAIN, token: TOKEN, window: WINDOW };

/** A reply carrying text, as the API would return one. */
function answered(text: string, stopReason: Anthropic.StopReason = 'end_turn'): Anthropic.Message {
  return {
    id: 'msg_01',
    type: 'message',
    role: 'assistant',
    model: SUMMARY_MODEL,
    content: [{ type: 'text', text, citations: null }],
    stop_reason: stopReason,
    stop_sequence: null,
    usage: {
      input_tokens: 300,
      output_tokens: 90,
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 0,
    },
  } as unknown as Anthropic.Message;
}

/** A stand-in that answers, and keeps what it was asked. */
function standIn(reply: Anthropic.Message | (() => Promise<Anthropic.Message>)): {
  readonly create: MessagesCreate;
  readonly calls: () => readonly SummaryRequest[];
  readonly timeouts: () => readonly (number | undefined)[];
} {
  const calls: SummaryRequest[] = [];
  const timeouts: (number | undefined)[] = [];
  return {
    create: (body, options) => {
      calls.push(body);
      timeouts.push(options?.timeout);
      return typeof reply === 'function' ? reply() : Promise.resolve(reply);
    },
    calls: () => calls,
    timeouts: () => timeouts,
  };
}

describe('the request that goes to the API', () => {
  it('names Claude Haiku 5.5', () => {
    expect(buildSummaryRequest('figures').model).toBe('claude-haiku-5-5');
  });

  it('sets effort to medium explicitly rather than relying on the default', () => {
    // `medium` is this model's documented default. Set anyway, so a reader sees
    // the level and a future default change cannot move it silently.
    expect(buildSummaryRequest('figures').output_config).toEqual({ effort: 'medium' });
    expect(SUMMARY_EFFORT).toBe('medium');
  });

  it('carries no thinking field at all, which is adaptive thinking', () => {
    const request = buildSummaryRequest('figures');
    // Not `toBeUndefined`: the key must be absent, not present-and-undefined.
    expect('thinking' in request).toBe(false);
  });

  it('does not disable thinking, even though this model would accept that', () => {
    // The distinction this asserts: on Haiku 5.5 `{type: 'disabled'}` is
    // *accepted* at low, medium and high (a 400 only at xhigh/max), so this is a
    // deliberate choice and not an unavailable one. It is refused because the
    // docs name thinking-off and `low` effort as the two conditions under which
    // this model writes reasoning-like text into the visible reply.
    expect(JSON.stringify(buildSummaryRequest('figures'))).not.toContain('disabled');
  });

  it('leaves room for thinking in max_tokens, because thinking counts toward it', () => {
    expect(buildSummaryRequest('figures').max_tokens).toBe(SUMMARY_MAX_TOKENS);
    expect(SUMMARY_MAX_TOKENS).toBeGreaterThanOrEqual(2048);
  });

  it.each(['budget_tokens', 'temperature', 'top_p', 'top_k'])('does not send %s', (field) => {
    // `budget_tokens` is a 400 on this model; the other three are to be
    // omitted. Checked on the object, not on the source.
    expect(field in buildSummaryRequest('figures')).toBe(false);
  });

  it('asks for no prompt caching, which below 512 tokens would do nothing', () => {
    // The minimum cacheable prefix on this model is 512 tokens and this prompt
    // is well under it. Nothing is returned to say a cache was not used — both
    // counters simply read zero — so this is asserted rather than observed.
    expect(JSON.stringify(buildSummaryRequest('figures'))).not.toContain('cache_control');
  });

  it('passes our own deadline to the request as well', async () => {
    const api = standIn(answered('Plain words.'));
    await createSummaryWriter({ create: api.create, timeoutMs: 9000 }).write(FIGURES);
    expect(api.timeouts()).toEqual([9000]);
  });
});

describe('what the prompt asks for', () => {
  it('asks for a plain-language reading of the figures', () => {
    expect(SUMMARY_SYSTEM).toContain('plain English');
    expect(buildSummaryPrompt(FIGURES)).toContain('figures from the report');
  });

  it.each([
    'explain',
    'justify',
    'reasoning',
    'rationale',
    'your thinking',
    'show your work',
    'step by step',
    'step-by-step',
    'think through',
  ])('never asks the model to %s', (wording) => {
    // Asking this model to reproduce its internal reasoning can be declined
    // outright with `stop_details.category: 'reasoning_extraction'`. Note the
    // prompt does not forbid reasoning either: a don't-reason rule is itself
    // documented as making leaked reasoning worse, and the remedy that is
    // documented — adaptive thinking at `medium` — is a setting, not wording.
    const sent = `${SUMMARY_SYSTEM}\n${buildSummaryPrompt(FIGURES)}`.toLowerCase();
    expect(sent).not.toContain(wording);
  });

  it('states the figures a reader would want read back', () => {
    const prompt = buildSummaryPrompt(FIGURES);
    expect(prompt).toContain('14820311');
    expect(prompt).toContain('EUDemo');
    expect(prompt).toContain('18700000000');
  });

  it('leaves out a section the node could not answer about', () => {
    const prompt = buildSummaryPrompt({ chain: CHAIN });
    expect(prompt).toContain('14820311');
    expect(prompt).not.toContain('EUDemo');
  });

  it('asks for nothing when no section could be read', async () => {
    const api = standIn(answered('should not be asked for'));
    const summary = await createSummaryWriter({ create: api.create, timeoutMs: 50 }).write({});
    // No figures means no reading to give. Asking anyway would invite prose
    // with nothing behind it.
    expect(summary).toBeNull();
    expect(api.calls()).toHaveLength(0);
  });
});

describe('no secret, no address and no order reference leaves the process', () => {
  /** The values a configured agent holds, none of which are figures. */
  const SECRETS = {
    anthropicApiKey: 'sk-ant-notarealkey-000000000000000000000000',
    playerSigningKey: 'f'.repeat(64),
    playerAccount: '4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG',
    facilitatorAccount: '39N2jBEw45qkKLwJ836R43t4nsSwkjUWyruF1jsSbE3b2thNdL',
    agentWallet: '3X1KoThneXvcquLG34ywC6jXDx9KNcVmyUSNiD4sQTYXauC5Y1',
    order: 'ord_7Q2XK9',
    transaction: 'a'.repeat(64),
  };

  it.each(Object.entries(SECRETS))('does not send the %s', async (_name, value) => {
    const api = standIn(answered('Plain words.'));
    await createSummaryWriter({ create: api.create, timeoutMs: 100 }).write(FIGURES);
    expect(JSON.stringify(api.calls())).not.toContain(value);
  });

  it('cannot send the purchase, because it is never given one', () => {
    // Structural, not vigilant: `write` takes figures. The order, the
    // transaction, the amount and the wallet are not figures, so there is no
    // parameter they could arrive through.
    const sent = JSON.stringify(buildSummaryRequest(buildSummaryPrompt(FIGURES)));
    expect(sent).not.toContain('ord_');
    expect(sent).not.toContain(SECRETS.transaction);
  });

  it('does not send the block hashes or the governance account either', () => {
    // Deliberately narrower than "no secrets". An account address is an account
    // address whether or not it is one of ours, and a summary of the numbers
    // needs no identifiers at all.
    const prompt = buildSummaryPrompt(FIGURES);
    expect(prompt).not.toContain(TOKEN.governanceAccount);
    expect(prompt).not.toContain(CHAIN.readAt);
    expect(prompt).not.toContain(TOKEN.readAt);
    expect(prompt).not.toContain(WINDOW.readAt);
  });
});

describe('every absence is benign', () => {
  it('gives no summary when no AI access is configured', async () => {
    expect(await NO_SUMMARY.write(FIGURES)).toBeNull();
  });

  it('gives no summary when the request is declined, and does not ask again', async () => {
    const api = standIn(answered('', 'refusal'));
    const summary = await createSummaryWriter({ create: api.create, timeoutMs: 1000 }).write(
      FIGURES,
    );
    expect(summary).toBeNull();
    // Exactly once. This model has no server-side fallback and a re-sent
    // refusal usually refuses again, so a retry would spend a second slice of a
    // player's wait to reach the same place.
    expect(api.calls()).toHaveLength(1);
  });

  it('reads the stop reason before the content, so a refusal with text is still a refusal', async () => {
    // A refusal is a `200`, and can arrive after partial output. Code that went
    // straight to the content would hand a player a half-written paragraph.
    const api = standIn(answered('Half a sentence about', 'refusal'));
    expect(
      await createSummaryWriter({ create: api.create, timeoutMs: 1000 }).write(FIGURES),
    ).toBeNull();
  });

  it('gives no summary when the request throws', async () => {
    const create: MessagesCreate = () => Promise.reject(new Error('connection reset'));
    expect(await createSummaryWriter({ create, timeoutMs: 1000 }).write(FIGURES)).toBeNull();
  });

  it('gives no summary when the answer carries no text', async () => {
    // Thinking counts toward `max_tokens`, so a reply can stop after a thinking
    // block and before any prose. That is an absence, not an answer.
    const api = standIn(answered('   ', 'max_tokens'));
    expect(
      await createSummaryWriter({ create: api.create, timeoutMs: 1000 }).write(FIGURES),
    ).toBeNull();
  });

  it('selects the text by type rather than by position', async () => {
    // Adaptive thinking means `content[0]` can be a thinking block.
    const withThinking = {
      ...answered('The chain is healthy.'),
      content: [
        { type: 'thinking', thinking: '', signature: 'sig' },
        { type: 'text', text: 'The chain is healthy.', citations: null },
      ],
    } as unknown as Anthropic.Message;
    const api = standIn(withThinking);
    expect(await createSummaryWriter({ create: api.create, timeoutMs: 1000 }).write(FIGURES)).toBe(
      'The chain is healthy.',
    );
  });
});

describe('the deadline', () => {
  it('stops waiting for a summary that never arrives, and clears its timer', async () => {
    vi.useFakeTimers();
    try {
      // Never resolves: the deadline is the only thing that can end this.
      const create: MessagesCreate = () => new Promise<Anthropic.Message>(() => undefined);
      const pending = createSummaryWriter({ create, timeoutMs: 10000 }).write(FIGURES);
      await vi.advanceTimersByTimeAsync(10000);
      expect(await pending).toBeNull();
      // Nothing is left holding the process open past the deadline.
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('clears its timer when the summary wins the race', async () => {
    vi.useFakeTimers();
    try {
      const api = standIn(answered('Plain words.'));
      expect(
        await createSummaryWriter({ create: api.create, timeoutMs: 600000 }).write(FIGURES),
      ).toBe('Plain words.');
      // An uncleared ten-minute timer would outlive the delivery it was
      // protecting, which is the bug this asserts against.
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('the finalization figure is described to the model as a node count', () => {
  /**
   * The same correction as the report's label, in the one other place the
   * figure is put into words. What goes to the model must not call it
   * "completed" either: a summary told it was a count of completed rounds
   * could reasonably write that the chain has finalized fifty thousand
   * rounds, which is wrong by three orders of magnitude.
   */
  it('attributes the count to the node', () => {
    expect(buildSummaryPrompt({ chain: CHAIN })).toContain('finalizations seen by this node');
  });

  it('never offers it as completed or as a total', () => {
    const prompt = buildSummaryPrompt({ chain: CHAIN });
    const line = prompt.split('\n').find((text) => text.includes(CHAIN.finalizationCount));
    if (line === undefined) {
      throw new Error('expected the finalization figure in the prompt');
    }

    for (const misleading of ['completed', 'total', 'rounds']) {
      expect(line.toLowerCase()).not.toContain(misleading);
    }
  });
});
