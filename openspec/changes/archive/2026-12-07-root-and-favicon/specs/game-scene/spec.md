# Spec Delta

## MODIFIED Requirements

### Requirement: A page of its own

The game page SHALL be what the root URL opens, and SHALL be a separate page
from the development harness, composed in one place that may see both the view
and the game's services, and the view SHALL NOT be able to reach a service
itself.

#### Scenario: The root URL

- **WHEN** the web app's root URL is opened, with nothing after it
- **THEN** the game page is what appears, with no filename to type and no
  redirect on the way

#### Scenario: The harness is not redressed

- **WHEN** the game page is opened
- **THEN** no harness control, log or plain-text panel is on it, and opening the
  harness page is unaffected

#### Scenario: The view cannot reach a service

- **WHEN** the scene layer is linted
- **THEN** it imports no service and no interface module, and nothing outside
  the scene and asset layers imports three

#### Scenario: The game page cannot reach the harness

- **GIVEN** the game page's composition root
- **WHEN** it tries to import the development harness
- **THEN** it is refused, and only the page that already mounts the harness may
  import it
