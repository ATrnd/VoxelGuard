/**
 * The merchant agent's entry point: read the settings, refuse if they are
 * wrong, and otherwise listen on the local machine.
 *
 * The environment is already populated by the time this runs — Node loads the
 * env file itself via `--env-file`, so nothing here opens a file.
 *
 * **It listens before it is ready, on purpose.** Becoming ready needs the
 * registry and the facilitator, and neither may be there yet. The agent comes
 * up anyway, answers `/health` with not-ready and a reason, refuses to sell,
 * and becomes ready on its own once they appear — so the three processes can be
 * started in any order and there is no order for a README to get wrong.
 */

import { describeProblems, readSettings } from './config.js';
import { LISTEN_ADDRESS } from './http.js';
import { startupLine } from './startup.js';
import { createAgent } from './wire.js';

const result = readSettings(process.env);

if (result.outcome !== 'ok') {
  // Names the settings and what each should be. Never a value — the problem
  // type has nowhere to hold one.
  console.error(describeProblems(result.problems));
  process.exitCode = 1;
} else {
  const settings = result.settings;
  const agent = createAgent(settings);

  // Started before listening so the first attempt is already in flight when the
  // first request arrives. It never throws and never exits: see `ready.ts`.
  agent.readiness.start();

  agent.server.listen(settings.port, LISTEN_ADDRESS, () => {
    // The port, the network and the agent's own token id are the only setting
    // values permitted here, and `startup.ts` is where that rule is tested.
    console.log(startupLine(settings));
  });
}
