/**
 * Talking to the Concordium agent registry, which is an MCP server.
 *
 * JSON-RPC over `fetch`, with no client library. The official MCP SDK would add
 * ninety-five packages — express, hono, cors, jose, ajv among them — for a
 * client, to the machine that will later hold the facilitator key. This is the
 * protocol instead: a handshake, a session id when one is issued, the version
 * the server negotiated, and either response framing.
 *
 * **Nothing here throws.** Every answer, including every protocol surprise, is
 * a value: `{ ok: true, payload }` or `{ ok: false, reason }`. That is what
 * makes a hand-rolled client acceptable — the failure mode of anything
 * unexpected is the same as the registry being down, which the game already
 * treats as an outage the player can retry.
 *
 * Read-only: the two tools it names are `check_badge` and `get_agent_wallet`.
 *
 * See openspec/specs/agent-badge-check.
 */

/** The version this client speaks. The server may negotiate it down. */
const PREFERRED_PROTOCOL_VERSION = '2025-06-18';

/** What a call to the registry produced. Never an exception. */
export type RegistryAnswer =
  | { readonly ok: true; readonly payload: unknown }
  | { readonly ok: false; readonly reason: string };

/** Short, written by us. Never built from a setting's value or a stack. */
const REASONS = {
  unreachable: 'the agent registry could not be reached',
  timedOut: 'the agent registry did not answer in time',
  badAnswer: 'the agent registry answered with something unexpected',
  handshake: 'the agent registry would not start a conversation',
} as const;

export type RegistrySettings = {
  readonly registryUrl: string;
  readonly network: string;
  readonly registryTimeoutMs: number;
};

export type RegistryClient = {
  /** Ask the registry about one badge. Answers with a value either way. */
  readonly checkBadge: (tokenAddress: string) => Promise<RegistryAnswer>;
  /**
   * Ask where an agent wants to be paid: its CIS-8004 payment-routing wallet.
   *
   * Keyed by numeric token id, which is what `check_badge` already returns —
   * so establishing a payee needs no separate address-to-id lookup. The wallet
   * may legitimately be unset, which is not a failure of the call.
   */
  readonly agentWallet: (tokenId: string) => Promise<RegistryAnswer>;
};

/** What the handshake established, kept for the life of the process. */
type Session = {
  readonly protocolVersion: string;
  /** `null` when the server issued none — then no header is sent. */
  readonly sessionId: string | null;
};

type JsonRpcEnvelope = {
  readonly id?: unknown;
  readonly result?: unknown;
  readonly error?: { readonly message?: unknown };
};

/** Give up after `ms`, whatever is being waited on. */
function giveUpAfter(ms: number): {
  readonly expired: Promise<'timeout'>;
  readonly stop: () => void;
} {
  let timer: NodeJS.Timeout | undefined;
  const expired = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => {
      resolve('timeout');
    }, ms);
  });
  return {
    expired,
    stop: () => {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
    },
  };
}

/**
 * Read one JSON-RPC message from a response, whichever way it was framed.
 *
 * A JSON body is the whole message. An event stream carries it in `data:`
 * lines, possibly split across chunks and possibly preceded by other events —
 * so the lines are reassembled and the first parseable message wins, which is
 * all a single request needs.
 */
async function readMessage(response: Response): Promise<JsonRpcEnvelope | null> {
  const body = await response.text();
  const contentType = response.headers.get('content-type') ?? '';

  if (!contentType.includes('text/event-stream')) {
    return parseEnvelope(body);
  }

  // Each event's data may span several `data:` lines, which are joined with
  // newlines; events are separated by a blank line.
  for (const event of body.split(/\r?\n\r?\n/)) {
    const data = event
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice('data:'.length).trim())
      .join('\n');
    if (data === '') {
      continue;
    }
    const envelope = parseEnvelope(data);
    if (envelope !== null) {
      return envelope;
    }
  }
  return null;
}

/**
 * Parse a JSON-RPC *response*, or answer `null`.
 *
 * A response carries `result` or `error`; anything else is not one. That
 * matters for event streams, where a keep-alive or a progress notification can
 * arrive before the answer — `data: {}` parses perfectly well and must not be
 * mistaken for it.
 *
 * `null` also covers the registry's known habit of answering a malformed
 * request with English prose at HTTP 200, which is neither a verdict nor a
 * crash.
 */
function parseEnvelope(body: string): JsonRpcEnvelope | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return null;
  }
  const envelope: JsonRpcEnvelope = parsed;
  return envelope.result !== undefined || envelope.error !== undefined ? envelope : null;
}

/** The text payload a tool call returns, or `null` if it is shaped otherwise. */
function toolPayloadText(result: unknown): string | null {
  if (typeof result !== 'object' || result === null) {
    return null;
  }
  const content = (result as { readonly content?: unknown }).content;
  if (!Array.isArray(content) || content.length === 0) {
    return null;
  }
  const text = (content[0] as { readonly text?: unknown }).text;
  return typeof text === 'string' ? text : null;
}

export function createRegistryClient(settings: RegistrySettings): RegistryClient {
  let session: Session | null = null;
  let nextId = 0;

  function headersFor(current: Session | null): Record<string, string> {
    return {
      'content-type': 'application/json',
      // Either framing may come back, and both are handled.
      accept: 'application/json, text/event-stream',
      ...(current === null
        ? {}
        : {
            // The version the server negotiated, not the one we asked for.
            'mcp-protocol-version': current.protocolVersion,
            ...(current.sessionId === null ? {} : { 'mcp-session-id': current.sessionId }),
          }),
    };
  }

  /** One POST, with the timeout and every failure turned into a value. */
  async function post(
    body: unknown,
    current: Session | null,
  ): Promise<
    | { readonly ok: true; readonly response: Response }
    | { readonly ok: false; readonly reason: string }
  > {
    const deadline = giveUpAfter(settings.registryTimeoutMs);
    try {
      const raced = await Promise.race([
        fetch(settings.registryUrl, {
          method: 'POST',
          headers: headersFor(current),
          body: JSON.stringify(body),
        }),
        deadline.expired,
      ]);
      if (raced === 'timeout') {
        return { ok: false, reason: REASONS.timedOut };
      }
      return { ok: true, response: raced };
    } catch {
      // A refused connection, a DNS failure, a TLS error: all the same answer.
      return { ok: false, reason: REASONS.unreachable };
    } finally {
      deadline.stop();
    }
  }

  /**
   * `initialize`, then the `notifications/initialized` notification.
   *
   * Records what the server negotiated rather than what was asked for, and the
   * session id only if one was issued.
   */
  async function handshake(): Promise<
    | { readonly ok: true; readonly session: Session }
    | { readonly ok: false; readonly reason: string }
  > {
    nextId += 1;
    const sent = await post(
      {
        jsonrpc: '2.0',
        id: nextId,
        method: 'initialize',
        params: {
          protocolVersion: PREFERRED_PROTOCOL_VERSION,
          capabilities: {},
          clientInfo: { name: 'voxel-guard-server', version: '0.0.0' },
        },
      },
      null,
    );
    if (!sent.ok) {
      return sent;
    }
    if (!sent.response.ok) {
      return { ok: false, reason: REASONS.handshake };
    }

    const envelope = await readMessage(sent.response);
    if (envelope === null || envelope.error !== undefined) {
      return { ok: false, reason: REASONS.handshake };
    }

    const negotiated = (envelope.result as { readonly protocolVersion?: unknown } | undefined)
      ?.protocolVersion;
    const established: Session = {
      protocolVersion: typeof negotiated === 'string' ? negotiated : PREFERRED_PROTOCOL_VERSION,
      sessionId: sent.response.headers.get('mcp-session-id'),
    };

    // The notification completes the handshake. It is fire-and-forget: a
    // failure here is reported by the call that follows, not guessed at.
    await post({ jsonrpc: '2.0', method: 'notifications/initialized' }, established);

    return { ok: true, session: established };
  }

  /** One `tools/call`, with the id checked against what was asked. */
  async function callTool(
    current: Session,
    tool: string,
    args: Readonly<Record<string, unknown>>,
  ): Promise<
    | { readonly ok: true; readonly payload: unknown }
    | { readonly ok: false; readonly reason: string; readonly sessionGone?: boolean }
  > {
    nextId += 1;
    const id = nextId;
    const sent = await post(
      {
        jsonrpc: '2.0',
        id,
        method: 'tools/call',
        params: {
          name: tool,
          arguments: { ...args, network: settings.network },
        },
      },
      current,
    );
    if (!sent.ok) {
      return sent;
    }
    if (sent.response.status === 404) {
      // The session was dropped. Recoverable, once.
      return { ok: false, reason: REASONS.badAnswer, sessionGone: true };
    }
    if (!sent.response.ok) {
      return { ok: false, reason: REASONS.unreachable };
    }

    const envelope = await readMessage(sent.response);
    if (envelope === null || envelope.error !== undefined || envelope.id !== id) {
      // Unparseable, an error member, or an answer to a different question.
      return { ok: false, reason: REASONS.badAnswer };
    }

    const text = toolPayloadText(envelope.result);
    if (text === null) {
      return { ok: false, reason: REASONS.badAnswer };
    }

    // The payload is itself JSON, as text. Prose here is the registry's way of
    // rejecting input it could not parse — an outage, not a verdict.
    try {
      return { ok: true, payload: JSON.parse(text) };
    } catch {
      return { ok: false, reason: REASONS.badAnswer };
    }
  }

  /**
   * Ask the registry one question, handshaking and recovering as needed.
   *
   * Every tool goes through here, so the session, its one recovery and the
   * single retry are not reimplemented per question — subtly different
   * recovery per tool is exactly the kind of thing that works until it does
   * not.
   */
  async function ask(
    tool: string,
    args: Readonly<Record<string, unknown>>,
  ): Promise<RegistryAnswer> {
    if (session === null) {
      const started = await handshake();
      if (!started.ok) {
        return { ok: false, reason: started.reason };
      }
      session = started.session;
    }

    const first = await callTool(session, tool, args);
    if (first.ok || first.sessionGone !== true) {
      return first.ok ? first : { ok: false, reason: first.reason };
    }

    // Session recovery: shake hands again and ask once more. This is not a
    // retry of a failed call — the first one never reached the tool.
    session = null;
    const restarted = await handshake();
    if (!restarted.ok) {
      return { ok: false, reason: restarted.reason };
    }
    session = restarted.session;

    const second = await callTool(session, tool, args);
    return second.ok ? second : { ok: false, reason: second.reason };
  }

  return {
    checkBadge: (tokenAddress: string): Promise<RegistryAnswer> =>
      ask('check_badge', { id: tokenAddress }),
    agentWallet: (tokenId: string): Promise<RegistryAnswer> =>
      ask('get_agent_wallet', { token_id: tokenId }),
  };
}
