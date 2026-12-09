# Vision and roadmap

## The problem

AI agents are starting to sell services, and a newcomer has no way to tell a trustworthy agent from an impostor. Concordium can prove agent identity and user age on chain, but nobody learns that from documentation.

## The product

Voxel Guard is a game where players practise the habit that keeps them safe: **verify an agent before you pay it**. Every check, payment and proof in the game is real and on Concordium testnet.

## Who it is for

**Partner projects selected by Concordium.** Each selected partner would receive a themed version of the game: the same backend mechanics, with the gate, the grid and the characters switched to an environment that reflects the partner's brand.

| Benefit                                                                                       | For                  |
| --------------------------------------------------------------------------------------------- | -------------------- |
| Education — players learn to verify before they buy, by doing it                              | users, the ecosystem |
| Onboarding — a first wallet connection, a paid service and an identity proof inside a game    | partners, Concordium |
| Marketing — the 3D scenes are reusable for a partner's social channels with little extra work | partners             |
| Themeable — gate, grid and characters take a partner's look                                   | partners             |

## Now — built, on testnet

- Agent verification against the Concordium Agent Registry, with a staged impostor and an unregistered agent
- x402 payment in EUDemo with a sponsored fee
- A delivered report whose figures name the blocks they were read at
- A zero-knowledge 18+ proof that unlocks the age-restricted card
- A hash-chained trust log, its state written to Concordium after each paid round
- 55 testnet transactions, 3,188 tests

## Next — after the hackathon

| Feature                                                          | Why                                                                                                                          |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Orders that survive a reload, and an order history               | players do not lose what they paid for                                                                                       |
| On-screen guidance: roadmap bar, captions, first-run walkthrough | newcomers finish a round without help                                                                                        |
| A real service behind the age lock                               | the proof unlocks something useful                                                                                           |
| Partner-selected services                                        | each partner chooses the services and agents in its version: the features it wants its users to try or wants to promote most |
| Branded themes                                                   | an environment that reflects the partner's service and visual identity                                                       |
| Hosted demo                                                      | play without a local setup                                                                                                   |

## Production

| Feature                                       | Why                                                                                                                                                                           |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Levels                                        | players level up by using the platform through the game; levels can unlock PLT rewards, an incentive to keep using it                                                         |
| Audit view                                    | a partner-facing screen showing every transaction per account, and whether the server's hash-chained log matches the records written to Concordium after each paid round      |
| Partner dashboard                             | partners see how players move through their themed version                                                                                                                    |
| Scene export                                  | short clips and stills for partner socials                                                                                                                                    |
| Mainnet                                       | real services, real payments                                                                                                                                                  |
| Separate signing account for on-chain records | the trust-log and age-check records (Concordium register-data transactions) are signed from their own account, apart from payment fees, so every record can be found on chain |
| Lasting age unlock                            | a passed age check stays valid for as long as the partner's service requires                                                                                                  |

Everything under Next and Production is not built yet.
