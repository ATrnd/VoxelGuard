/**
 * The step names and the spend ladder have one home.
 *
 * Two views word the same check — the dev harness and the player-facing age
 * lock — and the brief's decision 4 says the waiting steps must be the real ones
 * the flow reports. A second declaration of what the steps are is how the card
 * comes to show a step the flow never reaches, which is exactly the invented
 * progress that decision forbids.
 *
 * So a view may *name* a step as a key, because it has to say a sentence per
 * step. What no view may do is declare a step, construct one, or carry its own
 * copy of the spend ladder.
 */

import { readFile } from 'node:fs/promises';
import { readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const WEB_SRC = fileURLToPath(new URL('..', import.meta.url));

/** Every `.ts` under `web/src` that is not a test. */
async function sources(): Promise<string[]> {
  const found: string[] = [];
  const walk = async (dir: string): Promise<void> => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = `${dir}${entry.name}`;
      if (entry.isDirectory()) {
        await walk(`${path}/`);
        continue;
      }
      if (!entry.name.endsWith('.ts') || entry.name.includes('.test.')) {
        continue;
      }
      found.push(path);
    }
  };
  await walk(WEB_SRC);
  return found;
}

/** Comments stripped, because a bare grep finds a word in prose. */
function code(text: string): string {
  return text.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/[^\n]*/g, '');
}

const FLOW = `${HERE}age-flow.ts`;

describe('the steps are declared in one place', () => {
  it('declares them in age-flow.ts', async () => {
    const body = code(await readFile(FLOW, 'utf8'));
    for (const step of ['preparing', 'connecting', 'recording', 'wallet', 'checking']) {
      expect(body).toContain(`step: '${step}'`);
    }
  });

  it('declares or constructs them nowhere else', async () => {
    const offenders: string[] = [];
    for (const path of await sources()) {
      if (path === FLOW) {
        continue;
      }
      const body = code(await readFile(path, 'utf8'));
      for (const step of ['preparing', 'connecting', 'recording', 'wallet', 'checking']) {
        if (body.includes(`step: '${step}'`)) {
          offenders.push(`${path} declares step '${step}'`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe('the spend ladder is declared in one place', () => {
  it('is declared in age-flow.ts, with its order', async () => {
    const body = code(await readFile(FLOW, 'utf8'));
    expect(body).toContain("'nothing' | 'possibly' | 'yes'");
    expect(body).toContain('Record<AgeSpend, number>');
  });

  /**
   * A view **must** read a spend to pick a sentence — the harness's
   * `describeStop` does, and that is the whole point of the value. What no view
   * may do is declare the ladder again or re-decide its order, because a second
   * order is how `possibly` quietly becomes `nothing` somewhere.
   */
  it('is declared nowhere else, and nowhere else orders it', async () => {
    const offenders: string[] = [];
    for (const path of await sources()) {
      if (path === FLOW) {
        continue;
      }
      const body = code(await readFile(path, 'utf8'));
      if (body.includes("'nothing' | 'possibly' | 'yes'")) {
        offenders.push(`${path} declares the ladder`);
      }
      if (body.includes('Record<AgeSpend, number>')) {
        offenders.push(`${path} orders the ladder`);
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe('the sweep itself cannot pass by finding nothing', () => {
  it('reads a real list of modules', async () => {
    const found = await sources();
    expect(found.length).toBeGreaterThan(30);
    expect(found).toContain(FLOW);
  });
});
