/**
 * What the server says when it comes up.
 *
 * A function rather than a `console.log` in the entry point, so the rule about
 * what may appear in it is testable: the port and the network are permitted —
 * somebody needs them to use the server — and no other setting's value is.
 *
 * A refusal to start is the other half of that rule and lives in `config.ts`,
 * where the problem type has nowhere to hold a value.
 */

import type { Settings } from './config.js';
import { LISTEN_ADDRESS } from './http.js';

export function startupLine(settings: Settings): string {
  return `[voxel-guard/server] listening on http://${LISTEN_ADDRESS}:${String(settings.port)} (${settings.network})`;
}
