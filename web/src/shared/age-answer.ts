/**
 * The vocabulary an age check's progress is reported in.
 *
 * **Why these live in `shared` and not beside the flow.** The flow is
 * `services` and the lock that draws it is `ui`, and `eslint.config.mjs` does
 * not let `ui` see `services` — rightly: a card must not be able to call a
 * server. But the brief's decision 4 says the card shows the flow's **real**
 * steps and decision 5 says every real answer maps to exactly one message, and
 * neither is possible if the two layers cannot name the same things. So the
 * names are here, where both may read them, and there is one declaration of
 * each.
 *
 * **What is deliberately not here.** No `AgeOutcome` and no `GateState`: those
 * are `@voxel-guard/shared-types`, which this layer may not import either, and
 * re-declaring them would be a second copy of a shape the server owns.
 * {@link AgeAnswer} carries what a view actually needs out of an outcome —
 * which of the three it was, and the transaction a pass is carried with — and
 * `age-flow.ts` is the one place that reads an `AgeOutcome` to produce it.
 */

/**
 * The five things an age check waits on, in the order they happen.
 *
 * One declaration, read by the flow that reports them and by the card that
 * draws them. A sixth wait would be a compile error in both.
 */
export type AgeWait = 'preparing' | 'connecting' | 'recording' | 'wallet' | 'checking';

/**
 * Why a check stopped, as a value rather than as a sentence.
 *
 * Every member is a thing that really happens, and each maps to exactly one
 * message in whichever view is showing it. A caller may branch on this; a
 * caller may never branch on a sentence.
 */
export type AgeStopCause =
  /** The player pressed Cancel. Only the harness offers one. */
  | 'cancelled'
  /** Our own proof library would not load. Nothing was asked of anybody. */
  | 'library'
  /** No extension at all. */
  | 'wallet-absent'
  /** An extension, but not one that can answer an anchored request. */
  | 'wallet-too-old'
  /** The player said no to connecting the site. Not an age answer. */
  | 'connect-declined'
  /** The wallet never answered the request to connect. Not an age answer. */
  | 'connect-no-answer'
  /** A wallet window is already open and the extension will take no other. */
  | 'prompt-open'
  /** The player saw the proof prompt and declined it. */
  | 'proof-declined'
  /** The wallet threw, closed, or answered with something that is not a proof. */
  | 'proof-no-answer'
  /** The server would not begin a check. An anchor may already have been paid for. */
  | 'begin-refused'
  /** The server could not be reached to begin a check. */
  | 'begin-unreachable'
  /** The server answered the judgement with something unreadable. */
  | 'judge-unreadable'
  /** The server could not be reached to judge the proof. */
  | 'judge-unreachable';

/**
 * What has been spent by the time a check stopped.
 *
 * Three values, because two would have to lie about the middle one. The server
 * submits the request anchor and then waits for it to finalise, so a check that
 * stopped *during* that wait may or may not have paid a fee — and the page
 * cannot tell which. Saying `possibly` is the honest answer; saying `nothing`
 * would be a false reassurance and saying `yes` would be a false alarm.
 */
export type AgeSpend = 'nothing' | 'possibly' | 'yes';

/**
 * Where a check has got to, flattened for whoever is drawing it.
 *
 * A view needs to answer one question — what do I show — and the flow's own
 * step is shaped for running a check rather than for drawing one. This is the
 * projection: five waits, the three things the server can answer, and every
 * way it stopped. **It is produced mechanically by `answerOf` and decides
 * nothing**; which state and which sentence each member becomes is the card's
 * business and is a pure function over this union.
 */
export type AgeAnswer =
  /** Nothing has begun. The proof library may still be loading. */
  | { readonly answer: 'idle'; readonly libraryReady: boolean }
  /** One of the five waits is under way. */
  | { readonly answer: 'waiting'; readonly wait: AgeWait }
  /**
   * The server judged the proof and it holds.
   *
   * The transaction is the **request** anchor's — the `CCDVRA` written before
   * the wallet saw the request, and the only transaction the browser is ever
   * given. The audit anchor's is never sent here; see
   * `docs/visual-spec/11-age-lock.md` decision 6.
   */
  | { readonly answer: 'passed'; readonly transaction: string | null }
  /** The server judged a proof that was shared, and it did not hold. */
  | { readonly answer: 'failed' }
  /** The server could not judge: its own outage, the chain's, or an anchor's. */
  | { readonly answer: 'unavailable' }
  /** It stopped before any judgement. */
  | { readonly answer: 'stopped'; readonly cause: AgeStopCause };
