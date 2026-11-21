import { describe, expect, it } from 'vitest';

import { nextRoundPhase, ROUND_FINISHED, ROUND_STEPS, roundStepPosition } from './round';

describe('the six steps', () => {
  it('read in the specified order', () => {
    expect(ROUND_STEPS).toEqual([
      'request',
      'choose-service',
      'pick-agent',
      'verify',
      'pay',
      'receive',
    ]);
  });

  it('are exactly six', () => {
    expect(ROUND_STEPS).toHaveLength(6);
  });
});

describe('roundStepPosition', () => {
  it('numbers the first and last steps one and six', () => {
    expect(roundStepPosition('request')).toBe(1);
    expect(roundStepPosition('receive')).toBe(6);
  });

  it('numbers pick-agent three', () => {
    expect(roundStepPosition('pick-agent')).toBe(3);
  });

  it('agrees with the order tuple for every step', () => {
    ROUND_STEPS.forEach((step, index) => {
      expect(roundStepPosition(step)).toBe(index + 1);
    });
  });
});

describe('nextRoundPhase', () => {
  it('moves on from a middle step to the next step', () => {
    expect(nextRoundPhase('verify')).toBe('pay');
  });

  it('moves on from the last step to the finished state', () => {
    expect(nextRoundPhase('receive')).toBe(ROUND_FINISHED);
  });

  it('agrees with the order tuple for every step', () => {
    ROUND_STEPS.forEach((step, index) => {
      const expected: string = ROUND_STEPS[index + 1] ?? ROUND_FINISHED;
      expect(nextRoundPhase(step)).toBe(expected);
    });
  });

  it('walks the whole round in six moves and then stops', () => {
    const walked: string[] = ['request'];
    let phase = nextRoundPhase('request');
    while (phase !== ROUND_FINISHED) {
      walked.push(phase);
      phase = nextRoundPhase(phase);
    }

    expect(walked).toEqual([...ROUND_STEPS]);
  });
});
