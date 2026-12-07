# agent-card Specification

## Purpose

The panel that opens beside a selected agent's robot: what may be known about
that agent before anybody checks, what its real verification says, and the
actions a player may take on it.

## Requirements

### Requirement: Opening on selection

Selecting an agent that has arrived SHALL open its card beside its robot,
already in place, fading in over 180 ms. At most one card SHALL exist, always
for the selected agent.

#### Scenario: Click a robot or its marker

- **WHEN** the player clicks a standing robot or its "!" with less than 6 CSS
  pixels of travel during a round
- **THEN** its card appears beside it on the next frame and fades in

#### Scenario: Robots still arriving

- **WHEN** the player clicks a robot before every agent has arrived
- **THEN** no card opens

#### Scenario: Select another robot

- **WHEN** a card is open and the player selects another standing robot
- **THEN** the same card switches to that agent and jumps to its robot without
  easing and without fading again

### Requirement: Following the robot

The card SHALL stay attached to its robot's anchor every frame: the robot's x
and z at a fixed height of 82 voxels above the floor, excluding the robot's
bob. It SHALL sit above with a tail, below when there is no room, at least
16 px inside every edge, clear of the panels it is told to avoid, and pinned
without a tail when the anchor is not on screen.

#### Scenario: Placement cases

- **GIVEN** a card of 300 × 200 in a viewport of 1280 × 720, margin 16, gap 14
- **WHEN** the placement rule is given each anchor below
- **THEN** it returns exactly these positions, sides and tails
- **AND** (640, 400) gives x 490, y 186, above, tail 150
- **AND** (640, 100) gives below, y 114, tail 150
- **AND** (1270, 400) gives x 964 and no tail
- **AND** (60, 400) gives x 16, tail 44
- **AND** (2000, 300), not on screen, gives pinned, x 964, y 86, no tail
- **AND** (400, 700) avoiding the rectangle at 16, 540, 830 × 164 gives y 324
  and no tail

#### Scenario: Robot bobs

- **WHEN** the robot floats up and down
- **THEN** the card does not move

#### Scenario: Same feel at any refresh rate

- **WHEN** the target moves by less than 120 px, once at 60 Hz and once at
  120 Hz
- **THEN** the card closes the same share of the gap in the same time

#### Scenario: A jump snaps

- **WHEN** the target moves by more than 120 px, or the card is placed for the
  first time, or it moves to another agent, or its anchor is missing, or its
  size changes
- **THEN** the card is placed at its target with no easing

### Requirement: No role clues before the verdict

Until an agent's verification has finished, its card SHALL show and contain the
same things for every agent apart from its position word and its offer price:
no name, no id, no claims line, the same chip, pill, classes, data attributes
and accessible name pattern.

#### Scenario: Three cards side by side

- **WHEN** the stranger, the legit agent and the villain have arrived and none
  is verified
- **THEN** their cards read "Agent", their position word, "Market data report",
  UNVERIFIED and a silver chip
- **AND** they differ in nothing else, shown or in the DOM, but the price

#### Scenario: Checking takes the same time

- **WHEN** any agent is being checked
- **THEN** the card shows the checking state for at least 1200 ms, whatever the
  result, and no row turns red or green before the verdict

### Requirement: Each agent offers its own price

An agent's card SHALL show that agent's own offer price, read from the agent's
own offer data and never from any role, kind or verdict. The legitimate agent's
offer SHALL be the price in the game's service data, so a card and the service
window can never disagree about what the real service costs.

#### Scenario: The legit agent quotes the catalogue

- **WHEN** the legitimate agent's card is shown
- **THEN** its price is the chosen service's own price, formatted as the service
  window formats it

#### Scenario: An undercutting offer is shown as it is

- **GIVEN** an agent whose offer data is below the catalogue price
- **WHEN** its card is shown
- **THEN** it reads that agent's own price, before and after any check

#### Scenario: No role is consulted for a price

- **WHEN** a card's price is decided
- **THEN** no role, kind or verdict is read, and no on-chain record is asked for
  a price

### Requirement: Verify runs the game's real verification

The Verify button SHALL run the game's own verification of that agent against
the chain, spending nothing, and its result SHALL reach the card and the robot
on the same frame.

#### Scenario: One check per press

- **WHEN** the player presses Verify
- **THEN** exactly one verification of that agent is run, and the button is not
  offered again while it runs

#### Scenario: Legit agent passes

- **WHEN** the player presses Verify on the legitimate agent and its check
  passes
- **THEN** after the checking state the card is titled by its token id and says
  it is listed in the registry, with VERIFIED, a gold chip, the passed rows and
  a Pay button labelled with its price
- **AND** its robot takes the verified look with a gold marker on the same frame

#### Scenario: Villain caught

- **WHEN** the player verifies an agent that claimed an identity and its check
  fails
- **THEN** the card is titled "Impostor" and says which identity it claimed,
  with FAILED, a red chip and border, the failing row, the reason "Its Agent
  Card doesn't match its record on the chain." and a disabled Pay beside
  "payment blocked", all at once
- **AND** its robot takes the villain look with a red marker on the same frame

#### Scenario: Stranger fails

- **WHEN** the player verifies an agent that claimed nothing
- **THEN** the card shows "Unknown agent", "not in the Agent Registry", FAILED
  and the reason "This agent isn't in the Agent Registry, so nobody vouches for
  it."
- **AND** its robot keeps the unverified look and its marker turns red

#### Scenario: Refused

- **WHEN** 1200 ms have passed since a failure
- **THEN** the pill reads REFUSED and nothing else changes

#### Scenario: Nothing is spent

- **WHEN** any agent is verified
- **THEN** no transaction is submitted and no EUDemo and no CCD leave any
  account

### Requirement: The verdict is read without a role

Which of the three verdict looks a card shows SHALL be decided by whether that
agent claimed an identity together with a plain pass or fail, never by a role
the verification answer also happens to carry.

#### Scenario: A claim and a verdict are enough

- **WHEN** a failed answer is turned into what the card shows
- **THEN** only the claim and the pass-or-fail decide between "Impostor" and
  "Unknown agent", and no role is read

#### Scenario: The answer's role is never consulted

- **WHEN** the module that maps an answer onto the card is read as text
- **THEN** it names no role at all

### Requirement: The check rows show the real verification

The card SHALL show four rows — "Listed in the Agent Registry", "Owner's
identity verified", "Agent Card matches the chain", "Agent is active" — each
passing only if every real check mapped to it is present and passed. A row with
no mapped check in the answer SHALL read "not checked". When the answer carries
more checks than the rows name, a line SHALL read "{N} of {M} checks passed"
over every check in the answer.

#### Scenario: A passing answer

- **GIVEN** an answer whose seven checks all passed
- **WHEN** the rows are built
- **THEN** all four rows pass and the line reads "7 of 7 checks passed"

#### Scenario: An agent that claimed nothing

- **GIVEN** an answer carrying only that the agent was not found on chain
- **WHEN** the rows are built
- **THEN** the first row fails and the other three read "not checked"

#### Scenario: A row fails when one of its checks fails

- **GIVEN** a row mapped to more than one check, one of which failed
- **WHEN** the rows are built
- **THEN** that row fails

#### Scenario: Each row says its state in words

- **WHEN** a row is read by a screen reader
- **THEN** its state is given in words as "passed", "failed", "not checked" or
  "checking"

### Requirement: An unfinished check is never a verdict

An answer that the check could not complete SHALL show its own state: a muted
CHECK UNAVAILABLE pill, the silver chip kept, the reason "We couldn't reach the
chain to check this agent. Nothing was decided." and a Try again button.
Nothing about the agent SHALL be revealed and its robot SHALL not change.

#### Scenario: The check could not be completed

- **WHEN** an agent's verification answers that it could not be completed
- **THEN** the card shows CHECK UNAVAILABLE, keeps its silver chip, reveals no
  id and no claim, and offers Try again
- **AND** the robot and its silver marker stay exactly as they were

#### Scenario: Try again runs another check

- **WHEN** the player presses Try again
- **THEN** one further verification of that agent is run

### Requirement: Pay button

A Pay button labelled with the agent's price SHALL be enabled only after that
agent passed in this round, and after a fail SHALL be shown disabled beside
"payment blocked". Pressing it SHALL start one real payment of that agent's own
offer through the round runtime, and the card SHALL show PAYING until the
runtime reports an outcome.

#### Scenario: Pay after a pass

- **WHEN** the player presses Pay on a passed agent
- **THEN** one payment of that agent's own offer is started exactly once for
  that agent, and the card shows PAYING with "Paying 0.25 EUDemo · waiting for
  the chain…" and a blinking dot
- **AND** no step beyond that is claimed, because the payment is one call that
  answers when the chain has been read

#### Scenario: A second press reports nothing more

- **WHEN** the player presses Pay twice
- **THEN** exactly one payment is started, and the button cannot be pressed
  again while it is running

#### Scenario: No pay after a fail

- **WHEN** an agent has failed or been refused
- **THEN** its Pay button is disabled with the tooltip "Payment needs a passed
  verification", and no payment is started

#### Scenario: Only the paid agent shows paying

- **GIVEN** three agents on screen and one of them being paid
- **WHEN** each card is examined
- **THEN** only the agent being paid shows PAYING, and the other two are
  unchanged

### Requirement: Payment states

The card SHALL show paying, payment pending, payment failed, payment unsure and
paid as its own states, each driven by the outcome the runtime reported, and a
payment error's own trailing full stop SHALL not be doubled.

#### Scenario: Each payment state

- **WHEN** the card is given each payment state
- **THEN** it shows that state's pill, lines and buttons, and offers Send away
  in paid but not while paying

#### Scenario: A payment error keeps one full stop

- **GIVEN** an error whose text already ends in a full stop
- **WHEN** the reason is built
- **THEN** it reads that error once, followed by " You can try again.", with no
  doubled full stop

#### Scenario: A confirmed payment

- **WHEN** the chain confirms the payment
- **THEN** the card shows the PAID pill and a link to that payment's transaction

#### Scenario: A payment that was sent and not confirmed

- **WHEN** the payment comes back pending
- **THEN** the card shows PAYMENT PENDING, "Payment sent, waiting for the chain
  to confirm it.", a link to that transaction and Check again
- **AND** pressing Check again asks only for that payment's status, pays
  nothing, and moves the card to paid, leaves it pending, or shows the failure
  the answer gives

### Requirement: Hide and send away

Closing the card SHALL only hide it, and an agent SHALL leave only when the
player presses Send away or finishes the round. Neither SHALL ever happen
because the player clicked elsewhere. Both SHALL clear the selection and its
ring.

#### Scenario: Hide

- **WHEN** the player presses × or Escape
- **THEN** the card disappears, the agent stays, and the ring goes away
- **AND** clicking that robot again brings the card back with a fade, in the
  state it was in

#### Scenario: Send away

- **WHEN** the player presses Send away
- **THEN** it is reported once for that agent, the card disappears and the robot
  glides back into the portal

#### Scenario: Not while busy

- **WHEN** the agent is being checked or paid, or its payment is unresolved
- **THEN** Send away is not offered, so the player cannot walk away from money
  in flight

#### Scenario: Click on empty space

- **WHEN** the player clicks the floor or the sky
- **THEN** the card stays and the agent stays

#### Scenario: The round finished

- **WHEN** the player finishes the round
- **THEN** the card is cleared and every remaining agent is sent home, because
  that is the action the player took
- **AND** nothing clears the card before that, so a delivered report is never
  taken off the screen unasked

### Requirement: Keyboard use and names

The card SHALL be a non-modal dialog, reachable and usable from the keyboard,
with a visible focus ring and named controls. Focus SHALL NOT be moved into the
card when it opens.

#### Scenario: Tab through a passed card

- **WHEN** the player tabs through a passed card
- **THEN** focus goes to ×, then the action buttons in order, each with a 2 px
  #3ee07a ring, and disabled buttons are skipped

#### Scenario: Named before and after a verdict

- **WHEN** the card is read by a screen reader
- **THEN** it is named "Agent, {left|centre|right}" before the verdict and by
  its own title after it

#### Scenario: A failure reason is announced once

- **WHEN** a verdict's reason appears
- **THEN** it is announced once

#### Scenario: Focus after a button removes itself

- **WHEN** the focused Verify or Send away button disappears through its own
  action
- **THEN** focus moves to the card and is never left on a removed element

### Requirement: The card's numbers are pinned without a browser

Every figure the card is built from SHALL come from one module with no DOM and
no rendering library, so the placement, the view model per state and the
mapping of a real answer onto the card are all probed without a browser. The
link to a payment's transaction SHALL be built in that same way, in one place.

#### Scenario: The figures have one home

- **WHEN** the card's stylesheet is read
- **THEN** it declares none of the card's own custom properties itself, and
  every property the module exports is used

#### Scenario: Every state's view model is pinned

- **WHEN** the view model is asked for each state in the brief's state table
- **THEN** it gives that state's pill text and tone, title, sub line, chip
  colour, body blocks, and buttons with their enabled state
- **AND** that includes every payment state, with payment unsure and payment
  failed differing in their line and their buttons

#### Scenario: The scene is not needed to place the card

- **WHEN** the placement rule is tested
- **THEN** it is given plain numbers and imports no rendering library

#### Scenario: The explorer link is built in one place

- **WHEN** that one builder is given a real-shaped transaction hash
- **THEN** it gives the testnet explorer's address for that transaction, with no
  browser involved
- **AND** given nothing, an empty value or something that is not a hash, it
  gives no link and names no other host

### Requirement: Retry is offered only when nothing can have moved

Retry SHALL be offered only for a failure that asserts no value moved. An
outcome that cannot say whether value moved SHALL offer Check again instead, and
SHALL never offer Retry.

#### Scenario: A rejected payment

- **WHEN** the payment fails because nothing was signed or the chain rejected it
- **THEN** the card reads "Payment failed: {reason}. You can try again." and
  offers Retry at that agent's price, beside Send away

#### Scenario: A payment that may have moved value

- **WHEN** the outcome cannot say whether value moved
- **THEN** the card reads "{reason}. Check again before paying again." and
  offers Check again and no Retry

#### Scenario: Retry starts one new payment

- **WHEN** the player presses Retry
- **THEN** exactly one further payment is started for that agent, under a
  reference of its own

### Requirement: The paid card follows its order's delivery

After a confirmed payment the card SHALL report where that order's delivery has
got to, and SHALL never say or imply that the payment failed. Once the delivery
has arrived the card SHALL also offer Open report, which opens the delivery
panel for that order, pays nothing and asks for no delivery.

#### Scenario: The report is on its way

- **WHEN** the delivery has been asked for and not yet arrived
- **THEN** the card reads "Paid · getting your report…" with a blinking dot
- **AND** it offers no Open report, because there is nothing to open yet

#### Scenario: The report arrived

- **WHEN** the delivery arrives
- **THEN** the card reads "Paid · report delivered" and offers Open report
- **AND** no panel opens by itself

#### Scenario: Opening the report

- **WHEN** the player presses Open report
- **THEN** it is reported once for that order, and nothing is paid for and no
  delivery is asked for again

#### Scenario: The report did not arrive

- **WHEN** the delivery fails
- **THEN** the card reads "Paid · the report hasn't arrived yet." and offers Try
  again, which asks for that order's delivery again and pays nothing
- **AND** the pill stays PAID, so nothing suggests the payment failed

### Requirement: A payment's transaction is linked to the explorer

A card showing a payment that carries a transaction SHALL offer one link to that
transaction on the Concordium testnet explorer, opened in a new tab without
granting it access to this page. A card whose outcome carries no transaction
SHALL show no link.

#### Scenario: A link on the paid and pending states

- **WHEN** the card shows paid or payment pending
- **THEN** it offers "View payment ↗" linking to that payment's transaction, and
  opening it cannot reach back into this page

#### Scenario: No transaction, no link

- **GIVEN** an outcome carrying no transaction, or a transaction that is not a
  hash
- **WHEN** the card is built
- **THEN** it shows no link at all, rather than a broken one

#### Scenario: The check rows keep no link

- **WHEN** a verified card's check rows are examined
- **THEN** none of them carries an explorer link, because a verification submits
  no transaction

### Requirement: The payment texts have one home

Every payment and delivery line, pill and button label the card can show SHALL
come from the same module the card's other figures come from, and SHALL be
written nowhere else.

#### Scenario: No payment text is written twice

- **WHEN** the card's modules and stylesheet are read
- **THEN** every payment and delivery line, pill and button label comes from
  that one module, and none of those texts appears anywhere else
