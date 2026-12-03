# Spec Delta

## ADDED Requirements

### Requirement: The anchor's vocabulary lives in one place

The shape of a confirmed anchor, of the facts its bytes carry, and of an
anchor's standing SHALL be defined once in the shared vocabulary, because the
server writes them and the harness reads them. These shapes SHALL carry data
only and SHALL be proven at compile time to survive being written and read back
as plain data.

#### Scenario: Both sides name the same shapes

- **WHEN** the server answers an anchor's standing and the harness reads one
- **THEN** both are using the same declared shapes, and neither declares its
  own

#### Scenario: A shape that could not be written down

- **WHEN** a field that does not survive being written as plain data is added
  to any of these shapes
- **THEN** the proof fails to compile

#### Scenario: Data and not behaviour

- **WHEN** the anchor's shared shapes are read
- **THEN** they declare no functions — building the bytes, signing, reading
  back and deciding a standing all live outside the shared vocabulary

### Requirement: A standing names its four outcomes from the outset

The standing's shape SHALL name all four of its outcomes — nothing anchored,
anchored, contradicted, and unconfirmed — so that a reader handling a standing
is made to account for every one of them. An unconfirmed standing SHALL carry
the reason it could not be confirmed, and SHALL have nowhere to put a position
or a hash, so it cannot be mistaken for evidence about the record.

#### Scenario: Every outcome is accounted for

- **WHEN** code reads a standing and handles only some outcomes
- **THEN** it fails to compile

#### Scenario: An unconfirmed standing claims nothing

- **WHEN** an unconfirmed standing is read
- **THEN** it carries a reason and carries no anchored position or hash
