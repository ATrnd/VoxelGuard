# Spec Delta

## ADDED Requirements

### Requirement: The harness offers an age check end to end

The harness SHALL offer a control that begins an age check, put the resulting
request to the wallet, submit what the wallet answers, and show the outcome the
server judged. All of it SHALL be reachable by hand, because a real wallet is
the only thing that can prove the server's half works.

#### Scenario: A whole check by hand

- **GIVEN** a wallet able to answer an anchored request
- **WHEN** the age-check control is pressed and the request is approved
- **THEN** the harness shows the outcome the server judged

#### Scenario: A check with no wallet installed

- **GIVEN** no wallet extension
- **WHEN** the age-check control is pressed
- **THEN** the harness says no wallet is installed, and no check was begun

#### Scenario: A check the player declines

- **GIVEN** a request put to the wallet
- **WHEN** the player declines it
- **THEN** the harness says the request was declined, and shows no outcome

#### Scenario: A check blocked by a wallet window already open

- **GIVEN** a wallet that will not open a second window
- **WHEN** a check is attempted
- **THEN** the harness says to close the open wallet window, says it is not an
  age result, and reports truthfully whether a request anchor was already spent

### Requirement: The wait for the request anchor is shown as a wait

While the server is waiting for the request anchor to finalise, the harness
SHALL show that it is waiting. The wait is the chain's — several seconds on
testnet — and a control that simply does nothing for that long is
indistinguishable from one that is broken.

#### Scenario: Waiting for the anchor

- **GIVEN** an age check begun
- **WHEN** the request anchor has not yet finalised
- **THEN** the harness shows that it is waiting for the chain

#### Scenario: The wait ending in a request

- **WHEN** the anchor finalises
- **THEN** the harness stops showing the wait and puts the request to the wallet

#### Scenario: The wait ending in a refusal

- **GIVEN** an anchor that does not finalise in time
- **WHEN** the server says the check could not be begun
- **THEN** the harness shows that, rather than continuing to wait

### Requirement: An age-restricted feature's state is shown, before and after

The harness SHALL show whether an age-restricted feature is locked, and SHALL
show it both before a check and after one — so that the unlock is visible as a
change rather than inferred. The state shown SHALL be the server's answer.

#### Scenario: Locked before any check

- **GIVEN** a fresh harness
- **WHEN** the age-restricted feature's state is shown
- **THEN** it is locked

#### Scenario: Unlocked after a pass

- **GIVEN** an age check the server judged as passed
- **WHEN** the state is shown again
- **THEN** it is unlocked

#### Scenario: Still locked after a failure

- **GIVEN** an age check the server judged as failed
- **WHEN** the state is shown again
- **THEN** it is locked

#### Scenario: Still locked after an outage

- **GIVEN** an age check that reached no judgement
- **WHEN** the state is shown again
- **THEN** it is locked, and the harness says the check could not be run rather
  than that the player is too young

### Requirement: The harness shows nothing about the player

Nothing the harness shows about an age check SHALL include a date of birth, an
attribute value, an account address or a credential identifier. The outcome has
nowhere to put one, so this is a property of what the server answers — and the
harness is where somebody would see one if it ever existed.

#### Scenario: Reading the harness after a pass

- **GIVEN** a real proof that passed
- **WHEN** everything the harness shows is read
- **THEN** no date, attribute value, address or credential identifier appears

#### Scenario: The session is not put in a URL

- **WHEN** the harness asks the server about a session
- **THEN** the reference travels in the request body and not in the address
