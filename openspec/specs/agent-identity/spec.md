# agent-identity Specification

## Purpose

Describes what an agent is to the game core: its stable identity, the claims it
makes about itself, and what the game currently knows about its true role —
including the rule that an agent's role stays unknown until a verification
result establishes it.

## Requirements

### Requirement: An agent carries an identity and its own claims

The game core SHALL hold, for each agent, a stable game-side identity, a
display name, the service the agent claims to offer, and the on-chain agent
token the agent claims. The claimed token MAY be absent.

#### Scenario: An agent that points at an on-chain record

- **GIVEN** an agent that claims to be registered on-chain
- **WHEN** the game core holds that agent
- **THEN** it keeps the claimed token together with the agent's name and the
  service the agent claims to offer

#### Scenario: An agent with no on-chain record at all

- **GIVEN** an agent that claims no on-chain registration, as a stranger does
- **WHEN** the game core holds that agent
- **THEN** the claimed token is recorded as genuinely absent, not as a blank or
  stand-in value that later code could mistake for a real registration

### Requirement: An agent turns out to be one of exactly three roles

An agent's role SHALL be exactly one of: legit (certified on Concordium, badge
valid), villain (broken credentials), or stranger (no on-chain record).

#### Scenario: Only the three roles are accepted

- **WHEN** anything describes an agent's role as a value outside those three
- **THEN** the game core does not accept it

### Requirement: The game does not know an agent's role until it is verified

What the game knows about an agent's role SHALL be one of two things: not yet
established, or established as a specific role. Every agent starts out not yet
established, and the game core SHALL offer no role to read in that state.

#### Scenario: A freshly met agent

- **GIVEN** an agent the player has just met
- **WHEN** the game core is asked what it knows about that agent's role
- **THEN** the answer is that the role is not yet established
- **AND** there is no role value to read, not even a provisional or default one

#### Scenario: An agent whose role has been established

- **GIVEN** an agent whose role was established as legit
- **WHEN** the game core is asked what it knows about that agent's role
- **THEN** the answer is that the role is established, and the role reads legit

### Requirement: Only a verification result can establish a role

An agent's role SHALL become established only as the outcome of a verification
result. The game core SHALL offer no other way to set it, and SHALL NOT decide
a role on its own.

#### Scenario: Nothing else can set a role

- **WHEN** any part of the game core tries to establish an agent's role without
  a verification result
- **THEN** no operation exists that will do so

### Requirement: A game-side agent id and an on-chain token id cannot be swapped

The game core SHALL treat an agent's game-side identity and its on-chain agent
token as different kinds of identifier, so that one cannot stand in for the
other.

#### Scenario: Using the wrong kind of identifier

- **WHEN** an on-chain agent token is supplied where a game-side agent identity
  is expected, or the reverse
- **THEN** the game core does not accept it, even though both are written as
  text

### Requirement: Agent values never change in place

An agent value SHALL be read-only. Any change to an agent SHALL produce a new
agent value, leaving the original untouched.

#### Scenario: Changing something about an agent

- **GIVEN** an agent the game core already holds
- **WHEN** anything about that agent changes
- **THEN** a new agent value is produced
- **AND** the agent value held before the change still reads exactly as it did

#### Scenario: Re-verifying an agent whose role is already established

- **GIVEN** an agent whose role is already established
- **WHEN** a further verification result arrives for that agent
- **THEN** the outcome is a new agent value carrying the newly established role
- **AND** the original agent value still reads as it did before

### Requirement: The game can report whether an agent's role has been established

The game core SHALL be able to answer, for any agent, whether that agent's role
has been established yet.

#### Scenario: Asking about an unverified agent

- **GIVEN** an agent whose role is not yet established
- **WHEN** the game core is asked whether the role has been established
- **THEN** the answer is no

#### Scenario: Asking about a verified agent

- **GIVEN** an agent whose role has been established
- **WHEN** the game core is asked whether the role has been established
- **THEN** the answer is yes

### Requirement: The game can report whether an agent is legit

The game core SHALL be able to answer, for any agent, whether that agent is
legit. An agent whose role is not yet established SHALL never be reported as
legit.

#### Scenario: A verified legit agent

- **GIVEN** an agent whose role was established as legit
- **WHEN** the game core is asked whether the agent is legit
- **THEN** the answer is yes

#### Scenario: A verified agent that is not legit

- **GIVEN** an agent whose role was established as villain or as stranger
- **WHEN** the game core is asked whether the agent is legit
- **THEN** the answer is no

#### Scenario: An agent nobody has verified yet

- **GIVEN** an agent whose role is not yet established
- **WHEN** the game core is asked whether the agent is legit
- **THEN** the answer is no, never yes and never unknown

### Requirement: Exactly one operation establishes an agent's role

The game core SHALL provide exactly one operation that establishes an agent's
role, and it SHALL require a verification result that revealed one. The
operation SHALL produce a new agent and SHALL leave the original agent
unchanged.

#### Scenario: Establishing a role from a passed verification

- **GIVEN** an agent whose role is not yet established, and a verification
  result that passed
- **WHEN** the role is established from that result
- **THEN** a new agent is produced whose role reads legit

#### Scenario: Establishing a role from a failed verification

- **GIVEN** an agent whose role is not yet established, and a verification
  result that failed revealing villain
- **WHEN** the role is established from that result
- **THEN** a new agent is produced whose role reads villain

#### Scenario: The original agent is untouched

- **GIVEN** an agent whose role is not yet established
- **WHEN** its role is established from a verification result
- **THEN** the agent value held before still reads as not yet established

#### Scenario: Nothing but a revealing result will do

- **WHEN** anything tries to establish a role without a verification result that
  revealed one — including from a result that says the check was unavailable
- **THEN** the game core does not accept it
