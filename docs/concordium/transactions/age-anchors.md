# Age anchors

Concordium's request anchors (`CCDVRA`) and audit anchors (`CCDVAA`), written as `register-data` by the facilitator. A request anchor is written before the wallet sees each age check; an audit anchor only after a passed check. Times are UTC (block time).

## Request anchors (`CCDVRA`) — 14

| #   | UTC              | Transaction                                                                                                                    | Check                                   | Fee (CCD) |
| --- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------- | --------- |
| 1   | 2026-12-04 19:03 | [`85e03cdd…26d4`](https://ccdexplorer.io/testnet/transaction/85e03cdd825cc400769cdcb71502f1eb2040f81edd4ec76bfad345f0258d26d4) | not completed                           | 4.439430  |
| 2   | 2026-12-04 19:10 | [`faa10d1e…a5b6`](https://ccdexplorer.io/testnet/transaction/faa10d1e4bb3d237c5528285594aa1af76f6e1f586dd6b95880e1047a642a5b6) | not completed                           | 4.439430  |
| 3   | 2026-12-04 19:45 | [`934323e9…7793`](https://ccdexplorer.io/testnet/transaction/934323e9b891ba26d2114f24a159a27926cc1a7e75f6e77163bdb7300b9c7793) | not completed                           | 4.421784  |
| 4   | 2026-12-04 20:06 | [`48a4fe6a…a2ac`](https://ccdexplorer.io/testnet/transaction/48a4fe6afb7c1533d23e3d2e7c941a420e7449eb8fe2fbdc289adaf794a3a2ac) | not completed                           | 4.426958  |
| 5   | 2026-12-04 20:11 | [`d1cc708a…51ad`](https://ccdexplorer.io/testnet/transaction/d1cc708a06a184ffa0d56a1d7b903644cf78b3e8fb90e5d0da8200a7c16951ad) | passed                                  | 4.426958  |
| 6   | 2026-12-04 20:43 | [`7a250b26…0595`](https://ccdexplorer.io/testnet/transaction/7a250b26f5d869435142c877ca71c3cc677e5760943637c924c46748569f0595) | refused by the wallet                   | 4.435477  |
| 7   | 2026-12-04 20:46 | [`3281a4ab…11cb`](https://ccdexplorer.io/testnet/transaction/3281a4abaf27e6b4c123522ba76c6168d6c67cabb4f70a5cc661aa4d236e11cb) | passed                                  | 4.435477  |
| 8   | 2026-12-07 11:28 | [`4196df00…27de`](https://ccdexplorer.io/testnet/transaction/4196df0086db4d8408921c4fc4252ee9979388c168a938dbb23cbe9e1b1c27de) | passed                                  | 5.485203  |
| 9   | 2026-12-07 11:29 | [`5fdcf009…877c`](https://ccdexplorer.io/testnet/transaction/5fdcf0093895d913316fc506197ca45c316ecef8d6f7abc7c7524d8439fb877c) | not completed (no audit anchor follows) | 5.485203  |
| 10  | 2026-12-07 11:30 | [`94a9dd22…ff2e`](https://ccdexplorer.io/testnet/transaction/94a9dd22dc2d391654a5d8c042875f9e71858ffa716169c2f69b01ed2482ff2e) | passed                                  | 5.485203  |
| 11  | 2026-12-07 11:36 | [`b4b590c7…f2be`](https://ccdexplorer.io/testnet/transaction/b4b590c70aff0e4d6f3f24c91df42c485694c327a1eb8339f097739534eaf2be) | not completed (no audit anchor follows) | 5.485203  |
| 12  | 2026-12-07 19:32 | [`5371eadc…7730`](https://ccdexplorer.io/testnet/transaction/5371eadc1d5b9e5374f212cd16733e762b530e1ea9f911ad1d9724f726187730) | passed                                  | 5.608800  |
| 13  | 2026-12-08 20:35 | [`a03912c9…5a38`](https://ccdexplorer.io/testnet/transaction/a03912c90528a49b928ae04e921a34891536a9cd26caa5cddbda626320e35a38) | passed                                  | 5.686873  |
| 14  | 2026-12-09 06:55 | [`c4e2a438…72bb`](https://ccdexplorer.io/testnet/transaction/c4e2a4383b9794e2127bbf0e6beaebf43c17d7894474d967fb212597057172bb) | passed                                  | 4.912200  |

"Not completed" covers checks stopped before a verdict during development (an unconnected wallet, a request cancelled, a size limit since raised, a second wallet prompt) and declined proofs. A request anchor holds only a hash, so the chain itself does not record a check's outcome.

## Audit anchors (`CCDVAA`) — 7

| #   | UTC              | Transaction                                                                                                                    | Follows request anchor                                                                                                         | Fee (CCD) |
| --- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ | --------- |
| 1   | 2026-12-04 20:12 | [`79843c2e…66db`](https://ccdexplorer.io/testnet/transaction/79843c2e928181ad6975adcb942da37b4f06cef985c9ce95ff0ff9fbd90766db) | [`d1cc708a…51ad`](https://ccdexplorer.io/testnet/transaction/d1cc708a06a184ffa0d56a1d7b903644cf78b3e8fb90e5d0da8200a7c16951ad) | 4.426958  |
| 2   | 2026-12-04 20:47 | [`0af95df8…7f70`](https://ccdexplorer.io/testnet/transaction/0af95df827233a66e767390c7a953addb0f7c25df5f7c1fa85175424a6037f70) | [`3281a4ab…11cb`](https://ccdexplorer.io/testnet/transaction/3281a4abaf27e6b4c123522ba76c6168d6c67cabb4f70a5cc661aa4d236e11cb) | 4.435477  |
| 3   | 2026-12-07 11:29 | [`105055b4…f3b5`](https://ccdexplorer.io/testnet/transaction/105055b46486a248f49e350e0d37ce0899b9de916430d4bdd86d4606a87af3b5) | [`4196df00…27de`](https://ccdexplorer.io/testnet/transaction/4196df0086db4d8408921c4fc4252ee9979388c168a938dbb23cbe9e1b1c27de) | 5.485203  |
| 4   | 2026-12-07 11:30 | [`b1179716…4678`](https://ccdexplorer.io/testnet/transaction/b11797164f2b0e23bd2325626d5ccf7f9e3346d560d6444ce55f7a2e02a54678) | [`94a9dd22…ff2e`](https://ccdexplorer.io/testnet/transaction/94a9dd22dc2d391654a5d8c042875f9e71858ffa716169c2f69b01ed2482ff2e) | 5.485203  |
| 5   | 2026-12-07 19:32 | [`b7fb621c…41b3`](https://ccdexplorer.io/testnet/transaction/b7fb621c552cf338aa8938ccb16f42cd1f9038a909775802ae086ef318a641b3) | [`5371eadc…7730`](https://ccdexplorer.io/testnet/transaction/5371eadc1d5b9e5374f212cd16733e762b530e1ea9f911ad1d9724f726187730) | 5.608800  |
| 6   | 2026-12-08 20:36 | [`85fdd866…7b89`](https://ccdexplorer.io/testnet/transaction/85fdd866eb1264d499d78181a50dea06a89464a8a1e28ca3e80d7f90ac087b89) | [`a03912c9…5a38`](https://ccdexplorer.io/testnet/transaction/a03912c90528a49b928ae04e921a34891536a9cd26caa5cddbda626320e35a38) | 5.686873  |
| 7   | 2026-12-09 06:55 | [`1fddcf0a…5f35`](https://ccdexplorer.io/testnet/transaction/1fddcf0a820d325314b7d58003877952ba9f6501886a79ebb311131faf8c5f35) | [`c4e2a438…72bb`](https://ccdexplorer.io/testnet/transaction/c4e2a4383b9794e2127bbf0e6beaebf43c17d7894474d967fb212597057172bb) | 4.912200  |

Each audit anchor carries the hash of the server's age-check record for that pass. Fees: request anchors 69.17 CCD, audit anchors 36.04 CCD.
