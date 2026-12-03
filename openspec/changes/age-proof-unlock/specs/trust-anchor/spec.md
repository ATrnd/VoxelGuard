# Spec Delta

## ADDED Requirements

### Requirement: An anchor that is not the record's head is neither indexed nor part of a standing

The server now writes anchors about things other than the record's head. Such
an anchor SHALL NOT be added to the record's anchor index and SHALL NOT change
the record's standing. A standing SHALL continue to be decided only from
anchors of the record's head.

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

## MODIFIED Requirements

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
