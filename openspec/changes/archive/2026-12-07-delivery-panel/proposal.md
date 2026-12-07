# Proposal

## Why

A player can now verify an agent and pay it real EUDemo from the game page, and
the card reads "Paid · report delivered" — and that is where the game stops. The
report the player bought cannot be opened, read or downloaded from the
player-facing page at all; only the dev harness can, and it shows the markdown
unrendered in a `<pre>`. Nothing on the game page can end a round either.

So the two halves this change adds are the payoff and the full stop: the panel
the report arrives in, and the first control on the player-facing page that may
finish a round.

`docs/visual-spec/10-delivery-panel.md` is the authority for every text, state
and figure below.

## What Changes

- **Open report** on the paid card once the report is delivered. The panel opens
  only when the player presses it; delivery never pops a panel over the scene.
- **The delivery panel**, on the right: a header, a proof block, the report, and
  Download, Finish round and ×.
- **The report is rendered from markdown into DOM nodes**, over a small subset,
  with no raw HTML, no images, no scripts and links shown as plain text. The
  report comes from the agent and carries an AI-written summary, so it is
  untrusted text. Nothing in this change ever hands report content to
  `innerHTML`.
- **A proof block with nothing invented in it**: the order's own amount, its
  transaction shortened to 6 + 4 with the existing **View payment ↗** link, the
  paid agent's registry token id, and the order reference with Copy. A missing
  value hides its line rather than being filled in.
- **Download is the real JSON file**, through the existing download path, named
  by the server.
- **Finish round**, in the panel and below the report — the first thing on the
  game page that ends a round. It closes the panel, ends the round, sends the
  remaining robots home and frees the gate. × and Escape close the panel only.
- **A port that reads the report's text**, in `services`, because `ui` may not
  import `services` and the panel must be testable without a browser or a
  server.

Out of scope, and unchanged: a list of past reports — the latest only; wallet
connect (08); the age lock (11); the roadmap bar; **and every line of the
server, the agent and `shared-types`.** `/delivery`, `/delivery/view` and
`/delivery/download` already answer exactly what this needs.

**`round-runtime` is not modified, and that is worth saying.** Every value the
panel needs is already readable: `deliveries()` gives the view and download
handles per order, `orders()` gives the amount, the agent, the service and the
receipt, and `endRound()` already sends every remaining agent away as one
all-or-none action. This change reads what is there rather than widening it.

## Capabilities

### New Capabilities

- `delivery-panel`: the panel the paid card opens — how it opens, how an
  untrusted report is rendered safely, what the proof block may say, Download,
  Finish round, the couldn't-load state, where focus goes, and where its figures
  live.

### Modified Capabilities

- `agent-card`: the delivered paid card gains **Open report**; an agent may also
  leave because the player finished the round, which today's requirement does
  not allow for; and the one-home rule for the card's texts covers its delivery
  labels as well as its payment ones.

## Impact

- `web/src/ui/delivery-panel.ts`, `delivery-panel.css`,
  `delivery-panel-maths.ts`, `delivery-panel-view.ts`,
  `delivery-panel-markdown.ts` — new, plain TypeScript and CSS in the `ui`
  layer.
- `web/src/services/report-text.ts` — new: one `GET` of a delivery's view handle
  with a timeout, answering a value and never throwing.
- `web/src/ui/agent-card-view.ts`, `agent-card-flow.ts`, `agent-card.ts` — the
  Open report label, the delivered row's button, and the flow port behind it.
- `web/src/game-page.ts` — the panel built and wired at the entry, and the
  page's only call to `runtime.endRound`.
- `docs/handoff/` — `next.md` §0b (lifting the page's wiring out so a test can
  construct it) moves to after the submission: deferred for time, not dropped.
- **No new dependency.** The markdown renderer is ours; `design.md` decision 1
  names the library that was considered and why it was not taken.
- **Spends 0.25 EUDemo once, by hand, in the last section.** No automated test
  pays, nothing here reads or writes the chain, and the live checks stay behind
  `VG_ALLOW_LIVE_PAYMENT=yes` and outside `npm run check`.
