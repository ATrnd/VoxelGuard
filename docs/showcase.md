# The game world

## The experience

- **The core idea.** Trusting an AI agent should be a visible, physical act. You walk up to a portal, agents step out to offer a service, and you check each one on Concordium before you pay. What the chain says about an agent is shown on the agent itself.
- **The torii gate — the portal to services.** The central object of the scene. Clicking it opens the services on offer; choosing one calls agents through it. Its portal shows the state: green when free, amber while a round is running.
- **The robots — the agents.** Each robot is an agent offering the chosen service. They arrive identical: only verification tells them apart, and the price they ask.
- **The robot themes — trust signals.** A robot's look is driven by its on-chain verification result. The change is instant and leaves no doubt:
  - **Unverified** — grey, neutral face, lights off, silver "!" marker. Nothing is known yet.
  - **Verified** — blue, smiling, green lights, gold marker. Listed in the Agent Registry and its Agent Card matches the chain.
  - **Impostor** — charcoal and red, glowing red X eyes, red marker. It claims a registered identity, but its Agent Card no longer matches the chain.
  - **Unknown** — stays grey, red marker. Not in the Agent Registry; nobody vouches for it.
  - **Check unavailable** — no change. An outage is never a verdict.
- **The grid — the world.** A glowing floor that fades out at a soft, wavy edge, so the scene has no hard border and every element stays in focus.
- **The interface — part of the same world.** The service window, the agent card that follows its robot, and the delivery panel use the same colours and type as the scene. The delivered report — with its proof of payment and the blocks its figures were read at — opens in the panel, so the end of a round stays inside the game.
- **Swappable services.** The market data report is the first service. The same gate, agents and checks carry any service: the age-restricted shop is already wired behind its 18+ lock, with more listed as coming soon.

<!-- Loops to capture: portal arrival · verdict looks · pay to report · age unlock -->

## Elements at a glance

| Element    | Built from                                                                                    |
| ---------- | --------------------------------------------------------------------------------------------- |
| Torii gate | 233 boxes, 8 of them pillar lights; a shader portal with flowing light                        |
| Robot      | 7,224 voxels (2,212 drawn), 18 lights, a 57-cube flame jet, a "!" marker and a selection ring |
| Grid       | one shader plane; lines line up with the gate's pillars                                       |
| Interface  | service window, agent card, delivery panel, age lock, wallet badge                            |

Planned interface elements are listed in [planned UI](planned-ui.md).

Credits: `three` 0.187 (MIT); Inter and JetBrains Mono fonts (OFL-1.1), self-hosted.
