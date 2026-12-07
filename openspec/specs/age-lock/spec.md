# age-lock Specification

## Purpose

The 18+ lock on the age-restricted service, and the age check behind it: what a
locked card shows and offers, when the wallet is asked to connect and when it is
never asked, which of the check's real steps are shown while it runs, what each
way of not passing says to the player, and the one thing that may unlock the
card — the server's own yes.

## Requirements

### Requirement: Locked shop card

The Age-restricted shop card SHALL show an 18+ lock and offer Prove I'm 18+, and the Market data
report SHALL stay open to everyone. The lock SHALL replace the card's coming-soon disabled look
without making the shop itself available: behind the lock the shop still says Coming soon.

#### Scenario: Open the service window

- **WHEN** the player opens the service window
- **THEN** the shop card shows the amber 18+ badge and Prove I'm 18+, and Market data report can be
  chosen as before

#### Scenario: Pressing Prove I'm 18+ opens no panel

- **WHEN** the player presses Prove I'm 18+
- **THEN** the age-check area expands inside the service window, the window stays open, and no new
  panel or screen appears

#### Scenario: Not now

- **WHEN** the player presses Not now in any state that offers it
- **THEN** the area collapses, the card is locked again, and nothing is cancelled that was already
  recorded on chain

#### Scenario: The shop is never buyable

- **WHEN** the card is unlocked
- **THEN** it still says Coming soon and no service can be chosen from it, because there is no shop
  behind it

### Requirement: Connect before proving

The age check SHALL connect the wallet first when it isn't connected, and SHALL NOT ask for a
connection at any other time. A connection SHALL be asked for before the server is asked to begin a
check, so that an unconnected wallet cannot cost an anchor.

#### Scenario: First age check

- **WHEN** the player presses Connect wallet and approves in the extension
- **THEN** the header shows the shortened account and the card offers Prove I'm 18+

#### Scenario: Page load

- **WHEN** the game page loads
- **THEN** no connection is requested

#### Scenario: Nothing else asks

- **WHEN** the player opens the service window, chooses the Market data report, verifies an agent or
  pays one
- **THEN** no connection is requested, because the wallet is asked only by the age check

#### Scenario: Already connected

- **WHEN** the wallet is already connected for this page session and the player starts another check
- **THEN** no connection is requested again and the card offers Prove I'm 18+ directly

#### Scenario: A blocked connection spends nothing

- **WHEN** the connection is declined, unanswered, or refused because a wallet window is already
  open
- **THEN** no check is begun and nothing is recorded on chain

### Requirement: Real waiting steps

While proving, the card SHALL show the age-check flow's real current step and nothing invented. A
step the flow does not report SHALL NOT be shown, and nothing SHALL stand in for progress the flow
has not reported.

#### Scenario: Recording on chain

- **WHEN** the flow is recording the request on chain
- **THEN** the card says so and that it takes several seconds

#### Scenario: Each reported step

- **WHEN** the flow reports preparing, connecting, waiting for the wallet or checking
- **THEN** the card shows that step's own sentence with the blinking dot and no buttons

#### Scenario: No invented progress

- **WHEN** a step is taking a long time
- **THEN** the card still shows that step, with no progress bar, no countdown and no step the flow
  did not report

### Requirement: Unlocked only on the server's yes

The card SHALL show unlocked only after the server's check passes, with a link to the transaction the
passed outcome carries — the request anchor, which SHALL NOT be described as the audit anchor. The
page SHALL NOT decide an unlock itself, SHALL NOT remember one across a reload, and SHALL show
locked for any answer it cannot read as a pass. The audit anchor's transaction SHALL NOT be sent to
the browser.

#### Scenario: Proof accepted

- **WHEN** the player approves the proof in the wallet and the server's check passes
- **THEN** the card shows UNLOCKED · 18+ VERIFIED, "Age proven · request recorded on chain", View
  record ↗ to the real transaction, and Coming soon

#### Scenario: The anchor is named for what it is

- **WHEN** the unlocked card is read
- **THEN** nothing on it calls the transaction an audit anchor or a proof of the audit record, and
  the words audit anchor appear nowhere

#### Scenario: The link is built by the explorer helper

- **WHEN** the unlocked card shows its transaction
- **THEN** the address is built by the one explorer helper from the whole hash, shown shortened, and
  opened in a new tab without granting it access to this page

#### Scenario: No transaction, no link

- **WHEN** a pass carries no readable transaction
- **THEN** the card unlocks and shows no link, rather than showing a link to nothing

#### Scenario: Reload

- **WHEN** the player reloads the page after unlocking
- **THEN** the card is locked again and no connection is requested on load

#### Scenario: An answer that is not a pass never unlocks

- **WHEN** the server answers anything the page cannot read as a pass
- **THEN** the card stays locked

### Requirement: Plain messages, outage is not a no

Each non-success answer SHALL show its own plain message from decision 5 of
`docs/visual-spec/11-age-lock.md`, and an outage SHALL never read as a refusal or a failure. Every
real answer the wallet or the age check can give SHALL map to exactly one state and one message, and
Try again SHALL be offered only where trying again can help.

#### Scenario: Server unavailable

- **WHEN** the server or the chain can't complete the check
- **THEN** the card reads "We couldn't complete the check. Nothing was decided." with Try again, and
  stays locked

#### Scenario: No extension

- **WHEN** the wallet extension isn't installed
- **THEN** the card says to install Concordium Wallet for Web and try again, with a link to its
  official store page

#### Scenario: An extension that cannot answer

- **WHEN** the installed extension cannot answer this kind of request
- **THEN** the card says to update Concordium Wallet for Web and try again

#### Scenario: Another wallet window is open

- **WHEN** the extension already has a window open and will take no new prompt
- **THEN** the card says to close the open wallet window and try again, and nothing in the message
  says anything about the player's age

#### Scenario: The wallet does not connect

- **WHEN** the connection is declined or not answered
- **THEN** the card reads "The wallet didn't connect. Nothing was shared." and nothing in the
  message says anything about the player's age

#### Scenario: No proof shared

- **WHEN** the player declines the proof in the wallet, or the wallet does not answer the request
- **THEN** the card reads "Your wallet didn't share a proof, so the shop stays locked. Nothing was
  shared."

#### Scenario: The proof did not hold

- **WHEN** the server judges a shared proof and it does not pass the 18+ check
- **THEN** the card reads "The proof your wallet shared didn't pass the 18+ check, so the shop stays
  locked. It held no birthdate or other detail."
- **AND** Try again is not offered, because the same proof will not read differently

#### Scenario: An outage never reads as a refusal

- **WHEN** the answer is that the server could not be reached, could not be read, refused to begin,
  or reported the check unavailable
- **THEN** the message is the one that says nothing was decided, and never one that says the player
  or their wallet refused

#### Scenario: No answer is shown as failed

- **WHEN** any non-success answer is shown
- **THEN** the word failed appears nowhere on the card

### Requirement: The connected badge

Once the wallet is connected the service window's header SHALL show the account shortened to its
first four and last four characters, and SHALL keep showing it for the rest of the page session.

#### Scenario: Connected

- **WHEN** the wallet connects
- **THEN** the header shows the shortened account, first four and last four characters

#### Scenario: Not connected

- **WHEN** the wallet has not been connected
- **THEN** the header shows no badge and no account

#### Scenario: It stays for the session

- **WHEN** the player closes and reopens the window, or finishes a round
- **THEN** the badge is still there, because the connection is the page session's

#### Scenario: The whole account is never shown

- **WHEN** the badge is shown
- **THEN** only the shortened form appears, and the full account appears nowhere on the page

### Requirement: The age lock's texts and figures have one home

Every text and every figure this capability shows SHALL be declared in one module, and the card SHALL
NOT contain a text or a figure of its own. The lock SHALL introduce no colour that the service
window's, the agent card's and the delivery panel's stylesheets do not already use.

#### Scenario: One home for the texts

- **WHEN** the card's texts are read out of the built nodes
- **THEN** each one is the string the texts module declares, and no second copy exists in the
  renderer or the stylesheet

#### Scenario: No new colour

- **WHEN** the age lock's stylesheet is read
- **THEN** every colour literal in it already appears in `service-window.css`, `agent-card.css` or
  `delivery-panel.css`

#### Scenario: The figures reach the stylesheet as properties

- **WHEN** the card is drawn
- **THEN** each figure arrives as a custom property written from the figures module, the stylesheet
  declares none of its own, and the two lists agree in both directions
