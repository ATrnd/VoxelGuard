# Spec Delta

## MODIFIED Requirements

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

### Requirement: The payment texts have one home

Every payment and delivery line, pill and button label the card can show SHALL
come from the same module the card's other figures come from, and SHALL be
written nowhere else.

#### Scenario: No payment text is written twice

- **WHEN** the card's modules and stylesheet are read
- **THEN** every payment and delivery line, pill and button label comes from
  that one module, and none of those texts appears anywhere else
