import { describe, expect, it } from 'vitest';

import { clamp, PROJECT_NAME } from './index';

describe('shared', () => {
  it('clamps to the upper bound', () => {
    expect(clamp(120, 0, 100)).toBe(100);
  });

  it('exposes the project name', () => {
    expect(PROJECT_NAME).toBe('voxel-guard');
  });
});
