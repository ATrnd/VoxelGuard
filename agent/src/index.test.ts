import { describe, expect, it } from 'vitest';

import { AGENT_WORKSPACE } from './index.js';

/**
 * The wiring check for task 1.1: this workspace is picked up by the root
 * `npm run check` — typechecked, linted, formatted and tested — before a line
 * of the merchant is moved into it.
 */
describe('the agent workspace', () => {
  it('is reached by the root test run', () => {
    expect(AGENT_WORKSPACE).toBe('@voxel-guard/agent');
  });
});
