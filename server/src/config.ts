/**
 * The server's settings, read from the environment and checked before it runs.
 *
 * This is the only module in the server that touches `process.env`. One place
 * knows the names, so there is one place to audit for a leak.
 *
 * The rule this module exists to keep: **a refusal names settings, never their
 * contents.** That is structural rather than remembered — a {@link Problem} has
 * a name and what was expected of it, and no field a value could be put in. A
 * leak would have to be a new type, not a slip.
 *
 * See openspec/specs/server-runtime.
 */

/** The networks this project knows. Checked against, never echoed. */
export const KNOWN_NETWORKS = ['testnet'] as const;

export type Network = (typeof KNOWN_NETWORKS)[number];

/** Everything the server needs to run. */
export type Settings = {
  /** The port to listen on. The address is not a setting — see `http.ts`. */
  readonly port: number;
  readonly network: Network;
  readonly nodeAddress: string;
  readonly nodePort: number;
  readonly nodeTimeoutMs: number;
  /** The single browser origin allowed to call this server. */
  readonly webOrigin: string;
  /** The Concordium agent registry, an MCP endpoint. */
  readonly registryUrl: string;
  readonly registryTimeoutMs: number;
  /** The account EUDemo is paid from. */
  readonly playerAccount: string;
  /**
   * The key that signs the payment. **Secret.**
   *
   * Held here because the browser holds no key and so cannot sign. Nothing may
   * print it: see the closed list in `startup.ts` and the `Problem` type below.
   */
  readonly playerSigningKey: string;
  /** The account that pays the chain fee. It never holds EUDemo. */
  readonly facilitatorAccount: string;
  /**
   * The port the facilitator listens on.
   *
   * A fixed port, where it used to take an ephemeral one. The merchant now
   * lives in another process and asks the facilitator what it supports before
   * it will serve anything, so the facilitator needs an address that can be
   * written down. Its listening *address* is still not a setting, for the same
   * reason the server's is not: it holds a key.
   */
  readonly facilitatorPort: number;
  /**
   * Where the merchant agent listens.
   *
   * The server buys from it rather than starting it. Loopback, because the
   * payment conversation between the two is unauthenticated HTTP.
   */
  readonly agentUrl: string;
  /** The key that signs the fee-paying transaction. **Secret.** */
  readonly facilitatorSigningKey: string;
  /**
   * The most one payment may move, in EUDemo's smallest unit.
   *
   * Text rather than a number: an atomic amount is compared and passed on, and
   * nothing here should be doing floating-point arithmetic on money.
   */
  readonly paymentCapAtomic: string;
  /**
   * How long to wait for an anchor's transaction to finalise.
   *
   * The same wait a payment's settlement has, and the same default of 60 s, so
   * the two numbers that govern "we asked the chain and gave up" are the same
   * number. The research measured a register-data transaction finalising in
   * about 7 s; this is the point at which the server stops waiting rather than
   * an expectation.
   */
  readonly anchorFinalizationTimeoutMs: number;

  /**
   * The age a player must prove, in whole years.
   *
   * **Required, with no default.** A server that silently chose an age would
   * enforce a policy nobody asked for, and the direction of that mistake is
   * either letting somebody through who should not be or refusing somebody who
   * should. Neither is a thing to guess at.
   */
  readonly ageMinimumYears: number;
  /**
   * The identity providers whose credentials an age proof may come from, by
   * on-chain index.
   *
   * **Required, and never empty.** An empty list is a check that accepts no
   * issuer, which can only ever fail — so refusing to start says so once
   * rather than failing every player who has a valid identity.
   */
  readonly ageIdentityProviders: readonly number[];
  /**
   * How long to wait for an age check's request anchor to finalise.
   *
   * Its own setting rather than a reuse of
   * {@link Settings.anchorFinalizationTimeoutMs}, because the two waits differ
   * in kind: the record's anchor is fire-and-forget and can afford a minute,
   * whereas a player is watching this one and cannot be shown a request until
   * it is done.
   */
  readonly ageAnchorTimeoutMs: number;
  /**
   * How many begun age checks may be unjudged at once.
   *
   * A limit, so it falls back to a limit. See
   * `DEFAULT_AGE_MAX_CHECKS_IN_FLIGHT` below for why an absent setting
   * must never mean no limit here.
   */
  readonly ageMaxChecksInFlight: number;
  /** How long an age-check session lives. Also a limit, also finite. */
  readonly ageSessionTtlMs: number;
};

/**
 * One thing wrong with the environment.
 *
 * Deliberately only these two fields. There is nowhere to put the offending
 * value, so no amount of carelessness downstream can print one.
 */
export type Problem = {
  /** The environment variable's name. */
  readonly name: string;
  /** What the setting must be, in words. Never what it was. */
  readonly expected: string;
};

export type ConfigResult =
  | { readonly outcome: 'ok'; readonly settings: Settings }
  | { readonly outcome: 'invalid'; readonly problems: readonly Problem[] };

/** The port the server listens on when none is given. */
const DEFAULT_PORT = 8787;

/**
 * The port the facilitator listens on when none is given.
 *
 * One above the server's own default, so the three local processes sit in a
 * readable row: server 8787, agent 8788, facilitator 8789.
 */
const DEFAULT_FACILITATOR_PORT = 8789;

/** How long to wait for the Concordium node when no limit is given. */
const DEFAULT_NODE_TIMEOUT_MS = 5000;

/**
 * How long to wait for an anchor to finalise when no limit is given.
 *
 * Deliberately the same 60 s as `FACILITATOR_FINALIZATION_TIMEOUT_MS`: it is
 * the same wait on the same chain, and two different numbers for it would be
 * two things to reason about instead of one. Much longer than the node
 * timeout because this one waits for a block, not for an answer.
 */
const DEFAULT_ANCHOR_FINALIZATION_TIMEOUT_MS = 60000;

/**
 * How long to wait for an age check's request anchor when no limit is given.
 *
 * Half the record's, because the two waits differ in kind rather than in
 * degree: the record's anchor is written after an answer has already gone out
 * and nobody is waiting on it, whereas no request can be put to a wallet until
 * this one finishes, so a player is watching it. A register-data transaction
 * was measured finalising in about 7 s, so 30 s is the point at which the
 * server stops waiting rather than an expectation.
 */
const DEFAULT_AGE_ANCHOR_TIMEOUT_MS = 30000;

/**
 * How many begun age checks may be unjudged at once, when nothing says so.
 *
 * **Finite, and that is the point.** An absent setting is the case most likely
 * to occur, and it is the one case where falling back to no limit would be
 * worst: beginning a check costs a transaction fee, so an unbounded default
 * means a stuck browser can spend the whole fee balance. Eight is generous for
 * one local player and small enough that the damage is a few CCD.
 *
 * Exported because `age-gate.ts` needs the same number when it is built
 * without settings, which its own tests do. One number read in two places
 * rather than two numbers that can disagree about what "default" means.
 */
export const DEFAULT_AGE_MAX_CHECKS_IN_FLIGHT = 8;

/**
 * How long an age-check session lives, when nothing says so.
 *
 * Fifteen minutes: long enough that a player can find their wallet, read the
 * request and approve it without being hurried, and short enough that the
 * gate's map cannot grow for an afternoon. Finite for the same reason as the
 * cap above — a default of "for ever" would make the expiry decorative.
 */
export const DEFAULT_AGE_SESSION_TTL_MS = 15 * 60 * 1000;

/**
 * Whether a list of identity provider indices is one.
 *
 * Whole numbers separated by commas, at least one, each inside the range the
 * chain uses for an index. An empty list is refused here rather than accepted
 * and discovered later, because a check that accepts no issuer can only fail.
 */
function isIdentityProviderList(value: string): boolean {
  const parts = value.split(',').map((part) => part.trim());
  return (
    parts.length > 0 && parts.every((part) => /^\d+$/.test(part) && Number(part) <= 4294967295)
  );
}

/** The same list, as numbers. Only ever called on a value `isIdentityProviderList` accepted. */
function identityProvidersFrom(value: string): readonly number[] {
  return value.split(',').map((part) => Number(part.trim()));
}

/** The agent registry's MCP endpoint, when none is given. */
const DEFAULT_REGISTRY_URL = 'https://agent-registry-mcp.concordium.com/mcp';

/**
 * How long to wait for the registry. Longer than the node's: a badge check
 * fetches the agent's card over the public internet before answering.
 */
const DEFAULT_REGISTRY_TIMEOUT_MS = 15000;

/** What the environment looks like to this module: names to values, or absent. */
export type Environment = Readonly<Record<string, string | undefined>>;

/** Absent, or present but only whitespace, both count as not given. */
function given(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed === undefined || trimmed === '' ? undefined : trimmed;
}

/**
 * Read a whole number within a range.
 *
 * Returns the number, or the problem describing what it should have been.
 */
function readNumber(
  env: Environment,
  name: string,
  expected: string,
  range: { readonly min: number; readonly max: number },
  fallback?: number,
): { readonly value: number } | { readonly problem: Problem } {
  const raw = given(env[name]);
  if (raw === undefined) {
    return fallback === undefined ? { problem: { name, expected } } : { value: fallback };
  }
  // `Number` accepts '1e3' and ' 12 '; a whole number in range is what is
  // wanted, so anything else is the same answer as nonsense.
  const value = Number(raw);
  if (!Number.isInteger(value) || value < range.min || value > range.max) {
    return { problem: { name, expected } };
  }
  return { value };
}

/** Read a required piece of text. */
function readText(
  env: Environment,
  name: string,
  expected: string,
  valid: (value: string) => boolean = () => true,
  fallback?: string,
): { readonly value: string } | { readonly problem: Problem } {
  const raw = given(env[name]);
  if (raw === undefined) {
    return fallback === undefined ? { problem: { name, expected } } : { value: fallback };
  }
  return valid(raw) ? { value: raw } : { problem: { name, expected } };
}

function isNetwork(value: string): value is Network {
  return (KNOWN_NETWORKS as readonly string[]).includes(value);
}

/** A host name or address, with no scheme or path — the gRPC client wants a host. */
function isHost(value: string): boolean {
  return !value.includes('://') && !value.includes('/') && !value.includes(' ');
}

/** An https URL. Plain http is refused: the registry is reached over the internet. */
function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * A Concordium account address: 50 base58 characters.
 *
 * Deliberately not the same shape as a badge token address, which is shorter —
 * see `looksLikeTokenAddress` in `badge-check.ts`. Confusing the two is how an
 * address ends up somewhere a token belongs.
 */
function isAccountAddress(value: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{50}$/.test(value);
}

/**
 * A signing key: 64 hex characters, being a 32-byte ed25519 key.
 *
 * Only the shape is checked. Whether the key actually controls the account it
 * is paired with is not knowable here, and finding out would mean signing
 * something.
 */
function isSigningKey(value: string): boolean {
  return /^[0-9a-fA-F]{64}$/.test(value);
}

/**
 * A whole number of an asset's smallest unit, greater than zero.
 *
 * Text, and never parsed to a number: a cap of zero would make every payment
 * refusable and is more likely a mistake than an intention, so it is refused.
 */
function isAtomicAmount(value: string): boolean {
  return /^[0-9]{1,20}$/.test(value) && /[1-9]/.test(value);
}

/**
 * A loopback http URL with no path: where one local process finds another.
 *
 * Plain http is right here and https would be wrong — these are loopback
 * processes with no certificates. The check is that it *is* loopback: a setting
 * pointing the payer at an agent on another host would put a payment
 * conversation on a network, unauthenticated. The absence of a path is what
 * lets the resource path be appended without two slashes meeting.
 */
function isLoopbackUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === 'http:' &&
      (url.hostname === '127.0.0.1' || url.hostname === 'localhost') &&
      url.pathname === '/' &&
      !value.endsWith('/')
    );
  } catch {
    return false;
  }
}

/** An origin as a browser sends it: scheme and host, with no trailing slash. */
function isOrigin(value: string): boolean {
  try {
    const url = new URL(value);
    return `${url.protocol}//${url.host}` === value;
  } catch {
    return false;
  }
}

/**
 * Read and check every setting.
 *
 * Every problem is collected rather than returning at the first, so one attempt
 * tells somebody everything they have to fix.
 */
export function readSettings(env: Environment): ConfigResult {
  const problems: Problem[] = [];

  const port = readNumber(
    env,
    'PORT',
    `a port number between 1 and 65535 (default ${String(DEFAULT_PORT)})`,
    { min: 1, max: 65535 },
    DEFAULT_PORT,
  );
  const network = readText(env, 'CCD_NETWORK', `one of: ${KNOWN_NETWORKS.join(', ')}`, isNetwork);
  const nodeAddress = readText(
    env,
    'CCD_NODE_ADDRESS',
    'a host name with no scheme or path, such as grpc.testnet.concordium.com',
    isHost,
  );
  const nodePort = readNumber(env, 'CCD_NODE_PORT', 'a port number between 1 and 65535', {
    min: 1,
    max: 65535,
  });
  const nodeTimeoutMs = readNumber(
    env,
    'CCD_NODE_TIMEOUT_MS',
    `a whole number of milliseconds between 1 and 60000 (default ${String(DEFAULT_NODE_TIMEOUT_MS)})`,
    { min: 1, max: 60000 },
    DEFAULT_NODE_TIMEOUT_MS,
  );
  const webOrigin = readText(
    env,
    'WEB_ORIGIN',
    'one browser origin, such as http://localhost:5173, with no trailing slash',
    isOrigin,
  );
  const registryUrl = readText(
    env,
    'CCD_REGISTRY_URL',
    `an https URL for the agent registry's MCP endpoint (default ${DEFAULT_REGISTRY_URL})`,
    isHttpsUrl,
    DEFAULT_REGISTRY_URL,
  );
  const registryTimeoutMs = readNumber(
    env,
    'CCD_REGISTRY_TIMEOUT_MS',
    `a whole number of milliseconds between 1 and 60000 (default ${String(DEFAULT_REGISTRY_TIMEOUT_MS)})`,
    { min: 1, max: 60000 },
    DEFAULT_REGISTRY_TIMEOUT_MS,
  );

  const anchorFinalizationTimeoutMs = readNumber(
    env,
    'CCD_ANCHOR_FINALIZATION_TIMEOUT_MS',
    `a whole number of milliseconds between 1 and 300000 (default ${String(DEFAULT_ANCHOR_FINALIZATION_TIMEOUT_MS)})`,
    { min: 1, max: 300000 },
    DEFAULT_ANCHOR_FINALIZATION_TIMEOUT_MS,
  );

  // The age check. The two an operator must choose are required; every setting
  // that expresses a *limit* is optional and falls back to a finite value,
  // because an absent limit must never mean no limit.
  const ageMinimumYears = readNumber(
    env,
    'AGE_MINIMUM_YEARS',
    'a whole number of years between 1 and 120',
    { min: 1, max: 120 },
  );
  const ageIdentityProviders = readText(
    env,
    'AGE_IDENTITY_PROVIDERS',
    'one or more identity provider indices, whole numbers separated by commas, such as 0,1,2,3',
    isIdentityProviderList,
  );
  const ageAnchorTimeoutMs = readNumber(
    env,
    'AGE_ANCHOR_TIMEOUT_MS',
    `a whole number of milliseconds between 1 and 300000 (default ${String(DEFAULT_AGE_ANCHOR_TIMEOUT_MS)})`,
    { min: 1, max: 300000 },
    DEFAULT_AGE_ANCHOR_TIMEOUT_MS,
  );
  const ageMaxChecksInFlight = readNumber(
    env,
    'AGE_MAX_CHECKS_IN_FLIGHT',
    `a whole number between 1 and 1000 (default ${String(DEFAULT_AGE_MAX_CHECKS_IN_FLIGHT)})`,
    { min: 1, max: 1000 },
    DEFAULT_AGE_MAX_CHECKS_IN_FLIGHT,
  );
  const ageSessionTtlMs = readNumber(
    env,
    'AGE_SESSION_TTL_MS',
    `a whole number of milliseconds between 1000 and 86400000 (default ${String(DEFAULT_AGE_SESSION_TTL_MS)})`,
    { min: 1000, max: 86400000 },
    DEFAULT_AGE_SESSION_TTL_MS,
  );

  // Paying. All required, no defaults: a server that cannot pay should say so
  // at startup rather than when somebody presses Pay.
  const playerAccount = readText(
    env,
    'CCD_PLAYER_ACCOUNT',
    'the paying account, 50 base58 characters',
    isAccountAddress,
  );
  const playerSigningKey = readText(
    env,
    'CCD_PLAYER_SIGNING_KEY',
    "the paying account's signing key, 64 hex characters",
    isSigningKey,
  );
  const facilitatorAccount = readText(
    env,
    'CCD_FACILITATOR_ACCOUNT',
    'the fee-paying account, 50 base58 characters',
    isAccountAddress,
  );
  const facilitatorSigningKey = readText(
    env,
    'CCD_FACILITATOR_SIGNING_KEY',
    "the fee-paying account's signing key, 64 hex characters",
    isSigningKey,
  );
  const paymentCapAtomic = readText(
    env,
    'CCD_PAYMENT_CAP_ATOMIC',
    "the most one payment may move, in EUDemo's smallest unit: a whole number above zero",
    isAtomicAmount,
  );
  const facilitatorPort = readNumber(
    env,
    'CCD_FACILITATOR_PORT',
    `a port number between 1 and 65535 (default ${String(DEFAULT_FACILITATOR_PORT)})`,
    { min: 1, max: 65535 },
    DEFAULT_FACILITATOR_PORT,
  );
  const agentUrl = readText(
    env,
    'AGENT_URL',
    'a loopback http URL with no trailing slash where the merchant agent listens, such as http://127.0.0.1:8788',
    isLoopbackUrl,
  );

  for (const read of [
    port,
    network,
    nodeAddress,
    nodePort,
    nodeTimeoutMs,
    webOrigin,
    registryUrl,
    registryTimeoutMs,
    anchorFinalizationTimeoutMs,
    ageMinimumYears,
    ageIdentityProviders,
    ageAnchorTimeoutMs,
    ageMaxChecksInFlight,
    ageSessionTtlMs,
    playerAccount,
    playerSigningKey,
    facilitatorAccount,
    facilitatorSigningKey,
    paymentCapAtomic,
    facilitatorPort,
    agentUrl,
  ]) {
    if ('problem' in read) {
      problems.push(read.problem);
    }
  }

  if (
    'problem' in port ||
    'problem' in network ||
    'problem' in nodeAddress ||
    'problem' in nodePort ||
    'problem' in nodeTimeoutMs ||
    'problem' in webOrigin ||
    'problem' in registryUrl ||
    'problem' in registryTimeoutMs ||
    'problem' in anchorFinalizationTimeoutMs ||
    'problem' in ageMinimumYears ||
    'problem' in ageIdentityProviders ||
    'problem' in ageAnchorTimeoutMs ||
    'problem' in ageMaxChecksInFlight ||
    'problem' in ageSessionTtlMs ||
    'problem' in playerAccount ||
    'problem' in playerSigningKey ||
    'problem' in facilitatorAccount ||
    'problem' in facilitatorSigningKey ||
    'problem' in paymentCapAtomic ||
    'problem' in facilitatorPort ||
    'problem' in agentUrl
  ) {
    return { outcome: 'invalid', problems };
  }

  return {
    outcome: 'ok',
    settings: {
      port: port.value,
      // Narrowed by `isNetwork` when it was read, so health can only ever name
      // a network this project knows.
      network: network.value as Network,
      nodeAddress: nodeAddress.value,
      nodePort: nodePort.value,
      nodeTimeoutMs: nodeTimeoutMs.value,
      webOrigin: webOrigin.value,
      registryUrl: registryUrl.value,
      registryTimeoutMs: registryTimeoutMs.value,
      anchorFinalizationTimeoutMs: anchorFinalizationTimeoutMs.value,
      ageMinimumYears: ageMinimumYears.value,
      ageIdentityProviders: identityProvidersFrom(ageIdentityProviders.value),
      ageAnchorTimeoutMs: ageAnchorTimeoutMs.value,
      ageMaxChecksInFlight: ageMaxChecksInFlight.value,
      ageSessionTtlMs: ageSessionTtlMs.value,
      playerAccount: playerAccount.value,
      playerSigningKey: playerSigningKey.value,
      facilitatorAccount: facilitatorAccount.value,
      facilitatorSigningKey: facilitatorSigningKey.value,
      paymentCapAtomic: paymentCapAtomic.value,
      facilitatorPort: facilitatorPort.value,
      agentUrl: agentUrl.value,
    },
  };
}

/**
 * What to print when the settings are wrong.
 *
 * Takes problems rather than the environment, so there is no path by which a
 * value could reach the output.
 */
export function describeProblems(problems: readonly Problem[]): string {
  const lines = problems.map((problem) => `  ${problem.name} — expected ${problem.expected}`);
  return [
    `[voxel-guard/server] refusing to start: ${String(problems.length)} setting(s) wrong or missing`,
    ...lines,
    '  (values are never printed; see .env.example for the names)',
  ].join('\n');
}
