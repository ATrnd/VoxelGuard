# B — proof on chain

Every Concordium **testnet** transaction this project has recorded, from the
handoff files, the server's own append-only indexes, and the archived by-hand
evidence. Public data only: addresses, token ids, hashes.

Explorer link shape, the only one this repo uses
(`web/src/.../explorer-link.ts`, named at `docs/handoff/concordium.md:140`):

```
https://ccdexplorer.io/testnet/transaction/<hash>
```

## Parties (public, `docs/handoff/concordium.md:45-54`)

| role                           | address                                              |
| ------------------------------ | ---------------------------------------------------- |
| Player — EUDemo paid from it   | `4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG` |
| Facilitator — CCD fees, no PLT | `39N2jBEw45qkKLwJ836R43t4nsSwkjUWyruF1jsSbE3b2thNdL` |
| Agent 1309 payment wallet      | `3X1KoThneXvcquLG34ywC6jXDx9KNcVmyUSNiD4sQTYXauC5Y1` |

- Every payment below: **sender** player, **receiver** agent 1309's wallet,
  **fee payer / sponsor** facilitator. The ledger stores only the payee, so the
  sender is the one configured player account for all rows — read back off the
  chain for `236f50b6…01ce` alone (`docs/handoff/concordium.md:114-126`).
- Every `register-data` below (all three anchor types): **signer and fee payer**
  the facilitator, per `docs/handoff/concordium.md:58-60`. No sender or receiver
  otherwise, and the anchored bytes carry no address and no order reference
  (`docs/handoff/concordium.md:70-71`).

## 1. EUDemo payments — 15

All `TokenTransfer`, token id `EUDemo` (6 decimals), **250000 atomic units =
0.25 EUDemo** each, all `recorded → submitted → settled` in the ledger. Order
references of the form `ord-YYYYMMDD-HHMMSS-…` carry their own UTC stamp;
`docs/handoff/concordium.md:154-159` reads those digits as UTC directly.

| #   | UTC                                    | order                            | transaction                                                        | source                                                                                            |
| --- | -------------------------------------- | -------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| 1   | **unconfirmed** (pre-12-02 live check) | `live-100000000`                 | `775fcf9f786efbe281d942a1b4958276d7ff0846c3e4d6436082fc8378a4e946` | `server/.payments.jsonl:2-3`; shortened at `docs/handoff/concordium.md:95`                        |
| 2   | **unconfirmed**                        | `order-1`                        | `3fd36b2f629019238cdb56d5edd14ba26385d5724f735c181f558aa0afc13605` | `server/.payments.jsonl:5-6`; shortened at `docs/handoff/concordium.md:95`                        |
| 3   | 2026-12-01 (date from the change)      | `order-2`                        | `b6c67b6dc12e3443245411f9e6b70db49d4ce108f3a69d29e6a6ca7fb07ec8ea` | `server/.payments.jsonl:8-9`; `openspec/changes/archive/2026-12-01-agent-delivery/tasks.md:277`   |
| 4   | 2026-12-02                             | `order-3`                        | `b79bd9684593f802532cbcf4358c8ebfe28954686a9e57668965e96d02dc5b88` | `server/.payments.jsonl:11-12`; `openspec/changes/archive/2026-12-02-hash-chain-log/tasks.md:478` |
| 5   | 2026-12-02 20:11:01                    | `ord-20261202-201101-tiafcaue5t` | `53576190aa99fe1a559723b20bcb4866c515ea7e7d5a1aaf57377926b5d058c7` | `server/.payments.jsonl:14-15`; `docs/handoff/status.md:1027`                                     |
| 6   | 2026-12-03 10:50:06                    | `ord-20261203-105006-yuzfgjujcz` | `f0476a738f97ca19a224ff15a2828d3494d3373b45de5de733722acdf4020059` | `server/.payments.jsonl:17-18`; shortened at `docs/handoff/concordium.md:90`                      |
| 7   | 2026-12-06 20:34:05                    | `ord-20261206-203405-wsczeocerh` | `236f50b62e5596c9c83ab490b93460550026bf1e5d17c10db119cafd897a01ce` | `server/.payments.jsonl:20-21`; `docs/handoff/concordium.md:106`                                  |
| 8   | 2026-12-06 20:46:24                    | `ord-20261206-204624-2du4rxjuuo` | `0494731b70b21ac124e07c5adccf935497fd52ccef117d7947c3d87d49a775ed` | `server/.payments.jsonl:23-24` — **in no handoff file**                                           |
| 9   | 2026-12-07 07:53:44                    | `ord-20261207-075344-ugfypohxvn` | `b54c90c12035aec352e813cd89118e45d4d6bb04ef977f2cdec38b04c1aa3986` | `server/.payments.jsonl:26-27`; `docs/handoff/concordium.md:156`                                  |
| 10  | 2026-12-07 08:05:25                    | `ord-20261207-080525-tdns67mspt` | `65d82d808bd32d83a1e4bb873c70baec02473974919a76a3148ec45faa130da4` | `server/.payments.jsonl:29-30`; `docs/handoff/concordium.md:157`                                  |
| 11  | 2026-12-07 09:22:43                    | `ord-20261207-092243-epcy7kossy` | `4d59344092d3131598581801bf893a9ca6ccebcdac151cbf04540f951f7d9887` | `server/.payments.jsonl:32-33`; `docs/handoff/concordium.md:158`                                  |
| 12  | 2026-12-07 09:27:29                    | `ord-20261207-092729-4to5cigjwz` | `89f75f89565eafff4aeeef6c8c2aea3cb5a35da58a7b51a2978fd5e44ad91fea` | `server/.payments.jsonl:35-36`; `docs/handoff/concordium.md:159`                                  |
| 13  | 2026-12-07 11:31:37                    | `ord-20261207-113137-zzknpdw4v4` | `961d953d6bdb7940e4bdff267b58de710fbb47a961e593fbe741e10681a8797c` | `server/.payments.jsonl:38-39` — **in no handoff file**                                           |
| 14  | 2026-12-07 13:38:47                    | `ord-20261207-133847-g6rrfmstb6` | `706bce32dd2d19a99093df2c3e869713638868332eb454623be1d1430d6bbcd4` | `server/.payments.jsonl:41-42` — **in no handoff file**                                           |
| 15  | 2026-12-07 19:30:03                    | `ord-20261207-193003-fl4hvbdf5x` | `5be4259c4517b6aa6526dc0430f2fae7653be97abdb1f30e8326cac8d441b8ee` | `server/.payments.jsonl:44-45` — **in no handoff file**                                           |

**Count 15. Total EUDemo spent 3.75** (15 × 0.25). All 15 full-hashed.
14 of the 15 also appear as `kind: payment` entries in `server/.log.jsonl`;
`live-100000000` does not, because it predates the hash-chained record.

Fees, where read off the chain rather than inferred — row 7 only:
sponsor `39N2jBEw45qkKLwJ836R43t4nsSwkjUWyruF1jsSbE3b2thNdL`, cost `8337649`,
sender's own cost `0` (`docs/handoff/concordium.md:121-126`). No other payment's
fee is recorded.

## 2. Age **request** anchors — `CCDVRA`, `register-data` — 11

CBOR `{type:'CCDVRA', version:1, hash:<32 bytes>}`, 61 bytes, 524 NRG, written
**before** the request reaches the wallet (`docs/handoff/concordium.md:261-264`,
`:402`). A trust-log age entry's `anchorTransaction` is the **request** anchor,
not the audit one (`docs/handoff/concordium.md:440-445`) — which is where five
of the full hashes below come from.

| #   | UTC                              | transaction                                                        | fee CCD          | what it bought                                                        | source                                                   |
| --- | -------------------------------- | ------------------------------------------------------------------ | ---------------- | --------------------------------------------------------------------- | -------------------------------------------------------- |
| 1   | 2026-12-04 19:03:34              | **not recorded**                                                   | 4.439430         | §4.1 attempt 1 — wasted, wallet unconnected                           | `docs/handoff/concordium.md:528`                         |
| 2   | 2026-12-04 19:10:48              | **not recorded**                                                   | 4.439430         | §4.1 attempt 2 — the range observed                                   | `docs/handoff/concordium.md:529`                         |
| 3   | 2026-12-04 19:45:32              | **not recorded**                                                   | 4.421784         | §4.2 attempt 1 — the 413 body-limit finding                           | `docs/handoff/concordium.md:530`                         |
| 4   | 2026-12-04 20:06:00              | **not recorded**                                                   | 4.426958         | §4.2 attempt 2 — the blocked prompt                                   | `docs/handoff/concordium.md:531`                         |
| 5   | 2026-12-04 20:11:50              | `d1cc708a06a184ffa0d56a1d7b903644cf78b3e8fb90e5d0da8200a7c16951ad` | 4.426958         | §4.2 attempt 3 — the first pass, log entry 19                         | `docs/handoff/concordium.md:395`, `server/.log.jsonl:19` |
| 6   | 2026-12-04 20:43:22              | `7a250b26…` — **shortened; full hash unconfirmed**                 | 4.435477         | §4.3 — the wallet's refusal, no audit anchor follows                  | `docs/handoff/concordium.md:482`, `:534`                 |
| 7   | 2026-12-04 20:46:34              | `3281a4abaf27e6b4c123522ba76c6168d6c67cabb4f70a5cc661aa4d236e11cb` | 4.435477         | §4.3 — the confirming pass, log entry 20; carries `0bc2376c…`         | `docs/handoff/concordium.md:511`, `server/.log.jsonl:20` |
| 8   | 2026-12-07 ~11:29                | `4196df0086db4d8408921c4fc4252ee9979388c168a938dbb23cbe9e1b1c27de` | **not measured** | `age-lock` round, first pass, log entry 77                            | `server/.log.jsonl:77`                                   |
| 9   | 2026-12-07 ~11:30                | `94a9dd22dc2d391654a5d8c042875f9e71858ffa716169c2f69b01ed2482ff2e` | **not measured** | `age-lock` round, second pass, log entry 78                           | `server/.log.jsonl:78`                                   |
| 10  | 2026-12-07, time **unconfirmed** | **not recorded**                                                   | **not measured** | the declined proof — request anchor written, no audit anchor after it | `docs/handoff/concordium.md:189-190`, `:213-215`         |
| 11  | 2026-12-07 ~19:32                | `5371eadc1d5b9e5374f212cd16733e762b530e1ea9f911ad1d9724f726187730` | **not measured** | a third pass, log entry 103 — **in no handoff file**                  | `server/.log.jsonl:103`                                  |

**Count 11: 5 full-hashed, 1 shortened only, 5 with no hash recorded anywhere.**
Rows 8, 9 and 11 are dated from the audit anchor that followed each pass
(`server/.age-anchors.jsonl`), the request anchor itself carrying no timestamp.

## 3. Age **audit** anchors — `CCDVAA`, `register-data` — 5

Written only after a pass, and each one carries **exactly** the trust-log
entry's own record hash — the equality the audit trail claims
(`docs/handoff/concordium.md:398-400`, `:507-510`). `server/.age-anchors.jsonl`
holds audit anchors only, by its own header (`server/src/age-anchor-index.ts:2`,
`:106`).

| #   | UTC                     | transaction                                                        | covers record hash                                                             | fee CCD          | source                                                                       |
| --- | ----------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------ | ---------------- | ---------------------------------------------------------------------------- |
| 1   | 2026-12-04 20:12:04     | `79843c2e928181ad6975adcb942da37b4f06cef985c9ce95ff0ff9fbd90766db` | `412173a070addee3a515a4a8e484420f03ced05dadd12b643153965e036c2384` = entry 19  | 4.426958         | `docs/handoff/concordium.md:396`, `:533`, `:562-563`                         |
| 2   | 2026-12-04 20:47:46     | `0af95df827233a66e767390c7a953addb0f7c25df5f7c1fa85175424a6037f70` | `d6c86cf830754f2205bae19ec9cdaaf2e40799109e9b754bbe13dfea4c647304` = entry 20  | 4.435477         | `docs/handoff/concordium.md:508-510`, `:536`, `:564-565`                     |
| 3   | 2026-12-07 11:29:02.870 | `105055b46486a248f49e350e0d37ce0899b9de916430d4bdd86d4606a87af3b5` | `f48cfd05837277974226e72acd8fb59edc5756d507c16b78fac0d710376b4efd` = entry 77  | **not measured** | `server/.age-anchors.jsonl:1`; shortened at `docs/handoff/concordium.md:199` |
| 4   | 2026-12-07 11:30:44.687 | `b11797164f2b0e23bd2325626d5ccf7f9e3346d560d6444ce55f7a2e02a54678` | `8871746d197a0d39f3a8a25458a8e181cc0340e53ae50c1507935fdf9958f8bf` = entry 78  | **not measured** | `server/.age-anchors.jsonl:2`; shortened at `docs/handoff/concordium.md:200` |
| 5   | 2026-12-07 19:32:22.026 | `b7fb621c552cf338aa8938ccb16f42cd1f9038a909775802ae086ef318a641b3` | `f81270ceb67009f67d158f2e417d41ea2efbb763a0e0874407eb47c5f9045c18` = entry 103 | **not measured** | `server/.age-anchors.jsonl:3` — **in no handoff file**                       |

**Count 5, all full-hashed.** Rows 3 and 4 are carried as `105055b4…3b5` and
`b1179716…678` in every handoff file; the server's index has the whole hashes,
so they are **resolved here rather than left shortened**.

Request → audit gap: **14 s** on row 1, **72 s** on row 2
(`docs/handoff/concordium.md:515-519`), ~0 s to the nearest measurement for
rows 3-5. Nothing depends on it — an audit anchor does not wait for
finalisation.

## 4. Trust-log record anchors — `register-data` — 13

Each pins the record's head hash at a position, 164–167 bytes of JSON, a version
plus a position plus two hashes, each `prev` the anchor above it
(`docs/handoff/concordium.md:70-71`, `:78-79`). Dates are from the log entry each
anchor pins — `server/.log.jsonl` carries no timestamp, so where the pinned entry
is a payment the order reference's UTC date is used.

| #   | seq | date (UTC) | transaction                                                        | head hash pinned                                                   | source                                                                                                                    |
| --- | --- | ---------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| 1   | 12  | 2026-12-03 | `986c98fc4ef8e77d2b8a833b81e4cba30210a633b73b39b53ee093568f7feeb9` | `b5516f4538c10190acd68e8d3004f0afc5d24736f96fead8730cee64e464d9fa` | `server/.anchors.jsonl:1`; shortened at `docs/handoff/concordium.md:81`                                                   |
| 2   | 13  | 2026-12-03 | `1d6d90f15f11bf95358e1c5be746d253c03386994838e2efbf26488a1514bbb3` | `cf7443623ea3966b2858e955650dd8f9ca954160c59c4ee299c0126a9348aeb8` | `server/.anchors.jsonl:2`; shortened at `docs/handoff/concordium.md:82`                                                   |
| 3   | 15  | 2026-12-03 | `7f16efddd48863fe7823a08e13d4dc50b724e7a3b78062173945b4e17ce2d326` | `ff979e2895d3cd36db9e6f1762af0e88084524bd0c2e2c7a660ce1a784cbb303` | `server/.anchors.jsonl:3`; shortened at `docs/handoff/concordium.md:84` — the **automatic** one, nobody pressing anything |
| 4   | 18  | 2026-12-03 | `293c93453353edbd4f85677c7eb4b17b1db5fc359ec5d96fe828d034af2b3b49` | `4815914db2a05e6f0785cbcc4e23384a0dc7f2f8395f96016b44502c794818e4` | `server/.anchors.jsonl:4`; shortened at `docs/handoff/concordium.md:86`                                                   |
| 5   | 41  | 2026-12-06 | `482fcb6a565dad7351400c3fd073cabd91b86e551096dc74c3591d756dc0161f` | `b605ec93d89b62b607e257a04423f313625af88154d63c443838be00f9b7e298` | `server/.anchors.jsonl:5` — **in no handoff file**                                                                        |
| 6   | 57  | 2026-12-06 | `35afcc22c995d40f8c8a3f04a884953366bbe7095ecb41eb889d04fe15520612` | `a0c3ff23d1051d1b855ab5ee3d2f1d803e4e05446f3101dd53eddc3b1ab9ccea` | `server/.anchors.jsonl:6` — **in no handoff file**                                                                        |
| 7   | 60  | 2026-12-07 | `c3f9d14000ffa06eaf4e3a3add1b71368831e6fb710cdf8cc141a8d93e10fb1f` | `4dbdf3495978dd88f58d080edb87ccbfaaf585797c49951f0dca5a9a161467a2` | `server/.anchors.jsonl:7` — **in no handoff file**                                                                        |
| 8   | 64  | 2026-12-07 | `f017f959df45773fccf71d37f308a0ed86a59ad8fe7b0996301bf3e208b8c239` | `cb22f324fc63b130fe4123fea8b0e62ea50400449025ba92fc440d36e8eb8cc2` | `server/.anchors.jsonl:8` — **in no handoff file**                                                                        |
| 9   | 70  | 2026-12-07 | `370ac3a41b18ab38dfb6c50f2459ae1e23ea8e7cbb48c806a986c10a17db6bcf` | `9a84743af04475a13ecb3d06fa46bd96136ccdfb7952cfa48f896f380de864a6` | `server/.anchors.jsonl:9` — **in no handoff file**                                                                        |
| 10  | 75  | 2026-12-07 | `5ce945fefd329a2c16424e65872426cf20c5f5b79fe5a5053f6a28db2267dfe5` | `1ee18a56b7ae9737a8ecfd558221cc7763f2ac46506014500077928f1da3207f` | `server/.anchors.jsonl:10` — **in no handoff file**                                                                       |
| 11  | 83  | 2026-12-07 | `7c2bef1d191da618df23e027bdebd5cf2f16c45cc2371f3043570f4dd23cf8cf` | `bbf2581220e9a411940f580a784829b90e72604380d7b8c4ed0082ae1eecff08` | `server/.anchors.jsonl:11` — **in no handoff file**                                                                       |
| 12  | 90  | 2026-12-07 | `96013438acdedb622593f4fb6488314acd614a992cbc46a56601ddae16a75bec` | `3b96613600f2fdb59d6c5338e24b12af3b2657db0f6bebb014108f5f6ee70686` | `server/.anchors.jsonl:12` — **in no handoff file**                                                                       |
| 13  | 95  | 2026-12-07 | `c12ca8c3b354d8b2e29224c895cef9d574cf70fcdd744dc811b04cbf1a810083` | `db8a7d4cff9da44965755ae4df145293860f321fe73a7b60dc1a2252784185f2` | `server/.anchors.jsonl:13` — **in no handoff file**                                                                       |

**Count 13, all full-hashed.** `docs/handoff/concordium.md:76-87` names only the
first four and says "All on 2026-12-03" — true of the four it lists, stale for
the nine after them.

## 5. Other register-data on chain — 1

| UTC                                                                     | transaction                                            | what                                                                                                         | source                                                        |
| ----------------------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------- |
| 2026-12-03 (date **unconfirmed**; taken from the change's archive date) | `28c393c1…7871` — **shortened; full hash unconfirmed** | `sendRegisterData` proved live during `log-anchor`'s research: finalized in 7.4 s, bytes equal byte-for-byte | `openspec/changes/archive/2026-12-03-log-anchor/design.md:40` |

## Not transactions — block hashes, recorded for completeness

These are 64-hex and turn up in the sweep, but are **blocks**, so the
`…/transaction/<hash>` link shape does not apply.

| hash                                                               | what                                                                          | source                                                            |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `a2fd437ea3a50fa591843654fc154a5a63b1bd23b88d09a21390fdee7640c89c` | the block finalizing payment `236f50b6…01ce`                                  | `docs/handoff/concordium.md:116`                                  |
| `483932db089271502adcc8fc8ad5783335cb11f8fcaf13a80fff17c2a28e2ae0` | the block finalizing payment `b6c67b6d…c8ea`                                  | `openspec/changes/archive/2026-12-01-agent-delivery/tasks.md:278` |
| `f8514796…ff32`                                                    | block at which EUDemo supply read `18700000000` on 2026-11-30 — **shortened** | `openspec/changes/archive/2026-11-30-merchant-agent/tasks.md:218` |
| `f7997f833496a036f8acd10002030024a9bc37d0fcbc970ce4998640403fbf44` | trust-log head hash at `hash-chain-log`'s round, not a chain object           | `openspec/changes/archive/2026-12-02-hash-chain-log/tasks.md:481` |

## Best example per type

| type                        | pick                                                               | why                                                                                                                                                                                                                                                                                                                                      |
| --------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| EUDemo payment              | `236f50b62e5596c9c83ab490b93460550026bf1e5d17c10db119cafd897a01ce` | The only payment **read back off the chain** rather than off the server's claim: `Finalized` in a named block, one `TokenTransfer` of 250000 `EUDemo`, both parties resolved, and the sponsored fee with the sender's own cost `0`. Also the first press on the player-facing page that moved money. `docs/handoff/concordium.md:99-126` |
| Age request anchor `CCDVRA` | `d1cc708a06a184ffa0d56a1d7b903644cf78b3e8fb90e5d0da8200a7c16951ad` | Full hash, exact UTC, measured fee 4.426958 CCD, and **`preflight:anchor` read it back off the chain** and named it a request anchor rather than an audit one — the distinction most easily conflated. `docs/handoff/concordium.md:395`, `:566`                                                                                          |
| Age audit anchor `CCDVAA`   | `79843c2e928181ad6975adcb942da37b4f06cef985c9ce95ff0ff9fbd90766db` | Full hash, exact UTC, measured fee, read back off the chain **twice** — by eye from the account history and again by `preflight:anchor` — and its payload equals entry 19's record hash exactly, which is the whole claim of the audit trail. `docs/handoff/concordium.md:396`, `:398-400`, `:562-563`                                   |
| Trust-log record anchor     | `7f16efddd48863fe7823a08e13d4dc50b724e7a3b78062173945b4e17ce2d326` | The **automatic** one — written with nobody pressing anything, after a paid round settled — which is the behaviour worth citing rather than a by-hand press. Full hash and its pinned head hash both in the index. `server/.anchors.jsonl:3`, `docs/handoff/concordium.md:84-85`                                                         |
| Other register-data         | `28c393c1…7871`                                                    | Only candidate. Shortened, so cite the behaviour (finalization in 7.4 s, bytes byte-for-byte) and not the hash. `openspec/changes/archive/2026-12-03-log-anchor/design.md:40`                                                                                                                                                            |

A second-best record anchor, if a fully-decoded one is wanted:
`1d6d90f15f11bf95358e1c5be746d253c03386994838e2efbf26488a1514bbb3` — "decoded on
ccdexplorer to confirm it" (`docs/handoff/concordium.md:82-83`), the only record
anchor whose bytes were read back by hand.

## Counts and totals

| type                    | count  | full-hashed | shortened only | no hash recorded |
| ----------------------- | ------ | ----------- | -------------- | ---------------- |
| EUDemo payment          | 15     | 15          | 0              | 0                |
| `CCDVRA` request anchor | 11     | 5           | 1              | 5                |
| `CCDVAA` audit anchor   | 5      | 5           | 0              | 0                |
| trust-log record anchor | 13     | 13          | 0              | 0                |
| other `register-data`   | 1      | 0           | 1              | 0                |
| **total**               | **45** | **38**      | **2**          | **5**            |

Of the 45, **30 are `register-data`** and 15 are `TokenTransfer`.

**Total EUDemo spent: 3.75** (15 × 0.25), every unit of it to agent 1309's own
wallet. No refunds and no failed payments are recorded; all 15 reached `settled`.

**Total CCD spent on anchors — 39.887949 measured, the rest estimated:**

| group                       | CCD                                          | basis                                                                                                                                                                              |
| --------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 9 age anchors, 2026-12-04   | **39.887949**                                | **Measured** per transaction off the facilitator's account history; mean 4.431994. `docs/handoff/concordium.md:523-538`                                                            |
| 7 age anchors, 2026-12-07   | ~31                                          | **Estimate.** The handoff says ~22 CCD for the five it knew about; two more (rows 10 and 11 above) are in the server's indexes, so 7 × ~4.43. `docs/handoff/concordium.md:213-216` |
| 13 trust-log record anchors | ~75                                          | **Estimate.** 13 × ~5.8, and see the caveat below. `docs/handoff/concordium.md:72-74`                                                                                              |
| 1 other register-data       | **unconfirmed**                              | No fee recorded.                                                                                                                                                                   |
| **total**                   | **~146 CCD, of which 39.887949 is measured** |                                                                                                                                                                                    |

Per-anchor rates, both from `docs/handoff/concordium.md`: **age anchor ~4.43 CCD**
(61-byte CBOR, 524 NRG), **record anchor ~5.8 CCD** (164–167 bytes of JSON) — a
register-data fee follows its payload, which is why the two differ. A passing age
check is ~8.87 CCD, a refusal ~4.43.

## Figures the handoff itself calls estimates rather than measurements

| figure                                                                          | status                                                                                                                                                                                     | where                                            |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------ |
| "An anchor costs **about 5.8 CCD**"                                             | A balance delta of 29.901607 CCD over **four anchors and one settlement**, then divided — the per-anchor number is derived and bundles a settlement's fee. Never measured per transaction. | `docs/handoff/concordium.md:72-74`               |
| 2026-12-07 age round's fee total, "**about 22 CCD**"                            | Stated outright: "**the fee total was not measured**… that is the estimate from 2026-12-04's nine measured anchors and not a reading taken today."                                         | `docs/handoff/concordium.md:213-217`             |
| ~5.8 CCD per age anchor, ~11.6 per age check                                    | **Superseded estimate** — "both numbers turned out too high", measured at ~4.43 and ~8.85. Taken from the record's larger JSON anchors.                                                    | `docs/handoff/concordium.md:264-268`, `:404-410` |
| Finalization "about **7 s**"                                                    | One measurement of one register-data transaction, used as the general figure.                                                                                                              | `docs/handoff/concordium.md:62-63`               |
| Why the 2026-12-04 20:06:00 `CCDVRA` was spent                                  | "**The operator's best recollection, recorded as such and not as a confirmed sequence**." The chain shows the anchor; the press order around it is inference.                              | `docs/handoff/concordium.md:465-470`             |
| Presentation size, before §4.3                                                  | Was a **lower bound** of 4,096 bytes from a 413, not a measurement; later measured at `Content-Length` **6,377**.                                                                          | `docs/handoff/concordium.md:358-364`, `:494-496` |
| Dates on all 13 record anchors, and on `CCDVRA` rows 8–11                       | **Derived**, not recorded: `server/.log.jsonl` carries no timestamp, so dates come from the order reference or the audit anchor that followed. Day-level only.                             | this file, §2 and §4                             |
| 2026-12-07 age round, "**five by construction** (three `CCDVRA`, two `CCDVAA`)" | An undercount — see the contradictions below.                                                                                                                                              | `docs/handoff/concordium.md:213-215`             |

## Contradictions and stale claims between sources

1. **The 2026-12-07 age-anchor count is wrong by two.**
   `docs/handoff/concordium.md:213-215` puts that day's round at five anchors
   (three `CCDVRA`, two `CCDVAA`). The server's own indexes show a **third
   pass** that evening — request `5371eadc…7730` (`server/.log.jsonl:103`),
   audit `b7fb621c…41b3` at 19:32:22.026 UTC (`server/.age-anchors.jsonl:3`) —
   so the day was **four `CCDVRA` and three `CCDVAA`**, seven anchors. The
   section was last written at 12:43 and the round ran at 19:32, so this is
   staleness, not disagreement.

2. **Four settled payments are in no document.** Rows 8, 13, 14 and 15 of §1
   (`0494731b…`, `961d953d…`, `706bce32…`, `5be4259c…`) appear only in
   `server/.payments.jsonl`, with reports beside them in `server/.reports/`.
   `docs/handoff/concordium.md:145-152` calls 2026-12-07 "**four settled
   payments in one day**"; the ledger has **seven** that day.
   `docs/handoff/concordium.md:161` totals "1.00 EUDemo" for the round — true of
   the four it lists, short of the day's actual 1.75.

3. **"Payments made for real" names two.**
   `docs/handoff/concordium.md:95-97` reads as the full list of real payments
   (`3fd36b2f…`, `775fcf9f…`); the ledger has 15. The paragraphs after it add
   more, so it is a stale lead sentence rather than a false one.

4. **Nine record anchors are undocumented.** `docs/handoff/concordium.md:76-87`
   lists four and says "All on 2026-12-03". `server/.anchors.jsonl` has 13, nine
   of them from 2026-12-06 and 2026-12-07.

5. **Two anchors the handoff calls shortened are not.**
   `105055b4…3b5` and `b1179716…678` are carried shortened in
   `docs/HANDOFF.md:75`, `docs/handoff/concordium.md:200-201`,
   `docs/handoff/next.md:44` and `docs/handoff/status.md:96`, with
   `concordium.md:216` pointing at the server's index for the whole hashes. They
   are there — resolved in §3 above. No contradiction, but the shortened form
   should stop being quoted now that the full one exists.

6. **Nothing in the sources contradicts the chain on a hash.** Every shortened
   form found in `docs/` and `openspec/` matches the prefix and suffix of its
   full counterpart in the server's indexes, with the two exceptions in the
   "shortened only" column — `7a250b26…` and `28c393c1…7871` — which have no
   full counterpart anywhere in the repo.

## Recovering what is missing, for nothing

Any transaction above can be resolved read-only, spending nothing
(`docs/handoff/concordium.md:218-221`, `:550-556`):

```
npm run preflight:anchor --workspace @voxel-guard/server -- <transaction>
```

It names a request anchor, an audit anchor, a non-register-data transaction and
an unknown hash apart. **It does not report payments** — "there is no read-only
tool here that reports a payment the way `preflight:anchor` reports an anchor"
(`docs/handoff/concordium.md:135-137`), which is why the payment rows above lean
on the ledger plus one by-hand `getBlockItemStatus` read.

The six missing hashes — five `CCDVRA` and one shortened — **cannot be recovered
from this repo**: the installed SDK cannot list an account's past transactions
(`docs/handoff/next.md:200-201`), and an audit anchor has no back-link
(`docs/handoff/obligations.md:166-170`). They would have to come from the
facilitator account's history on an explorer.
