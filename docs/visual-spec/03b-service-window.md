# 03b · Service window — build brief

Status: approved 2026-12-06. Source for the change that adds the new capability `service-window`: the modal that opens
when the player clicks the free torii gate and lists the services. It builds on the gate's "gate clicked" event
(`03-torii-gate.md`). Values were measured from (React); this codebase is plain TypeScript and
CSS, so everything below describes the rendered result.

Files that come with this brief:

- `docs/visual-spec/img/03b-window-open.png`, `03b-tile-hover.png`, `03b-tile-focus.png`,
  `03b-tile-coming-soon.png`, `03b-window-narrow.png` (1440 × 900, one at 900 × 900, pixel ratio 1).
- `docs/visual-spec/data/service-age.svg service-data.svg service-product.svg service-travel.svg`: the four service icons (24-unit line drawings).

## Scope of this change

In: the backdrop, the window, its header and close button, the four service cards and their states, closing, keyboard
and focus, and the "service chosen" and "not available yet" events. Not in this change: the round flow that a chosen
service starts (agents, verification, payment), the caption bar and activity log that will show messages, the avatar
and notices, the age-verification flow on the locked card (spec 11).

## Decisions (final)

1. **Only look C** ("techy") is built. Looks A and B are dropped.
2. **Which services work.** Only the **Market data report** is available: it is the one real service, sold by agent 1309. **Product order**, **Age-restricted shop** and **Travel booking** show as coming soon. (The prototype marks
   Product order available; here nothing behind it exists, so it would be a dead end.)
3. **Price and agent count come from the game's own service data**, never typed into the window. The window formats
   whatever the data says ("from {price} EUDemo", "{N} agents available" / "1 agent available"). The prototype's
   0.01 EUDemo and its counts are mock values and are not copied.
4. **The age-restricted shop** keeps the coming-soon look in this change, with its padlocked ID-card icon. The age lock,
   its badge and the prove-your-age flow arrive with spec 11.
5. **No exit animation**: the window and backdrop disappear at once.
6. **Focus on open goes to the window itself**, with no ring, because the window is opened with the mouse (the gate is
   in the canvas). The first Tab then goes to the first card. A ring on a mouse open reads as a selection and confuses
   newcomers.
7. **Outside close needs a full click on the backdrop**: the press and the release both land outside the window. A drag
   that starts outside no longer closes it.
8. **Coming-soon cards keep their amber border on hover**, with no green glow (the prototype's green glow there was an
   unintended cascade). They are `aria-disabled="true"` but stay clickable so they can say "Not available yet."
9. **The "Coming soon" pill uses weight 600** (the loaded Inter weights are 400 and 600).
10. **Events cross as plain values.** Choosing an available card emits "service chosen" with its id; a coming-soon card
    emits "not available" with its name. Until the round flow and the caption bar exist, the page only logs them, and
    the gate stays free. The portal turning amber belongs to the round-flow change.
11. **Fonts are self-hosted**: JetBrains Mono 400 and 700, Inter 400 and 600, from the official open-licence releases.
    No font CDN.
12. **The bottom 140 px stay free** even though the avatar is not built yet, so the layout doesn't move when it arrives.
13. **The window's numbers live in one DOM-free TypeScript module** (width 860, the 92 % cap, edges 16 and 140, dim
    0.6, entrance 220 ms and its curve, scale 0.96, the 760 px breakpoint, the 140 ms card transition). The tests read
    them from there, and the stylesheet receives them as CSS variables set from that module, so the CSS can't drift
    from what the tests check. The same approach as the grid's maths module.
14. **While the window is open the gate counts as not free for hover**: its hover light and pointer cursor stay off.

## Values

### Opening and closing

| Item            | Value                                                                                                                                              |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Opens on        | "gate clicked" while the gate is free                                                                                                              |
| Backdrop        | covers the whole window; **rgba(3, 5, 9, 0.6)**; backdrop blur **2 px** (not animated); fades in from alpha 0 over **220 ms ease-out**; z-index 40 |
| Backdrop layout | grid, window centred; padding **16 px** top and sides, **140 px** bottom                                                                           |
| Window entrance | from opacity 0, scale **0.96**, 8 px lower → opacity 1, scale 1, over **220 ms cubic-bezier(0.2, 0.8, 0.2, 1)**                                    |
| Exit            | none: removed at once (decision 5)                                                                                                                 |
| Reduced motion  | under `prefers-reduced-motion: reduce`, every animation runs in 1 ms                                                                               |
| Close           | the × button; a full click on the backdrop (decision 7); Esc (default prevented). Each returns the gate to free                                    |
| While open      | the camera can't orbit, zoom or pan (the backdrop takes the pointer); the gate hover light stays off; the portal stays green                       |

### Layout (1440 × 900)

| Item                   | Value                                                                                                                                                    |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Width                  | **min(860 px, 92 %)** of the padded area → 860 px at 1440 wide                                                                                           |
| Height                 | from the content; max = the padded area (viewport − 156 px); scrolls inside itself when taller                                                           |
| Measured at 1440 × 900 | 860 × ≈ 558 px, x 290–1150, y ≈ 109–667                                                                                                                  |
| Padding                | 24 px 28 px 26 px                                                                                                                                        |
| Border                 | 1 px rgba(62, 224, 122, 0.45)                                                                                                                            |
| Radius                 | 12 px                                                                                                                                                    |
| Shadow                 | `0 0 0 1px rgba(62,224,122,.15), 0 0 40px rgba(62,224,122,.18), 0 30px 80px rgba(0,0,0,.6)`                                                              |
| Background             | #0b1016 with a 24 × 24 px grid of 1 px lines in rgba(62, 224, 122, 0.05), both directions                                                                |
| Text colour            | #f4f7fa                                                                                                                                                  |
| Header                 | flex row, items at the top, gap 16 px, 18 px below; title and subline on the left, close button on the right                                             |
| Grid                   | 2 columns (1fr 1fr), gap 14 px, rows stretch to equal height                                                                                             |
| Narrow                 | at **≤ 760 px** wide the grid becomes 1 column. At 900 px wide the window is ≈ 799 px, still 2 × 2; the facts row may cut its last item with an ellipsis |

### Typography

Families: **mono** = 'JetBrains Mono', ui-monospace, monospace; **sans** = 'Inter', system-ui, -apple-system,
'Segoe UI', Roboto, sans-serif.

| Text                     | Family                   | Size       | Weight | Line height | Letter spacing | Colour                                        | Case                      |
| ------------------------ | ------------------------ | ---------- | ------ | ----------- | -------------- | --------------------------------------------- | ------------------------- |
| Title "Choose a service" | mono                     | 28 px      | 700    | 1.15        | 0.08em         | #3ee07a, glow `0 0 14px rgba(62,224,122,.45)` | upper                     |
| Subline                  | sans                     | 16 px      | 400    | 1.5         | —              | #b4bec9                                       | —                         |
| Card name                | mono                     | 15 px      | 700    | 1.25        | 0.04em         | #f4f7fa                                       | upper, one line, ellipsis |
| Card description         | sans                     | 15 px      | 400    | 1.45        | —              | #d3dbe3                                       | —                         |
| Facts: "from", delivery  | sans                     | 13 px      | 400    | 1.45        | —              | #a9b5c1                                       | —                         |
| Facts: price figure      | mono                     | 12 px      | 700    | 1.45        | —              | #f4f7fa                                       | —                         |
| Facts: agents            | mono number + sans label | 12 / 13 px | 400    | 1.45        | —              | #3ee07a                                       | —                         |
| "Coming soon" pill       | sans                     | 11 px      | 600    | 1.45        | 0.06em         | #f5b041                                       | upper                     |

Subline text: "Agents step out of the gate to offer it. Your agent checks them before you pay."

### Cards, in order (2 × 2, row 1 then row 2)

| Position    | Icon                               | Name                | Description                                           | Facts row                                            | Available |
| ----------- | ---------------------------------- | ------------------- | ----------------------------------------------------- | ---------------------------------------------------- | --------- |
| Row 1 left  | data (report sheet, rising line)   | Market data report  | A JSON report of today's prices, delivered instantly. | from {price} EUDemo · Instant · {N} agents available | **yes**   |
| Row 1 right | product (isometric parcel)         | Product order       | A physical item, shipped to you.                      | Coming soon · Ships in 3 days                        | no        |
| Row 2 left  | age (ID card with a small padlock) | Age-restricted shop | Buy age-restricted goods, 18+ verified privately.     | Coming soon · Unlocks with the gatekeeper            | no        |
| Row 2 right | travel (train front)               | Travel booking      | An agent books your train or hotel.                   | Coming soon · Bookings open later                    | no        |

- Card rows: icon, name, description, facts (`auto auto 1fr auto`), row gap 8 px. The description always reserves two
  lines (min-height 2 × 1.45 em) so the facts rows line up across a row.
- Facts row: 10 px above it, a 1 px rgba(62, 224, 122, 0.18) line; items in a nowrap row, gap 14 px; the last item
  pushed right, cut with an ellipsis if tight.
- Icons: inline 24 × 24 line drawings from `03b-icons.svg`, no fill, stroke 1.6, round caps and joins, current text
  colour, drawn at **34 px**, hidden from screen readers.
- Accessible name: "{name}. {description} From {price}, {delivery}, {N} agents available." or
  "{name}. {description} Coming soon."

### Card look and states

| State                | Look                                                                                                                                                                                                                                                                                         |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Normal               | padding 16 px 18 px; border 1 px rgba(62, 224, 122, 0.35); radius 8 px; background rgba(10, 16, 22, 0.92); `inset 0 0 18px rgba(62,224,122,.06)`; faint scanlines `repeating-linear-gradient(0deg, rgba(255,255,255,.025) 0 1px, transparent 1px 3px)` over the card, not taking the pointer |
| Icon tile            | 52 × 52 px, radius 12 px, background rgba(62, 224, 122, 0.12), border 1 px rgba(62, 224, 122, 0.35), glow `0 0 16px rgba(62,224,122,.35), inset 0 0 12px rgba(62,224,122,.15)`; icon #3ee07a with `drop-shadow(0 0 6px rgba(62,224,122,.7))`                                                 |
| Hovered (available)  | border #3ee07a; shadow `0 0 0 1px #3ee07a, 0 0 22px rgba(62,224,122,.35), inset 0 0 22px rgba(62,224,122,.1)`                                                                                                                                                                                |
| Pressed              | moves down 1 px                                                                                                                                                                                                                                                                              |
| Focused (keyboard)   | outline 3 px solid #3ee07a, offset 3 px (focus-visible only)                                                                                                                                                                                                                                 |
| Transition           | border colour, background, shadow, transform: 140 ms ease                                                                                                                                                                                                                                    |
| Coming soon          | border rgba(245, 176, 65, 0.3); icon, name and description at opacity 0.6; icon tile grey: icon #9fabb7, background rgba(255, 255, 255, 0.05), border #2a3642, no glow, no drop-shadow; the amber pill first in the facts row                                                                |
| Coming soon, hovered | **amber border stays, no green glow** (decision 8); pressed still moves down 1 px                                                                                                                                                                                                            |
| Pill                 | amber text, 1 px border in the text colour, fully rounded, padding 0 8 px                                                                                                                                                                                                                    |

### Close button

36 × 36 px, transparent, 1 px #2a3642 border, radius 8 px, × icon 18 px (stroke 1.8) in #b4bec9; hover: icon #ffffff,
border #5b6b7b, no transition; focus: 3 px solid #3ee07a outline, 3 px offset. Accessible name "Close without choosing".

### Keyboard and focus

| Item           | Value                                                                                                                                                                                                                                                                                                               |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Roles          | window: `dialog`, `aria-modal="true"`, labelled by the title, described by the subline, tabindex −1, no outline                                                                                                                                                                                                     |
| Focus on open  | the window itself (decision 6); first Tab goes to the first card                                                                                                                                                                                                                                                    |
| Tab order      | **Market data report → Product order → Age-restricted shop → Travel booking → close button → back to Market data report**; Shift+Tab goes the reverse way. The focus trap enforces this order explicitly: the close button sits earlier in the page than the cards, so the browser's own order would reach it first |
| Enter / Space  | native button activation                                                                                                                                                                                                                                                                                            |
| Esc            | closes without choosing                                                                                                                                                                                                                                                                                             |
| Focus on close | back to whatever had focus before opening                                                                                                                                                                                                                                                                           |

### Messages and events

| Action                      | Event                                        | Text (for the later caption bar and activity log) |
| --------------------------- | -------------------------------------------- | ------------------------------------------------- |
| Open                        | —                                            | "You opened the gate. Choose a service."          |
| Close without choosing      | —                                            | "Closed without choosing a service."              |
| Choose an available card    | "service chosen" + id; window closes at once | "You asked for: {name}. Looking for agents…"      |
| Activate a coming-soon card | "not available" + name; window stays open    | "{name}: Not available yet." (a warning)          |

## Requirements (new capability service-window)

### Requirement: Opening from the gate

A "gate clicked" while the gate is free SHALL open the service window centred over a dimmed, slightly blurred scene,
fading and scaling in over 220 ms, with focus on the window itself.

#### Scenario: Gate free

- WHEN the player clicks the free gate
- THEN the scene dims and blurs, the window grows in from just below its final place to full size within about a fifth
  of a second, as in 03b-window-open.png, and no card shows a focus ring

#### Scenario: Gate busy

- WHEN the gate is not free
- THEN no click opens the window

### Requirement: Backdrop

While the window is open, the rest of the screen SHALL be covered by a dark translucent, slightly blurred layer that
takes the pointer, and the bottom 140 pixels SHALL stay free of the window.

#### Scenario: The scene is blocked

- WHEN the player drags or scrolls over the dimmed scene
- THEN the camera does not orbit or zoom, the gate hover light stays off, and the portal stays green

#### Scenario: Space kept at the bottom

- WHEN the window is open at any window size
- THEN the window never covers the bottom 140 pixels of the screen

### Requirement: Closing

The player SHALL be able to close the window without choosing by the close button, by a full click outside the window
or by Esc, each returning the gate to free, with the window and dim disappearing at once.

#### Scenario: Close button

- WHEN the player activates the × button
- THEN the window and dim disappear at once and the gate is free and hoverable again

#### Scenario: Click outside

- WHEN the player presses and releases on the dimmed area outside the window
- THEN the window closes in the same way

#### Scenario: Drag that starts outside

- WHEN the player presses outside the window and releases inside it, or the reverse
- THEN the window stays open

#### Scenario: Esc

- WHEN the player presses Esc while the window is open
- THEN the window closes in the same way

### Requirement: Service cards

The window SHALL show the title, subline and four cards in a two-by-two grid with the content, order, sizes and colours
in this brief, the Market data report available and the other three coming soon.

#### Scenario: Card content

- WHEN the window is open
- THEN the Market data report card shows its green icon tile, upper-case name, two-line description, "from" price and
  delivery note, and green agent count, all taken from the game's service data, and the cards' bottom rows line up

#### Scenario: Hovered card

- WHEN the pointer is over the available card
- THEN its border turns full green and a soft green glow appears around and inside it within 140 ms, as in
  03b-tile-hover.png, and it moves down by one pixel while pressed

#### Scenario: Keyboard-focused card

- WHEN a card receives focus from the keyboard
- THEN a 3 px green ring appears 3 px outside its border, as in 03b-tile-focus.png

#### Scenario: Narrow window

- WHEN the browser window is about 900 pixels wide
- THEN the window shrinks to fit, the grid stays two by two, and a long last item in a facts row is cut with an
  ellipsis, as in 03b-window-narrow.png
- AND at 760 pixels wide or less the cards stack in one column

#### Scenario: Taller than the space

- WHEN the window's content is taller than the screen minus the kept-free bottom area
- THEN the window scrolls inside itself

### Requirement: Choosing a service

Activating the available card SHALL close the window at once and report "service chosen" with that service's id.

#### Scenario: Pick the available service

- WHEN the player clicks the Market data report card, or presses Enter or Space on it
- THEN the window and dim disappear and "service chosen" is reported once with its id

### Requirement: Coming-soon cards

Services that aren't available SHALL look muted with an amber border and an amber "Coming soon" pill, stay focusable,
be marked as disabled for assistive technology, and on activation keep the window open and report that the service is
not available yet.

#### Scenario: Muted look

- WHEN the window is open
- THEN the three coming-soon cards show grey icon tiles, faded name and description, an amber outline and an amber
  "COMING SOON" pill at the bottom left, with their note at the bottom right

#### Scenario: Hover on a coming-soon card

- WHEN the pointer is over a coming-soon card
- THEN its border stays amber and no green glow appears

#### Scenario: Activating a coming-soon card

- WHEN the player clicks or presses Enter on a coming-soon card
- THEN the window stays open and "not available" is reported with the card's name

#### Scenario: Age-restricted shop

- WHEN the window is open
- THEN the age-restricted shop card shows an ID card with a small padlock as its icon and says it unlocks with the
  gatekeeper

### Requirement: Keyboard use

The window SHALL be fully usable from the keyboard: Tab and Shift+Tab cycle through the close button and the four
cards without leaving the window, Enter or Space activates, and Esc closes.

#### Scenario: Tab cycling

- WHEN the player presses Tab repeatedly after opening
- THEN focus goes to the first card, then through the cards in reading order, then the close button, then back to the
  first card, never reaching anything behind the dim

#### Scenario: Focus after closing

- WHEN the window closes
- THEN focus returns to where it was before the window opened

## Tests without a browser

- Card order, names, descriptions, delivery notes, availability (only Market data report available).
- Price and count formatting from the service data: "from {price} EUDemo" from atomic units at 6 decimals with
  trailing zeros trimmed to at least 2 decimals; "N agents available" / "1 agent available".
- Accessible names of the cards and the close button; dialog role, modal, labelled and described; coming-soon cards
  `aria-disabled="true"`.
- Event and text: "service chosen" + id; "not available" + name and "{name}: Not available yet.".
- Open / close transitions: free → open on "gate clicked"; open → free on close, Esc, full outside click; a drag that
  starts outside does not close; no open while busy.
- Constants: width 860, bottom 140, edge 16, dim 0.6, entrance 220 ms, scale 0.96, breakpoint 760, card transition 140 ms.
- Focus: on the window at open; first Tab to the first card; order cards → close → first card, and the reverse with
  Shift+Tab; restore on close.
- The CSS takes every number above from the same module the tests read (decision 13); a test fails if the stylesheet
  types one of them itself.

## How to check the rebuild (by hand)

At 1440 × 900, pixel ratio 1, start pose, gate free; open the window by clicking the gate. The screenshots were taken at
the prototype's pose and with its avatar and side panels, which aren't built here: compare the window, not what's
behind it.

1. **Placement and size.** 860 px wide, centred (left edge at x 290), about 558 px tall from y ≈ 109; nothing in the
   bottom 140 px. Compare `03b-window-open.png` (ignore its focus ring on the first card; decision 6).
2. **Type and colour.** Green upper-case glowing title, grey subline, white upper-case card names, grey descriptions,
   green agent count right-aligned, amber pills on the three coming-soon cards.
3. **States.** Hover the Market data report: green edge and glow (`03b-tile-hover.png`). Tab once: ring on the first
   card; Tab again: ring on Product order (`03b-tile-focus.png`). Hover a coming-soon card: amber stays, no green glow.
   Click Age-restricted shop: the window stays; the console logs "not available".
4. **Closing and the camera.** Drag and scroll over the dim: nothing moves. Esc closes; reopen and click outside;
   reopen, press outside and release inside: stays open; × closes. Each close leaves the gate free and hoverable.
   Choose the Market data report: the window disappears and the console logs "service chosen".
5. **Narrow.** At 900 × 900 the window is about 799 px wide and still 2 × 2 (`03b-window-narrow.png`); below 760 px
   the cards stack.
