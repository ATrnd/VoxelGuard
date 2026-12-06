# 07 · Agent card — build brief

Status: approved 2026-12-06, decisions confirmed by the owner before building. Source for the change that adds the new
capability `agent-card`: the panel that opens beside a robot when the player selects it, shows what can be known about
the agent, runs its real verification, offers payment and lets the player send it away. Values were measured from (React); this codebase is plain TypeScript and CSS, so everything below describes the rendered
result. here every agent, check and price is real.

Files that come with this brief: `docs/visual-spec/img/07-card-opened.png`, `07-card-verifying.png`,
`07-card-passed.png`, `07-card-villain-caught.png`, `07-card-paying.png`, `07-card-paid.png`, `07-card-edge.png`,
`07-game-front-pose.png` (1440 × 900, pixel ratio 1). They show the prototype's mock content and its role leaks:
compare the look, not the words.

## Scope of this change

In: the card (DOM, CSS, placement beside its robot), its states, the Verify action wired to the game's **real**
verification, the verdict reaching the robots (agents capability), the Send away action, and the "pay requested"
event. Not in this change: wiring payment to a real transaction (the next change; until then Pay only emits "pay
requested", which the page logs), the delivery panel, the caption bar, the roadmap bar.

## Decisions (final)

1. **Nothing on the card may reveal a role before the verdict.** Before it, every card shows the same things for
   every agent: a neutral title **"Agent"** with its slot position in words ("left", "centre", "right"), the chosen
   service ("Market data report"), **that agent's own offer price** (see decision 14), the silver mark chip, the
   UNVERIFIED pill, "Verify before you pay." and the buttons. **No name, no agent id, no claims line** until the
   verdict. Root classes, data attributes and accessible names must not differ by role either.

   **Amended 2026-12-06 by decision 14.** This decision originally read "the catalogue price ('0.25 EUDemo')" and
   listed the price among the things that may not differ. The price is now a deliberate tell, so it is excluded from
   the sameness guarantee and from the "no offer text" ban. Everything else in this decision stands unchanged.

2. **The verdict reveals who it is.** Passed: title **"Agent #{id}"**, sub line **"Listed in the Agent Registry"**, a
   green VERIFIED pill and a gold chip. Failed, disguised (its Agent Card doesn't hash to its on-chain record): title
   **Impostor**, sub line **"Claims to be #{id}"**, a red FAILED pill, red chip and border. Failed, claims nothing
   (not in the registry): **Unknown agent**, "not in the Agent Registry", red FAILED pill, red chip and border. **No glitch or shake**: the
   card switches at once, like the robots (decision 2 of 05).

   **Amended 2026-12-06: there is no registry name, so the title is the id.** This decision asked for "the registry
   name and id". `check_badge` returns `badge_valid`, `checks`, `issues`, `token_id`, `token_address`, `agent_uri`,
   `card_sha256` and an `on_chain` block — **no name anywhere**, and the Agent Card document's body is never fetched
   (only its SHA-256 is compared). A name has no source; finding one would be a decision, not a task, and it is
   recorded as owed in `docs/handoff/obligations.md`.

   **Amended again 2026-12-06: the claim moved from the title to the sub line.** This decision first read "the claimed
   identity struck through, then **Impostor**". The title is now **Impostor** alone and the sub line reads **"Claims to
   be #1484"** — the same fact said in words rather than in styling, which a screen reader can also read. The
   strike-through is gone, and so is the title's second piece. A passed card gains the sub line **"Listed in the Agent
   Registry"** in place of the bare id, because the id is already in its title. **The accessible name follows the
   title**: "Agent #1309", "Impostor" or "Unknown agent" after a verdict, and "Agent, {position}" before one.

3. **Unavailable is its own state, never a verdict.** If the check couldn't be completed: a muted **CHECK UNAVAILABLE**
   pill, the silver chip stays, the reason "We couldn't reach the chain to check this agent. Nothing was decided.",
   and a **Try again** button that runs the check again. Nothing is revealed.
4. **Checks appear with the verdict, not one by one.** The real check returns its result at once, so the card shows
   "Checking on chain…" with a blinking dot until the result arrives, held for **at least 1200 ms** so the moment is
   readable and so the time taken never hints at the role. Then the check rows appear together with the verdict.
5. **The check rows show the real verification.** Report which checks the real result contains and map them onto the
   four rows: Listed in the Agent Registry · Owner's identity verified · Agent Card matches the chain · Agent is
   active. If the real result has more checks, each row passes only if all its checks pass, and a line under the rows
   reads "{N} of {M} checks passed". Rows not reached read "not checked". Each passed row with an explorer link keeps
   it (a real explorer URL, never a placeholder).

   **Answered 2026-12-06.** The registry reports seven booleans for a healthy badge, and the four rows take all seven:
   Registry ← `on_chain_agent_found` · Owner's identity ← `badge_present`, `badge_well_formed` · Agent Card matches
   the chain ← `has_agent_uri`, `card_fetched`, `hash_matches_on_chain` · Active ← `status_active`.
   (`badge_embedding` is the string `"extension"`, not a check, and is dropped.) **No explorer link is drawn**: the
   repo holds one explorer shape, `https://ccdexplorer.io/testnet/transaction/<transaction>`, and a verification
   submits no transaction — so there is nothing to address, and "never a placeholder" is honoured by drawing none.
   Owed, in `docs/handoff/obligations.md`.

   **Where this and the screenshots disagree, the answer wins.** `07-card-villain-caught.png` blanks the rows after
   the failing one, because that is what the prototype's mock did. The real answer for a caught villain carries all
   seven checks with only the hash failing, so "Agent is active" shows **passed**. This decision's own first sentence
   is what settles it.

6. **× only hides the card. Sending away is its own button**: **Send away**, offered in arrived, passed, failed,
   refused, unavailable and paid. Not while checking or paying. A sent-away robot walks back into the portal (05).
   An agent never leaves because the player clicked elsewhere or closed the card.
7. **Escape hides the card**, like ×. Clicking empty space does nothing.
8. **Closing or sending away clears the selection** and its green ring.
9. **Payment pending is its own state**: when a payment was sent but not confirmed, an amber **PAYMENT PENDING** pill,
   "Payment sent, waiting for the chain to confirm it." and a **Check again** button. Wired with the payment change;
   built and tested here.
10. **Follow easing is time-based**: each frame `k = 1 − 0.75^(dt / 16.67 ms)`, so it feels the same at any refresh
    rate. Reduced motion: no easing, the card jumps to its target.
11. **One font, as in the prototype**: the whole card in JetBrains Mono (already self-hosted).
12. **Small fixes**: a payment error's own trailing full stop is removed before ". You can try again."; each check row
    carries its state in words for screen readers ("passed", "failed", "not checked", "checking"); when a focused
    button removes itself, focus moves to the card, not the page body; the blink keyframes are defined with the card.
13. **One card at most**, always for the selected agent. Selecting another robot moves the same card to it with no new
    fade.
14. **Each agent offers its own price, and the villain undercuts.** Added 2026-12-06, and it **amends decision 1**.
    The legit agent's offer is the chosen service's own price, read from the game's service data so a card and the
    service window can never disagree about what the real thing costs. The villain asks **0.10 EUDemo** and the
    stranger **0.25 EUDemo**, both their own data. So the cheap one is visible before anybody verifies anything: the
    price is a **tell**, not a leak, and an undercut is the oldest lure there is.

    **Still never a role check.** The offer is attached to an agent when the cast is formed — the one place a kind is
    known, and where it is already dropped afterwards — and read off the agent from then on, exactly as its claimed
    token is. Nothing downstream asks what kind an agent is in order to price it, and no on-chain record is asked for
    a price at all. The stranger's 0.25 is deliberately its own figure rather than the catalogue's, so its quote does
    not follow a change to the real price.

## Values

### Placement (pure maths; pin by tests)

The card attaches to its robot's anchor: the robot's x and z at a **fixed height of 82 voxels (13.12 units)** above the
floor, 22 voxels above the quest marker; the robot's bob is not included, so the card never bobs. Project it to the
canvas in CSS pixels; the anchor is on screen only if the robot is visible, in front of the camera and inside the canvas.

`placeCard(anchor, size, viewport, margin 16, gap 14, avoid rects)`, with `clamp(v, lo, hi) = min(max(v, lo), max(lo, hi))`:

1. `inside = onScreen && 0 ≤ x ≤ vw && 0 ≤ y ≤ vh`.
2. `ax = clamp(x, m, vw − m)`, `ay = clamp(y, m, vh − m)`.
3. Above: `y = ay − gap − h`; if `y < m`, below: `y = ay + gap`.
4. `x = clamp(ax − w/2, m, vw − m − w)`.
5. For each avoid rect r in order: skip unless the card overlaps r grown by m; else if `r.y − m − h ≥ m`,
   `y = min(y, r.y − m − h)`; else if `r.x + r.w + m + w ≤ vw − m`, `x = r.x + r.w + m`; else `x = max(m, r.x − m − w)`.
6. `x = clamp(x, m, vw − m − w)`, `y = clamp(y, m, vh − m − h)`.
7. Tail: `t = ax − x`; shown only if `inside`, the card still touches the gap line within 2 px, and `12 ≤ t ≤ w − 12`.
8. Output `{x, y, side, tailX, pinned: !inside}`.

Test cases (card 300 × 200, viewport 1280 × 720): anchor (640, 400) → x 490, y 186, above, tail 150 · (640, 100) →
below, y 114, tail 150 · (1270, 400) → x 964, no tail · (60, 400) → x 16, tail 44 · (2000, 300, off screen) → pinned,
x 964, y 86, no tail · (400, 700) with avoid {16, 540, 830, 164} → y 324, no tail.

| Item               | Value                                                                                                                             |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| Written each frame | `transform: translate3d(x, y, 0)` (1 decimal), `data-side`, `data-tail`, `--cui-tail-x` (tail x corrected for the eased position) |
| Easing             | decision 10; **snap** instead on first placement, a new card, a missing anchor, a size change, or a jump over **120 px**          |
| Hidden             | `visibility: hidden` until the first placement, and when there is no anchor                                                       |
| Z-order            | above the game's HUD panels, below every window and the service window and their backdrops                                        |

### Box and look

| Item                | Value                                                                                                                                                                                                                 |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Width               | **300 px**, border-box; height from the content                                                                                                                                                                       |
| Panel               | background rgba(11, 14, 20, 0.9), border 1 px #1f2a33, radius 6 px, padding 12 px, shadow `0 8px 24px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.04)`, `backdrop-filter: blur(4px)`; pointer events on        |
| Entrance            | `opacity 0 → 1`, **180 ms ease-out**; never a moving entrance (the transform belongs to the follow)                                                                                                                   |
| Exit                | none: removed at once                                                                                                                                                                                                 |
| Border after a fail | rgba(255, 90, 90, 0.55)                                                                                                                                                                                               |
| Tail                | 12 × 12 px square rotated 45°, `margin-left: -6px`, fill #0b0e14, border 1 px #1f2a33; above: `bottom: -7px`, top and left borders off; below: `top: -7px`, bottom and right borders off; hidden with `data-tail="0"` |
| Font                | 'JetBrains Mono', ui-monospace, monospace; 13 px, line height 1.45, colour #e6edf3, antialiased                                                                                                                       |

| Element                                              | Size / weight                                       | Colour                                                                                                                                           | Other                                                                                                                                            |
| ---------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Title                                                | 15 px / 700                                         | #e6edf3                                                                                                                                          | wraps anywhere; one piece of text, carrying `data-kind` of neutral, named, impostor or unknown                                                   |
| Sub line (id or position)                            | 11 px / 400                                         | #8b95a1                                                                                                                                          |                                                                                                                                                  |
| Pill                                                 | 11 px / 700, 0.08em, upper case                     | amber #f5b041, green #3ee07a, red #ff5a5a, muted #8b95a1                                                                                         | border 1 px currentColor, radius 999 px, padding 0 7 px                                                                                          |
| Section label                                        | 11 px / 700, 0.1em, upper case                      | #8b95a1                                                                                                                                          | margin 4 px 0                                                                                                                                    |
| Facts (`dt` / `dd`)                                  | 13 px                                               | #8b95a1 / #e6edf3                                                                                                                                | grid `auto 1fr`, gap 2 px 10 px                                                                                                                  |
| Hint                                                 | 11 px                                               | #f5b041                                                                                                                                          | margin-top 8 px                                                                                                                                  |
| Check row                                            | 13 px; icon box 16 × 16                             | pass: icon #3ee07a · fail: row #ff5a5a · checking: row #f5b041, dot blinks 0.8 s steps(1) · not checked: #8b95a1 with note "not checked" (11 px) | flex, gap 6 px; rows gap 3 px; appear with `opacity 0, translateX(-6px) → none` over 300 ms                                                      |
| Reason box                                           | 13 px                                               | #e6edf3 on rgba(255, 90, 90, 0.12)                                                                                                               | left bar 2 px #ff5a5a, padding 6 px 8 px, radius 2 px                                                                                            |
| Pay step                                             | 13 px                                               | #f5b041                                                                                                                                          |                                                                                                                                                  |
| Done line                                            | 13 px / 700                                         | #3ee07a                                                                                                                                          |                                                                                                                                                  |
| Mark chip                                            | 10 × 10, rotated 45°, radius 2 px, margin-top 7 px  | silver #c0c7d0 (glow 6 px) · gold #f2c94c (glow 8 px) · red #ff5a5a (glow 8 px)                                                                  |                                                                                                                                                  |
| Button                                               | 13 px / 700                                         | #0b0e14 on #3ee07a, border 1 px #3ee07a                                                                                                          | radius 4 px, padding 6 px 12 px; hover brightness 1.12; pressed down 1 px; 120 ms; disabled: #8b95a1 on transparent, border #1f2a33, not-allowed |
| Secondary button (Send away, Try again, Check again) | 13 px / 700                                         | #e6edf3 on transparent, border 1 px #1f2a33                                                                                                      | same shape; hover border #8b95a1                                                                                                                 |
| Close ×                                              | 24 × 24, icon stroke 1.8                            | #8b95a1, hover #e6edf3 on rgba(255,255,255,0.06)                                                                                                 | radius 4 px                                                                                                                                      |
| Focus ring                                           | outline 2 px solid #3ee07a, offset 2 px             |                                                                                                                                                  |                                                                                                                                                  |
| Actions row                                          | flex, gap 8 px, margin-top 10 px; hidden when empty |                                                                                                                                                  |                                                                                                                                                  |

Icons (inline SVG, 16-unit viewBox, 1 em, no fill, stroke currentColor, round caps and joins, hidden from screen
readers): tick `M3 8.5l3 3 7-7` (stroke 2) · cross `M4 4l8 8M12 4l-8 8` (stroke 2) · dot `circle 8 8 r 2` filled ·
link `M9 3h4v4M13 3L7 9M11 10v3H3V5h3` (stroke 1.6) · close as cross (stroke 1.8).

Reduced motion: every animation and transition 1 ms; no follow easing.

### States

| State                      | Pill                     | Title / sub line                                | Chip   | Body                                                                                                                                   | Buttons                                     |
| -------------------------- | ------------------------ | ----------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| **Arrived**                | UNVERIFIED, amber        | "Agent" / "{left\|centre\|right}"               | silver | label "Offers"; Service: Market data report · Price: that agent's own offer (decision 14); hint "Verify before you pay."               | **Verify**, Send away                       |
| **Checking**               | CHECKING, amber          | same                                            | silver | label "Checking on chain"; one amber row with a blinking dot: "Checking the agent's record…" (at least 1200 ms)                        | none                                        |
| **Unavailable**            | CHECK UNAVAILABLE, muted | same                                            | silver | reason "We couldn't reach the chain to check this agent. Nothing was decided."                                                         | **Try again**, Send away                    |
| **Passed**                 | VERIFIED, green          | "Agent #{id}" / "Listed in the Agent Registry"  | gold   | label "Checks"; four rows passed (with explorer links where real); "{N} of {M} checks passed" if more than four; facts Service · Price | **Pay 0.25 EUDemo**, Send away              |
| **Failed, disguised**      | FAILED, red              | **Impostor** / "Claims to be #{id}"             | red    | rows with the failing one red, later ones "not checked"; reason "Its Agent Card doesn't match its record on the chain."                | Pay disabled + "payment blocked", Send away |
| **Failed, claims nothing** | FAILED, red              | **Unknown agent** / "not in the Agent Registry" | red    | first row red, others "not checked"; reason "This agent isn't in the Agent Registry, so nobody vouches for it."                        | Pay disabled + "payment blocked", Send away |
| **Refused**                | REFUSED, red             | as failed                                       | red    | as failed                                                                                                                              | as failed                                   |
| **Paying**                 | PAYING, amber            | as passed                                       | gold   | rows, facts, "Paying {price} · waiting for the chain…" with a blinking dot — see 07b decision 1                                        | **Paying…** disabled                        |
| **Payment pending**        | PAYMENT PENDING, amber   | as passed                                       | gold   | rows, facts, "Payment sent, waiting for the chain to confirm it.", View payment ↗                                                      | **Check again**                             |
| **Payment unsure**         | PAYMENT PENDING, amber   | as passed                                       | gold   | rows, facts, "{reason}. Check again before paying again." — the answer cannot say whether value moved                                  | **Check again**                             |
| **Payment failed**         | VERIFIED, green          | as passed                                       | gold   | rows, facts, reason "Payment failed: {error}. You can try again."                                                                      | **Retry · 0.25 EUDemo**, Send away          |
| **Paid · delivering**      | PAID, green              | as passed                                       | gold   | rows, facts, "Paid · getting your report…" with a blinking dot, View payment ↗                                                         | Send away                                   |
| **Paid · delivered**       | PAID, green              | as passed                                       | gold   | rows, facts, "Paid · report delivered", View payment ↗                                                                                 | Send away                                   |
| **Paid · delivery failed** | PAID, green              | as passed                                       | gold   | rows, facts, "Paid · the report hasn't arrived yet.", View payment ↗ — the pill stays PAID                                             | **Try again**, Send away                    |
| **Sent away**              | —                        | —                                               | —      | no card                                                                                                                                | —                                           |

Every state also has the × (hides). The failed → refused step follows the game's existing timing (1200 ms). The "Pay"
label uses the same price format as the service window.

**The payment rows above are 07b's, and `docs/visual-spec/07b-payment.md` is their authority.** This brief used to
promise three pay step texts — "requesting the invoice…", "signing…", "confirming on chain…" — and said the payment
change would map the real steps onto them. **There are no real steps to map, so they were removed rather than built:**
`POST /pay` is one call that answers once the server has run the whole x402 round trip and read the chain, and nothing
reports progress through it. Animating three texts on a timer would have been a lie about what the software knows. See
07b decision 1.

Send away is not offered while a payment is paying, pending or unsure — the "not while busy" rule, extended, so a
player cannot walk away from money in flight.

### Keyboard and names

| Item           | Value                                                                                                      |
| -------------- | ---------------------------------------------------------------------------------------------------------- |
| Card           | `role="dialog"`, not modal, named "Agent, {left\|centre\|right}" before the verdict and by its title after |
| Tab order      | ×, explorer links in row order, then the action buttons in order; disabled buttons skipped                 |
| Escape         | hides the card (decision 7)                                                                                |
| Failure reason | announced once (`role="alert"`)                                                                            |
| Check rows     | state in words for screen readers (decision 12)                                                            |
| Focus          | not moved into the card on open; when a focused button removes itself, focus goes to the card              |

## Requirements (new capability agent-card; plus ADDED to agents where the verdict reaches the robots)

### Requirement: Opening on selection

Selecting an agent that has arrived SHALL open its card beside its robot, already in place, fading in over 180 ms.

#### Scenario: Click a robot or its marker

- WHEN the player clicks a standing robot or its "!" with less than 6 CSS pixels of travel during a round
- THEN its card appears beside it on the next frame and fades in, as in 07-card-opened.png (compare the look only)

#### Scenario: Robots still arriving

- WHEN the player clicks a robot before every agent has arrived
- THEN no card opens

#### Scenario: Select another robot

- WHEN a card is open and the player selects another standing robot
- THEN the same card switches to that agent and jumps to its robot without easing and without fading again

### Requirement: Following the robot

The card SHALL stay attached to its robot's anchor every frame using the placement rule and test cases in this brief:
above with a tail, below when there is no room, at least 16 px inside every edge, out of HUD panels, pinned without a
tail when the robot is off screen, eased with the time-based factor except for snaps.

#### Scenario: Placement cases

- WHEN the placement rule is given the six test cases in this brief
- THEN it returns exactly the positions, sides and tails listed

#### Scenario: Robot bobs

- WHEN the robot floats up and down
- THEN the card does not move

#### Scenario: Same feel at any refresh rate

- WHEN the target moves by less than 120 px at 60 Hz and at 120 Hz
- THEN the card closes the same share of the gap in the same time

### Requirement: No role clues before the verdict

Until an agent's verification has finished, its card SHALL show and contain exactly the same things for every agent
apart from its position word: no name, id, claims or offer text, the same silver chip, pill, price, classes, data
attributes and accessible name pattern.

#### Scenario: Three cards side by side

- WHEN the stranger, the legit agent and the villain have arrived and none is verified
- THEN their cards read "Agent", their position, "Market data report", their own offer price, UNVERIFIED, with
  silver chips, and differ in nothing else — in what is shown or in the DOM — but the price (decision 14)

#### Scenario: Checking takes the same time

- WHEN any agent is being checked
- THEN the card shows "Checking on chain…" for at least 1200 ms and no row turns red or green before the verdict

### Requirement: Verify

The Verify button SHALL run the game's real verification of that agent, and its result SHALL reach both the card and
the robot (05: the robot's look and marker change at once).

#### Scenario: Legit agent passes

- WHEN the player presses Verify on the legit agent and its check passes
- THEN after the checking state the card shows "Agent #{id}", "Listed in the Agent Registry", VERIFIED, a gold chip,
  the passed rows and
  "Pay 0.25 EUDemo", and its robot turns to the verified look with a gold marker, as in 07-card-passed.png

#### Scenario: Villain caught

- WHEN the player verifies the villain and its Agent Card doesn't match the chain
- THEN the card shows Impostor, "Claims to be #{id}", FAILED, a red chip and border, the failing row,
  the reason and a disabled Pay with "payment blocked", at once with no glitch, and its robot turns to the villain
  look with a red marker, as in 07-card-villain-caught.png

#### Scenario: Stranger fails

- WHEN the player verifies the stranger, which is not in the registry
- THEN the card shows Unknown agent, "not in the Agent Registry", FAILED and the reason, and its robot stays grey
  with a red marker

#### Scenario: Check unavailable

- WHEN the check can't be completed
- THEN the card shows CHECK UNAVAILABLE, keeps the silver chip, reveals nothing, and offers Try again; the robot
  doesn't change

#### Scenario: Refused

- WHEN 1200 ms have passed since a failure
- THEN the pill reads REFUSED and nothing else changes

### Requirement: Pay button

A Pay button labelled with the price SHALL be enabled only after a pass in this round; after a fail it SHALL be shown
disabled beside "payment blocked". In this change, pressing Pay reports "pay requested" with the agent's id.

#### Scenario: Pay after a pass

- WHEN the player presses Pay on a passed agent, at that agent's own price
- THEN "pay requested" is reported once with that agent's id

#### Scenario: No pay after a fail

- WHEN an agent has failed or been refused
- THEN its Pay button is disabled with the tooltip "Payment needs a passed verification", and nothing is reported

### Requirement: Payment states

The card SHALL show paying, payment pending, payment failed and paid exactly as in the state table, ready for the
payment change to drive them.

#### Scenario: Each payment state

- WHEN the card is given each payment state
- THEN it shows the pill, lines and buttons in the state table

### Requirement: Hide and send away

× and Escape SHALL only hide the card; the Send away button SHALL send the agent away; neither SHALL ever happen by
clicking elsewhere, and both SHALL clear the selection.

#### Scenario: Hide

- WHEN the player presses × or Escape
- THEN the card disappears, the agent stays, and the ring goes away; clicking the robot again brings the card back
  with a fade, in its current state

#### Scenario: Send away

- WHEN the player presses Send away
- THEN the card disappears and the robot glides back into the portal

#### Scenario: Not while busy

- WHEN the agent is being checked or paid
- THEN Send away is not offered

#### Scenario: Click on empty space

- WHEN the player clicks the floor or the sky
- THEN the card stays

### Requirement: Keyboard and names

The card SHALL be reachable and usable from the keyboard, with a visible focus ring, named controls and check states
in words.

#### Scenario: Tab through a passed card

- WHEN the player tabs through a passed card
- THEN focus goes to ×, each explorer link, Pay, then Send away, each with a 2 px #3ee07a ring

#### Scenario: Focus after a button removes itself

- WHEN the focused Verify or Send away button disappears through its own action
- THEN focus moves to the card or away from it cleanly, never left on a removed element

## Tests without a browser

- `placeCard`: the six cases above; tail limits; snap over 120 px; time-based easing gives the same share of the gap at
  60 Hz and 120 Hz.
- View model per state: pill text and tone, title and sub line, chip colour, body blocks, buttons and their enabled
  state, for every row of the state table.
- **Sameness:** for the three agents in arrived and checking, the view model, classes, data attributes and accessible
  name are equal apart from the position word **and the offer price** (decision 14); no name, id or claims field
  exists before the verdict; checking lasts at least 1200 ms whatever the result.
- Verdict mapping: real result → passed / failed disguised / failed claims nothing / unavailable; the four rows and
  "N of M" from the real checks; real explorer links only.
- Texts: reasons, pay steps, the payment error without a doubled full stop.
- Events: Verify runs one check per press; Pay reports "pay requested" once; Send away reports once; × and Escape
  only hide; selection and ring cleared on hide and send away.

## How to check the rebuild (by hand)

At 1440 × 900, pixel ratio 1, front start pose. Click the gate, choose the Market data report, wait for the three robots.

1. **Sameness.** Click each robot in turn: three identical cards, "Agent" with left, centre or right, Market data
   report, UNVERIFIED, silver chip. Nothing hints at who is who **except the price**: one card reads 0.10 EUDemo
   and the other two 0.25, which is decision 14 and is meant to be seen.
2. **Placement.** The card sits above its robot with the tail pointing at it, follows when you orbit, and stays 16 px
   inside the edge with no tail when the robot leaves the screen (compare `07-card-edge.png`).
3. **Verify each.** Verify all three: each shows "Checking on chain…" for at least about a second, then its verdict;
   one passes ("Agent #{id}", VERIFIED, Pay), one is caught (Impostor, FAILED, red), one is unknown (FAILED, red). Each robot
   changes at the same moment. This is real verification against the chain: it spends nothing.
4. **Pay and send away.** Pay on the passed agent logs "pay requested" (no payment yet). × hides a card and the robot
   stays; Send away sends a robot back into the portal.
5. **Keyboard.** Tab through a passed card; Escape hides it.
