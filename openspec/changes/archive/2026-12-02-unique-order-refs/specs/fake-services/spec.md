# Spec Delta

## ADDED Requirements

### Requirement: The stand-ins mint no order references

The stand-in services SHALL NOT mint order references. Minting a reference
unique across sessions requires a clock or a source of randomness, and a
stand-in that behaved differently each time it ran would contradict the one
thing the stand-ins exist to guarantee.

#### Scenario: What the stand-ins supply

- **WHEN** the stand-in services are built
- **THEN** they supply no means of minting an order reference

#### Scenario: The stand-ins stay repeatable

- **GIVEN** the stand-ins configured the same way twice
- **WHEN** the same actions are taken against each
- **THEN** every answer they give is the same, and nothing in them varies with
  the time or with chance
