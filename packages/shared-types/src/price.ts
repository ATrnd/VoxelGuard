/**
 * What a thing costs, in the only form that is safe to state.
 *
 * Shared because the price now has three parties with an opinion about it: the
 * agent states it, the server pays it, and the browser shows it. Before the
 * agent existed this type lived in the server alone; it is here so that moving
 * the merchant out did not mean writing the type a second time, with the two
 * free to drift.
 *
 * **Why the type is the defence.** `@x402/concordium`'s price parsing has two
 * branches. An object carrying `amount` must carry `asset` too and is passed
 * through untouched, which is why EUDemo needs no registration anywhere.
 * Anything else is treated as a money string and resolved against the default
 * asset table, which on Concordium holds **USDR only** — so `'$1.00'` does not
 * throw, it silently buys the wrong asset. {@link Price} has no shape a string
 * can occupy, and that is the whole protection: there is no loud failure
 * downstream to catch the mistake.
 *
 * No constructor here — a function cannot live in a package that ships no
 * JavaScript. Each side builds its own and checks as it does: the server with
 * `eudemo`/`eudemoAtomic` in `server/src/price.ts`, the agent with its own
 * price module, which is the one that decides what the report costs.
 */

/** EUDemo's token id, as the registry, the chain and x402 all spell it. */
export type EudemoAsset = 'EUDemo';

/** EUDemo is a PLT with six decimals. */
export type EudemoDecimals = 6;

/**
 * A price x402 can be given, and that nothing else can be mistaken for.
 *
 * `amount` is in EUDemo's smallest unit, as text: an atomic amount is compared
 * and handed on, and money should not be a float. The literal `asset` type is
 * what stops another asset being named here by accident.
 */
export type Price = {
  readonly amount: string;
  readonly asset: EudemoAsset;
};
