# Spec Delta

## ADDED Requirements

### Requirement: The log's vocabulary lives in one place

The shape of a log entry, of the payloads an entry can carry, and of a
verification verdict SHALL be defined once in the shared package, because the
browser composes payloads and the server chains and verifies them. These types
SHALL carry data only and SHALL be proven to survive being written and read
back as plain data.

#### Scenario: Both sides name the same shapes

- **WHEN** the browser composes a payload and the server reads one
- **THEN** both are using the same declared shapes, and neither declares its own

#### Scenario: Written and read back

- **GIVEN** an entry and each kind of payload
- **WHEN** each is written as plain data and read back
- **THEN** the result is identical to the original, with the checks in the same
  order

#### Scenario: Data and not behaviour

- **WHEN** the log's shared types are read
- **THEN** they declare no functions, and hashing and verification live outside
  the shared package
