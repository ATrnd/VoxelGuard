# Spec Delta

## ADDED Requirements

### Requirement: The readout describes every kind of entry the record can hold

The harness's log readout SHALL describe every payload kind the record's
vocabulary allows. A kind it cannot describe SHALL fail the build rather than
be shown as a blank or a partial line, because a readout that quietly stops
describing one kind of entry misrepresents the record by omission.

#### Scenario: An age check in the record

- **GIVEN** a record holding an age check the server judged
- **WHEN** the log is read in the harness
- **THEN** the entry is described in one line, naming the outcome

#### Scenario: A passed age check

- **GIVEN** a record holding a passed age check
- **WHEN** the log is read
- **THEN** the line names the request anchor's transaction and the hash of the
  audit record

#### Scenario: A new payload kind with no line written for it

- **WHEN** a payload kind is added to the record's vocabulary and the readout
  is not given a line for it
- **THEN** the harness fails to compile

### Requirement: The readout tells an outage apart from a failed age check

An age check that reached no judgement SHALL be described as not having been
checked, and SHALL NOT be described as failed. A node that could not be asked
is not a player who is too young, and the readout is where somebody would
otherwise read it as one.

#### Scenario: A check that reached no judgement

- **GIVEN** a record holding an age check whose outcome is that no judgement
  was reached
- **WHEN** the log is read
- **THEN** the line says it could not be checked, and does not say failed

#### Scenario: A failed check

- **GIVEN** a record holding a failed age check
- **WHEN** the log is read
- **THEN** the line says failed, and carries the reason

### Requirement: The readout shows nothing personal about a player

The line describing an age check SHALL show no date of birth and no attribute
value. The entry has nowhere to put one, so this is a property of the record
rather than of the readout — and it is where a reader would see one if it ever
existed.

#### Scenario: Reading a passed age check

- **GIVEN** a record holding a passed age check
- **WHEN** the log is read
- **THEN** no date and no attribute value appears in the line
