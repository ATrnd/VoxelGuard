# trust-anchor Specification

## Purpose

The record's latest hash written to Concordium, where the party that holds the
record cannot rewrite it — so that an intact chain can be read as the record
that was written rather than merely one consistent with itself. It covers what
the anchored bytes carry, how anchors link to one another on chain, how they
are found again, and what a reader may and may not conclude from one.

## Requirements

### Requirement: The record's head is written to the chain

The server SHALL write the record's head — the position of its latest entry
and that entry's hash — to Concordium in a transaction that registers data and
moves no funds beyond its fee. The hash SHALL be the one the record already
holds, computed as the chain computes it, and SHALL NOT be recomputed by
anything that could disagree with the record.

#### Scenario: An anchor is written

- **GIVEN** a record holding entries
- **WHEN** it is anchored
- **THEN** a transaction is submitted carrying the position and hash of the
  record's latest entry

#### Scenario: Nothing to anchor

- **GIVEN** a record holding no entries
- **WHEN** an anchor is asked for
- **THEN** no transaction is submitted, and the answer says there was nothing
  to anchor

### Requirement: The anchored bytes carry a version, the head, and the anchor before it

The anchored bytes SHALL carry a version, the position, the hash at that
position, and the transaction of the anchor before it when there is one. They
SHALL be the same bytes for the same facts, so a reader can recompute them, and
SHALL be refused before anything is sent if they exceed what one such
transaction may carry.

#### Scenario: An anchor over an existing chain of anchors

- **WHEN** an anchor is written and an earlier anchor exists
- **THEN** its bytes carry the version, the head's position and hash, and the
  previous anchor's transaction

#### Scenario: The first anchor

- **GIVEN** nothing has been anchored before
- **WHEN** the first anchor is written
- **THEN** its bytes name no previous anchor

#### Scenario: The bytes are reproducible

- **WHEN** the bytes for one set of facts are built twice
- **THEN** they are byte-for-byte identical

#### Scenario: Bytes that would not fit

- **GIVEN** facts whose bytes exceed what one transaction may carry
- **WHEN** an anchor is asked for
- **THEN** it is refused before anything is submitted, and the refusal says
  the bytes were too long

### Requirement: The anchored bytes name no order and nothing else that unlocks anything

The anchored bytes SHALL carry no order reference, no delivery reference, and
no value that grants access to anything the server holds. The hash already
commits to every entry, including the order references inside them, so naming
one adds nothing a reader could not already check — while a chain is public and
permanent, and an order reference is what fetches the report bought for it.

#### Scenario: An anchor written after a paid order

- **WHEN** an anchor is written after an order is paid
- **THEN** its bytes name no order

#### Scenario: What the hash already covers

- **GIVEN** a record whose entries carry order references
- **WHEN** an anchor over that record is checked
- **THEN** those entries are covered by the anchored hash, with no order
  reference anchored

### Requirement: An anchor is only kept once the chain has confirmed it

An anchor SHALL be added to the server's index only after its transaction has
finalised and the bytes have been read back from the chain and found to equal
the bytes that were sent. An anchor that does not finalise within the server's
own deadline, or whose bytes read back differently, SHALL NOT be indexed, and
SHALL be reported in the server's own output.

#### Scenario: The round trip succeeds

- **WHEN** an anchor's transaction finalises and its bytes read back equal
- **THEN** the anchor is added to the index with its position, hash and
  transaction

#### Scenario: It does not finalise in time

- **GIVEN** a transaction that has not finalised
- **WHEN** the server's deadline passes
- **THEN** the anchor is not indexed, and the answer says the deadline passed

#### Scenario: The bytes read back differently

- **WHEN** the bytes read back from the chain differ from those sent
- **THEN** the anchor is not indexed, and the answer says they did not match

### Requirement: The index is appended to and is never the proof

The index SHALL only be appended to, one line per confirmed anchor, newest
last. It SHALL be treated as a way of finding anchors and never as evidence
about them: whoever can edit the record can edit the index, so a standing
SHALL be decided from the bytes the chain holds and never from the index
alone.

#### Scenario: A second anchor

- **GIVEN** an index holding one anchor
- **WHEN** a second is confirmed
- **THEN** it is appended after the first, and the first is unchanged

#### Scenario: The index claims an anchor the chain does not have

- **GIVEN** an index line whose transaction the chain does not hold as a
  finalised data registration
- **WHEN** the standing is decided
- **THEN** it is not reported as anchored

### Requirement: Each anchor names the one before it, so one found anchor finds them all

Each anchor's bytes SHALL carry the transaction of the anchor before it, so the
anchors form a chain of their own on the chain. A reader holding any one
anchor's transaction SHALL be able to reach every earlier anchor by following
those links, without the server's index and without asking the server
anything.

#### Scenario: Walking back

- **GIVEN** several anchors written one after another
- **WHEN** a reader starts from the latest anchor's transaction and follows
  each anchor's named predecessor
- **THEN** it reaches every earlier anchor, ending at the one that names none

#### Scenario: The index is lost

- **GIVEN** the server's index has been deleted
- **WHEN** a reader holds any one anchor's transaction
- **THEN** that anchor and every earlier one can still be read from the chain,
  because what was lost was the way of finding them and not the anchors
  themselves

### Requirement: A standing says what the anchor proves about the record

Reading the record SHALL answer the latest anchor's standing as exactly one of:
nothing anchored; anchored, with the position proven and how many entries sit
beyond it; contradicted; or unconfirmed because the chain could not be asked. A
standing SHALL NOT claim more than the bytes on chain support.

#### Scenario: Nothing anchored yet

- **GIVEN** no anchor has been confirmed
- **WHEN** the standing is read
- **THEN** it says nothing is anchored

#### Scenario: The record matches its anchor

- **GIVEN** a record whose entry at the anchored position hashes to the
  anchored hash
- **WHEN** the standing is read
- **THEN** it says the record is anchored up to that position, names the
  transaction, and says how many entries were written after it

#### Scenario: The chain cannot be asked

- **GIVEN** an indexed anchor and a node that does not answer within the
  deadline
- **WHEN** the standing is read
- **THEN** it says the anchor is unconfirmed, and says neither that the record
  is anchored nor that it is contradicted

### Requirement: A record that disagrees with its anchor is reported as contradicted

When the record's entry at the anchored position does not hash to the anchored
hash, or the record holds no entry at that position, the standing SHALL be
reported as contradicted and SHALL name the position. A contradicted standing
SHALL be reported even when verifying the chain reports it intact, because that
pairing is exactly what a rewritten record looks like.

#### Scenario: The record was rewritten and rehashed

- **GIVEN** a record whose entry was edited and every entry after it rehashed,
  so the chain verifies as intact
- **WHEN** the standing is read
- **THEN** it reports the record as contradicted at the anchored position

#### Scenario: The record is shorter than its anchor

- **GIVEN** an anchor at a position beyond the record's latest entry
- **WHEN** the standing is read
- **THEN** it reports the record as contradicted at that position

### Requirement: An anchor proves the record up to its position and nothing beyond it

An anchored standing SHALL be read as evidence about the entries up to and
including the anchored position only. Entries written after that position SHALL
NOT be covered by it, and the standing SHALL say how many such entries there
are so a reader is never left to assume the whole record is covered.

#### Scenario: The record has grown since

- **GIVEN** an anchor at the fourth entry and a record now holding seven
- **WHEN** the standing is read
- **THEN** it reports the record anchored up to the fourth entry and three
  entries written after it

#### Scenario: A break beyond the anchor

- **GIVEN** a record anchored at the fourth entry whose sixth entry was edited
- **WHEN** the record is read
- **THEN** the chain's verdict reports the break at the sixth entry, and the
  standing still reports the record anchored up to the fourth

### Requirement: The anchor is not an entry in the record

Anchoring SHALL NOT append to the record. No entry SHALL describe an anchor,
because an entry written about an anchor would move the head that anchor had
just pinned and leave the record permanently one entry ahead of its own
evidence.

#### Scenario: Anchoring changes nothing in the record

- **GIVEN** a record holding some number of entries
- **WHEN** it is anchored
- **THEN** the record holds the same entries, and its head is unchanged

### Requirement: Anchoring is signed by the server alone and spends only its fee

An anchor SHALL be signed with the server's own fee-paying account and no
other, SHALL be submitted by the server only, and SHALL move no funds other
than the transaction fee. No part of the browser SHALL be able to choose the
account, the bytes or the position anchored.

#### Scenario: The bytes are the server's own

- **WHEN** a caller asks the server to anchor
- **THEN** the caller supplies nothing that reaches the anchored bytes, which
  are built from the record the server holds

#### Scenario: Nothing is transferred

- **WHEN** an anchor is written
- **THEN** the transaction registers data and transfers no amount of any token

### Requirement: Everything the server's fee-paying account signs is signed one at a time

Every transaction signed with the server's fee-paying account — settling a
payment, writing an anchor of the record's head, and writing an age check's
request or audit anchor alike — SHALL pass through one queue, so that no two of
them are being built, signed or submitted at once. Two transactions signed
concurrently from one account would be built against the same next position in
that account's sequence, and one of them would be rejected; a payment SHALL
never be the one that loses.

#### Scenario: An anchor and a settlement at once

- **WHEN** an anchor and a payment settlement are started at the same moment
- **THEN** one completes before the other begins, and both succeed

#### Scenario: Two anchors at once

- **WHEN** two anchors are started at the same moment
- **THEN** one completes before the other begins, the second names the first
  as its predecessor, and neither is lost

#### Scenario: An age check's anchor and a settlement at once

- **WHEN** an age check's anchor and a payment settlement are started at the
  same moment
- **THEN** one completes before the other begins, and both succeed

### Requirement: An anchor releases the queue before it waits on the chain

An anchor SHALL hold the queue for building, signing and submitting only, and
SHALL release it before waiting for finalisation — the account's next position
is spent at submission, so nothing after that needs the queue. A payment SHALL
therefore never wait on an anchor's finalisation.

#### Scenario: A payment does not wait for an anchor to finalise

- **GIVEN** an anchor that has been submitted and is waiting for finalisation
- **WHEN** a payment settlement is started
- **THEN** it proceeds without waiting for that anchor's wait to end

#### Scenario: An anchor waits for a settlement, and that is the right way round

- **GIVEN** a settlement that has been submitted and is waiting for
  finalisation
- **WHEN** an anchor is started
- **THEN** it waits until the settlement is done before submitting, because a
  notarisation delayed costs nothing and a payment delayed costs something
- **AND** the settlement holds the queue for its whole duration, finalisation
  included, because it signs, submits and waits inside one call the server
  cannot divide — so the cost of the asymmetry falls on anchors and never on a
  payment

### Requirement: An anchor that is not the record's head is neither indexed nor part of a standing

The server now writes anchors about things other than the record's head. Such
an anchor SHALL NOT be added to the record's anchor index and SHALL NOT change
the record's standing. A standing SHALL continue to be decided only from
anchors of the record's head. What is forbidden is entry into the record's
index: the server MAY keep its own separate record of anchors it wrote about
something else, and such a record SHALL NOT be read when a standing is decided.

#### Scenario: An age check's anchors are written

- **GIVEN** a record with one confirmed anchor of its head
- **WHEN** an age check writes its request and audit anchors
- **THEN** the index still holds one anchor, and the standing is unchanged

#### Scenario: A standing ignores anchors that are not the head's

- **GIVEN** a record whose only anchors on the chain are an age check's
- **WHEN** the standing is decided
- **THEN** it reports that nothing is anchored

#### Scenario: The two kinds cannot be mistaken for one another

- **WHEN** an anchor's bytes are read from the chain
- **THEN** its type says which kind it is, so bytes written about an age check
  are never read as being about the record's head

#### Scenario: A separate record of an age check's anchors is kept

- **GIVEN** a record with one confirmed anchor of its head, and a kept record of
  the audit anchors an age check wrote
- **WHEN** the standing is decided
- **THEN** the standing is decided from the record's index alone, and is the
  same as it would be if the separate record did not exist

### Requirement: No library call signs from that account on its own behalf

A library call that builds, signs and submits a transaction from the server's
fee-paying account on its own behalf SHALL NOT be used, however convenient it
is. Such a call reads the account's next position itself, outside the queue,
which is the very race the queue exists to prevent.

#### Scenario: A library offers to anchor for us

- **GIVEN** a library call that would anchor by signing and submitting on its
  own
- **WHEN** an age check's anchors are written
- **THEN** that call is not used, and the bytes are submitted through the queue
  instead

#### Scenario: What goes through the queue

- **WHEN** an age check's request and audit anchors are written
- **THEN** each passes through the same queue every other transaction of that
  account uses
