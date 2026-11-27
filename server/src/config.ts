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

  for (const read of [
    port,
    network,
    nodeAddress,
    nodePort,
    nodeTimeoutMs,
    webOrigin,
    registryUrl,
    registryTimeoutMs,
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
    'problem' in registryTimeoutMs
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
