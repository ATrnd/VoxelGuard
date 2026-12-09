# 9 · How it was built

| Item         | Value                                                                                                                                                                                         |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Window       | 2026-11-20 → 2026-12-09: 235 commits on 20 consecutive days, one author. The first commit is an empty `.env.example` and a `.gitignore`                                                       |
| Method       | Spec-driven with OpenSpec: each change proposed, applied, manual testing on testnet, archived                                                                                                 |
| Specs        | 35 archived changes · 29 capabilities · 394 requirements · 1,091 scenarios (`openspec/specs`)                                                                                                 |
| Tests        | 3,188 across 138 files (web 1,953 · server 939 · agent 276 · registry 20), plus 7 live testnet test files run by hand                                                                         |
| Gates        | `npm run check` = typecheck, lint, format:check, test — run on every commit by a pre-commit hook                                                                                              |
| Layers       | 7 lint-enforced layers in `web/src` plus `packages/shared-types` — eight boundary elements in all; three.js allowed only in `scene` and `assets`; the agent may not import server or web code |
| Source tests | 17 test files that read modules as text to prove what they do not contain (no keys in the wallet module, no role read by the verdict, no HTML from the report)                                |
| Stack        | TypeScript 6, Node 26.13.1, Vite 8, three.js 0.187, Vitest 5; no UI framework, no HTTP framework, no MCP SDK; every dependency pinned                                                         |
| Tools        | Claude Code with OpenSpec                                                                                                                                                                     |
| Assets       | All 3D assets are custom made for this hackathon from image references                                                                                                                        |
