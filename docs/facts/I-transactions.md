# I — transactions, in full

Every Concordium **testnet** transaction this project has, with no hash
shortened. Working material for the submission documents; delete when they land.

**Method, stated once.** Every date, amount, fee, sender, sponsor and payload
below is a **node read**: free `getBlockItemStatus` + `getBlockInfo` against
`grpc.testnet.concordium.com:20000` using the repo's own installed
`@concordium/web-sdk` 12.1.0. **47 hashes submitted, 47 confirmed finalized, 0
unresolved.** UTC stamps are the finalizing block's `blockSlotTime`, so they are
chain-read, not derived. Anchor tags are lifted off the payload bytes, not
inferred from a fee. The hashes the repo had lost or carried shortened were first
recovered from **CCDScan** testnet GraphQL,
`https://api-ccdscan.testnet.concordium.com/api/graphql` (POST only — `/graphql`
answers 404), then re-confirmed by node read. ccdexplorer was no use: its v1 API
answered **404**, its v2 **401**, and its web page renders the table client-side.
Nothing was spent, signed or submitted.

**Source column.** `file:line` = a repo file; **node read** = a free
`getBlockItemStatus`/`getBlockInfo` confirmation; **CCDScan** = the testnet
GraphQL indexer; otherwise a named server index record.

## Parties (public; every address in full)

| role                                                      | address                                              |
| --------------------------------------------------------- | ---------------------------------------------------- |
| Player — sender of every EUDemo payment                   | `4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG` |
| Facilitator — signs every anchor, sponsors every payment  | `39N2jBEw45qkKLwJ836R43t4nsSwkjUWyruF1jsSbE3b2thNdL` |
| Agent 1309 wallet — receiver of every payment             | `3X1KoThneXvcquLG34ywC6jXDx9KNcVmyUSNiD4sQTYXauC5Y1` |
| EUDemo faucet / issuer — funded the player, not a payment | `37SGSzmnnJ6uqoGG8igaobY3H8WG3dKzy1F36zC71ArJBWFDRL` |
| Research account — signed the `register-data` of §5       | `3bQ7VWM6sve26SYdzVfN9RX4GRp65e9itK79Q3EkdQAcxJhCMC` |

All parties confirmed by node read. Sender and receiver are named by role in the
tables below and in full here; no value anywhere in this file is truncated.

---

## 1. EUDemo payments — 15

Type `tokenUpdate`, event `TokenTransfer`, token id `EUDemo` (6 decimals),
**250000 atomic = 0.25 EUDemo** each, **player → agent 1309's wallet** on every
row. All node reads.

**Sponsor and cost.** The **facilitator** sponsors all 15, and the **sender's own
cost is `0` on all fifteen** — not only on the one row the repo had measured
(node read; contradicts `B:60-63`). Sponsored fees total **116.048987 CCD**.

| #   | UTC (block slot time)    | order reference                  | transaction (full)                                                 | atomic   | EUDemo | from → to     | sponsor's cost CCD | finalizing block (full)                                            | report `readAt` block                                                                                                                                                                                                                      | source                                                           |
| --- | ------------------------ | -------------------------------- | ------------------------------------------------------------------ | -------- | ------ | ------------- | ------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| 1   | 2026-11-28T13:57:19.830Z | `live-100000000`                 | `775fcf9f786efbe281d942a1b4958276d7ff0846c3e4d6436082fc8378a4e946` | `250000` | 0.25   | player → 1309 | 6.738369           | `de2a4ec433e778bdae6b84b2fe2eeb84f416e315cffa96eae1ba3e8904bb962b` | **no report** — absent from both `server/.reports/` and `agent/.reports/`                                                                                                                                                                  | node read; `server/.payments.jsonl:1-3`                          |
| 2   | 2026-11-28T15:50:21.830Z | `order-1`                        | `3fd36b2f629019238cdb56d5edd14ba26385d5724f735c181f558aa0afc13605` | `250000` | 0.25   | player → 1309 | 6.713476           | `db44e3508f90c7469f5a97f6be5a7b318862e11a5ba6e5b2184fa54289a30ec5` | no `order-1.json`; two later reports carry this tx — `f851479654ae7d20dc47ada2d8664bb1a35fa110e4e9fa61fdd1bb4df104ff32` and `a66be3a798634d3aa1acbfdf29108b57d1a4baeaf5ebfa6554d0ef56e8a5dfb2`                                             | node read; `server/.payments.jsonl:4-6`                          |
| 3   | 2026-12-01T19:48:43.809Z | `order-2`                        | `b6c67b6dc12e3443245411f9e6b70db49d4ce108f3a69d29e6a6ca7fb07ec8ea` | `250000` | 0.25   | player → 1309 | 6.585019           | `483932db089271502adcc8fc8ad5783335cb11f8fcaf13a80fff17c2a28e2ae0` | `483932db089271502adcc8fc8ad5783335cb11f8fcaf13a80fff17c2a28e2ae0` — all three figure groups                                                                                                                                               | node read; `server/.reports/order-2.json`                        |
| 4   | 2026-12-02T17:55:44.605Z | `order-3`                        | `b79bd9684593f802532cbcf4358c8ebfe28954686a9e57668965e96d02dc5b88` | `250000` | 0.25   | player → 1309 | 6.628508           | `db880a57201fc44047bd725cfb734cdb67859dcc1fe2f315c596d38031f34032` | `db880a57201fc44047bd725cfb734cdb67859dcc1fe2f315c596d38031f34032`                                                                                                                                                                         | node read; `server/.reports/order-3.json`                        |
| 5   | 2026-12-02T20:11:06.605Z | `ord-20261202-201101-tiafcaue5t` | `53576190aa99fe1a559723b20bcb4866c515ea7e7d5a1aaf57377926b5d058c7` | `250000` | 0.25   | player → 1309 | 6.690201           | `99bc8ee2eb9d21ee1e6a17dc7fab7861da52f37062a8d9abb92a39dedadb6ce4` | `99bc8ee2eb9d21ee1e6a17dc7fab7861da52f37062a8d9abb92a39dedadb6ce4`                                                                                                                                                                         | node read; that order's report                                   |
| 6   | 2026-12-03T10:50:10.605Z | `ord-20261203-105006-yuzfgjujcz` | `f0476a738f97ca19a224ff15a2828d3494d3373b45de5de733722acdf4020059` | `250000` | 0.25   | player → 1309 | 7.334006           | `b4d71e586b4838e3b85e5606085db6e0c6c710be5612cc2dd03c3d3eae21d69f` | `b4d71e586b4838e3b85e5606085db6e0c6c710be5612cc2dd03c3d3eae21d69f`                                                                                                                                                                         | node read; that order's report                                   |
| 7   | 2026-12-06T20:34:09.033Z | `ord-20261206-203405-wsczeocerh` | `236f50b62e5596c9c83ab490b93460550026bf1e5d17c10db119cafd897a01ce` | `250000` | 0.25   | player → 1309 | 8.337649           | `a2fd437ea3a50fa591843654fc154a5a63b1bd23b88d09a21390fdee7640c89c` | `a2fd437ea3a50fa591843654fc154a5a63b1bd23b88d09a21390fdee7640c89c`                                                                                                                                                                         | node read; `docs/handoff/concordium.md:114-126`                  |
| 8   | 2026-12-06T20:46:29.033Z | `ord-20261206-204624-2du4rxjuuo` | `0494731b70b21ac124e07c5adccf935497fd52ccef117d7947c3d87d49a775ed` | `250000` | 0.25   | player → 1309 | 8.337649           | `e9a4031a7ae1d05a2cd0a64e8ba75acfa24821faf3492415a4c9a144c0fdc33a` | `e9a4031a7ae1d05a2cd0a64e8ba75acfa24821faf3492415a4c9a144c0fdc33a`                                                                                                                                                                         | node read; that order's report                                   |
| 9   | 2026-12-07T07:53:49.033Z | `ord-20261207-075344-ugfypohxvn` | `b54c90c12035aec352e813cd89118e45d4d6bb04ef977f2cdec38b04c1aa3986` | `250000` | 0.25   | player → 1309 | 8.409029           | `cf456b307ea1b2b76868941494c2131b1b3ca3275856f7bf0298ff9790551213` | `cf456b307ea1b2b76868941494c2131b1b3ca3275856f7bf0298ff9790551213`                                                                                                                                                                         | node read; that order's report                                   |
| 10  | 2026-12-07T08:05:29.033Z | `ord-20261207-080525-tdns67mspt` | `65d82d808bd32d83a1e4bb873c70baec02473974919a76a3148ec45faa130da4` | `250000` | 0.25   | player → 1309 | 8.411794           | `eebb047b733ae67aefd5c47e35d139934f21a932e3a9a52572571b76814fa65c` | `eebb047b733ae67aefd5c47e35d139934f21a932e3a9a52572571b76814fa65c`                                                                                                                                                                         | node read; that order's report                                   |
| 11  | 2026-12-07T09:22:49.033Z | `ord-20261207-092243-epcy7kossy` | `4d59344092d3131598581801bf893a9ca6ccebcdac151cbf04540f951f7d9887` | `250000` | 0.25   | player → 1309 | 8.407250           | `a03056d14169628a1eb01648b176ce207abfc61b9dd134d00c7a3bb5f1801e1a` | `a03056d14169628a1eb01648b176ce207abfc61b9dd134d00c7a3bb5f1801e1a`                                                                                                                                                                         | node read; that order's report                                   |
| 12  | 2026-12-07T09:27:33.033Z | `ord-20261207-092729-4to5cigjwz` | `89f75f89565eafff4aeeef6c8c2aea3cb5a35da58a7b51a2978fd5e44ad91fea` | `250000` | 0.25   | player → 1309 | 8.411247           | `bd9a05f880c8bb73a167e74c2cfe31adc03a34d877edec22e90a8cc92787b5d4` | `bd9a05f880c8bb73a167e74c2cfe31adc03a34d877edec22e90a8cc92787b5d4`                                                                                                                                                                         | node read; that order's report                                   |
| 13  | 2026-12-07T11:31:49.033Z | `ord-20261207-113137-zzknpdw4v4` | `961d953d6bdb7940e4bdff267b58de710fbb47a961e593fbe741e10681a8797c` | `250000` | 0.25   | player → 1309 | 8.280145           | `6b99893cdece43ae2c1b5a50561f1e06751bb446f8e1780fa11677a510c5e162` | **three different blocks** — chain `24d43c30c1f51ceb931fe00bdfcec6f4c8c70e23aeeefd16b2cdacd789f600e6`, token `35b4e5292e89a54b19965635b0d1eb67ae8ce8cea16f8484271f10e4cecdeb4d`, `window` group **absent**, `missing: ["recent activity"]` | node read; `server/.reports/ord-20261207-113137-zzknpdw4v4.json` |
| 14  | 2026-12-07T13:38:53.033Z | `ord-20261207-133847-g6rrfmstb6` | `706bce32dd2d19a99093df2c3e869713638868332eb454623be1d1430d6bbcd4` | `250000` | 0.25   | player → 1309 | 8.297926           | `68d77cadc53d4f71f433677656679fee0259ceb97b03fec39030ad80ec081b6a` | `68d77cadc53d4f71f433677656679fee0259ceb97b03fec39030ad80ec081b6a`                                                                                                                                                                         | node read; that order's report                                   |
| 15  | 2026-12-07T19:30:09.033Z | `ord-20261207-193003-fl4hvbdf5x` | `5be4259c4517b6aa6526dc0430f2fae7653be97abdb1f30e8326cac8d441b8ee` | `250000` | 0.25   | player → 1309 | 8.466719           | `35ff21e5dac570fdef707a3d47b7273558d55ac122ffdf9cc74522e4e237bdef` | `35ff21e5dac570fdef707a3d47b7273558d55ac122ffdf9cc74522e4e237bdef`                                                                                                                                                                         | node read; that order's report                                   |

- **Total: 15 × 250000 = 3750000 atomic = 3.75 EUDemo**, every unit to agent
  1309's wallet (node read).
- All 13 `server/.reports/` reports exist as **byte-identical copies** in
  `agent/.reports/`, verified with `cmp` (`inventory.md` §0). Each report's
  `purchase.blockHash` equals the finalizing block this file reads off the chain
  — 13 independent corroborations.
- Rows 3–15's `readAt` is the report's `figures.{chain,token,window}.readAt`;
  "all three figure groups" means one block for all three.
- **Not a payment, recorded so it is not miscounted.**
  `cc145a5b029c20a531bfc532b031711ddbe66bd590ef0e603d3e50ad9e38b393`,
  2026-11-19T20:28:50.939Z, block
  `35ec42ae5c817d859c9b09a9e09f04df60e90209523a6a084dd364cfa0944177` — a
  `tokenUpdate` carrying `addAllowList` + `TokenMint` + `TokenTransfer` of
  **100000000 atomic = 100.0 EUDemo**, **faucet → player**, unsponsored, fee
  **6.717317 CCD** paid by the faucet. It is the player's initial EUDemo funding,
  so 15 remains the payment count (node read; corrects `recovery.md`'s claim that
  the player sent it).

---

## 2. Age request anchors — `CCDVRA` — 12

`registerData`, CBOR `{hash:<32 bytes>, type:'CCDVRA', version:1}`, **61 bytes at
524 NRG** on all twelve, signer and fee payer the **facilitator**,
**unsponsored**. Tag read off the payload bytes in every case (node read).

The 32 bytes a `CCDVRA` carries are the **verification request's** hash — none of
the 12 equals any trust-log `payload.recordHash` (node read).

| #   | UTC (block slot time)    | transaction (full)                                                 | outcome of that check                                                                                                                                           | fee CCD  | finalizing block (full)                                            | source                                                                        |
| --- | ------------------------ | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| 1   | 2026-12-04T19:03:34.605Z | `85e03cdd825cc400769cdcb71502f1eb2040f81edd4ec76bfad345f0258d26d4` | **wasted** — wallet unconnected, no prompt opened, no proof built                                                                                               | 4.439430 | `c4ce6fd34d32cf3526f64f18ca6aafc54a835597a65048b1a35a1e3a76d5a673` | CCDScan, then node read; outcome `docs/handoff/concordium.md:528`             |
| 2   | 2026-12-04T19:10:48.605Z | `faa10d1e4bb3d237c5528285594aa1af76f6e1f586dd6b95880e1047a642a5b6` | **wasted** — range observed in the extension, request cancelled on the page without approval                                                                    | 4.439430 | `b58faf20af907d431bdc2db9d8dc4547175250c54b75e07974d826f01e711706` | CCDScan, then node read; outcome `docs/handoff/concordium.md:529`             |
| 3   | 2026-12-04T19:45:32.605Z | `934323e9b891ba26d2114f24a159a27926cc1a7e75f6e77163bdb7300b9c7793` | **wasted** — approved proof built, `POST /age-check/finish` answered **413**, nothing judged                                                                    | 4.421784 | `c4286ff360bd38c31e667d21b56d57b518c1b232472182bfa11a37c69152b0ed` | CCDScan, then node read; outcome `docs/handoff/concordium.md:530`             |
| 4   | 2026-12-04T20:06:00.605Z | `48a4fe6afb7c1533d23e3d2e7c941a420e7449eb8fe2fbdc289adaf794a3a2ac` | **wasted** — blocked at the proof prompt by `Another prompt is already open`; **unconfirmed** why, the press order is the operator's recollection, not a record | 4.426958 | `17e4f38b060e82df71380a1ab5175220e4c6db330006f3fff91b7fa18141c8b5` | CCDScan, then node read; outcome `docs/handoff/concordium.md:531`, `:465-470` |
| 5   | 2026-12-04T20:11:50.605Z | `d1cc708a06a184ffa0d56a1d7b903644cf78b3e8fb90e5d0da8200a7c16951ad` | **pass** — trust-log seq 19                                                                                                                                     | 4.426958 | `16599db0e8bd00eed5ac068fa5e0310b045b70a9bbcdf3e5a4747ee0635d0b77` | node read; `server/.log.jsonl:19`                                             |
| 6   | 2026-12-04T20:43:22.605Z | `7a250b26f5d869435142c877ca71c3cc677e5760943637c924c46748569f0595` | **refused** by the wallet before any proof existed (`AGE_MINIMUM_YEARS=120`, Reject only); no audit anchor, no trust-log entry                                  | 4.435477 | `75a61e4b907e85d8cfbb7a29b124c6a10c033b2c958382e3802dfd0be59dbc75` | CCDScan, then node read; outcome `docs/handoff/concordium.md:482`             |
| 7   | 2026-12-04T20:46:34.605Z | `3281a4abaf27e6b4c123522ba76c6168d6c67cabb4f70a5cc661aa4d236e11cb` | **pass** — trust-log seq 20, the confirming pass                                                                                                                | 4.435477 | `b560f7c0795d5f3eb1a12c1df6ef294307c83f24e93b751f5a025b5d5912faed` | node read; `server/.log.jsonl:20`                                             |
| 8   | 2026-12-07T11:28:39.033Z | `4196df0086db4d8408921c4fc4252ee9979388c168a938dbb23cbe9e1b1c27de` | **pass** — trust-log seq 77                                                                                                                                     | 5.485203 | `e9131f7c1a5f3170c9dd8e650b0aee321379711c7f6c31fc1ae7c6445c302558` | node read; `server/.log.jsonl:77`                                             |
| 9   | 2026-12-07T11:29:35.033Z | `5fdcf0093895d913316fc506197ca45c316ecef8d6f7abc7c7524d8439fb877c` | **unconfirmed** — no `CCDVAA` follows it and it is in no repo file; either the declined proof or an abandoned `begin` pressed again. See §8                     | 5.485203 | `1b1a0368f48fbacae56332e5cdf684965d5558c2f19de8753f47ad87ebdff3af` | CCDScan, then node read — **in no repo file**                                 |
| 10  | 2026-12-07T11:30:31.033Z | `94a9dd22dc2d391654a5d8c042875f9e71858ffa716169c2f69b01ed2482ff2e` | **pass** — trust-log seq 78                                                                                                                                     | 5.485203 | `0c96b762438a88b503797efa544e1aa973dc3eb708be018cf76d8f6306ff7ab9` | node read; `server/.log.jsonl:78`                                             |
| 11  | 2026-12-07T11:36:11.033Z | `b4b590c70aff0e4d6f3f24c91df42c485694c327a1eb8339f097739534eaf2be` | **unconfirmed** — no `CCDVAA` follows it and it is in no repo file; the better-evidenced candidate for the declined proof, on ordering alone. See §8            | 5.485203 | `2424eebd92efb57cc21ec0bfe5af3828d851ab1139ff7aabf2430f009040ef36` | CCDScan, then node read — **in no repo file**                                 |
| 12  | 2026-12-07T19:32:11.033Z | `5371eadc1d5b9e5374f212cd16733e762b530e1ea9f911ad1d9724f726187730` | **pass** — trust-log seq 103                                                                                                                                    | 5.608800 | `f84ffe8612180825b201e971af605f2edfaf8f1bec55ac700e8d08a50db586f7` | node read; `server/.log.jsonl:103`                                            |

- **Outcomes: 5 pass, 1 refused, 4 wasted, 2 unattributed.** All 12 fees
  measured: **58.575126 CCD** (node read).
- A `CCDVRA` carries a hash and **no outcome and no back-link**
  (`docs/handoff/obligations.md:166-170`), so every "outcome" column above is a
  repo attribution, not a chain fact. Only the type, time, fee and payload are
  chain facts.
- Row 7's payload is
  `0bc2376c4c091e9a614dedcbb943daa8fb315924eeca51ca3bc5ecf4546fb65d` — the
  `0bc2376c…` the repo carries shortened at `docs/handoff/concordium.md:511`, now
  resolved by node read. It is a **payload** hash, not a transaction.
- 2026-12-07 ran **five** `CCDVRA` across the day, **four** of them in the
  11:28–11:36 round.

---

## 3. Age audit anchors — `CCDVAA` — 5

`registerData`, 61-byte CBOR at 524 NRG, tag read off the bytes, signer and fee
payer the **facilitator**, **unsponsored**. Each carries the trust-log entry's
`payload.recordHash` field — the **age audit record's** hash, **not** the entry's
own chain-chain `hash`. All five equalities verified against the chain.

| #   | UTC (block slot time)    | transaction (full)                                                 | request anchor it follows (full)                                   | record hash it carries (full)                                      | = seq | gap  | fee CCD  | finalizing block (full)                                            | source                                   |
| --- | ------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------ | ----- | ---- | -------- | ------------------------------------------------------------------ | ---------------------------------------- |
| 1   | 2026-12-04T20:12:04.605Z | `79843c2e928181ad6975adcb942da37b4f06cef985c9ce95ff0ff9fbd90766db` | `d1cc708a06a184ffa0d56a1d7b903644cf78b3e8fb90e5d0da8200a7c16951ad` | `412173a070addee3a515a4a8e484420f03ced05dadd12b643153965e036c2384` | 19    | 14 s | 4.426958 | `6e92e82680e4f3e3f4c75193495ce0006563e404990d3c485dafea441926aa92` | node read; `server/.log.jsonl:19`        |
| 2   | 2026-12-04T20:47:46.605Z | `0af95df827233a66e767390c7a953addb0f7c25df5f7c1fa85175424a6037f70` | `3281a4abaf27e6b4c123522ba76c6168d6c67cabb4f70a5cc661aa4d236e11cb` | `d6c86cf830754f2205bae19ec9cdaaf2e40799109e9b754bbe13dfea4c647304` | 20    | 72 s | 4.435477 | `948c7910e5d9a540f3729597c62f25d5928a567057a1d04773a7c9e849b97153` | node read; `server/.log.jsonl:20`        |
| 3   | 2026-12-07T11:29:05.033Z | `105055b46486a248f49e350e0d37ce0899b9de916430d4bdd86d4606a87af3b5` | `4196df0086db4d8408921c4fc4252ee9979388c168a938dbb23cbe9e1b1c27de` | `f48cfd05837277974226e72acd8fb59edc5756d507c16b78fac0d710376b4efd` | 77    | 26 s | 5.485203 | `890582b631bb74d0dad15bcaea37b20121c51da0a4de4df80b5d34a71929382b` | node read; `server/.age-anchors.jsonl:1` |
| 4   | 2026-12-07T11:30:47.033Z | `b11797164f2b0e23bd2325626d5ccf7f9e3346d560d6444ce55f7a2e02a54678` | `94a9dd22dc2d391654a5d8c042875f9e71858ffa716169c2f69b01ed2482ff2e` | `8871746d197a0d39f3a8a25458a8e181cc0340e53ae50c1507935fdf9958f8bf` | 78    | 16 s | 5.485203 | `04b1447eb5d46fb4995ed5349cda05ff9f12473a65a9c5a7169e75341f42a100` | node read; `server/.age-anchors.jsonl:2` |
| 5   | 2026-12-07T19:32:25.033Z | `b7fb621c552cf338aa8938ccb16f42cd1f9038a909775802ae086ef318a641b3` | `5371eadc1d5b9e5374f212cd16733e762b530e1ea9f911ad1d9724f726187730` | `f81270ceb67009f67d158f2e417d41ea2efbb763a0e0874407eb47c5f9045c18` | 103   | 14 s | 5.608800 | `59796b35002c974475b1fb1a027116ef3ddc816f96de40d9ed7bfd26c619e575` | node read; `server/.age-anchors.jsonl:3` |

- Fees total **25.441641 CCD**, all measured (node read).
- "gap" is request → audit, from the two block slot times.
- `server/.age-anchors.jsonl` stamps rows 3–5 at `11:29:02.870Z`,
  `11:30:44.687Z` and `19:32:22.026Z` — the **server's submit time**, 2–3 s
  before the block slot time above. Both are right about different events.

---

## 4. Trust-log checkpoints — record anchors — 13

`registerData`, signer and fee payer the **facilitator**, **unsponsored**,
payload **UTF-8 JSON** `{v, seq, hash, prev}` — the third anchor shape, carrying
**no 6-byte tag**. Decoded in full off the chain.

**`prev` is the previous anchor's _transaction_ hash, not the previous head
hash** — established by node read on the decoded bytes, and the whole 13-anchor
chain back-links cleanly that way. `inventory.md` §4 reconstructed `prev` as the
previous pinned head and had it wrong; `anchor-preflight.script.ts:320` passes
`previous: latest.value?.transaction`, and `B:119` is right.

| #   | date (UTC, block slot time) | seq    | transaction (full)                                                 | bytes / NRG  | fee CCD  | head hash pinned (full)                                            | `prev` as the bytes carry it (full)                                | finalizing block (full)                                            | source                                |
| --- | --------------------------- | ------ | ------------------------------------------------------------------ | ------------ | -------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------ | ------------------------------------- |
| 1   | 2026-12-03T10:40:52.605Z    | **12** | `986c98fc4ef8e77d2b8a833b81e4cba30210a633b73b39b53ee093568f7feeb9` | **90** / 553 | 5.127314 | `b5516f4538c10190acd68e8d3004f0afc5d24736f96fead8730cee64e464d9fa` | **absent — no `prev` key at all**                                  | `a2eb9515c50824d034dc270f3b27ca8029578462ada0812c06fd5a6e8eaf4f89` | node read; `server/.anchors.jsonl:1`  |
| 2   | 2026-12-03T10:44:06.605Z    | **13** | `1d6d90f15f11bf95358e1c5be746d253c03386994838e2efbf26488a1514bbb3` | 164 / 627    | 5.813429 | `cf7443623ea3966b2858e955650dd8f9ca954160c59c4ee299c0126a9348aeb8` | `986c98fc4ef8e77d2b8a833b81e4cba30210a633b73b39b53ee093568f7feeb9` | `9dedeb2d2c9c989d0fc1dec0561cad193225644f1a0de4fb109700cd0ab3aa82` | node read; `server/.anchors.jsonl:2`  |
| 3   | 2026-12-03T10:50:20.605Z    | **15** | `7f16efddd48863fe7823a08e13d4dc50b724e7a3b78062173945b4e17ce2d326` | 164 / 627    | 5.813429 | `ff979e2895d3cd36db9e6f1762af0e88084524bd0c2e2c7a660ce1a784cbb303` | `1d6d90f15f11bf95358e1c5be746d253c03386994838e2efbf26488a1514bbb3` | `0e72da83d19d4a18f59f75e2a189e2c884337cdae451b6713bd172dc4b7aa3a0` | node read; `server/.anchors.jsonl:3`  |
| 4   | 2026-12-03T10:52:32.605Z    | **18** | `293c93453353edbd4f85677c7eb4b17b1db5fc359ec5d96fe828d034af2b3b49` | 164 / 627    | 5.813429 | `4815914db2a05e6f0785cbcc4e23384a0dc7f2f8395f96016b44502c794818e4` | `7f16efddd48863fe7823a08e13d4dc50b724e7a3b78062173945b4e17ce2d326` | `9772ea5eed125c4c56c80ab6c6b12a33bd078a58152680abb75970e335352679` | node read; `server/.anchors.jsonl:4`  |
| 5   | 2026-12-06T20:34:19.033Z    | **41** | `482fcb6a565dad7351400c3fd073cabd91b86e551096dc74c3591d756dc0161f` | 164 / 627    | 6.608984 | `b605ec93d89b62b607e257a04423f313625af88154d63c443838be00f9b7e298` | `293c93453353edbd4f85677c7eb4b17b1db5fc359ec5d96fe828d034af2b3b49` | `57393764c6188d2d95e6533dfa15cb1c01073b6688590e4980490208fe6ba301` | node read; `server/.anchors.jsonl:5`  |
| 6   | 2026-12-06T20:46:39.033Z    | **57** | `35afcc22c995d40f8c8a3f04a884953366bbe7095ecb41eb889d04fe15520612` | 164 / 627    | 6.608984 | `a0c3ff23d1051d1b855ab5ee3d2f1d803e4e05446f3101dd53eddc3b1ab9ccea` | `482fcb6a565dad7351400c3fd073cabd91b86e551096dc74c3591d756dc0161f` | `330238058901c8b90fc6bb2d009e5c9237078d961b758f6bf4808591a0ed2fea` | node read; `server/.anchors.jsonl:6`  |
| 7   | 2026-12-07T07:53:59.033Z    | **60** | `c3f9d14000ffa06eaf4e3a3add1b71368831e6fb710cdf8cc141a8d93e10fb1f` | 164 / 627    | 6.665564 | `4dbdf3495978dd88f58d080edb87ccbfaaf585797c49951f0dca5a9a161467a2` | `35afcc22c995d40f8c8a3f04a884953366bbe7095ecb41eb889d04fe15520612` | `ea9e14544fef0273813907e2787461029362254cd13776a8a94efdb394cc291d` | node read; `server/.anchors.jsonl:7`  |
| 8   | 2026-12-07T08:05:39.033Z    | **64** | `f017f959df45773fccf71d37f308a0ed86a59ad8fe7b0996301bf3e208b8c239` | 164 / 627    | 6.667756 | `cb22f324fc63b130fe4123fea8b0e62ea50400449025ba92fc440d36e8eb8cc2` | `c3f9d14000ffa06eaf4e3a3add1b71368831e6fb710cdf8cc141a8d93e10fb1f` | `f3d9ee24b105e4839edec78454faac0925a2de014a6f682bb9816bc18484fe52` | node read; `server/.anchors.jsonl:8`  |
| 9   | 2026-12-07T09:22:59.033Z    | **70** | `370ac3a41b18ab38dfb6c50f2459ae1e23ea8e7cbb48c806a986c10a17db6bcf` | 164 / 627    | 6.664154 | `9a84743af04475a13ecb3d06fa46bd96136ccdfb7952cfa48f896f380de864a6` | `f017f959df45773fccf71d37f308a0ed86a59ad8fe7b0996301bf3e208b8c239` | `e5a5ed4918d9347c625a94f167d37a2edb4bd07d37d48b16a69a0a7812ea628a` | node read; `server/.anchors.jsonl:9`  |
| 10  | 2026-12-07T09:27:43.033Z    | **75** | `5ce945fefd329a2c16424e65872426cf20c5f5b79fe5a5053f6a28db2267dfe5` | 164 / 627    | 6.667323 | `1ee18a56b7ae9737a8ecfd558221cc7763f2ac46506014500077928f1da3207f` | `370ac3a41b18ab38dfb6c50f2459ae1e23ea8e7cbb48c806a986c10a17db6bcf` | `553462b2cdd0cf3a7a4ee063eb10b5ad8fc9342f35f164d3aceb2d6c3ffd8d5f` | node read; `server/.anchors.jsonl:10` |
| 11  | 2026-12-07T11:32:09.033Z    | **83** | `7c2bef1d191da618df23e027bdebd5cf2f16c45cc2371f3043570f4dd23cf8cf` | 164 / 627    | 6.563402 | `bbf2581220e9a411940f580a784829b90e72604380d7b8c4ed0082ae1eecff08` | `5ce945fefd329a2c16424e65872426cf20c5f5b79fe5a5053f6a28db2267dfe5` | `64281a6b63111aca2d171a41f954df927b17a08d84d51c040b7027615a2031f8` | node read; `server/.anchors.jsonl:11` |
| 12  | 2026-12-07T13:39:03.033Z    | **90** | `96013438acdedb622593f4fb6488314acd614a992cbc46a56601ddae16a75bec` | 164 / 627    | 6.577496 | `3b96613600f2fdb59d6c5338e24b12af3b2657db0f6bebb014108f5f6ee70686` | `7c2bef1d191da618df23e027bdebd5cf2f16c45cc2371f3043570f4dd23cf8cf` | `bc4a8df7449ee29ed84bd690472a3b43d076fc3e1f3968fc655911ab73bc46ff` | node read; `server/.anchors.jsonl:12` |
| 13  | 2026-12-07T19:30:19.033Z    | **95** | `c12ca8c3b354d8b2e29224c895cef9d574cf70fcdd744dc811b04cbf1a810083` | 164 / 627    | 6.711293 | `db8a7d4cff9da44965755ae4df145293860f321fe73a7b60dc1a2252784185f2` | `96013438acdedb622593f4fb6488314acd614a992cbc46a56601ddae16a75bec` | `ef3b13c5140c0ac9e0ee5b9d35159a12aa246a36486610785d5fd0f2a5053954` | node read; `server/.anchors.jsonl:13` |

- Fees total **82.302557 CCD**, mean **6.330965** — all measured (node read).
- All 13 pinned head hashes equal `server/.anchors.jsonl`'s `hash` at that `seq`,
  which in turn equals the `server/.log.jsonl` entry's own `hash`.
- Twelve anchors are **exactly 164 bytes at 627 NRG**; seq 12 is **90 bytes at
  553 NRG** and carries **one** hash, having no `prev` key.
- The record is 103 entries and anchored up to **seq 95**; entries 96–103 are
  unanchored, including the 19:32 age pass at seq 103
  (`server/.anchors.jsonl:13` against `server/.log.jsonl`).

---

## 5. Other `register-data` — 1, the research transaction

| field                 | what the chain says                                                                                                                                                                   |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| transaction (full)    | `28c393c1fb80d979ab7f8d81bfa1052ec128049e0a912826ba6c941ef8f07871`                                                                                                                    |
| finalized             | **yes** (node read)                                                                                                                                                                   |
| type                  | `registerData`, 495 NRG                                                                                                                                                               |
| UTC (block slot time) | **2026-11-04T19:49:57.188Z** — not 2026-12-03                                                                                                                                         |
| sender / fee payer    | **`3bQ7VWM6sve26SYdzVfN9RX4GRp65e9itK79Q3EkdQAcxJhCMC`** — a third account, neither the player nor the facilitator — **unsponsored**                                                  |
| sender's own cost     | **4.601249 CCD**                                                                                                                                                                      |
| payload               | **32 raw bytes, no 6-byte tag, not CBOR, not JSON** — `fbfe106a44b78ce21abfa6cd8ba43adc5a0b0d84f4615a3d042abc2040108bde`                                                              |
| payload verified      | that value equals `SHA-256("tier1-register-data-anchor-2026-11-04")` byte-for-byte, computed here, so the "bytes equal byte-for-byte" claim holds independently of the sibling folder |
| finalizing block      | `a86315c73ff3c7f7a316019dd576ccabb4c2be0b08477f2d3b46df8f7d794fe7`                                                                                                                    |
| source                | CCDScan `search("28c393c1")`, then node read; hash also at `/Users/eth3l/Desktop/CONCORDIUM/research/tier1/06-register-data/NOTES.md:13`                                              |

It is found only by hash-prefix search: it is in **neither** the facilitator's nor
the player's account history. The sibling research folder is "not part of this
repo" (`openspec/changes/archive/2026-12-03-log-anchor/design.md:28-29`), so this
is prior art on a foreign account — a reason to stop counting it as one of this
project's transactions, not merely to fill in its hash. **Unconfirmed:** the
"finalized in 7.4 s" claim (`B:148`) is not checkable from a status read; neither
confirmed nor contradicted.

---

## 6. Counts

| category                             | total  | full-hashed in the repo before today | **recovered now** | still missing |
| ------------------------------------ | ------ | ------------------------------------ | ----------------- | ------------- |
| EUDemo payments                      | **15** | 15                                   | 0                 | **0**         |
| `CCDVRA` request anchors             | **12** | 5                                    | **7**             | **0**         |
| `CCDVAA` audit anchors               | **5**  | 5                                    | 0                 | **0**         |
| trust-log record anchors             | **13** | 13                                   | 0                 | **0**         |
| other `register-data` (research)     | **1**  | 0 — shortened only in the repo       | **1**             | **0**         |
| **total**                            | **46** | **38**                               | **8**             | **0**         |
| _faucet distribution, not a payment_ | _1_    | _0 — unknown to the repo_            | _1_               | _0_           |

- The 7 recovered `CCDVRA` are: the four 2026-12-04 anchors the repo recorded
  with no hash (rows 1–4), `7a250b26…` which the repo carried shortened (row 6),
  and rows 9 and 11, which appear in **no repo file at all**.
- **46, not B's 45** — or 45 with the foreign research transaction excluded. 47
  hashes were confirmed in total, the 47th being the faucet distribution.
- By type: **30 `register-data` on the facilitator** (12 + 5 + 13), **1
  `register-data` on a foreign account**, **15 `tokenUpdate` payments**.
- Fees, every one measured (node read): `CCDVRA` **58.575126**, `CCDVAA`
  **25.441641**, record anchors **82.302557** → **166.319324 CCD** for the 30
  facilitator anchors; plus **116.048987 CCD** of sponsored payment fees =
  **282.368311 CCD**. The research transaction's 4.601249 CCD is on another
  account and outside that total.
- Blocks, not transactions: this file names **47 distinct finalizing blocks**,
  one per transaction, plus the 4 extra report `readAt` blocks
  (`24d43c30…`-series, named in full in §1).

---

## 7. Contradictions with `docs/facts/B-proof-on-chain.md`

| #   | B's claim                                                                                                                                                                                                           | what the chain says                                                                                                                                                                                                                                                                                                                                                                       |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `B:65`, `B:87`, `B:182`, `B:186` — **11** `CCDVRA`; "5 full-hashed, 1 shortened only, 5 with no hash anywhere"; total **45**                                                                                        | **12** `CCDVRA`, each confirmed `registerData` from the facilitator with `CCDVRA` lifted off its own bytes (§2). **All 12 are now full-hashed.** The extra is `5fdcf0093895d913316fc506197ca45c316ecef8d6f7abc7c7524d8439fb877c` at 2026-12-07T11:29:35.033Z. Total **46**.                                                                                                               |
| 2   | `B:144`, `B:148`, `B:170`, `B:185` — the research `register-data` is "2026-12-03 (date **unconfirmed**)", hash shortened, and B's §1 preamble has every `register-data` signed by the facilitator                   | **2026-11-04T19:49:57.188Z** — a month out — and signed by **`3bQ7VWM6sve26SYdzVfN9RX4GRp65e9itK79Q3EkdQAcxJhCMC`**, a third account, unsponsored (§5). Hash confirmed in full.                                                                                                                                                                                                           |
| 3   | `B:26-29` — "Every `register-data` below (all three anchor types): signer and fee payer the facilitator"                                                                                                            | True of all **30** facilitator anchors. **False for the `register-data` B itself lists at `B:148`.** The parenthetical does more exculpatory work than a reader will grant it; state the signer per row.                                                                                                                                                                                  |
| 4   | `B:257-261` — "**Nothing in the sources contradicts the chain on a hash.** Every shortened form … matches the prefix and suffix of its full counterpart"                                                            | **Two shortened forms are wrong by one character.** `docs/handoff/concordium.md:84` writes `7f16efdd…2e326`; the chain's suffix is **`2d326`**. `:86` writes `293c9345…b3f49`; the chain's is **`b3b49`**. Both repeated at `docs/facts/A-concordium-features.md:278-279`, and `docs/facts/F-known-issues.md:419` restates B's claim as finding **B6**. Both claims are false as written. |
| 5   | `B:57-58` — "**14 of the 15** also appear as `kind: payment` entries in `server/.log.jsonl`"                                                                                                                        | **12.** There are 14 `kind: payment` entries, but `server/.log.jsonl:2` and `:3` are `outcome: refused` with **no transaction**. Three settled payments are absent as paid events: `live-100000000`, `order-1`, `order-2`. A local-file finding (`inventory.md` §8.5); no chain read bears on it.                                                                                         |
| 6   | `B:60-63` — fees "where read off the chain rather than inferred — **row 7 only** … No other payment's fee is recorded"                                                                                              | **All 15 measured**, totalling **116.048987 CCD** (§1), and the **sender's own cost is `0` on all fifteen**, not only row 7.                                                                                                                                                                                                                                                              |
| 7   | `B:193`, `B:197-201`, `B:203-206` — "total **~146 CCD**, of which 39.887949 is measured"; "7 age anchors, 2026-12-07 \| ~31"; "13 record anchors \| ~75 \| 13 × ~5.8"; "age anchor ~4.43 CCD … passing check ~8.87" | **166.319324 CCD for the 30 facilitator anchors, all of it measured.** 2026-12-07 had **eight** age anchors costing **44.128818**; record anchors cost **82.302557**, mean **6.330965**, not ~5.8. 4.43 is a **2026-12-04 rate only** — on 2026-12-07 a `CCDVRA` cost 5.485203 or 5.608800, so a passing check cost **10.970406** or **11.217600**, about 24 % more.                      |
| 8   | `B:200` — "1 other register-data \| **unconfirmed** \| No fee recorded"                                                                                                                                             | **4.601249 CCD**, the sender's own cost, unsponsored (§5).                                                                                                                                                                                                                                                                                                                                |
| 9   | `B:80` — "`7a250b26…` — **shortened; full hash unconfirmed**"                                                                                                                                                       | `7a250b26f5d869435142c877ca71c3cc677e5760943637c924c46748569f0595` — finalized, `CCDVRA`, facilitator, 4.435477 CCD, 2026-12-04T20:43:22.605Z, matching the repo's recorded second and sixth decimal exactly.                                                                                                                                                                             |
| 10  | `B:40-41` — payments 1 and 2 dated "**unconfirmed**" (row 1 as a "pre-12-02 live check")                                                                                                                            | **2026-11-28T13:57:19.830Z** and **2026-11-28T15:50:21.830Z** (§1).                                                                                                                                                                                                                                                                                                                       |
| 11  | `B:82-85`, `B:103-105` — six age-anchor fees "**not measured**"                                                                                                                                                     | All six measured: 5.485203, 5.485203, 5.608800 (`CCDVRA`) and 5.485203, 5.485203, 5.608800 (`CCDVAA`) — §2, §3.                                                                                                                                                                                                                                                                           |
| 12  | `B:88-89`, `B:218` — record-anchor and `CCDVRA` dates "**Derived**, not recorded … Day-level only"                                                                                                                  | Every date in this file is a block slot time: all 13 record anchors and all 12 `CCDVRA` now have **millisecond-precision** chain-read UTC (§2, §4).                                                                                                                                                                                                                                       |
| 13  | `B:111-114` — request → audit gap "~0 s to the nearest measurement for rows 3-5"                                                                                                                                    | **26 s, 16 s, 14 s** from the block slot times (§3). The 14 s and 72 s for rows 1–2 are confirmed exactly.                                                                                                                                                                                                                                                                                |
| 14  | `B:118` — record anchors are "**164–167 bytes** of JSON, a version plus a position plus **two hashes**"                                                                                                             | Twelve are exactly **164 bytes (627 NRG)**; seq 12 is **90 bytes (553 NRG)** and carries **one** hash — no `prev` key. **None is 165–167.** (`B:119`'s "each `prev` the anchor above it" is right, and it is the **transaction** hash.)                                                                                                                                                   |
| 15  | `B:260` — "`7a250b26…` and `28c393c1…7871`" are the **only** forms with no full counterpart in the repo                                                                                                             | A third exists: `0bc2376c…`, now resolved to `0bc2376c4c091e9a614dedcbb943daa8fb315924eeca51ca3bc5ecf4546fb65d` (`docs/handoff/concordium.md:511`, `B:81`). It is a payload hash, not a transaction — a fair exclusion, but it should be said.                                                                                                                                            |
| 16  | `B:278-282` — the missing hashes "**cannot be recovered from this repo** … would have to come from the facilitator account's history on an explorer"                                                                | All **8** are recovered and each was **re-verified against the repo's own node for nothing**. The second half also fails for `28c393c1…`, which is in no facilitator history at all — only a hash-prefix search finds it.                                                                                                                                                                 |
| 17  | `B:159` — `f8514796…ff32` "block at which EUDemo supply read `18700000000` … **shortened**"                                                                                                                         | Its full form is in the repo: `f851479654ae7d20dc47ada2d8664bb1a35fa110e4e9fa61fdd1bb4df104ff32`, as the three `readAt` values of `agent/.reports/live-51504598.json`, in the same object as `totalSupplyAtomic: "18700000000"`. A block, not a transaction.                                                                                                                              |
| 18  | `B:150-160` — "Not transactions" names **two** finalizing blocks                                                                                                                                                    | **47** are known, one per transaction, all in full in §1–§5, plus 4 report `readAt` blocks. Not a contradiction of fact, but B's block list is 45 short of what a free read gives.                                                                                                                                                                                                        |
| 19  | `B:188` — "Of the 45, **30 are `register-data`** and 15 are `TokenTransfer`"                                                                                                                                        | The 30 holds for the facilitator, but B's own §5 row makes **31** `register-data` in a table of 45 while its parts said 11 + 5 + 13 + 1. The arithmetic only came out right because the `CCDVRA` undercount offset the foreign transaction. Corrected: 30 + 1 + 15 = **46**.                                                                                                              |
| 20  | **`agent/.reports/` is absent from B entirely** — B cites `server/.reports/` (e.g. `B:234`) and never the agent-side store                                                                                          | It holds **15** reports: the 13 `server/.reports/` files byte-identical, plus `agent/.reports/live-51504598.json` and `live-51504648.json`, which exist nowhere else. They supply the finalizing block of payment 2 (`db44e3508f90c7469f5a97f6be5a7b318862e11a5ba6e5b2184fa54289a30ec5`) and the full form of item 17. `inventory.md` §8.15 calls it the single largest source gap.       |

Claims B gets **right**, recorded so they are not re-litigated (all node-read):
`B:93-94`, `B:101-105` (each `CCDVAA` carries exactly its entry's
`payload.recordHash` — all five verified); `B:111` (14 s, 72 s); `B:119` (`prev`
is the anchor above it); `B:126` (seq 12 names no predecessor); `B:166`
(`236f50b6…`'s detail); `B:67` (`CCDVRA` is 61 bytes at 524 NRG — true of all
12); `B:190` (3.75 EUDemo, all to agent 1309's wallet).

---

## 8. What is still open

- **One of the two unattributed 2026-12-07 `CCDVRA` is B §2 row 10's declined
  proof, and nothing on chain can say which.** `B:84` expects exactly one
  unrecorded request anchor that day; the chain has **two**, both `CCDVRA`, both
  5.485203 CCD, both with no `CCDVAA` after them, and neither in any repo file —
  `5fdcf0093895d913316fc506197ca45c316ecef8d6f7abc7c7524d8439fb877c` (11:29:35)
  and `b4b590c70aff0e4d6f3f24c91df42c485694c327a1eb8339f097739534eaf2be`
  (11:36:11). A request anchor carries a hash and **no outcome and no back-link**
  (`docs/handoff/obligations.md:166-170`), so **nothing on chain can separate
  them**. The case for `b4b590c7…` is **circumstantial only**: the repo's check
  list puts the declined proof last in the round
  (`docs/handoff/concordium.md:186-190`), and it is the round's last age anchor,
  after the by-hand record anchor at 11:32:09, with nothing following until
  13:38:53. `5fdcf009…` falls _inside_ the two-pass sequence, which fits an
  abandoned `begin` pressed again. **Both readings are unconfirmed.** What would
  settle it is off-chain: that round's `dev:server` scrollback, where
  `age-proof.ts` prints each `CCDVRA` in order, or the browser session's network
  log.
- **12 `CCDVRA` is a floor, not a ceiling.** Twelve confirmed node reads
  establish at least twelve; they cannot prove there is no thirteenth, because
  **the installed SDK cannot enumerate an account's transactions**
  (`docs/handoff/next.md:200-201`). The upper bound comes from outside the repo:
  CCDScan reports the facilitator's `transactionCount` as **47** and returned all
  47 in one page, and nothing in those 47 contradicts the twelve. Treat 12 as
  established-at-minimum and CCDScan-bounded above.
- The research transaction's "finalized in 7.4 s" (`B:148`) stays
  **unconfirmed** — a status read cannot measure it.
- `B:57-58`'s 14-versus-12 (§7 item 5) is a local-file question; it is settled
  against `server/.log.jsonl`, not against the chain.
