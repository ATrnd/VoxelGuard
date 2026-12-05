# Spec Delta

## MODIFIED Requirements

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
