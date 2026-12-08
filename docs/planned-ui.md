# Planned UI

What exists today and what the production build adds. Nothing in the second table is built yet.

## Built

Service window · agent card (11 states) · delivery panel · age lock · wallet badge · robot verdict looks and markers · selection ring · portal state colour.

## Planned

| Element                   | Purpose                                                                                                                                                                                                           |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Roadmap bar               | the round's six steps (request → choose → pick → verify → pay → receive), with the current one highlighted                                                                                                        |
| Caption bar               | plain-language narration of each step; texts exist in code for the service window's own events only, and not yet for verify, pay or receive                                                                       |
| First-run walkthrough     | a guided first round for newcomers                                                                                                                                                                                |
| Guide hand                | points at the next thing to click                                                                                                                                                                                 |
| Order tracker             | past orders and their reports, persisted across reloads                                                                                                                                                           |
| Activity log              | the round's events, matching the server's trust log                                                                                                                                                               |
| On-screen messages        | the "Not available yet" notice shown in the scene rather than only in the console; the "Coming soon" pill on an unavailable tile is already drawn                                                                 |
| Tablet and mobile support | layouts and touch controls for smaller screens; today the game is desktop only                                                                                                                                    |
| WebGL fallback            | a readable message in browsers that cannot run the scene                                                                                                                                                          |
| Branded themes            | every scene element can be swapped for a branded version: the gate, the grid and the characters. Agents do not have to be robots — any character design fits, and a player character can be designed the same way |
