# wallet-connection Specification

## Purpose

The browser's link to a Concordium wallet extension: whether one is present at
all, whether it offers the entrypoint being asked for, and what each way of
declining means — so that a wallet which is missing, old, refused or silent is
never mistaken for an answer about the player.

## Requirements

### Requirement: The connection says whether a wallet is there before anything is asked

The browser SHALL be able to report whether a Concordium wallet extension is
present, and SHALL do so without asking the wallet for anything. A caller SHALL
NOT have to begin a check in order to find out that there is nothing to ask.

#### Scenario: No extension installed

- **WHEN** the connection is asked whether a wallet is present
- **THEN** it answers that none is, and nothing was asked of any wallet

#### Scenario: An extension installed

- **GIVEN** a Concordium wallet extension present in the browser
- **WHEN** the connection is asked whether a wallet is present
- **THEN** it answers that one is

#### Scenario: Asking costs nothing

- **GIVEN** a wallet extension present
- **WHEN** the connection is asked whether a wallet is present
- **THEN** no prompt is shown to the player

### Requirement: The connection says whether the wallet can answer the request being made

The browser SHALL report separately whether a present wallet offers the
entrypoint needed for an anchored proof request. A wallet that is present but
too old SHALL be distinguished from one that is absent, because what a player
must do about each is different.

#### Scenario: A wallet offering the entrypoint

- **GIVEN** a wallet extension that offers the anchored-request entrypoint
- **WHEN** the connection is asked what it can do
- **THEN** it answers that an anchored proof request can be put to it

#### Scenario: A wallet that is present but too old

- **GIVEN** a wallet extension that does not offer the anchored-request
  entrypoint
- **WHEN** the connection is asked what it can do
- **THEN** it answers that this wallet cannot answer such a request, and
  distinguishes that from no wallet being installed

### Requirement: A refusal by the player is reported as a refusal

A player declining the wallet's prompt SHALL be reported as a refusal and SHALL
NOT be reported as a failed age check, as an unavailable one, or as an error.
Declining is a choice a player is entitled to make, and nothing about their age
follows from it.

#### Scenario: The player declines the prompt

- **GIVEN** a request put to a wallet
- **WHEN** the player declines it
- **THEN** the browser reports that the request was declined
- **AND** nothing is submitted to the server

#### Scenario: A refusal is not an age

- **WHEN** a declined request is reported
- **THEN** nothing in the report says anything about the player's age

### Requirement: A wallet that does not answer is reported as not answering

A wallet that throws, closes, or never answers SHALL be reported as not having
answered, under the browser's own deadline. It SHALL NOT be reported as a
refusal, because a player who was never shown a prompt has declined nothing.

#### Scenario: The wallet throws

- **GIVEN** a wallet that throws when a request is put to it
- **WHEN** the request is made
- **THEN** the browser reports that the wallet did not answer

#### Scenario: The wallet never answers

- **GIVEN** a wallet that never settles the request
- **WHEN** the browser's deadline passes
- **THEN** it reports that the wallet did not answer, and stops waiting

#### Scenario: Not answering is not declining

- **WHEN** a wallet that threw and a player who declined are both reported
- **THEN** the two are distinguishable

### Requirement: A wallet that will not open a second window says so, with the remedy

A wallet refusing because it already has a window open SHALL be reported as its
own answer, distinct from not answering and from a refusal, on **both** the
connecting and the proof-request paths. The report SHALL tell the player to
close the open wallet window, because it is the one such answer whose remedy
the player controls. It SHALL NOT be reported as any age result.

The wallet's own message SHALL NOT be passed on; the answer carries which case
it is, and the words shown are the caller's.

#### Scenario: A blocked proof request

- **GIVEN** a wallet that refuses because a window is already open
- **WHEN** a proof request is put to it
- **THEN** the browser reports that a window is already open, distinctly from a
  wallet that did not answer, and says to close it

#### Scenario: A blocked connection costs nothing

- **GIVEN** a wallet that refuses to connect because a window is already open
- **WHEN** the connection is attempted
- **THEN** it is reported as a window already being open, and no age check is
  begun, so nothing is spent

#### Scenario: A blocked request is not an age result

- **WHEN** either path is blocked by an open window
- **THEN** nothing reported says anything about the player's age

### Requirement: The connection carries a proof and reads nothing out of it

The browser SHALL pass a wallet's answer to the server as it arrived. It SHALL
NOT read any attribute out of it, SHALL NOT decide whether it is worth
submitting, and SHALL NOT keep it after the server has answered.

#### Scenario: A proof is carried unchanged

- **GIVEN** a wallet that answers with a proof
- **WHEN** the browser submits it
- **THEN** what is submitted is what the wallet produced

#### Scenario: Nothing is read out of a proof

- **WHEN** a wallet's answer is handled
- **THEN** no attribute value and no date is read from it

#### Scenario: Nothing is kept

- **GIVEN** a proof the server has answered about
- **WHEN** what the browser holds is examined
- **THEN** the proof is not in it

### Requirement: The connection holds no key and signs nothing

The browser SHALL hold no Concordium key and SHALL sign no transaction. Every
transaction an age check causes is the server's, signed by the server's own
account.

#### Scenario: Looking for a key in the browser

- **WHEN** the browser's own code and state are examined
- **THEN** no Concordium signing key appears in either

#### Scenario: Looking for a transaction the browser sent

- **WHEN** an age check completes
- **THEN** every transaction it caused was submitted by the server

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
