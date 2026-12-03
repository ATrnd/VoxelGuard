# Spec Delta

## ADDED Requirements

### Requirement: An age check the server judged is recorded

The record's vocabulary SHALL include an age check the server judged, carrying
its outcome, the request anchor's transaction and the hash of the audit record.
It SHALL be recorded as `server-observed`, because the server did the judging
and holds the answer first-hand.

#### Scenario: A passed check

- **GIVEN** an age check the server judged as passed
- **WHEN** it is recorded
- **THEN** an entry is appended naming the outcome, the request anchor's
  transaction and the hash of the audit record
- **AND** its source is `server-observed`

#### Scenario: A failed check

- **GIVEN** an age check the server judged as failed
- **WHEN** it is recorded
- **THEN** an entry is appended naming the failure and its reason

#### Scenario: A check no judgement was reached on

- **GIVEN** an age check that reached no judgement
- **WHEN** it is recorded
- **THEN** an entry is appended saying so, carrying the reason, with nowhere in
  it to put the hash of an audit record

### Requirement: An age check's entry holds no personal data

An age check's entry SHALL have nowhere to put a date of birth, an attribute
value, an account address, a credential identifier or the audit record itself.
The record is append-only and public to whoever holds it, so a field that
could carry personal data is a field that one day will.

#### Scenario: Searching the entry for personal data

- **GIVEN** an age check recorded after a real proof
- **WHEN** the entry is read as text
- **THEN** no date of birth, attribute value, account address or credential
  identifier appears in it

#### Scenario: The shape has nowhere to put one

- **WHEN** the entry's shape is examined
- **THEN** it has no field a date of birth, an attribute value or an account
  address could be placed in

#### Scenario: The record itself is not recorded

- **GIVEN** an age check that passed
- **WHEN** its entry is read
- **THEN** it holds the hash of the audit record and not the record

### Requirement: An age check's entry names no session

An age check's entry SHALL NOT name the session it was performed for. The
session reference is what an unlocked feature is asked for, and an append-only
record cannot give back a value that later turns out to unlock something.

#### Scenario: Searching the entry for the session

- **GIVEN** an age check performed for a known session
- **WHEN** its entry is read as text
- **THEN** the session's reference does not appear in it

#### Scenario: The shape has nowhere to put one

- **WHEN** the entry's shape is examined
- **THEN** it has no field a session reference could be placed in
