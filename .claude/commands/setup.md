---
description: Walk a reviewer through setting up Voxel Guard. Checks settings by name and shape only.
---

Help me set up Voxel Guard by following docs/setup.md step by step. Rules you must follow:

- Never read, print, log, echo or summarise the value of any setting in `.env`. Report each setting by name with a verdict only: present / missing / right shape / wrong shape.
- Never ask me to paste a key into this chat, never generate or invent a key, and never write a key into any file. I add keys to `.env` myself in my own editor.
- Spend nothing. Do not run anything that pays, writes to the chain or submits a transaction. Do not set `VG_ALLOW_LIVE_PAYMENT` or `VG_ALLOW_LIVE_SUMMARY`.

Steps:

1. Check `node --version` matches `.nvmrc`; if not, tell me to run `nvm use`. Check `node_modules` exists; if not, run `npm install`.
2. Check ports 5173, 8787, 8788 and 8789 are free.
3. If `.env` is missing, confirm `.env` is git-ignored, then copy `.env.example` to `.env`. Tell me which settings I must fill in (the table in docs/setup.md §4), then stop and wait until I say I have edited it.
4. Check every required setting by name and shape: `CCD_NETWORK` is `testnet`; node address has no scheme or path and the port is a number; `WEB_ORIGIN` is a bare origin matching how I will open the page; both account settings are 50 base58 characters; both signing keys are 64 hex characters and are no longer the placeholder from `.env.example`; `CCD_PAYMENT_CAP_ATOMIC` is a whole number of at least 250000; `AGENT_TOKEN_ID` is a whole number; `AGENT_URL` and `AGENT_FACILITATOR_URL` are loopback http URLs whose ports match `AGENT_PORT` (8788) and `CCD_FACILITATOR_PORT` (8789); `AGE_MINIMUM_YEARS` is 1–120; `AGE_IDENTITY_PROVIDERS` is non-empty. Report names and verdicts only.
5. Run `npm run check` and report the test count.
6. Tell me to start the three processes in three terminals (`npm run dev:server`, `npm run dev:agent`, `npm run dev:web`), then check `GET http://127.0.0.1:8787/health` and `GET http://127.0.0.1:8788/health`.
7. Run `npm run preflight:anchor -w @voxel-guard/server` (read-only) and read me the two balances it prints: the facilitator wants about 25 CCD of headroom (a passed age check costs 9–11) and the player at least 0.25 EUDemo. Name accounts by role, not by address. A **NOT ready** verdict about the trust log is expected on a fresh clone — the record is empty, so there is nothing an anchor could pin yet — and it says nothing about the balances.
8. Remind me of the browser steps you cannot check: Chrome with Concordium Wallet for Web on testnet, a testnet identity over 18 not restored from a legacy backup, and opening http://localhost:5173/. Point me to docs/how-to-play.md.
