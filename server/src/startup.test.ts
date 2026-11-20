import { expect, it } from 'vitest';

import { startupMessage } from './startup.js';

it('reports that the server started', () => {
  expect(startupMessage()).toContain('started');
});
