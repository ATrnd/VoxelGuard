# shared-types Specification

## Purpose

Describes the vocabulary the browser and the server must agree on: where it
lives, that it holds descriptions of data and never behaviour, that it depends
on nothing, and which parts of the project may hold it.

## Requirements

### Requirement: The shared vocabulary is defined in one place

Any description of data that both the browser and the server must agree on
SHALL be defined once, in the shared vocabulary, and used from there by both.
It SHALL NOT be copied into either side.

#### Scenario: Both sides reading the same answer

- **GIVEN** a verification result produced by the server
- **WHEN** the browser reads it
- **THEN** both are using the same definition of what a verification result is

#### Scenario: Looking for a second copy

- **WHEN** the project is searched for another definition of a shared answer's
  shape
- **THEN** there is only the one, in the shared vocabulary

### Requirement: The vocabulary describes data and never behaviour

The shared vocabulary SHALL contain only descriptions of data. It SHALL NOT
contain anything that runs — no rules, no checks, no conversions, no helpers.
This SHALL be prevented rather than asked for.

#### Scenario: Trying to put a rule in it

- **WHEN** anything that runs is added to the shared vocabulary
- **THEN** it cannot be used from either side, because the vocabulary ships
  nothing runnable at all

#### Scenario: A deciding rule stays where it belongs

- **GIVEN** a rule about what a verification result means for an agent
- **WHEN** the project is examined for where that rule lives
- **THEN** it is in the game, not in the vocabulary

### Requirement: The vocabulary depends on nothing

The shared vocabulary SHALL depend on no part of the browser, no part of the
server, and no outside package. Nothing it contains SHALL be able to create a
circular dependency.

#### Scenario: Looking at what it imports

- **WHEN** the shared vocabulary is examined for what it depends on
- **THEN** it depends on nothing at all

#### Scenario: Trying to reach back into the browser

- **WHEN** the vocabulary tries to use something from the browser or the server
- **THEN** it is not permitted

### Requirement: Only the parts that should hold the vocabulary can

The vocabulary SHALL be reachable from the parts of the browser that legitimately
hold shared answers, and from the server. Every other part SHALL be refused,
even though an outside package would otherwise be allowed everywhere.

#### Scenario: The game using a shared answer

- **GIVEN** the part of the browser that holds the game's rules
- **WHEN** it uses the shared definition of a verification result
- **THEN** it is permitted

#### Scenario: The screen reaching for one directly

- **GIVEN** the part of the browser that draws the interface
- **WHEN** it tries to use the shared vocabulary directly
- **THEN** it is not permitted, because it receives what it needs through the
  game

#### Scenario: A new part of the browser added later

- **GIVEN** a part of the browser added after this rule was written
- **WHEN** it tries to use the shared vocabulary
- **THEN** it is refused until it is named explicitly, so nothing is permitted
  by being forgotten

### Requirement: Moving a definition into the vocabulary changes nothing else

When a definition moves into the shared vocabulary, everything that used it
SHALL keep working without being edited, and the behaviour of the game SHALL
NOT change.

#### Scenario: Everything that used the old location

- **GIVEN** code that used a definition before it moved
- **WHEN** the definition moves into the shared vocabulary
- **THEN** that code still works untouched, because the old location passes it
  through

#### Scenario: The game afterwards

- **GIVEN** the whole project's checks, as they passed before the move
- **WHEN** they are run after it
- **THEN** they all pass, with no check altered to accommodate the move

### Requirement: A delivery's answer is shared, so both sides agree in the compiler

The shape of a delivery's answer SHALL be one of the shapes the browser and the
server share, so that a disagreement about it is a build failure rather than
something found by reading both halves. The shared shape SHALL carry no code,
only the shape itself.

#### Scenario: Both sides reading the same answer

- **GIVEN** the server answering a delivery and the browser reading one
- **WHEN** the two are built
- **THEN** they are held to the same shape for that answer

#### Scenario: One side drifting

- **WHEN** either side changes what it expects a delivery's answer to carry
- **THEN** the build fails, rather than the mismatch surviving to a round

#### Scenario: Looking for behaviour in the shared shape

- **WHEN** what is shared is examined
- **THEN** it describes the answer and decides nothing about it

### Requirement: The log's vocabulary lives in one place

The shape of a log entry, of an entry's source, of the payloads an entry can
carry, and of a verification verdict SHALL be defined once in the shared
package, because the server writes them and the harness reads them. These
shapes SHALL carry data only and SHALL be proven at compile time to survive
being written and read back as plain data.

#### Scenario: Both sides name the same shapes

- **WHEN** the server records an entry and the harness reads one
- **THEN** both are using the same declared shapes, and neither declares its
  own

#### Scenario: A shape that could not be written down

- **WHEN** a field that does not survive being written as plain data is added
  to any of these shapes
- **THEN** the proof fails to compile

#### Scenario: Data and not behaviour

- **WHEN** the log's shared shapes are read
- **THEN** they declare no functions, and hashing and verification live outside
  the shared package

### Requirement: A source names both of its values before both have writers

The source SHALL name both server-observed and browser-reported from the
outset, even while only one of them is ever written, so that adding the second
writer adds a writer rather than widening a type that entries have already been
hashed against.

#### Scenario: Only one is written

- **WHEN** every entry the server records is read
- **THEN** each says it was observed by the server, and none says it was
  reported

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
