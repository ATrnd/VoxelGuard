/**
 * The server's entry point: read the settings, refuse if they are wrong, and
 * otherwise listen on the local machine.
 *
 * The environment is already populated by the time this runs — Node loads the
 * env file itself via `--env-file`, so nothing here opens a file.
 */

import { createBadgeCheck } from './badge-check.js';
import { createChainClient } from './chain.js';
import { describeProblems, readSettings } from './config.js';
import { createHttpServer, LISTEN_ADDRESS } from './http.js';
import { createRegistryClient } from './registry.js';
import { startupLine } from './startup.js';

const result = readSettings(process.env);

if (result.outcome !== 'ok') {
  // Names the settings and what each should be. Never a value — the problem
  // type has nowhere to hold one.
  console.error(describeProblems(result.problems));
  process.exitCode = 1;
} else {
  const settings = result.settings;
  const server = createHttpServer(
    settings,
    createChainClient(settings),
    createBadgeCheck(createRegistryClient(settings)),
  );

  server.listen(settings.port, LISTEN_ADDRESS, () => {
    // The port and the network are the only setting values permitted here, and
    // `startupLine` is where that rule is tested.
    console.log(startupLine(settings));
  });
}
