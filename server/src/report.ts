/**
 * The report the server bought, and reading one out of the agent's answer.
 *
 * **The shape is duplicated from the agent on purpose.** The agent is a
 * separate party, not a module: lint forbids it importing the server, and
 * `shared-types` ships no JavaScript, so there is nowhere a shared
 * implementation could live. What the two halves agree on is the wire, and the
 * wire is what this module reads — defensively, because an answer from another
 * process is input rather than a value this code produced.
 *
 * Nothing here throws for an expected condition. An answer that cannot be used
 * is a value, because it arrives at the one moment money has already moved and
 * the caller has decisions to make rather than an exception to catch.
 *
 * See openspec/changes/agent-delivery/specs/server-runtime/spec.md.
 */

/**
 * A bought report, in the two forms it arrives in.
 *
 * `markdown` is the readable form, for viewing. `json` is the keepable form,
 * for downloading, and travels as the string it was stored as rather than
 * re-parsed and re-serialised — the bytes are what the agent's
 * one-report-per-order pins, and a round trip through an object is how they
 * would quietly change.
 */
export type Report = {
  readonly markdown: string;
  readonly json: string;
};

/** Short, written by us. Never a library message, and never the answer itself. */
export const REPORT_REASONS = {
  notAnAnswer: 'the agent’s answer was not readable as a report',
  noReadableForm: 'the agent’s answer carried no readable form of the report',
  noKeepableForm: 'the agent’s answer carried no keepable form of the report',
  wrongOrder: 'the agent answered about a different order',
} as const;

/** What the agent's answer was read as, either way. */
export type ReportRead =
  | { readonly outcome: 'read'; readonly report: Report }
  | { readonly outcome: 'unusable'; readonly reason: string };

/** The fields the server reads off the agent's answer. */
type AgentAnswer = {
  readonly order: string;
  readonly markdown: string;
  readonly json: string;
};

/**
 * Read the agent's answer as a report for the order it was bought for.
 *
 * The order is checked rather than assumed. The agent sells a report *for an
 * order* and this server is the only party that knows what the player's order
 * is called, so an answer naming a different one means the two have lost track
 * of each other — and keeping it under the wrong order would hand the wrong
 * report to a player who paid for a different one.
 *
 * The transaction the answer also carries is deliberately not checked: the
 * authoritative one came out of the settlement header, and a second opinion
 * from the body is not a guard, it is a second source of truth.
 */
export function readReport(order: string, answer: unknown): ReportRead {
  // An array is `typeof 'object'` and not null, so it would otherwise fall
  // through and be reported as merely missing a readable form — which is a
  // misleading thing to say about something that was never an answer.
  if (typeof answer !== 'object' || answer === null || Array.isArray(answer)) {
    return { outcome: 'unusable', reason: REPORT_REASONS.notAnAnswer };
  }

  const { order: answered, markdown, json } = answer as Partial<AgentAnswer>;

  if (typeof markdown !== 'string' || markdown === '') {
    return { outcome: 'unusable', reason: REPORT_REASONS.noReadableForm };
  }
  if (typeof json !== 'string' || json === '') {
    return { outcome: 'unusable', reason: REPORT_REASONS.noKeepableForm };
  }
  if (typeof answered !== 'string' || answered !== order) {
    return { outcome: 'unusable', reason: REPORT_REASONS.wrongOrder };
  }

  return { outcome: 'read', report: { markdown, json } };
}
