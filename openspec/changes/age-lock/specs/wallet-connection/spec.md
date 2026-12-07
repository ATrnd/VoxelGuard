# Spec Delta

## ADDED Requirements

### Requirement: The connection can name the account it is connected to

The connection SHALL answer which account this site is connected to, or that it
is connected to none, without prompting the player. That answer SHALL be a
public account address and nothing else, and SHALL NOT be reported as anything
about the player's age.

#### Scenario: Connected

- **WHEN** the site is connected and the account is asked for
- **THEN** the account it is connected to is answered, with no prompt shown

#### Scenario: Not connected

- **WHEN** the site has never been connected and the account is asked for
- **THEN** nothing is answered, rather than an empty account or an error

#### Scenario: No wallet at all

- **WHEN** there is no extension and the account is asked for
- **THEN** nothing is answered, and nothing is reported as a refusal

#### Scenario: The wallet throws

- **WHEN** the wallet throws while being asked which account it has
- **THEN** nothing is answered, because a wallet that cannot say is not a
  wallet that says none belongs to anybody

#### Scenario: Whether it is connected is the same question

- **WHEN** the connection is asked whether it is connected
- **THEN** the answer is whether there is an account, so the two can never
  disagree about one wallet

#### Scenario: It says nothing about an age

- **WHEN** an account is answered
- **THEN** nothing in the answer is an age, a date of birth or a verdict, and
  the account is not a key and signs nothing
