# Design

## Context

`docs/visual-spec/10-delivery-panel.md` is the authority for every text, state
and figure. Delivery itself is finished and has been exercised by hand: a real
EUDemo payment bought a real report, the server kept both forms of it, and the
dev harness has viewed and downloaded them. What is missing is the player's
half — a panel, and a way to end a round.

Five facts about the existing code shaped the plan more than the brief did.

**The browser never receives the report, only two URLs.** `POST /delivery`
answers `{deliveryRef, viewPath, downloadPath}`
(`packages/shared-types/src/delivery.ts:48-55`) and
`web/src/services/delivery.ts:110-131` resolves them into absolute handles. The
markdown is behind `GET /delivery/view` and the JSON behind
`GET /delivery/download`; there is no `format` parameter — the form is the path
(`server/src/delivery.ts:151-163`). So the panel has to fetch the markdown
itself, as the harness already does at `web/src/dev/round-page.ts:704-725`.

**That fetch is cross-origin and `ui` may not make it.** There is no Vite proxy
(`web/vite.config.ts`), the server is at `127.0.0.1:8787`, and CORS is granted
only to the exact `WEB_ORIGIN` (`server/src/http.ts:70-75`). And
`eslint.config.mjs:32` allows `ui` to import only `ui`, `game`, `assets` and
`shared` — never `services`. So the panel cannot fetch anything. It takes a
port, and the port is wired at the page's entry, which is where the card's ports
already come from.

**Every proof value already exists, in four different places.** The amount, the
agent, the service and the receipt are on the order
(`web/src/game/order-book.ts:34-44`); the handles are in `deliveries()`
(`web/src/game/round-runtime.ts:201`); the asset is on the service's price
(`web/src/game/services.ts:46-49`), because an order carries a bare amount and
no asset; and the token id a verdict names is the verification result's
`tokenId`, not the agent's claim (`web/src/ui/agent-card-view.ts:288-303`).
Decision 3 below pins each one, because picking the wrong source is how the
panel and the card come to disagree about the same payment.

**`flow.reset()` closes the open card on the same tick.**
`web/src/ui/agent-card-flow.ts:487-499` clears every phase and, if a card is
open, closes it; and `web/src/game-page.ts:258-262` calls it the moment the
runtime reports `ROUND_FINISHED`. That is why nothing on the game page has been
allowed to finish a round — `handoff/next.md` §0a. Decision 4 is the answer.

**The two existing stylesheets share no colour.** Neither `agent-card.css` nor
`service-window.css` declares a single `--vg-*` of its own: the custom
properties are lengths, durations and curves written from a DOM-free module at
runtime, and every colour is a literal. So "reuse their variables, no new
colours" cannot mean reading a colour variable — there is none. Decision 6 says
what it does mean here, and how it is checked.

## Goals / Non-Goals

**Goals.** The bought report on screen, rendered safely from untrusted markdown.
A proof block in which nothing is invented. The real JSON file saved. A round
that ends when the player says so, and only then.

**Non-Goals.** Past reports. Any change to the server, the agent or
`shared-types`. Any change to `round-runtime`. Any new dependency. Any payment
from a test.

## Decisions

### 1. The markdown renderer is ours, and it builds nodes rather than HTML

**Considered: `markdown-it` with `DOMPurify`.** `markdown-it` is the obvious
parser, and `DOMPurify` the obvious sanitiser. Rejected, for three reasons that
are about this brief rather than about the libraries.

`markdown-it` renders to an **HTML string**. Using it the ordinary way means
`innerHTML` with report content and then trusting a sanitiser to have removed
everything dangerous from it — which is exactly what decision 3 of the brief
forbids, and it makes the safety of the panel a property of two dependencies
agreeing with each other rather than something this repo can assert. Walking
`markdown-it`'s token stream into nodes instead would be safe, but the stream
still carries `html_block` and `html_inline` tokens that have to be dropped
deliberately, so the dangerous case is still present and merely handled.

And the subset is eight constructs: headings, paragraphs, unordered and ordered
lists, tables, inline code, fenced code and bold/italic. A line-based block
parser and one inline pass over that is small, and it is small in the direction
that matters: **there is no code path in it that produces markup, so there is
nothing to sanitise.**

So: `delivery-panel-markdown.ts`, in two halves that are tested separately. A
DOM-free parser turning text into plain tokens, and a builder turning tokens
into nodes with `document.createElement` and `textContent` only. **Links and
images become their own text**, as the brief requires — which means the renderer
never produces a URL at all, so there is no `javascript:` question to get wrong
and no image that could fetch anything. Raw HTML is never parsed: `<script>` in
a report is text in a paragraph.

The guard is a source test over the whole `ui` layer: no `innerHTML`,
`outerHTML`, `insertAdjacentHTML`, `document.write`, `DOMParser` or
`createContextualFragment` anywhere in it. It matches on the property and method
names rather than on prose, which is the trap `service-window` hit — a source
test that greps for a word finds the word in a comment.

### 2. The report's text arrives through a port, as a value

`web/src/services/report-text.ts` does one `GET` of a view handle under
`AbortSignal.timeout`, as every other port does, and answers
`{markdown}` or `{failed: reason}` — never throwing, so "Couldn't load" is a
state the panel can be given in a test rather than an exception it has to catch.
It follows `web/src/services/delivery.ts`'s shape rather than inventing one, and
reuses `serverUrl()` and `SERVER_TIMEOUT_MS` from
`web/src/services/server-url.ts`.

It also refuses a handle that is not an absolute `http(s)` URL on the configured
server's own origin. The handles come from our own server today, so this guards
nothing that has gone wrong — it is there because the panel's input is a string
that arrived over the network, and fetching wherever it points is a decision
nobody made on purpose.

### 3. Where each proof value comes from, exactly

| line                      | source                                                                 |
| ------------------------- | ---------------------------------------------------------------------- |
| "Paid 0.25 EUDemo"        | `order.amount`, with the asset from `findService(order.service)?.price` |
| the transaction           | `order.receiptRef`, shortened 6 + 4                                    |
| **View payment ↗**        | `explorerTransactionUrl(order.receiptRef)` from `ui/explorer-link.ts`   |
| "Delivered by Agent #…"   | the verification result's `tokenId`, the same value the card's title uses |
| the order reference       | `order.orderRef`                                                       |
| Download, and the report  | `deliveries()[order.orderRef]` — `downloadHandle` and `viewHandle`     |

Two of those are choices rather than lookups.

**The asset is not on the order.** `Order.amount` is branded text and carries no
asset (`web/src/game/order-book.ts:39`); `'EUDemo'` lives on the service's
price. Reading it from the service the order names keeps the panel from being a
fifth place the asset is written down — `handoff/obligations.md` already counts
four copies of the price.

**The agent id is the verdict's, not the agent's claim.** A card reads
`result.tokenId` and `agent-card-verdict.ts` is forbidden by a source test from
reading the role at all. The panel takes the same value from the same place, so
"Delivered by Agent #1309" and the card's "Agent #1309" cannot disagree. Using
`Agent.claimedTokenId` would be the claim rather than the registry's answer, and
on a villain those differ — which is the whole game.

**A missing value hides its line.** The transaction is `string | null` in
practice, the service lookup can miss, and a verdict can be absent. None of
those is filled in with a dash or a placeholder; the line is not drawn.

### 4. Finish round, and why the reset problem does not arise

`handoff/next.md` §0a records the hazard: a finish calls `flow.reset()`, which
hides the open card on the same tick, and a player who had just paid would lose
"Paid · report delivered" — the only thing on screen saying their money bought
something — before reading it.

Three things together answer it, and **`flow.reset()` is not weakened**:

1. **Finish round is only reachable from inside the panel**, which only opens
   after the report has arrived and only because the player pressed Open report.
   By the time a finish is possible the player has the proof and the report in
   front of them, so the card's one line is no longer the only account of the
   payment. This is the brief's decision 6 and it is the substance of the fix.
2. **The panel owns its content.** It is handed a resolved snapshot — the proof
   values and the two handles — when it opens, and the rendered report is its
   own nodes. It reads nothing from the card, the flow or the runtime after
   that, so `flow.reset()` clearing every card phase cannot blank it.
3. **The order of the finish is stated rather than left to chance.** The page
   asks `runtime.endRound()` first. Ending is all-or-none
   (`openspec/specs/round-runtime/spec.md:151`), so if it is refused nothing has
   changed and **the panel stays open and says so**; if it is accepted, the
   existing subscriber at `game-page.ts:242-263` does what it already does —
   `flow.reset()`, the cast sent home, the gate back to `'free'` — and the panel
   closes after. The card disappearing is then exactly what the player pressed
   for.

So the page gains one `endRound` call and the subscriber keeps its existing
guards, including `if (cast.length === 0) return`. Nothing else on the page may
end a round, and a source test says so.

### 5. Download is a link the server names, not a blob

The server already sends
`content-disposition: attachment; filename="voxel-guard-report-<ref>.json"`
with the JSON (`server/src/delivery.ts:151-163`). So Download is an anchor
whose `href` is the order's `downloadHandle`, and the save is the server's
header doing its job — the same thing the harness relies on at
`round-page.ts:683-690`.

Two things are deliberately **not** done. There is no `download` attribute: it
is ignored cross-origin, so it would do nothing while reading as though it were
what saves the file. And there is no `fetch` into a `Blob` with
`URL.createObjectURL`: that would need the server to expose
`content-disposition` through CORS, and the filename would then be ours rather
than the server's, which contradicts the brief's "named by the server".

"Downloaded ✓" for 1500 ms is a timer the panel owns and clears when it is
disposed, as the card's blink and button timers already are.

### 6. "No new colours" means no new hex literal, and it is checked

Since neither existing stylesheet has a colour variable to reuse, the panel
follows the pattern that is actually in force: its own figures live in
`delivery-panel-maths.ts` and reach `delivery-panel.css` as `--vg-dp-*`
properties written on open, and the stylesheet declares none of them itself.
Where the brief says "as the agent card" — corner radius, border, background,
the PAID pill's green, the button styles — the panel uses the same literals
`agent-card.css` uses.

The guard is a source test that pulls every `#rrggbb` and `rgb(...)` literal out
of `delivery-panel.css` and fails on any one that does not already appear in
`agent-card.css` or `service-window.css`. That is checkable, unlike "reuse the
variables", and it is the claim the brief's decision 9 is actually making.

The 900 px breakpoint cannot be a variable, because a `@media` query cannot read
`var()` — the same hole `service-window` found at 760 px. Its literal is pinned
to the module by a test instead.

### 7. The panel is told what to show; it does not go and find out

The panel's constructor takes a snapshot and three ports — read the report, open
the panel's own close, and finish the round — and nothing else. It imports no
runtime, no services and no scene. That is what lets the brief's whole states
table, the proof view model and the renderer be probed without a browser, and it
is the lesson `agent-card-payment` paid for: the decision that hid both of
`agent-card`'s by-hand bugs was the one written into the page instead of into a
module.

## Risks / Trade-offs

- **An own renderer is code we maintain.** The trade is deliberate: eight
  constructs, no markup-producing path, and a subset the brief fixes. If the
  agent's report ever needs a construct outside it, that construct arrives as
  plain text rather than as a hole — the parser's default is a paragraph.
- **The report fetch depends on `WEB_ORIGIN` matching the browser's origin
  exactly.** `http://localhost:5173` and `http://127.0.0.1:5173` are different
  origins and the server grants CORS to one string. This is already true of the
  harness; the by-hand section is where it shows up, and the panel's
  couldn't-load state is the honest reading of it rather than a crash.
- **The panel reads a snapshot, so it does not follow a later change.** If the
  order's delivery were re-asked for while the panel was open, the panel would
  still be showing what it was given. Accepted: the panel only opens for a
  delivered report, and Try again inside it re-reads the view handle rather than
  re-asking for the delivery.

## Open Questions

- **Does Copy need a fallback?** `navigator.clipboard.writeText` needs a secure
  context; `127.0.0.1` is one, so it works in the dev browser. Whether a failure
  should say so, or silently select the text instead, is left to the task — the
  brief says only "with a Copy button".
- **Nothing here settles the favicon**, which `handoff/next.md` still carries as
  a decision rather than a task, and which must not be invented.
