/**
 * The three identities a round's cast arrives with, and that there is one copy
 * of each.
 *
 * These are real CIS-8004 token addresses on Concordium testnet. A second copy
 * of one is a configuration that can disagree with itself — the legit agent
 * passing on one page and failing on another — so the harness reads them from
 * here and this test says so by reading its source as text.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { toAgentId } from './agent';
import {
  CAST_AGENT_IDS,
  CLAIMED_SERVICE,
  CLAIMED_TOKENS,
  castAgentFor,
  castOfferFor,
} from './cast-identities';
import { CAST_KINDS } from './cast';
import { findService, MARKET_DATA_REPORT_PRICE } from './services';
import { toServiceId } from './ids';

/** `web/src/game/` → `web/src/` */
const SRC = fileURLToPath(new URL('..', import.meta.url));

describe('the cast identities', () => {
  it('has one for every kind a round needs', () => {
    for (const kind of CAST_KINDS) {
      expect(CAST_AGENT_IDS[kind], `${kind} id`).toBeTruthy();
      // `claims-nothing` is the one whose claim is `null`, which is the point
      // of it, so the key's presence is what matters rather than its value.
      expect(kind in CLAIMED_TOKENS, `${kind} claim`).toBe(true);
    }
  });

  it('claims an identity for two kinds and nothing for the third', () => {
    expect(CLAIMED_TOKENS.legit).toBe('JyP9USAPxy4jtXQMrtKT9');
    expect(CLAIMED_TOKENS.disguised).toBe('JyP9XjhfyVMA6MyyU4S8Y');
    expect(CLAIMED_TOKENS['claims-nothing']).toBeNull();
  });

  it('cannot tell the legit agent from the villain by its claim alone', () => {
    // Which is the disguise working. Both claim, both claim the same service,
    // and only the chain can separate them — so nothing before a check may.
    const legit = castAgentFor('legit', toAgentId('a'));
    const villain = castAgentFor('disguised', toAgentId('b'));

    expect(legit.claimedTokenId).not.toBeNull();
    expect(villain.claimedTokenId).not.toBeNull();
    expect(legit.claimedService).toBe(villain.claimedService);
    expect(legit.claimedService).toBe(CLAIMED_SERVICE);
  });

  it('is recognisable only for the agent that claims nothing', () => {
    const stranger = castAgentFor('claims-nothing', toAgentId('c'));

    expect(stranger.claimedTokenId).toBeNull();
  });

  it('arrives with no role established, for every kind', () => {
    for (const kind of CAST_KINDS) {
      const agent = castAgentFor(kind, toAgentId('x'));

      expect(agent.roleKnowledge.kind, `${kind} role`).toBe('unestablished');
      // There is no `role` property to read while unestablished, so an
      // unverified agent cannot be mistaken for a verified one.
      expect('role' in agent.roleKnowledge).toBe(false);
    }
  });

  it('takes the id it is given rather than deciding one', () => {
    const agent = castAgentFor('legit', toAgentId('agent-whatever'));

    expect(agent.id).toBe('agent-whatever');
    expect(agent.displayName).toBe('agent-whatever');
  });
});

describe('where the identities live', () => {
  it('is here, and the harness reads them rather than keeping its own', async () => {
    const harness = await readFile(`${SRC}dev/round-session.ts`, 'utf8');

    // The addresses moved out of the harness on 2026-12-06. If one reappears
    // there, the two copies can drift.
    expect(harness).not.toContain('JyP9USAPxy4jtXQMrtKT9');
    expect(harness).not.toContain('JyP9XjhfyVMA6MyyU4S8Y');
    expect(harness).toContain('GAME_CLAIMED_TOKENS');
  });

  it('leaves the harness its own synthetic one', async () => {
    const harness = await readFile(`${SRC}dev/round-session.ts`, 'utf8');

    // The `outage` address is deliberately malformed and has no counterpart in
    // the real game, so it stays where it is used.
    expect(harness).toContain('JyP9ZZZZZZZZZZZZZZZZZ');
    expect(CLAIMED_TOKENS).not.toHaveProperty('outage');
  });

  it('is named by no other module in the browser', async () => {
    // Belt and braces across the layers a page can reach: only this file may
    // write an address down.
    for (const path of [
      'game-page.ts',
      'game/cast.ts',
      'scene/agent-robots.ts',
      'ui/service-window.ts',
    ]) {
      const source = await readFile(`${SRC}${path}`, 'utf8');

      expect(source, `${path} must name no token address`).not.toMatch(/JyP9[A-Za-z0-9]+/);
    }
  });
});

describe('the open decision this settles', () => {
  it('is recorded as decided, with its reasoning, and no longer open', async () => {
    const config = await readFile(`${SRC}../../openspec/config.yaml`, 'utf8');
    const open = config.slice(config.indexOf('## Open decisions'));
    const decided = open.slice(open.indexOf('## Decided'));
    const stillOpen = open.slice(0, open.indexOf('## Decided'));

    // Promoting token 1484 into the player-facing game is what answers "how
    // the villain's credentials are broken", so that entry must have moved to
    // the decided list rather than simply vanished.
    expect(stillOpen).not.toContain("villain's credentials");
    expect(decided).toContain("villain's credentials");
    expect(decided).toContain('1484');
  });

  it("no longer lists the agents' starting look either", async () => {
    const config = await readFile(`${SRC}../../openspec/config.yaml`, 'utf8');
    const open = config.slice(config.indexOf('## Open decisions'), config.indexOf('## Decided'));

    // Settled by the brief's decision 1: every agent arrives in the same
    // unverified look.
    expect(open).not.toContain('starting look');
  });
});

describe('what each cast member offers', () => {
  const service = findService(toServiceId('market-data'));

  if (service === undefined) {
    throw new Error('the market data report is missing from the catalogue');
  }

  it('quotes the real catalogue for the legit agent, rather than a copy of it', () => {
    expect(castOfferFor('legit', service)).toEqual(MARKET_DATA_REPORT_PRICE);
    // The same object the window reads, not an equal-looking literal.
    expect(castOfferFor('legit', service)).toBe(service.price);
  });

  it('undercuts with the villain, at its own figure', () => {
    expect(castOfferFor('disguised', service)).toEqual({ amount: '100000', asset: 'EUDemo' });
  });

  it('has the stranger quote the going rate, as its own figure', () => {
    expect(castOfferFor('claims-nothing', service)).toEqual({ amount: '250000', asset: 'EUDemo' });
    // Equal to the catalogue today, and deliberately not the same value: the
    // stranger's quote does not follow a change to the real price.
    expect(castOfferFor('claims-nothing', service)).not.toBe(service.price);
  });

  it('prices every kind in the cast', () => {
    for (const kind of CAST_KINDS) {
      expect(castOfferFor(kind, service).asset).toBe('EUDemo');
      expect(castOfferFor(kind, service).amount).toMatch(/^\d+$/);
    }
  });

  it('refuses to price a service that states no price', () => {
    // The coming-soon tiles are exactly this: available false, no price.
    const priceless = findService(toServiceId('product-order'));

    if (priceless === undefined) {
      throw new Error('the product order tile is missing from the catalogue');
    }

    expect(priceless.price).toBeUndefined();
    expect(() => castOfferFor('legit', priceless)).toThrow(/states no price/);
  });
});
