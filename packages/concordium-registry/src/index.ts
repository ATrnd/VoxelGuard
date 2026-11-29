/**
 * The Concordium agent registry, as both the server and the agent ask it.
 *
 * **Why this is a package and not a module in one of them.** The server asks
 * the registry about the agent a player picked; the agent asks it about
 * *itself*, to learn where it is paid. Same MCP endpoint, same handshake, same
 * question shape — and the agent may not import the server, which is the
 * boundary this whole change exists to draw.
 *
 * The alternative was copying three hundred lines of JSON-RPC-over-SSE into the
 * agent, where it would drift. This is the "reusing the existing lookup" that
 * task 3.1 asks for: the transport is shared, and each side keeps its own
 * interpretation of the answer — the server's `payee.ts` for any agent, the
 * agent's `own-wallet.ts` for itself.
 *
 * Unlike `shared-types`, this package ships JavaScript. It holds the transport
 * and nothing about the game: no prices, no orders, no verdicts.
 */

export {
  createRegistryClient,
  type RegistryAnswer,
  type RegistryClient,
  type RegistrySettings,
} from './registry.js';
