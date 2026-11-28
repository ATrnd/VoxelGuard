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
  /** The key that signs the fee-paying transaction. **Secret.** */
  readonly facilitatorSigningKey: string;
  /**
   * The most one payment may move, in EUDemo's smallest unit.
   *
   * Text rather than a number: an atomic amount is compared and passed on, and
   * nothing here should be doing floating-point arithmetic on money.
   */
  readonly paymentCapAtomic: string;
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

/** How long to wait for the Concordium node when no limit is given. */
const DEFAULT_NODE_TIMEOUT_MS = 5000;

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

  for (const read of [
    port,
    network,
    nodeAddress,
    nodePort,
    nodeTimeoutMs,
    webOrigin,
    registryUrl,
    registryTimeoutMs,
    playerAccount,
    playerSigningKey,
    facilitatorAccount,
    facilitatorSigningKey,
    paymentCapAtomic,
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
    'problem' in playerAccount ||
    'problem' in playerSigningKey ||
    'problem' in facilitatorAccount ||
    'problem' in facilitatorSigningKey ||
    'problem' in paymentCapAtomic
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
      playerAccount: playerAccount.value,
      playerSigningKey: playerSigningKey.value,
      facilitatorAccount: facilitatorAccount.value,
      facilitatorSigningKey: facilitatorSigningKey.value,
      paymentCapAtomic: paymentCapAtomic.value,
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
