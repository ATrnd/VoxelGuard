# Spec Delta

## MODIFIED Requirements

### Requirement: The harness opens only when it is asked for

In development the harness SHALL load only when the person at the browser asks
for it, by a marker in the address. It SHALL have a page of its own, which is
not the root URL and which shows nothing of the game, and without the marker
that page SHALL stay empty. The harness SHALL place itself in its own area of
that page and SHALL NOT replace or decorate anything else on it.

#### Scenario: An ordinary development page

- **GIVEN** the web app running in development
- **WHEN** the harness page is opened without the marker
- **THEN** the harness does not appear and the page is empty

#### Scenario: Asking for the harness

- **GIVEN** the web app running in development
- **WHEN** the harness page is opened with the marker in the address
- **THEN** the harness appears in its own area, on a page with nothing else on
  it

#### Scenario: The marker is not a way in from the game

- **GIVEN** the root URL, which opens the game page
- **WHEN** it is opened with the marker in the address
- **THEN** the game page appears as it always does, and the harness does not

#### Scenario: Somebody opening it for the first time

- **GIVEN** a developer who has never seen the harness
- **WHEN** they read the development README
- **THEN** it names the address that opens the harness and says what the harness
  is for and what it is not
