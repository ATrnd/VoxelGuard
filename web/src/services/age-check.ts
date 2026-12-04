/**
 * An age check, driven from the browser against the server's three routes.
 *
 * **It decides nothing.** The server owns every judgement — whether a proof
 * holds, whether a feature is unlocked — and this carries a proof between the
 * wallet and the server without forming a view. An outcome a player is shown is
 * the one the server answered, and a feature's locked state is **asked for**
 * rather than worked out from an outcome this module remembers. Remembering
 * would make the browser the authority on something the server owns, and it
 * would survive a server restart that locked everything.
 *
 * **Every answer is re-read field by field rather than trusted**, as
 * `verification.ts` and `trust-log.ts` already do theirs. The reason bites
 * harder here: an answer misread as a pass would unlock something. So a reply
 * that does not parse is `unreadable`, and `unreadable` shows **locked**.
 *
 * **The SDK is loaded only when a check starts, and only by `import()`.** The
 * wallet's entrypoint takes `VerificationRequestV1.Type` — the SDK's class —
 * rather than the JSON the server sends, so the request has to be rebuilt here.
 * A *static* value import would put the SDK and its WebAssembly in the main
 * bundle for every visitor, including the ones who never prove anything; a
 * dynamic one puts it in a chunk fetched when somebody actually presses the
 * control. `age-check.source.test.ts` is what keeps a static one from creeping
 * back in.
 *
 * See openspec/changes/age-proof-browser/specs/age-proof/spec.md.
 */

import type { VerificationRequestV1, VerifiablePresentationV1 } from '@concordium/web-sdk/wasm';
import type { AgeOutcome, GateState } from '@voxel-guard/shared-types';

/** Where the server is, and how long to wait for it. Read no environment. */
export type AgeCheckSettings = {
  readonly serverUrl: string;
  readonly timeoutMs: number;
};

/**
 * What beginning a check came back with.
 *
 * `refused` is the server declining to begin — most often a request anchor that
 * did not finalise — and is kept apart from `unreachable`, which is not having
 * asked at all. Neither says anything about a player.
 */
export type AgeBegun =
  | {
      readonly begun: 'yes';
      /** The server minted this. Nothing here builds one. */
      readonly session: string;
      /** Rebuilt from the server's JSON, ready for the wallet. */
      readonly request: VerificationRequestV1.Type;
    }
  | { readonly begun: 'refused'; readonly reason: string }
  | { readonly begun: 'unreachable'; readonly reason: string };

/**
 * What finishing a check came back with.
 *
 * `judged` carries the server's own outcome, unchanged. `unreadable` is a reply
 * this module could not make sense of, and is **not** a failed check: a reply
 * that does not parse says nothing about a player's age.
 */
export type AgeJudged =
  | { readonly judged: 'yes'; readonly outcome: AgeOutcome }
  | { readonly judged: 'unreadable'; readonly reason: string }
  | { readonly judged: 'unreachable'; readonly reason: string };

/** What asking about a feature's state came back with. */
export type AgeState =
  | { readonly known: 'yes'; readonly state: GateState }
  | { readonly known: 'no'; readonly reason: string };

export type AgeCheckPort = {
  /**
   * Load the proof library, without beginning anything.
   *
   * Exists so a caller can start the download when a panel opens rather than
   * when a control is pressed — the chunk is several megabytes and the first
   * click should not pay for all of it. **It calls no route, mints no session
   * and spends nothing**: it is a fetch of our own JavaScript and nothing else.
   *
   * Memoised, so {@link begin} reuses whatever this already loaded and a
   * second call costs nothing. Answers whether the library is there, rather
   * than throwing, because a caller opening a panel has nothing useful to do
   * with an exception.
   */
  readonly prepare: () => Promise<boolean>;
  readonly begin: () => Promise<AgeBegun>;
  readonly finish: (
    session: string,
    presentation: VerifiablePresentationV1.Type,
  ) => Promise<AgeJudged>;
  readonly state: (session: string) => Promise<AgeState>;
};

/**
 * Short, written here, and never built from a response body.
 *
 * A server's own message can carry detail that is none of a player's business,
 * and these strings are shown to one. The server's words are only ever written
 * to the console, as `verification.ts` does for a 400.
 */
const REASONS = {
  unreachable: 'the server could not be reached',
  timedOut: 'the server did not answer in time',
  problem: 'the server reported a problem',
  rejected: 'the request was rejected',
  unexpected: 'the server answered with something unexpected',
  notBegun: 'the age check could not be begun',
  tooMany: 'too many age checks are in flight',
  noCheck: 'the server has no record of that age check',
  alreadyJudged: 'that age check has already been judged',
  noSdk: 'the proof library could not be loaded',
} as const;

/** The routes, written once. */
const BEGIN = '/age-check/begin';
const FINISH = '/age-check/finish';
const STATE = '/age-check/state';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The body as JSON, or `null` when it is not JSON at all. */
async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

/** The server's own words, for a developer and never for a player. */
function detail(body: unknown): string {
  return isRecord(body) && typeof body['error'] === 'string' ? body['error'] : 'no reason given';
}

/**
 * An outcome, or `null`.
 *
 * Strict on purpose, and the strictness is the point: a `passed` must carry
 * **both** an anchor transaction and a record hash, because those two are the
 * whole of what a pass is evidence of. A reply claiming a pass without them is
 * refused rather than repaired — repairing it would invent evidence. A `failed`
 * or `unavailable` must carry a reason and **must not** carry either, so a
 * check that reached no verdict can never read as one that did.
 *
 * Unknown extra fields are ignored, so a newer server that adds information
 * stays compatible. This guards against a different version of our own server,
 * which is an ordinary thing, rather than against a hostile one.
 */
export function asAgeOutcome(body: unknown): AgeOutcome | null {
  if (!isRecord(body)) {
    return null;
  }
  const outcome = body['outcome'];

  if (outcome === 'passed') {
    const transaction = body['anchorTransaction'];
    const hash = body['recordHash'];
    if (typeof transaction !== 'string' || typeof hash !== 'string') {
      return null;
    }
    return { outcome: 'passed', anchorTransaction: transaction, recordHash: hash };
  }

  if (outcome === 'failed' || outcome === 'unavailable') {
    const reason = body['reason'];
    if (typeof reason !== 'string') {
      return null;
    }
    // A failure carrying evidence would read as a proof that was checked
    // through, which is the one thing the server's shapes make impossible.
    if (body['anchorTransaction'] !== undefined || body['recordHash'] !== undefined) {
      return null;
    }
    return { outcome, reason };
  }

  return null;
}

/** A gate state, or `null`. Only the two the server can answer. */
export function asGateState(body: unknown): GateState | null {
  if (!isRecord(body)) {
    return null;
  }
  const state = body['state'];
  return state === 'locked' || state === 'unlocked' ? state : null;
}

/**
 * Loading the SDK, and the one place it is loaded.
 *
 * Injected so a test can stand it in without fetching a chunk, and so the
 * dynamic import has exactly one site rather than one per call.
 */
export type LoadRequestReader = () => Promise<{
  readonly fromJSON: (json: unknown) => VerificationRequestV1.Type;
}>;

/**
 * The real one: the SDK, fetched when an age check starts and not before.
 *
 * `await import()` rather than a static import, so a bundler puts the SDK and
 * its WebAssembly in a chunk of their own. A visitor who never proves anything
 * never downloads it.
 */
export const loadRequestReader: LoadRequestReader = async () => {
  const { VerificationRequestV1 } = await import('@concordium/web-sdk/wasm');
  return {
    fromJSON: (json: unknown): VerificationRequestV1.Type =>
      // Cast at the boundary, where the server's JSON meets the SDK's own
      // reader. `fromJSON` throws on anything it cannot read, and `begin`
      // catches that — so a malformed request becomes "could not be begun"
      // rather than an exception reaching a caller.
      VerificationRequestV1.fromJSON(json as Parameters<typeof VerificationRequestV1.fromJSON>[0]),
  };
};

export function createAgeCheckPort(
  settings: AgeCheckSettings,
  load: LoadRequestReader = loadRequestReader,
): AgeCheckPort {
  /**
   * The library, loaded at most once.
   *
   * The promise is kept rather than the value, so two callers racing — a panel
   * opening and a control pressed immediately after — wait on one download
   * instead of starting two. A rejection is **not** kept: a chunk that failed
   * once may be a dropped connection, and the next attempt should try again
   * rather than inherit the failure for the life of the page.
   */
  let loading: Promise<Awaited<ReturnType<LoadRequestReader>>> | null = null;

  const reader = (): Promise<Awaited<ReturnType<LoadRequestReader>>> => {
    loading ??= load().catch((error: unknown) => {
      loading = null;
      throw error;
    });
    return loading;
  };

  const prepare = async (): Promise<boolean> => {
    try {
      await reader();
      return true;
    } catch {
      return false;
    }
  };
  /** One POST, with the body as JSON and our own deadline. */
  const post = async (
    route: string,
    body: unknown,
  ): Promise<
    { readonly response: Response; readonly body: unknown } | { readonly failed: string }
  > => {
    let response: Response;
    try {
      response = await fetch(`${settings.serverUrl}${route}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(settings.timeoutMs),
      });
    } catch (error) {
      // A refused connection, a CORS refusal, a dead name and an abort all
      // arrive here. Only the timeout is worth telling apart.
      const timedOut = error instanceof Error && error.name === 'TimeoutError';
      return { failed: timedOut ? REASONS.timedOut : REASONS.unreachable };
    }
    return { response, body: await readJson(response) };
  };

  const begin = async (): Promise<AgeBegun> => {
    // An empty object, because the route accepts nothing: there is nothing a
    // caller could say about its own age check that the server would use.
    const asked = await post(BEGIN, {});
    if ('failed' in asked) {
      return { begun: 'unreachable', reason: asked.failed };
    }
    const { response, body } = asked;

    if (response.status === 429) {
      return { begun: 'refused', reason: REASONS.tooMany };
    }
    if (response.status === 503) {
      // The server declining to begin — most often an anchor that did not
      // finalise. Its own words go to the console, not to a player.
      console.error(`[voxel-guard] the age check could not be begun: ${detail(body)}`);
      return { begun: 'refused', reason: REASONS.notBegun };
    }
    if (response.status === 400) {
      console.error(`[voxel-guard] the age check request was rejected: ${detail(body)}`);
      return { begun: 'refused', reason: REASONS.rejected };
    }
    if (!response.ok) {
      return { begun: 'refused', reason: REASONS.problem };
    }

    if (!isRecord(body) || typeof body['session'] !== 'string' || body['session'].trim() === '') {
      return { begun: 'refused', reason: REASONS.unexpected };
    }
    const session = body['session'];

    // The SDK, now that there is something to rebuild. Already loaded when a
    // panel opened first, in which case this costs nothing.
    let rebuild: Awaited<ReturnType<LoadRequestReader>>;
    try {
      rebuild = await reader();
    } catch {
      return { begun: 'refused', reason: REASONS.noSdk };
    }

    let request: VerificationRequestV1.Type;
    try {
      request = rebuild.fromJSON(body['request']);
    } catch {
      // The server answered something its own SDK cannot read back. Refused
      // rather than passed to a wallet that would refuse it less clearly.
      return { begun: 'refused', reason: REASONS.unexpected };
    }

    return { begun: 'yes', session, request };
  };

  const finish = async (
    session: string,
    presentation: VerifiablePresentationV1.Type,
  ): Promise<AgeJudged> => {
    // The session travels in the body, never in the URL: from a URL it would
    // reach access logs and a referrer header, and it is what an unlocked
    // feature is asked for.
    const asked = await post(FINISH, { session, presentation });
    if ('failed' in asked) {
      return { judged: 'unreachable', reason: asked.failed };
    }
    const { response, body } = asked;

    if (response.status === 404) {
      return { judged: 'unreadable', reason: REASONS.noCheck };
    }
    if (response.status === 409) {
      return { judged: 'unreadable', reason: REASONS.alreadyJudged };
    }
    if (response.status === 400) {
      console.error(`[voxel-guard] the age proof was rejected: ${detail(body)}`);
      return { judged: 'unreadable', reason: REASONS.rejected };
    }
    if (!response.ok) {
      return { judged: 'unreachable', reason: REASONS.problem };
    }

    const outcome = asAgeOutcome(body);
    // Not a failed check: a reply this module could not read says nothing
    // about a player's age, and must not unlock anything either.
    return outcome === null
      ? { judged: 'unreadable', reason: REASONS.unexpected }
      : { judged: 'yes', outcome };
  };

  const state = async (session: string): Promise<AgeState> => {
    const asked = await post(STATE, { session });
    if ('failed' in asked) {
      return { known: 'no', reason: asked.failed };
    }
    const { response, body } = asked;

    if (!response.ok) {
      return { known: 'no', reason: REASONS.problem };
    }

    const state = asGateState(body);
    return state === null ? { known: 'no', reason: REASONS.unexpected } : { known: 'yes', state };
  };

  return { prepare, begin, finish, state };
}
