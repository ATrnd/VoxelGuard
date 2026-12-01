/**
 * Answering for a delivery, and serving the two forms it comes in.
 *
 * **Nothing here buys anything.** The report was bought when the order was
 * paid for, and the agent is not reachable from this module at all — a
 * delivery is the server handing on what that purchase produced. That is the
 * whole reason a delivery can be asked for as often as somebody presses a
 * control.
 *
 * Three answers are kept apart on purpose, because they are three different
 * things to tell a player who has paid:
 *
 * - **nothing is held for that order** — no purchase produced a report;
 * - **what is held cannot be read** — a purchase did, and something is wrong
 *   with the store. Never reported as the first, which would tell somebody who
 *   paid that they never did;
 * - **that reference could not name a report** — the caller's mistake, not the
 *   server's state.
 *
 * The paths this answers with are **relative**, so the server never has to be
 * told its own public address and there is no second half of an agreement to
 * keep in step with `VITE_SERVER_URL`. The caller resolves them against the
 * address it already reaches the server at.
 *
 * See openspec/changes/agent-delivery/specs/server-runtime/spec.md.
 */

import type { DeliveryAnswer } from '@voxel-guard/shared-types';

import { canHoldOrder, type ReportStore, STORE_REASONS } from './report-store.js';

/** Where a delivery is asked for, and where each form is served. */
export const DELIVERY_PATH = '/delivery';
export const VIEW_PATH = '/delivery/view';
export const DOWNLOAD_PATH = '/delivery/download';

/** The query parameter each form is addressed by. */
export const DELIVERY_PARAM = 'delivery';

/** Which form of a report is being asked for. */
export type Form = 'view' | 'download';

/**
 * The readable form is served as the text it is.
 *
 * Deliberately not `text/plain`: the form *is* markdown, and saying so costs
 * nothing and lets anything that cares render it. Nothing in this project does
 * — the harness shows it unrendered.
 */
const MARKDOWN_TYPE = 'text/markdown; charset=utf-8';
const JSON_TYPE = 'application/json; charset=utf-8';

/** Short, written by us. Never a path, a system message or the report itself. */
export const DELIVERY_REASONS = {
  nothingBought: 'nothing was bought for that order',
  couldNotLook: 'what was bought for that order could not be read',
  badReference: 'that reference could not name a report',
} as const;

/** What serving one form produced. */
export type ServedForm =
  | {
      readonly outcome: 'served';
      readonly contentType: string;
      readonly body: string;
      /**
       * The name to save it under, or `null` when it is for reading rather
       * than keeping.
       *
       * Built only after the reference has been found, so it can only ever
       * contain a reference the store was willing to hold — letters, digits,
       * underscore and hyphen. **That is what keeps it out of trouble in a
       * header**: there is no quote and no line break it could carry.
       */
      readonly filename: string | null;
    }
  | { readonly outcome: 'missing'; readonly reason: string }
  | { readonly outcome: 'unavailable'; readonly reason: string };

export type DeliveryService = {
  /** What can be said about an order's delivery. Buys nothing, submits nothing. */
  readonly answer: (order: string) => Promise<DeliveryAnswer>;
  /** One form of a held report, addressed by the delivery's reference. */
  readonly serve: (reference: string, form: Form) => Promise<ServedForm>;
};

/** Where one form of one delivery is, relative to this server. */
function pathFor(base: string, reference: string): string {
  const query = new URLSearchParams({ [DELIVERY_PARAM]: reference });
  // Through `URLSearchParams` rather than concatenation: an order reference is
  // the player's, and a stray `&` or `#` in one would otherwise rewrite the
  // query it is being put into.
  return `${base}?${query.toString()}`;
}

/**
 * Build the delivery side over whatever store holds the bought reports.
 *
 * The store is the only dependency, which is the point: there is nothing here
 * that could reach the agent, the chain or the ledger even by accident.
 */
export function createDeliveryService(reports: ReportStore): DeliveryService {
  return {
    answer: async (order: string): Promise<DeliveryAnswer> => {
      if (!canHoldOrder(order)) {
        return { outcome: 'failed', reason: DELIVERY_REASONS.badReference };
      }

      const held = await reports.find(order);
      if (held.outcome === 'unavailable') {
        // "Could not look" is never "was not bought".
        return { outcome: 'failed', reason: DELIVERY_REASONS.couldNotLook };
      }
      if (held.value === null) {
        return { outcome: 'failed', reason: DELIVERY_REASONS.nothingBought };
      }

      return {
        outcome: 'delivered',
        delivery: {
          // The order is the delivery's reference: the report is one per
          // order, so the order already identifies it. See `design.md`.
          deliveryRef: order,
          viewPath: pathFor(VIEW_PATH, order),
          downloadPath: pathFor(DOWNLOAD_PATH, order),
        },
      };
    },

    serve: async (reference: string, form: Form): Promise<ServedForm> => {
      if (!canHoldOrder(reference)) {
        return { outcome: 'missing', reason: DELIVERY_REASONS.badReference };
      }

      const held = await reports.find(reference);
      if (held.outcome === 'unavailable') {
        return {
          outcome: held.reason === STORE_REASONS.badOrder ? 'missing' : 'unavailable',
          reason:
            held.reason === STORE_REASONS.badOrder
              ? DELIVERY_REASONS.badReference
              : DELIVERY_REASONS.couldNotLook,
        };
      }
      if (held.value === null) {
        // Says nothing about anything else the server holds: the answer to a
        // reference nothing is held for is the same whatever else exists.
        return { outcome: 'missing', reason: DELIVERY_REASONS.nothingBought };
      }

      return form === 'view'
        ? {
            outcome: 'served',
            contentType: MARKDOWN_TYPE,
            body: held.value.markdown,
            filename: null,
          }
        : {
            outcome: 'served',
            contentType: JSON_TYPE,
            body: held.value.json,
            filename: `voxel-guard-report-${reference}.json`,
          };
    },
  };
}
