# delivery-panel Specification

## Purpose

The panel the bought report arrives in: how it opens, how an untrusted report is
rendered safely, what the proof of the payment behind it may say, how the file
is saved, how a round is finished, and where focus goes while it is open.

## Requirements

### Requirement: Open on request

The paid card SHALL offer Open report once the report is delivered, and the
panel SHALL open only when the player presses it.

#### Scenario: Report delivered

- **WHEN** the paid card reads "Paid · report delivered"
- **THEN** it shows Open report, and no panel opens by itself

#### Scenario: Open the report

- **WHEN** the player presses Open report
- **THEN** the panel slides in on the right with the header, the proof block and
  the report, and focus moves to its heading

### Requirement: Safe report rendering

The report SHALL be rendered from markdown as DOM nodes using only the safe
subset, with no raw HTML, images, scripts or live links.

#### Scenario: Hostile report

- **WHEN** the report contains raw HTML, a script tag, an image or a link
- **THEN** the HTML and script appear as plain text or not at all, no image
  loads, the link is plain text, and nothing runs

#### Scenario: AI summary label

- **WHEN** the report has the "In short (AI-written)" section
- **THEN** its heading is shown exactly as written

#### Scenario: The subset itself

- **WHEN** the report uses headings, paragraphs, unordered and ordered lists,
  tables, inline code, a fenced code block, bold and italic
- **THEN** each is rendered as its own nodes, and anything outside the subset
  arrives as plain text rather than being dropped

#### Scenario: No markup is ever assembled

- **WHEN** the panel's modules are read
- **THEN** none of them assigns `innerHTML` or `outerHTML`, calls
  `insertAdjacentHTML`, `document.write`, `DOMParser` or
  `createContextualFragment`, so no report content can be parsed as markup

### Requirement: Real proof

The proof block SHALL show the order's real amount, transaction, agent id and
order reference, and hide any line whose value is missing.

#### Scenario: Proof of the paid round

- **WHEN** the panel opens for a paid order
- **THEN** it shows "Paid 0.25 EUDemo", the shortened transaction with View
  payment ↗ to ccdexplorer.io testnet, "Delivered by Agent #1309" and the order
  reference with Copy

#### Scenario: A value the order does not have

- **GIVEN** an order carrying no transaction, or one whose verdict names no
  token id
- **WHEN** the proof block is built
- **THEN** that line is not drawn at all, rather than being shown empty or
  filled in with a placeholder

#### Scenario: The agent id is the registry's answer

- **WHEN** the agent id is read
- **THEN** it is the token id that agent's verification answered with, the same
  value the card's own title shows, and never the identity the agent claimed

### Requirement: Download

Download SHALL fetch the real JSON file through the existing download path.

#### Scenario: Download the report

- **WHEN** the player presses Download report (.json)
- **THEN** the browser saves the server's JSON file, and the button reads
  "Downloaded ✓" for 1500 ms

#### Scenario: The server names the file

- **WHEN** the download is examined
- **THEN** it addresses that order's own download path and names no filename of
  its own, because the server already names the file it serves

### Requirement: Finish round only on request

The round SHALL end only when the player presses Finish round in the panel.

#### Scenario: Finish

- **WHEN** the player presses Finish round
- **THEN** the panel closes, the remaining robots walk home together, the card
  is gone, and clicking the gate starts a new round

#### Scenario: Close is not finish

- **WHEN** the player presses × or Escape on the panel
- **THEN** the panel closes, the robots and the paid card stay, and Open report
  opens it again

#### Scenario: An ending that was refused

- **GIVEN** a round whose ending the rules refuse
- **WHEN** the player presses Finish round
- **THEN** nothing has changed, the panel is still open, and it reports the
  refusal rather than appearing to have finished

#### Scenario: Nothing else ends a round

- **WHEN** the game page is read
- **THEN** the panel's Finish round is the only thing that ends a round, and
  nothing clears the paid card before that press

### Requirement: Couldn't load

If the report view can't be loaded, the panel SHALL say so without suggesting
the payment failed, and offer Try again.

#### Scenario: View fails

- **WHEN** loading the report fails
- **THEN** the panel reads "We couldn't load the report. Your payment is safe."
  with Try again

#### Scenario: Trying again

- **WHEN** the player presses Try again
- **THEN** that order's report is read once more and nothing is paid for and no
  delivery is asked for again

### Requirement: Focus stays in the panel while it is open

Opening the panel SHALL move focus to its heading, Tab SHALL stay inside the
panel while it is open, and closing it SHALL return focus to Open report.

#### Scenario: Focus on open and on close

- **WHEN** the panel opens and is then closed
- **THEN** focus is on its heading while it is open, and back on Open report
  afterwards

#### Scenario: Tab does not leave

- **WHEN** the player tabs forward from the last control in the panel, or
  backward from the first
- **THEN** focus moves to the other end of the panel rather than to anything
  behind it

### Requirement: The panel's figures are pinned without a browser

Every figure and text the panel is built from SHALL come from modules with no
DOM and no rendering library, so the proof block, the state per row of the
brief's state table and the rendering of a report are all probed without a
browser. The panel's stylesheet SHALL declare none of the panel's own custom
properties itself, and SHALL introduce no colour that the agent card's or the
service window's stylesheet does not already use.

#### Scenario: The figures have one home

- **WHEN** the panel's stylesheet is read
- **THEN** it declares none of the panel's own custom properties, and every
  property the figures module exports is used

#### Scenario: Every state's view model is pinned

- **WHEN** the view model is asked for each state in the brief's state table
- **THEN** it gives that state's body and its buttons with their enabled state,
  including that only couldn't-load offers Try again and that the downloaded
  state differs from showing in the Download button's label alone

#### Scenario: No colour is invented

- **WHEN** every colour the panel's stylesheet uses is read
- **THEN** each one already appears in the agent card's or the service window's
  stylesheet

#### Scenario: The breakpoint cannot be a variable

- **WHEN** the width at which the panel stops being a fixed 440 px is read
- **THEN** it is pinned to the figures module, because a media query cannot read
  a custom property
