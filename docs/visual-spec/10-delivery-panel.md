# 10 · Delivery panel

Where the bought report arrives. After a paid round, the player opens the report on screen, reads it, downloads it,
and sees its proof: the payment on chain, the agent that delivered it, and the order. Then the player finishes the
round. This is the payoff moment of the video.

Delivery itself already works (`/delivery` → view path and download path; `GET /delivery/view` is markdown,
`GET /delivery/download` is the JSON file). The agent card already follows delivery ("Paid · getting your report…",
"Paid · report delivered", "Paid · the report hasn't arrived yet." with Try again). This change adds the panel and
the way to finish a round.

## Scope of this change

- An **Open report** button on the paid card once the report is delivered.
- The delivery panel: header, proof block, the report rendered safely, Download, Finish round, close.
- **Finish round**: ends the round on the game page for the first time, without hiding anything before the player
  asks.

Out of scope: a list of past reports (latest only), wallet connect (08), the age lock (11), any server change.

## Decisions (final)

1. **The panel opens only when the player asks.** Delivery never pops a panel over the scene. The paid card's
   delivered state gains **Open report**; pressing it opens the panel. The player stays in control.
2. **Latest report only.** The panel shows the report of this round's order. Past reports are out of scope.
3. **The report is untrusted text and is rendered safely.** It comes from the agent and may contain an AI-written
   summary. It is rendered from markdown into DOM nodes with a small safe subset: headings, paragraphs, lists,
   tables, inline code and code blocks, bold and italic. **No raw HTML, no images, no scripts, and links shown as
   plain text.** Never `innerHTML` with report content. The "In short (AI-written)" heading stays visible exactly as
   the agent labels it.
4. **Proof block, all real.** "Paid 0.25 EUDemo" (the order's own amount), the transaction shortened to the first 6
   and last 4 characters with **View payment ↗** (the explorer helper from 07b), "Delivered by Agent #1309" (the
   paid agent's id), and the order reference with a Copy button. Nothing invented; a missing value hides its line.
5. **Download is the real JSON file**, through the existing download path, named by the server. The button briefly
   reads "Downloaded ✓" (1500 ms).
6. **Finish round lives in the panel**, below the report. It closes the panel, ends the round (the runtime's
   `endRound`), sends the remaining robots home together, clears the card, and frees the gate for a new round.
   Nothing else ends a round. It never hides the paid card before the player has pressed it.
7. **Closing is not finishing.** × and Escape close the panel only; the round, the robots and the paid card stay,
   and Open report opens it again.
8. **Focus**: on open, focus moves to the panel's heading; Tab stays inside the panel while it's open; on close it
   returns to Open report.
9. **Look: reuse what exists.** The panel uses the same CSS variables as the agent card and the service window (no
   new colours). Meta and proof lines in JetBrains Mono; the report body in Inter for reading.

## Values (proposed)

| Item                              | Value                                                                                                             |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Position                          | right side, fixed; 24 px from the top and right; bottom kept 140 px clear (roadmap and caption bars)              |
| Width                             | 440 px; on screens under 900 px wide, full width minus 16 px each side                                            |
| Height                            | from 24 px below the top to 140 px above the bottom; the report body scrolls, header and buttons stay             |
| Open                              | slide in from the right by 24 px and fade in, 220 ms, `cubic-bezier(0.2, 0.8, 0.2, 1)`                            |
| Close                             | fade out 150 ms                                                                                                   |
| Reduced motion                    | no slide, no fade                                                                                                 |
| Corner radius, border, background | as the agent card                                                                                                 |
| Padding                           | 20 px                                                                                                             |
| Header                            | "Market data report" (the chosen service's name), Inter 600 18 px; DELIVERED pill, green, as the card's PAID pill |
| Proof lines                       | JetBrains Mono 12 px, muted label then value                                                                      |
| Report body                       | Inter 400 14 px, line height 1.55; headings 600; tables with 1 px muted rules; code in JetBrains Mono 12 px       |
| Buttons                           | Download report (.json) · Finish round (primary) · × at top right; styles as the card's buttons                   |

## States

| State             | Shows                                                                     | Buttons                                  |
| ----------------- | ------------------------------------------------------------------------- | ---------------------------------------- |
| **Loading**       | header, proof block, "Loading your report…" with the blinking dot         | Download, Finish round, ×                |
| **Showing**       | header, proof block, the rendered report                                  | Download, Finish round, ×                |
| **Couldn't load** | header, proof block, "We couldn't load the report. Your payment is safe." | **Try again**, Download, Finish round, × |
| **Downloaded**    | as showing; the Download button reads "Downloaded ✓" for 1500 ms          | as showing                               |

Payment pending and delivery failed stay on the agent card (07b); the panel only opens for a delivered report.

## Requirements (new capability delivery-panel; MODIFIED on agent-card and round-runtime where they exist)

### Requirement: Open on request

The paid card SHALL offer Open report once the report is delivered, and the panel SHALL open only when the player
presses it.

#### Scenario: Report delivered

- WHEN the paid card reads "Paid · report delivered"
- THEN it shows Open report, and no panel opens by itself

#### Scenario: Open the report

- WHEN the player presses Open report
- THEN the panel slides in on the right with the header, the proof block and the report, and focus moves to its
  heading

### Requirement: Safe report rendering

The report SHALL be rendered from markdown as DOM nodes using only the safe subset, with no raw HTML, images, scripts
or live links.

#### Scenario: Hostile report

- WHEN the report contains raw HTML, a script tag, an image or a link
- THEN the HTML and script appear as plain text or not at all, no image loads, the link is plain text, and nothing
  runs

#### Scenario: AI summary label

- WHEN the report has the "In short (AI-written)" section
- THEN its heading is shown exactly as written

### Requirement: Real proof

The proof block SHALL show the order's real amount, transaction, agent id and order reference, and hide any line
whose value is missing.

#### Scenario: Proof of the paid round

- WHEN the panel opens for a paid order
- THEN it shows "Paid 0.25 EUDemo", the shortened transaction with View payment ↗ to ccdexplorer.io testnet,
  "Delivered by Agent #1309" and the order reference with Copy

### Requirement: Download

Download SHALL fetch the real JSON file through the existing download path.

#### Scenario: Download the report

- WHEN the player presses Download report (.json)
- THEN the browser saves the server's JSON file, and the button reads "Downloaded ✓" for 1500 ms

### Requirement: Finish round only on request

The round SHALL end only when the player presses Finish round in the panel.

#### Scenario: Finish

- WHEN the player presses Finish round
- THEN the panel closes, the remaining robots walk home together, the card is gone, and clicking the gate starts a
  new round

#### Scenario: Close is not finish

- WHEN the player presses × or Escape on the panel
- THEN the panel closes, the robots and the paid card stay, and Open report opens it again

### Requirement: Couldn't load

If the report view can't be loaded, the panel SHALL say so without suggesting the payment failed, and offer Try again.

#### Scenario: View fails

- WHEN loading the report fails
- THEN the panel reads "We couldn't load the report. Your payment is safe." with Try again

## Tests without a browser (none of them pay)

- The markdown renderer: each element of the subset; raw HTML, `<script>`, `<img>`, links, `javascript:` text and
  very long lines all end as plain text with nothing executable; never uses `innerHTML`.
- The proof view model: shortening (6 + 4), missing lines hidden, the explorer link from the 07b helper only.
- The panel's states and buttons for each row of the table; the Downloaded timer.
- Finish round: ends the round once, robots leave together, card cleared, gate free; × and Escape only close.
- The real round runtime with stand-in ports: pay → delivered → Open report → Finish round → a new round can start.

## How to check the rebuild (by hand) — spends 0.25 EUDemo

Three processes running (server, web, agent). One paid round, as in 07b.

1. Verify and pay the legit agent. The card reads "Paid · report delivered" with **Open report**. No panel opens by
   itself.
2. Press Open report: the panel slides in on the right. Proof block: Paid 0.25 EUDemo, the shortened transaction with
   View payment ↗ (opens the real one), Delivered by Agent #1309, the order reference (Copy works).
3. The report reads cleanly: headings, figures, tables; the AI-written section labelled as such if present.
4. Download report (.json) saves the file; the button reads "Downloaded ✓".
5. × closes the panel; the robots and the card stay; Open report brings it back. Escape does the same.
6. Finish round: the panel closes, the robots walk home, the gate is free. Click the gate → a new round starts (this
   also settles the "second round" check owed from 07b if you pay again).
