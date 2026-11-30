/**
 * The agent's settings, read from the environment and checked before it runs.
 *
 * This is the only module in the agent that touches `process.env`. One place
 * knows the names, so there is one place to audit for a leak.
 *
 * The rule this module exists to keep: **a refusal names settings, never their
 * contents.** That is structural rather than remembered — a {@link Problem} has
 * a name and what was expected of it, and no field a value could be put in. A
 * leak would have to be a new type, not a slip.
 *
 * **Deliberately absent: any Concordium key.** The agent reads the chain and
 * signs nothing; the merchant role never needs to. There is no account and no
 * signing key below, and task 2.5 asserts that by grepping rather than trusting
 * this comment.
 *
 * The one secret this module does read is `ANTHROPIC_API_KEY`, and it is
 * **optional**: absent means no summary, which is not a failure. It is read
 * here, handed to the summary writer, and goes nowhere else — in particular it
 * is never part of a {@link Problem}, which has no field to put it in.
 *
 * It deliberately re-reads the node and registry settings the server also
 * reads, under the same names, rather than importing the server's reader — the
 * lint boundary forbids that import, and the duplication is the price of the
 * agent being a party rather than a module. What it must *not* duplicate is an
 * answer: the payment wallet is asked of the registry, never configured.
 *
 * See openspec/changes/merchant-agent/specs/merchant-agent/spec.md.
 */

import type { AgentTokenId } from '@voxel-guard/shared-types';

/** The networks this project knows. Checked against, never echoed. */
export const KNOWN_NETWORKS = ['testnet'] as const;

export type Network = (typeof KNOWN_NETWORKS)[number];

/** Everything the agent needs to run. */
export type Settings = {
  /** The port to listen on. The address is not a setting — see `http.ts`. */
  readonly port: number;
  /**
   * The agent's own CIS-8004 token id.
   *
   * Its identity, and the key to the one question it asks the registry about
   * itself: where it gets paid. Branded, so it cannot be passed where some
   * other identifier belongs.
   */
  readonly tokenId: AgentTokenId;
  /**
   * Where the agent is reachable, as the server will address it.
   *
   * The agent needs its own URL as well as the server needing it: x402 payment
   * requirements name the resource being charged for, and that name is this
   * URL plus the resource path.
   */
  readonly agentUrl: string;
  /**
   * Where the facilitator listens.
   *
   * The facilitator belongs to the server and holds the fee-paying key. The
   * agent only ever talks to it over HTTP, and must be able to reach it at
   * startup: the x402 resource server asks a facilitator what it supports
   * before it will serve anything, which is what makes "three separate parties"
   * real rather than structural.
   */
  readonly facilitatorUrl: string;
  readonly network: Network;
  readonly nodeAddress: string;
  readonly nodePort: number;
  readonly nodeTimeoutMs: number;
  /** The Concordium agent registry, an MCP endpoint. */
  readonly registryUrl: string;
  readonly registryTimeoutMs: number;
  /**
   * How long the AI summary may take before the report goes without it.
   *
   * Short on purpose: a player is waiting on a delivery, and the summary is the
   * one part of a report that is allowed to be missing.
   */
  readonly summaryTimeoutMs: number;
  /**
   * The key for the AI summary, if one is configured.
   *
   * **Optional on purpose, and the only optional setting here.** No key means
   * no summary, and a report without a summary is complete — so an absent key
   * is a configuration choice, not a problem to refuse startup over. Every
   * other setting the agent needs, it needs.
   *
   * Unvalidated beyond being non-empty: the only authority on whether a key is
   * good is the API, and a shape check here would either reject a valid future
   * format or tempt someone into logging the thing it rejected.
   */
  readonly anthropicApiKey?: string;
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

/** The port the agent listens on when none is given. Not the server's 8787. */
const DEFAULT_PORT = 8788;

/** How long to wait for the Concordium node when no limit is given. */
const DEFAULT_NODE_TIMEOUT_MS = 5000;

/** The agent registry's MCP endpoint, when none is given. */
const DEFAULT_REGISTRY_URL = 'https://agent-registry-mcp.concordium.com/mcp';

/**
 * How long to wait for the registry. Longer than the node's: the registry is
 * reached over the public internet.
 */
const DEFAULT_REGISTRY_TIMEOUT_MS = 15000;

/**
 * How long the summary may take when no limit is given.
 *
 * Ten seconds: long enough for a few hundred tokens at low effort, short
 * enough that a player waiting on a report does not notice a model that never
 * answered.
 */
const DEFAULT_SUMMARY_TIMEOUT_MS = 10000;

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
 * A loopback http URL with no path: where one local process finds another.
 *
 * Plain http is right here and https would be wrong — these are loopback
 * processes with no certificates. The check is that it *is* loopback: a setting
 * pointing the agent's merchant at a facilitator on another host, or the server
 * at an agent on one, would put a payment conversation on a network. The
 * absence of a path is what lets the resource path be appended without two
 * slashes meeting.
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

/**
 * A CIS-8004 token id: a whole number, as text.
 *
 * Only the shape is checked. Whether the registry knows this token, and whether
 * it is the agent the operator meant, is the registry's answer to give — and
 * the agent asks it for the wallet rather than being told.
 */
function isTokenId(value: string): boolean {
  return /^[0-9]{1,20}$/.test(value);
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
    'AGENT_PORT',
    `a port number between 1 and 65535 (default ${String(DEFAULT_PORT)})`,
    { min: 1, max: 65535 },
    DEFAULT_PORT,
  );
  const tokenId = readText(
    env,
    'AGENT_TOKEN_ID',
    "the agent's own CIS-8004 token id: a whole number, such as 1309",
    isTokenId,
  );
  const agentUrl = readText(
    env,
    'AGENT_URL',
    'a loopback http URL with no trailing slash, such as http://127.0.0.1:8788',
    isLoopbackUrl,
  );
  const facilitatorUrl = readText(
    env,
    'AGENT_FACILITATOR_URL',
    'a loopback http URL with no trailing slash where the facilitator listens, such as http://127.0.0.1:8789',
    isLoopbackUrl,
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
  const summaryTimeoutMs = readNumber(
    env,
    'AGENT_SUMMARY_TIMEOUT_MS',
    `a whole number of milliseconds between 1 and 60000 (default ${String(DEFAULT_SUMMARY_TIMEOUT_MS)})`,
    { min: 1, max: 60000 },
    DEFAULT_SUMMARY_TIMEOUT_MS,
  );
  // Read with `given` and nothing else: there is no `readText` call here, so
  // there is no `expected` describing it and no way for it to join `problems`.
  // An absent or blank key is `undefined`, which means no summary.
  const anthropicApiKey = given(env.ANTHROPIC_API_KEY);

  const reads = [
    port,
    tokenId,
    agentUrl,
    facilitatorUrl,
    network,
    nodeAddress,
    nodePort,
    nodeTimeoutMs,
    registryUrl,
    registryTimeoutMs,
    summaryTimeoutMs,
  ];

  for (const read of reads) {
    if ('problem' in read) {
      problems.push(read.problem);
    }
  }

  // Every read is named again rather than trusting `problems.length`: this is
  // what narrows each one to its success shape, so a setting added above
  // without being added here is a compile error and not a silent `undefined`.
  if (
    'problem' in port ||
    'problem' in tokenId ||
    'problem' in agentUrl ||
    'problem' in facilitatorUrl ||
    'problem' in network ||
    'problem' in nodeAddress ||
    'problem' in nodePort ||
    'problem' in nodeTimeoutMs ||
    'problem' in registryUrl ||
    'problem' in registryTimeoutMs ||
    'problem' in summaryTimeoutMs
  ) {
    return { outcome: 'invalid', problems };
  }

  return {
    outcome: 'ok',
    settings: {
      port: port.value,
      // Narrowed by `isTokenId` when it was read. The brand is applied here,
      // at the one place that checked the shape.
      tokenId: tokenId.value as AgentTokenId,
      agentUrl: agentUrl.value,
      facilitatorUrl: facilitatorUrl.value,
      // Narrowed by `isNetwork` when it was read, so nothing downstream can
      // name a network this project does not know.
      network: network.value as Network,
      nodeAddress: nodeAddress.value,
      nodePort: nodePort.value,
      nodeTimeoutMs: nodeTimeoutMs.value,
      registryUrl: registryUrl.value,
      registryTimeoutMs: registryTimeoutMs.value,
      summaryTimeoutMs: summaryTimeoutMs.value,
      ...(anthropicApiKey === undefined ? {} : { anthropicApiKey }),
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
    `[voxel-guard/agent] refusing to start: ${String(problems.length)} setting(s) wrong or missing`,
    ...lines,
    '  (values are never printed; see .env.example for the names)',
  ].join('\n');
}
