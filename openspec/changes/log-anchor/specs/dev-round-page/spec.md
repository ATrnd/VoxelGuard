# Spec Delta

## MODIFIED Requirements

### Requirement: The harness shows whether the chain is intact

The harness SHALL show the verdict of verifying the log beside the entries.
When the chain is broken it SHALL name the first broken entry and what is wrong
with it. When nothing is anchored the readout SHALL make clear that an intact
verdict means the record is consistent with itself and not that it is the
record that was written; when an anchor confirms the record the readout SHALL
say what the anchor proves instead.

#### Scenario: An intact chain

- **GIVEN** a log that has not been edited and no anchor
- **WHEN** the log readout is read
- **THEN** it reports the chain intact, how many entries it holds, and that
  intact means consistent with itself

#### Scenario: A tampered chain

- **GIVEN** a log one of whose entries was edited by hand
- **WHEN** the readout is refreshed
- **THEN** it reports the chain broken, names that entry as the first broken
  link, and says what is wrong with it

#### Scenario: The log cannot be reached

- **GIVEN** a server that is not running
- **WHEN** the log readout is refreshed
- **THEN** it says the log could not be read, and does not report a verdict

#### Scenario: An intact chain the anchor confirms

- **GIVEN** a log that has not been edited and a confirmed anchor
- **WHEN** the log readout is read
- **THEN** it reports the chain intact and no longer says that is only
  consistency with itself, because the anchor says otherwise

## ADDED Requirements

### Requirement: The harness shows the anchor's standing

The harness SHALL show the anchor's standing beside the log's verdict, in plain
text: that nothing is anchored, or the position proven with how many entries
were written after it, or that the record is contradicted, or that the anchor
could not be confirmed. It SHALL name the latest anchor's transaction, so
whoever is at the browser can look it up on the chain themselves.

#### Scenario: Nothing anchored yet

- **GIVEN** a server that has never anchored
- **WHEN** the readout is read
- **THEN** it says nothing is anchored

#### Scenario: An anchored record

- **GIVEN** a record anchored at an earlier position
- **WHEN** the readout is read
- **THEN** it says up to which position the record is anchored, how many
  entries were written after it, and names the transaction

#### Scenario: A contradicted record

- **GIVEN** a record the chain contradicts
- **WHEN** the readout is read
- **THEN** it says the record is contradicted, names the position, and does not
  report it as merely broken or merely intact

#### Scenario: The anchor could not be confirmed

- **GIVEN** an anchor whose transaction the node could not be asked about
- **WHEN** the readout is read
- **THEN** it says the anchor could not be confirmed, and claims nothing either
  way about the record

### Requirement: The harness offers a control that anchors now

The harness SHALL offer a control that asks the server to anchor the record,
and SHALL show what the server answered. The control SHALL stay available
whether or not anchoring would succeed, as every other control does, and the
page SHALL send nothing of its own with the request — what gets anchored is the
server's record, never the page's idea of it.

#### Scenario: Anchoring from the page

- **GIVEN** a record holding entries
- **WHEN** the anchor control is pressed
- **THEN** the server anchors, and the readout shows the new standing with its
  transaction

#### Scenario: Anchoring fails

- **GIVEN** a server that cannot reach the node
- **WHEN** the anchor control is pressed
- **THEN** the page says the anchor was not written and why, and shows no
  standing it did not get from the server

#### Scenario: The control is always there

- **GIVEN** an empty record
- **WHEN** the page is read
- **THEN** the anchor control is present and pressable, and pressing it says
  there was nothing to anchor
