# agent-badge-check Specification

## Purpose

Describes how the server establishes an agent's role from the Concordium agent
registry: what it asks, what each answer means, and the rule that anything other
than a clear verdict is an outage rather than a judgement about the agent.

## Requirements

### Requirement: Verifying an agent asks the Concordium agent registry about its badge

The server SHALL establish an agent's role by asking the Concordium agent
registry whether that agent's badge is valid, on the network it is configured
for. It SHALL only read; nothing SHALL be sent, signed or submitted.

#### Scenario: Asking about a known agent

- **GIVEN** an agent whose badge is registered on testnet
- **WHEN** the server is asked to verify it
- **THEN** it asks the registry about that agent's badge and answers from what
  it is told

#### Scenario: Nothing is written

- **WHEN** everything the server sent to the registry is examined
- **THEN** it only asked questions; nothing was signed or submitted, and no key
  was involved

### Requirement: A valid badge means the agent is legit

When the registry reports the badge valid, the result SHALL be passed, revealing
legit.

#### Scenario: The certified agent

- **GIVEN** an agent whose badge the registry reports as valid
- **WHEN** it is verified
- **THEN** the result is passed, revealing legit

### Requirement: An agent with no on-chain record is a stranger

When the agent claims no token at all, or the registry reports no such agent on
chain, the result SHALL be failed, revealing stranger. The registry SHALL NOT be
asked when nothing is claimed.

#### Scenario: An agent claiming nothing

- **GIVEN** an agent that claims no on-chain token
- **WHEN** it is verified
- **THEN** the result is failed, revealing stranger
- **AND** the registry was never asked, because there was nothing to ask about

#### Scenario: A token nobody registered

- **GIVEN** a claimed token the registry has no record of
- **WHEN** it is verified
- **THEN** the result is failed, revealing stranger

### Requirement: A found agent whose badge does not hold up is a villain

When the registry finds the agent on chain but reports the badge invalid — for
example because the card no longer matches what was recorded on chain — the
result SHALL be failed, revealing villain.

#### Scenario: A card changed after it was recorded

- **GIVEN** an agent found on chain whose card no longer matches the record
- **WHEN** it is verified
- **THEN** the result is failed, revealing villain

#### Scenario: Anything else the registry rejects

- **GIVEN** an agent found on chain that the registry reports as not valid, for
  a reason other than the card being unreachable
- **WHEN** it is verified
- **THEN** the result is failed, revealing villain

### Requirement: A card that cannot be fetched is an outage, not a verdict

When the agent's card cannot be fetched at all, the result SHALL be unavailable
with a reason, and SHALL NOT reveal a role. From outside, a card that has been
removed and a host that is down cannot be told apart, so neither SHALL brand the
agent.

#### Scenario: The card's host is down

- **GIVEN** an agent whose card cannot be fetched
- **WHEN** it is verified
- **THEN** the result is unavailable with a reason, revealing no role

#### Scenario: Trying again later

- **GIVEN** a verification that came back unavailable because the card could not
  be fetched
- **WHEN** the player verifies the same agent again
- **THEN** nothing prevents it, and a card that is fetchable now produces a
  verdict

### Requirement: The registry failing is an outage, never a failed verification

A timeout, a network error, a reply that cannot be understood, or the registry
not answering SHALL produce unavailable with a reason. None of them SHALL
produce a failed result, and none SHALL stop the server.

#### Scenario: The registry cannot be reached

- **GIVEN** a registry that cannot be reached
- **WHEN** an agent is verified
- **THEN** the result is unavailable with a reason, revealing no role

#### Scenario: The registry is too slow

- **GIVEN** a registry that does not answer within the time allowed
- **WHEN** an agent is verified
- **THEN** waiting stops when the time is up and the result is unavailable

#### Scenario: The registry answers with something unexpected

- **GIVEN** a registry that answers with something that is not the kind of
  answer expected
- **WHEN** an agent is verified
- **THEN** the result is unavailable, because an answer that cannot be
  understood is not a verdict

#### Scenario: The registry changes how it talks

- **GIVEN** a registry that answers in a way the server does not handle — a
  different framing, a dropped conversation, an answer to a question that was
  not asked
- **WHEN** an agent is verified
- **THEN** the result is unavailable with a reason
- **AND** nothing breaks: the surprise is treated exactly as the registry being
  down, which the player can retry

#### Scenario: The server afterwards

- **GIVEN** a registry that has been failing repeatedly
- **WHEN** the server is asked whether it is up
- **THEN** it answers normally, having never stopped running

### Requirement: A malformed claim is refused before the registry is asked

A claimed token that is not of the expected form SHALL be refused without the
registry being asked. The refusal SHALL say that the claim was malformed and
SHALL NOT be reported as a verdict about an agent.

#### Scenario: A claim that is not a token address

- **GIVEN** a claimed token that is not of the expected form
- **WHEN** verification is requested
- **THEN** it is refused as malformed, and the registry was never asked

#### Scenario: Why this matters

- **GIVEN** a malformed claim that reached the registry
- **WHEN** the registry answers
- **THEN** it may answer with prose rather than an answer of the expected kind,
  which is why malformed claims are stopped first

### Requirement: How the registry is reached can be replaced without touching anything else

How the server talks to the registry SHALL be reachable only through one small
interface, so that replacing it — with a different client, or with an official
one — changes nothing above it.

#### Scenario: Replacing how the registry is reached

- **GIVEN** a decision to reach the registry a different way
- **WHEN** the replacement is made
- **THEN** only the one piece that talks to the registry changes; the mapping to
  a verification result, the endpoint and everything above are untouched

#### Scenario: Looking for a second way in

- **WHEN** the server is examined for anything that talks to the registry
  outside that one piece
- **THEN** there is none

### Requirement: The badge check can be stood in for, so tests need no network

Asking the registry SHALL be reachable only through one small interface, so
tests can supply a stand-in. The project's standard checks SHALL NOT require the
internet.

#### Scenario: Testing all four answers without a network

- **GIVEN** stand-ins for a valid badge, an invalid badge, an agent not found
  and an outage
- **WHEN** verification is tested against each
- **THEN** all four are tested fully, with nothing reaching the network

#### Scenario: Committing offline

- **GIVEN** a developer with no internet connection
- **WHEN** they run the project's checks and commit
- **THEN** everything passes, because no standard check needs the network

### Requirement: One check does verify against the live registry, and says so

The project SHALL keep exactly one clearly marked check that asks the real
registry, runnable by hand and excluded from the standard checks. It SHALL
assert that the known legit agent passes as legit and the known broken agent
fails as villain.

#### Scenario: Running it on purpose

- **GIVEN** a developer who wants to know the registry still answers correctly
- **WHEN** they run the marked check by hand
- **THEN** the known legit agent passes as legit and the known broken agent
  fails as villain

#### Scenario: Running the standard checks

- **WHEN** the project's standard checks run
- **THEN** the marked check does not, so nothing fails because the registry is
  busy or the machine is offline

### Requirement: The registry is asked where to pay an agent

Establishing where to pay an agent SHALL be a question put to the registry about
that agent's own payment-routing wallet. The answer SHALL be a value, whether a
wallet, no wallet, or an outage, and SHALL NOT be raised as an error.

#### Scenario: An agent with a payment wallet

- **WHEN** the registry is asked where to pay an agent that has a payment wallet
- **THEN** the answer carries that wallet's account address

#### Scenario: An agent with no payment wallet

- **WHEN** the registry is asked about an agent whose payment wallet is unset
- **THEN** the answer says there is no wallet, and this is not expressed as a
  failure of the agent's badge

#### Scenario: The registry cannot be reached

- **WHEN** the registry cannot be reached
- **THEN** the answer says so, and is distinguishable from an agent that was
  asked about and has no wallet

### Requirement: An unset payment wallet is not a verdict about the agent

Whether an agent has a payment wallet SHALL NOT change the verdict on its badge.
An agent with a valid badge and no payment wallet SHALL still be established as
legit, and SHALL merely be unpayable.

#### Scenario: A legit agent with nowhere to pay

- **GIVEN** an agent whose badge is valid and whose payment wallet is unset
- **WHEN** its badge is checked
- **THEN** it is established as legit, and the absence of a wallet is reported
  separately from the verdict

### Requirement: The payment wallet is never inferred from the owner

The payment-routing wallet SHALL be taken only from the registry's answer about
the wallet. It SHALL NOT be substituted with the agent's owner account, or with
any other address that happens to be at hand, even when the two are known to be
equal.

#### Scenario: Owner and wallet differ

- **GIVEN** an agent whose payment wallet differs from its owner account
- **WHEN** where to pay it is established
- **THEN** the payment wallet is used and the owner account is not

#### Scenario: Owner and wallet coincide

- **GIVEN** an agent whose payment wallet and owner account hold the same
  address
- **WHEN** where to pay it is established
- **THEN** the value still comes from the wallet answer, so a test with equal
  values cannot pass an implementation that reads the owner

### Requirement: The token id the registry named is carried into the answer

When the registry names the agent's token id, the badge check SHALL carry that
id into the verification result it answers with, rather than establishing it and
dropping it. The id SHALL remain the registry's answer to a question about a
claim, and SHALL NOT become a second way of choosing where a payment goes.

#### Scenario: A registered agent

- **WHEN** the registry is asked about a claimed token it has a record of
- **THEN** the token id it names is carried into the result

#### Scenario: Nothing claimed, nothing named

- **WHEN** nothing is claimed, so the registry is never asked
- **THEN** the result carries no token id

#### Scenario: The payee is still not taken from it

- **WHEN** an agent is paid
- **THEN** the account paid is still the wallet the registry answers with for
  that agent, and never the token id a verdict reported
