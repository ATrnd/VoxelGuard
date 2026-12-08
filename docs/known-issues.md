# Known issues, with planned fixes

## Limitations you can hit

| Issue                                    | Effect                                                                                                                                                                                                                                              | Planned fix                                                                  |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Finish round does not reset the game     | After Finish round the robots leave, but a new round needs a full reload (Ctrl+Shift+R / Cmd+Shift+R)                                                                                                                                               | Reset the round state on finish                                              |
| An order does not survive a page reload  | A paid order and its report are lost from the page on reload (the payment stays on chain)                                                                                                                                                           | Persist orders; deferred until after the submission                          |
| No WebGL fallback                        | A browser without WebGL shows a blank dark page with no message                                                                                                                                                                                     | Detect WebGL and show a message                                              |
| The age-restricted shop is "Coming soon" | The unlock proves the age check works; there is no shop behind it yet                                                                                                                                                                               | A real gated service (see roadmap)                                           |
| An unlock lasts one page session         | Reload or a server restart locks again; sessions expire after 15 min                                                                                                                                                                                | Depends on the use case: each gated service decides how long an unlock lasts |
| No on-screen guidance                    | Nothing tells a new player to click the gate; narration texts go to the console                                                                                                                                                                     | Roadmap bar, caption bar and a first-run walkthrough                         |
| No mobile support                        | Built and tested for desktop Chrome at 1440 × 900; small screens and touch devices are not supported. No minimum window size is enforced, and only two layouts respond to width — the service window below 760 px and the report panel below 900 px | A mobile-friendly version, and a stated minimum size                         |
| The Agent Card's keyboard order          | The card has no focus trap and no Tab order of its own, so its close button is reached before Verify and Pay                                                                                                                                        | Give the card its own focus order, as the service window has                 |
| Chrome + Concordium Wallet for Web only  | Other browsers cannot reach the age proof                                                                                                                                                                                                           | Follows the wallet's support                                                 |
| Testnet only                             | Any other network is refused at startup                                                                                                                                                                                                             | Mainnet is a production step                                                 |

## Verified by tests only

These states cannot be forced on a working testnet. Each is covered by automated tests over the real game flow.

| State                                                                          | Why it cannot be forced by hand                                  |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| Payment pending → Check again                                                  | testnet confirms or rejects                                      |
| Payment unsure → no Retry                                                      | only reachable when the server cannot read its own ledger        |
| Payment failed → Retry                                                         | needs the chain to reject a valid payment                        |
| Paid, report not delivered → Try again                                         | needs the agent to refuse after being paid                       |
| Report could not load → Try again                                              | needs the report view to fail after payment                      |
| Age check: no extension, extension too old, another wallet window open, outage | need a broken or missing wallet or server mid-check              |
| Server rejects a shared age proof                                              | the wallet refuses an unmeetable request before any proof exists |

## Engineering follow-ups

Hardening before the server faces the public.

| Item                                                        | Planned fix                                                                                          |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| On-chain records and payment fees share one signing account | A separate signing account for on-chain records, which also makes every record easy to find on chain |
| The order ID also opens its report                          | A separate, secret reference per report                                                              |
