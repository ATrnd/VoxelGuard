/**
 * Our name for the network, translated into the SDK's.
 *
 * **Two libraries, two spellings, one letter apart.** `config.ts` reads
 * `CCD_NETWORK` as `'testnet'`, lowercase, because that is how the setting is
 * written and how the registry and the explorer spell it. The web SDK's
 * `Network` is `'Testnet'`, capitalised. Nothing in either type system notices
 * the difference: both are string literals, and a function wanting one and
 * handed the other fails at the point the string reaches the chain — which is
 * the most expensive place in the project to find a typo.
 *
 * So the translation happens here, once, and is asserted against the SDK's own
 * type rather than against a string we wrote down. Every caller that needs to
 * tell the SDK which network it is on comes through this.
 */

import type { Network } from '@concordium/web-sdk';

import type { Network as Ours } from './config.js';

/**
 * The SDK's name for the network we are configured for.
 *
 * Exhaustive over our own `Network`, so adding mainnet to `KNOWN_NETWORKS`
 * without adding it here stops this file compiling. That is the point: the
 * alternative is a `default` branch quietly answering `'Testnet'` for a network
 * that is not testnet.
 */
export function sdkNetwork(network: Ours): Network {
  switch (network) {
    case 'testnet':
      return 'Testnet';
  }
}
