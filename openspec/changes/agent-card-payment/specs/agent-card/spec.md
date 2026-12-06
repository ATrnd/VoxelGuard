# Spec Delta

## MODIFIED Requirements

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
player presses Send away. Neither SHALL ever happen because the player clicked
elsewhere. Both SHALL clear the selection and its ring.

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

## ADDED Requirements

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
got to, and SHALL never say or imply that the payment failed.

#### Scenario: The report is on its way

- **WHEN** the delivery has been asked for and not yet arrived
- **THEN** the card reads "Paid · getting your report…" with a blinking dot

#### Scenario: The report arrived

- **WHEN** the delivery arrives
- **THEN** the card reads "Paid · report delivered"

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

Every payment line, pill and button label the card can show SHALL come from the
same module the card's other figures come from, and SHALL be written nowhere
else.

#### Scenario: No payment text is written twice

- **WHEN** the card's modules and stylesheet are read
- **THEN** every payment line, pill and button label comes from that one module,
  and none of those texts appears anywhere else
