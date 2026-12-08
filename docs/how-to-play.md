# How to play

Open **http://localhost:5173/** in Chrome after [setup](setup.md). There is no on-screen tutorial yet; this page and the demo video are the guide.

## Controls

| Input                                   | Does                                                                          |
| --------------------------------------- | ----------------------------------------------------------------------------- |
| Left-drag                               | orbit the camera                                                              |
| Right-drag                              | pan                                                                           |
| Wheel / two-finger scroll / middle-drag | zoom                                                                          |
| Click                                   | the gate, a robot or its "!" marker (a drag of more than 6 px is not a click) |
| Escape                                  | close the open window, card or panel                                          |
| Tab                                     | move through the buttons of the open window or panel                          |

The camera never moves on its own. Zoom 20–400, it cannot go below the floor, and pan is limited to a circle around the gate. Keyboard arrows do not move the camera.

## A round

| #   | Do                                                                                   | See                                                                                                                                                                                    |
| --- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Click the **gate**                                                                   | "Choose a service" window                                                                                                                                                              |
| 2   | Choose **Market data report** (0.25 EUDemo)                                          | The portal turns amber; three robots walk out of it                                                                                                                                    |
| 3   | Click a **robot**                                                                    | Its card: "Agent", position, offer price, UNVERIFIED. All three look the same, except one offers a lower price                                                                         |
| 4   | Press **Verify**                                                                     | "Checking on chain…" for at least 1.2 s, then the verdict, on the card and the robot at once                                                                                           |
| 5   | Read the verdicts                                                                    | **Agent #1309** — VERIFIED, blue robot, gold marker · **Impostor**, "Claims to be #1484" — FAILED, charcoal robot with red X eyes · **Unknown agent** — FAILED, grey robot, red marker |
| 6   | Press **Pay 0.25 EUDemo** on the verified agent                                      | PAYING, then PAID and **View payment ↗** (the real transaction). Pay is blocked on the other two                                                                                       |
| 7   | Press **Open report**                                                                | The delivery panel: proof (amount, transaction, agent, order), the report, **Download report (.json)**                                                                                 |
| 8   | Press **Finish round**                                                               | The robots walk home                                                                                                                                                                   |
| 9   | Reload the page (**Ctrl+Shift+R**, or **Cmd+Shift+R** on macOS) to start a new round | Finish round does not yet reset the game state ([known issue](known-issues.md))                                                                                                        |

Card buttons: **×** or Escape hides the card and the agent stays. **Send away** makes the agent leave. Send away is not offered while a check or a payment is in progress.

## The age lock

| #   | Do                                                                   | See                                                                                                            |
| --- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 1   | Click the gate, then **Age-restricted shop** (18+)                   | A short explanation of the zero-knowledge proof                                                                |
| 2   | **Connect wallet**, approve in the extension                         | The shortened account in the window header                                                                     |
| 3   | **Prove I'm 18+**                                                    | "Getting ready…" → "Recording the request on chain…" (several seconds) → "Approve the request in your wallet…" |
| 4   | Approve in the wallet (it shows a date-of-birth range, nothing else) | "Checking your proof…" → **UNLOCKED · 18+ VERIFIED** with **View record ↗**. The shop itself is "Coming soon"  |

A reload locks the shop again. If the wallet is missing, declines, or the check cannot complete, the card says so in plain words; an outage is never shown as a refusal.

## Requirements

Desktop Chrome with WebGL2, tested at 1440 × 900. No mobile support yet. A browser without WebGL shows a blank page (see [known issues](known-issues.md)).
