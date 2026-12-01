# Spec Delta

## ADDED Requirements

### Requirement: A real delivery can be switched on, and only over a real payment

The harness SHALL offer a switch between the stood-in delivery and the real
one. Because a real delivery exists only for an order that was really bought,
switching the real delivery on SHALL switch the real payment on with it, and
switching the real payment off SHALL switch the real delivery off with it.

#### Scenario: Turning the real delivery on

- **WHEN** the real delivery is switched on
- **THEN** the real payment is on as well, and the round buys for real before it
  delivers

#### Scenario: Turning the real payment off

- **WHEN** the real payment is switched off
- **THEN** the real delivery is off too, rather than left asking the server
  about an order nothing bought

#### Scenario: Staying with the stand-in

- **WHEN** neither switch is touched
- **THEN** the stood-in delivery answers, and no server is needed to play a
  round

### Requirement: A delivered report can be viewed and downloaded from the page

For an order the runtime reports as delivered, the harness SHALL offer a way to
view the report and a way to download it. The readable form SHALL be shown as
the text it is, unrendered, and the download SHALL be the browser's own, so
what is proven is the handle rather than a copy of it. Neither SHALL be offered
for an order the runtime does not report as delivered.

#### Scenario: Viewing a delivered report

- **GIVEN** an order the runtime reports as delivered
- **WHEN** it is asked to be viewed
- **THEN** the report's readable text appears on the page, exactly as it was
  served

#### Scenario: Downloading a delivered report

- **GIVEN** an order the runtime reports as delivered
- **WHEN** it is asked to be downloaded
- **THEN** the browser saves the file the handle points at, rather than the page
  assembling one

#### Scenario: An order that has not been delivered

- **WHEN** an order that is unpaid, paid and awaiting delivery, or failed is
  looked at
- **THEN** neither a view nor a download is offered for it

#### Scenario: A delivery that failed

- **GIVEN** an order whose delivery failed
- **WHEN** the page is read
- **THEN** it says the delivery failed and why, and still offers to try again
