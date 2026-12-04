# Spec Delta

## ADDED Requirements

### Requirement: The age check's vocabulary lives in one place

The shape of an age-check session's reference, of an age proof's outcome, and
of an age-restricted feature's state SHALL be defined once in the shared
vocabulary, because the server writes them and the browser reads them. These
shapes SHALL carry data only and SHALL be proven at compile time to survive
being written and read back as plain data.

#### Scenario: Both sides name the same shapes

- **WHEN** the server answers an age check's outcome and the browser reads one
- **THEN** both are using the same declared shapes, and neither declares its
  own

#### Scenario: A shape that could not be written down

- **WHEN** a field that does not survive being written as plain data is added
  to any of these shapes
- **THEN** the proof fails to compile

#### Scenario: Data and not behaviour

- **WHEN** the age check's shared shapes are read
- **THEN** they declare no functions — building the statements, anchoring,
  judging a proof and holding an unlock all live outside the shared vocabulary

### Requirement: An age proof's outcome names its three results from the outset

An age proof's outcome SHALL name all three of its results — passed, failed,
and no judgement reached — so that a reader is made to account for every one.
Passed SHALL carry the request anchor's transaction and the hash of the audit
record; the other two SHALL carry a reason and SHALL have nowhere to put
either, so neither can be mistaken for evidence that a proof was checked
through.

#### Scenario: Every result is accounted for

- **WHEN** code reads an outcome and handles only some results
- **THEN** it fails to compile

#### Scenario: A failure claims no evidence

- **WHEN** a failed outcome is read
- **THEN** it carries a reason and carries no transaction or record hash

#### Scenario: No judgement is not a failure to meet the age

- **WHEN** an outcome of no judgement reached is read
- **THEN** it is distinguishable from failed, so an outage is never reported as
  a player being too young

### Requirement: An outcome has nowhere to put personal data

An age proof's outcome SHALL have no field a date of birth, an attribute
value, an account address or a credential identifier could be placed in, so
that an outcome cannot carry personal data from the server to the browser even
by mistake.

#### Scenario: Adding a field for a birthdate

- **WHEN** a date of birth is added to the outcome's shape
- **THEN** the proof that the outcome carries no such field fails to compile

#### Scenario: What an outcome can say

- **WHEN** a passed outcome is read
- **THEN** it says the proof passed and names a transaction and a record hash,
  and says nothing about the holder

### Requirement: A session reference is distinct from every other reference

An age-check session's reference SHALL be a distinctly branded type in the
shared vocabulary, so that no other identifier and no bare string can be passed
where a session is expected. Because every identifier that crosses between the
browser and the server is branded, a reference for an order, a delivery or a
transaction is then incompatible with it by construction.

#### Scenario: Passing a bare string as a session

- **WHEN** a plain string is used where a session reference is expected
- **THEN** it fails to compile

#### Scenario: Passing another branded identifier as a session

- **WHEN** another branded identifier from the shared vocabulary is used where
  a session reference is expected
- **THEN** it fails to compile

#### Scenario: Passing a session reference as another identifier

- **WHEN** a session reference is used where another branded identifier is
  expected
- **THEN** it fails to compile
