/**
 * That the cast's size is read from the catalogue and not typed beside it.
 *
 * `services.ts:41-52` carries the obligation this discharges: the window
 * promises the player a number of agents, and "a window promising three and a
 * round sending two is a lie the player sees". The honest way to hold it is for
 * the cast to read that constant rather than declare its own count — and the
 * only way to know it still does is to read this module as text, the same
 * technique `services.price.test.ts` uses on the agent's own price.
 *
 * A passing assertion that the two numbers are equal would not do it: they
 * would still be equal the moment after someone typed `3` here, and would stay
 * equal until the day the count changed. This reads the source instead.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { CAST_KINDS, buildCastPlan, castSize, seededRandom } from './cast';
import { GAME_SERVICES, MARKET_DATA_REPORT_AGENT_COUNT, type GameService } from './services';

/** `web/src/game/` */
const HERE = fileURLToPath(new URL('.', import.meta.url));

function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
}

async function castCode(): Promise<string> {
  return withoutComments(await readFile(`${HERE}cast.ts`, 'utf8'));
}

describe("the cast's size", () => {
  it("comes from the service's own count", async () => {
    const code = await castCode();

    // It reads `agentCount` off the service it was handed.
    expect(code).toContain('service.agentCount');
  });

  it('is nowhere written out as a number', async () => {
    const code = await castCode();

    // The failing direction. A cast size typed here — `= 3`, `length = 3`, a
    // slot list of three — is exactly the drift the obligation warns about, so
    // no bare 3 may appear in this module at all. The kinds give the size.
    expect(code).not.toMatch(/\b3\b/);
  });

  it('does not restate the count constant either', async () => {
    const code = await castCode();

    // Importing MARKET_DATA_REPORT_AGENT_COUNT would also be a second place
    // the market data report's count is named. The cast takes any service and
    // asks that service, so it works for the next one too.
    expect(code).not.toContain('MARKET_DATA_REPORT_AGENT_COUNT');
  });

  it('would notice if the catalogue and the kinds ever disagreed', () => {
    // Belt and braces for the thing the source test cannot see: that the
    // number in the catalogue still matches the kinds a round has.
    expect(CAST_KINDS).toHaveLength(MARKET_DATA_REPORT_AGENT_COUNT);

    const marketData = GAME_SERVICES[0];

    expect(marketData).toBeDefined();
    if (marketData === undefined) return;

    expect(castSize(marketData)).toBe(CAST_KINDS.length);
  });

  it('refuses the round rather than the window when they disagree', () => {
    // If the catalogue were raised to four, this fails loudly at the moment a
    // round is formed instead of three robots arriving under a promise of four.
    const marketData = GAME_SERVICES[0];

    expect(marketData).toBeDefined();
    if (marketData === undefined) return;

    const raised: GameService = { ...marketData, agentCount: 4 };

    expect(() => buildCastPlan(raised, seededRandom(1))).toThrow(/cannot both be right/);
  });
});
