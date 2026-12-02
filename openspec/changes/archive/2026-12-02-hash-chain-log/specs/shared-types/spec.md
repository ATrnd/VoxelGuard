# Spec Delta

## ADDED Requirements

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
