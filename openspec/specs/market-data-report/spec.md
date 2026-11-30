# market-data-report Specification

## Purpose

What the agent actually sells: figures read from the Concordium chain at the
moment of delivery, each carrying the block it was read at, in a form a person
can read and a form a machine can keep — with an optional plain-language
summary that is always marked as written by an AI.

## Requirements

### Requirement: Every figure is read from the chain, and says where from

Every figure in a report SHALL be read from the chain when the report is
produced. Each SHALL carry the block it was read at, so a reader can check it.
No figure SHALL be estimated, carried over from an earlier report, or written
into the code as a constant.

#### Scenario: Producing a report

- **WHEN** a report is produced
- **THEN** every figure in it came from the chain in that act of producing it
- **AND** each is accompanied by the block it was read at

#### Scenario: Checking a figure afterwards

- **GIVEN** a produced report
- **WHEN** a reader takes a figure and the block it names
- **THEN** they can ask the chain the same question and get the same answer

#### Scenario: A figure nobody can source

- **WHEN** a report would contain a figure with no block to attribute it to
- **THEN** the figure is left out rather than included unattributed

### Requirement: A report states the purchase that paid for it

A report SHALL state the order it belongs to, what was paid, which transaction
paid it, the block that transaction was finalized in, and the wallet it arrived
at. Every one of those SHALL be a fact the agent established for itself from the
chain and the registry; **none of them SHALL be taken from the request that
asked for the report.**

#### Scenario: Reading what was bought

- **WHEN** a report is read
- **THEN** it states the order, the amount paid, the payment transaction, the
  block it was finalized in, and the wallet it was paid to

#### Scenario: The amount actually paid

- **GIVEN** a payment for more than the price
- **WHEN** a report is read
- **THEN** the amount it states is what arrived, not what was asked for

#### Scenario: A request that states its own purchase

- **GIVEN** a request carrying an amount, a payee or an outcome
- **WHEN** a report is produced
- **THEN** none of what the request carried appears in it

#### Scenario: Nothing to state

- **WHEN** no payment has been established for an order
- **THEN** no report is produced, so no purchase can be stated about it

### Requirement: A report covers the chain and the asset it was paid in

A report SHALL describe the state of the chain and of the asset the agent is
paid in. It SHALL include how far the chain has got and how far it is finalized,
the activity in a recent window of blocks, and the paid asset's own supply and
precision.

#### Scenario: The chain's progress

- **WHEN** a report is read
- **THEN** it states the chain's height and its finalized height, and the time
  of the block it was read at

#### Scenario: Recent activity

- **WHEN** a report is read
- **THEN** it describes a recent window of blocks — how wide that window was,
  how quickly blocks were produced, and how many distinct validators produced
  them

#### Scenario: A window with no transactions in it

- **GIVEN** a recent window in which nothing was transacted
- **WHEN** a report is read
- **THEN** it says so in words, and does not omit the figure or present it as a
  bare zero

#### Scenario: The asset

- **WHEN** a report is read
- **THEN** it states the paid asset's total supply and the precision that supply
  is expressed in

#### Scenario: A figure the chain will not give

- **WHEN** one of these figures cannot be read
- **THEN** the report says that figure is unavailable, and the rest of the
  report is still produced

### Requirement: A report comes in a form to read and a form to keep

A report SHALL be produced in two forms: one meant for a person to read, and one
holding the figures as data. Both SHALL be tied to the order they were produced
for, and both SHALL describe the same figures.

#### Scenario: The two forms

- **WHEN** a report is produced
- **THEN** there is a form a person can read and a form holding the data
- **AND** both name the order they belong to

#### Scenario: They agree

- **WHEN** a figure is taken from the readable form and from the data form
- **THEN** they are the same figure

#### Scenario: The data form keeps its structure

- **WHEN** the data form is written down and read back
- **THEN** the result is identical to what was written

### Requirement: An AI summary is optional, labelled, and never required

A report MAY carry a short plain-language summary written by an AI. It SHALL be
labelled as AI-written wherever it appears. Its absence SHALL NOT make a report
incomplete, and no failure or delay in producing it SHALL prevent a report being
delivered.

#### Scenario: A summary is produced

- **WHEN** a summary is produced
- **THEN** it appears in the report, marked as written by an AI

#### Scenario: No summary is configured

- **GIVEN** an agent with no AI access configured
- **WHEN** a report is produced
- **THEN** the report is produced and delivered without a summary, and nothing
  reports a failure

#### Scenario: The summary takes too long

- **GIVEN** a summary that does not arrive within its deadline
- **WHEN** the report is produced
- **THEN** waiting stops and the report is delivered without a summary

#### Scenario: The summary fails

- **WHEN** producing the summary fails for any reason, including being declined
- **THEN** the report is delivered without a summary, and the delivery does not
  fail

#### Scenario: A declined summary is not asked for again

- **GIVEN** a request for a summary that was declined
- **WHEN** the report is produced
- **THEN** the same request is not sent again, and the report is delivered
  without a summary

#### Scenario: A reader can tell what is which

- **GIVEN** a report carrying a summary
- **WHEN** a reader looks at it
- **THEN** the figures and the AI-written text are distinguishable, and the
  figures are not presented as the AI's own findings

### Requirement: The summary sits after the purchase and above the figures

In the readable form, a summary SHALL appear immediately after the section about
the reader's own purchase and before every section of figures. Its label SHALL
be part of the heading it appears under, because a reader meets it before the
figures it was drawn from. The order of the figure sections SHALL NOT change
according to whether a summary is present.

#### Scenario: Where the summary appears

- **GIVEN** a report carrying a summary
- **WHEN** the readable form is read in order
- **THEN** the purchase comes first, the summary second, and every section of
  figures after it

#### Scenario: The label is in the heading

- **GIVEN** a report carrying a summary
- **WHEN** the heading above the summary is read
- **THEN** it says the summary was written by an AI

#### Scenario: The figures keep their order either way

- **WHEN** a report with a summary and a report without one are compared
- **THEN** the sections of figures appear in the same order in both

### Requirement: Only the figures are sent to produce a summary

What is sent in order to produce a summary SHALL consist only of the report's
own figures. It SHALL NOT contain a key, an account address, an order
reference, a transaction, a setting's value, or anything else private.

#### Scenario: What goes out

- **WHEN** a summary is asked for
- **THEN** everything sent consists of the report's figures and nothing else

#### Scenario: Looking for a secret in what was sent

- **GIVEN** an agent configured with keys and accounts
- **WHEN** what was sent to produce a summary is examined
- **THEN** none of those values appears in it

#### Scenario: Looking for the order

- **WHEN** what was sent to produce a summary is examined
- **THEN** the order reference and the payment's transaction do not appear in it

### Requirement: A summary is asked for a reading, never for reasoning

What is sent to produce a summary SHALL ask for a plain-language reading of the
figures. It SHALL NOT ask the writer to explain, justify, or show its reasoning.

#### Scenario: What the request asks for

- **WHEN** what was sent to produce a summary is examined
- **THEN** it asks for a reading of the figures, and asks for no reasoning,
  explanation or working

#### Scenario: Declined for asking

- **GIVEN** a request that was declined for asking the writer to reproduce its
  own reasoning
- **WHEN** that happens
- **THEN** the report is delivered without a summary, and what is sent is
  changed rather than sent again
