/**
 * Reading the agent's answer as a report, and refusing every way it can fail.
 *
 * The answer arrives from another process at the one moment money has already
 * moved, so every failing direction has to be a value. A throw here would
 * leave a paid order with no record of what it bought and an exception on its
 * way up through the payment service.
 *
 * The order check is the one worth dwelling on: the agent sells a report *for
 * an order*, and keeping its answer under the wrong order would hand a player
 * a report they did not pay for.
 */

import { describe, expect, it } from 'vitest';

import { readReport, REPORT_REASONS } from './report.js';

const ORDER = 'order-1';
const ANSWER = {
  order: ORDER,
  transaction: 'd'.repeat(64),
  markdown: '# A market data report',
  json: '{"order":"order-1","figures":[]}',
};

describe('an answer that is a report', () => {
  it('is read as both of its forms', () => {
    expect(readReport(ORDER, ANSWER)).toEqual({
      outcome: 'read',
      report: { markdown: ANSWER.markdown, json: ANSWER.json },
    });
  });

  it('keeps the keepable form as the exact string it arrived as', () => {
    // Not re-parsed and re-serialised: the bytes are what the agent's
    // one-report-per-order pins, and a round trip through an object is how
    // they would quietly change.
    const spaced = { ...ANSWER, json: '{\n  "order": "order-1"\n}' };
    const read = readReport(ORDER, spaced);
    if (read.outcome !== 'read') {
      throw new Error('expected a readable answer');
    }

    expect(read.report.json).toBe(spaced.json);
  });

  it('ignores the transaction it also carries, which is not this module’s to check', () => {
    // The authoritative transaction came out of the settlement header. A
    // second opinion from the body is not a guard, it is a second source of
    // truth — so a disagreeing one changes nothing here.
    const disagreeing = { ...ANSWER, transaction: 'e'.repeat(64) };

    expect(readReport(ORDER, disagreeing).outcome).toBe('read');
  });
});

describe('an answer that cannot be used', () => {
  it('refuses something that is not an answer at all', () => {
    for (const notAnAnswer of [null, undefined, 'a report', 42, true, []]) {
      expect(readReport(ORDER, notAnAnswer)).toEqual({
        outcome: 'unusable',
        reason: REPORT_REASONS.notAnAnswer,
      });
    }
  });

  it('refuses an answer with no readable form', () => {
    const withoutMarkdown = { order: ANSWER.order, json: ANSWER.json };

    expect(readReport(ORDER, withoutMarkdown)).toEqual({
      outcome: 'unusable',
      reason: REPORT_REASONS.noReadableForm,
    });
  });

  it('refuses an empty readable form, which is no readable form', () => {
    expect(readReport(ORDER, { ...ANSWER, markdown: '' })).toEqual({
      outcome: 'unusable',
      reason: REPORT_REASONS.noReadableForm,
    });
  });

  it('refuses a readable form that is not text', () => {
    expect(readReport(ORDER, { ...ANSWER, markdown: { heading: 'r' } })).toEqual({
      outcome: 'unusable',
      reason: REPORT_REASONS.noReadableForm,
    });
  });

  it('refuses an answer with no keepable form', () => {
    const withoutJson = { order: ANSWER.order, markdown: ANSWER.markdown };

    expect(readReport(ORDER, withoutJson)).toEqual({
      outcome: 'unusable',
      reason: REPORT_REASONS.noKeepableForm,
    });
  });

  it('refuses a keepable form that arrived as an object rather than its bytes', () => {
    expect(readReport(ORDER, { ...ANSWER, json: { order: ORDER } })).toEqual({
      outcome: 'unusable',
      reason: REPORT_REASONS.noKeepableForm,
    });
  });

  it('refuses an answer about a different order', () => {
    expect(readReport(ORDER, { ...ANSWER, order: 'order-2' })).toEqual({
      outcome: 'unusable',
      reason: REPORT_REASONS.wrongOrder,
    });
  });

  it('refuses an answer that names no order', () => {
    const withoutOrder = { markdown: ANSWER.markdown, json: ANSWER.json };

    expect(readReport(ORDER, withoutOrder)).toEqual({
      outcome: 'unusable',
      reason: REPORT_REASONS.wrongOrder,
    });
  });

  it('never raises, whatever it is handed', () => {
    const awkward: unknown[] = [
      Object.create(null),
      { order: ORDER, markdown: null, json: null },
      new Map(),
      Symbol('answer'),
    ];

    for (const answer of awkward) {
      expect(() => readReport(ORDER, answer)).not.toThrow();
    }
  });

  it('says nothing about the answer itself in the reason', () => {
    // Reasons are shown to a person and written to a record. None of them may
    // carry the agent's bytes back out.
    const secretish = { ...ANSWER, markdown: 'SOMETHING-SENSITIVE' };
    const read = readReport('order-2', secretish);
    if (read.outcome !== 'unusable') {
      throw new Error('expected an unusable answer');
    }

    expect(read.reason).not.toContain('SOMETHING-SENSITIVE');
    expect(read.reason).not.toContain('order-2');
  });
});
