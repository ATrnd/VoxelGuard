# server-runtime Specification

## Purpose

Describes what the server is and how it comes up: where it listens, how it is
configured, what it refuses to start without, what it answers when asked whether
it is working, and the rule that a dependency it cannot reach is reported rather
than fatal.

## Requirements

### Requirement: The server answers only the local machine

The server SHALL listen on the local machine's loopback address only, and SHALL
NOT listen on every network interface. Which address it listens on SHALL NOT be
a setting, so that no configuration mistake can widen it.

#### Scenario: Reaching the server from the same machine

- **GIVEN** the server running
- **WHEN** a request is made from the same machine
- **THEN** it is answered

#### Scenario: Reaching the server from elsewhere on the network

- **GIVEN** the server running
- **WHEN** a request is made from another machine on the network
- **THEN** there is nothing listening for it, because the server was never
  offered to the network

#### Scenario: Trying to widen it by configuration

- **WHEN** the settings are examined for a way to change the listening address
- **THEN** there is none, because the address is not a setting

### Requirement: The server is configured from the environment, and checked before it starts

The server SHALL read its settings from the environment when it starts and check
them before it listens. A setting that is required and absent, or present and
malformed, SHALL stop the server from starting.

#### Scenario: Starting with everything it needs

- **GIVEN** every required setting present and well formed
- **WHEN** the server starts
- **THEN** it listens, and says so

#### Scenario: Starting with a setting missing

- **GIVEN** a required setting that is absent
- **WHEN** the server is started
- **THEN** it refuses to start and never listens

#### Scenario: Starting with a setting that makes no sense

- **GIVEN** a setting that is present but not a value of the kind it must be
- **WHEN** the server is started
- **THEN** it refuses to start, exactly as if the setting were missing

### Requirement: A refusal to start names the settings, never their contents

When the server refuses to start, it SHALL name every setting that is wrong, so
one attempt is enough to learn all of them. It SHALL NOT report what any setting
contained, however harmless the content looks.

#### Scenario: Three settings missing at once

- **GIVEN** three required settings absent
- **WHEN** the server is started
- **THEN** the refusal names all three, not only the first

#### Scenario: A setting with a secret in it

- **GIVEN** a setting whose value is wrong and also sensitive
- **WHEN** the server refuses to start
- **THEN** the message names the setting and says what was expected of it
- **AND** the value appears nowhere in what was written out

### Requirement: Every setting the server reads is written down with a placeholder

The project SHALL keep an example environment file naming every setting the
server reads. It SHALL contain placeholder values only, never a real one.

#### Scenario: Somebody setting the server up for the first time

- **GIVEN** a developer with a fresh copy of the project
- **WHEN** they copy the example environment file and fill it in
- **THEN** it names every setting the server requires, and the server starts

#### Scenario: Looking for a real value in the example

- **WHEN** the example environment file is read
- **THEN** every value in it is plainly a placeholder

### Requirement: Anyone can ask whether the server is up

The server SHALL answer a health request saying that it is running and which
network it is configured for. The network it reports SHALL be one the project
recognises, established when the settings were checked.

#### Scenario: Asking a running server

- **GIVEN** the server running and configured for testnet
- **WHEN** a health request is made
- **THEN** the answer says the server is up and names testnet

#### Scenario: Asking about a network nobody configured

- **GIVEN** a network name that the project does not recognise
- **WHEN** the server is started with it
- **THEN** it refuses to start, so health can never report a network that does
  not exist

### Requirement: The status answer includes a real look at the chain

The server SHALL offer a status request that, as well as the health answer, asks
the configured Concordium node one read-only question and reports the answer —
including which node it reached and how far the chain has got.

#### Scenario: Asking for status while the node is answering

- **GIVEN** the server configured for a Concordium node that is answering
- **WHEN** a status request is made
- **THEN** the answer says the chain is reachable
- **AND** it reports the node's version and how far the chain has got

#### Scenario: Reading nothing but reading it for real

- **GIVEN** a status request
- **WHEN** what the server asked the node is examined
- **THEN** it only read; nothing was sent, signed or changed

### Requirement: A node that cannot be reached is reported, never fatal

The server SHALL wait no longer than a set time for the node. A node that is
slow, unreachable or failing SHALL make the status answer report the chain as
unavailable with a reason, and SHALL NOT stop the server or prevent it from
answering anything else.

#### Scenario: The node is unreachable

- **GIVEN** a Concordium node that cannot be reached
- **WHEN** a status request is made
- **THEN** the answer says the chain is unavailable, and gives a reason
- **AND** the answer still says the server itself is up

#### Scenario: The node is too slow

- **GIVEN** a node that does not answer within the time allowed
- **WHEN** a status request is made
- **THEN** waiting stops when the time is up and the chain reads as unavailable

#### Scenario: Asking again after an outage

- **GIVEN** a status request that reported the chain unavailable
- **WHEN** the node recovers and status is asked again
- **THEN** it reports the chain reachable, because nothing was remembered about
  the outage

#### Scenario: The server survives it

- **GIVEN** a node that has been unreachable several times over
- **WHEN** a health request is made afterwards
- **THEN** the server answers it normally, having never stopped running

### Requirement: Only the web workspace's development origin may call the server from a browser

The server SHALL permit browser requests from the web workspace's development
origin and from no other. It SHALL NOT permit any origin, and SHALL NOT keep a
list of several.

#### Scenario: A page from the development origin

- **GIVEN** the web workspace running at its development origin
- **WHEN** a page there calls the server
- **THEN** the browser is told that origin is allowed

#### Scenario: A page from anywhere else

- **GIVEN** a page served from any other origin
- **WHEN** it calls the server
- **THEN** the browser is not told that origin is allowed

#### Scenario: Looking for a wildcard

- **WHEN** what the server tells browsers about origins is examined
- **THEN** it names one origin, and is never a wildcard

### Requirement: What the server writes out never contains a secret

The server SHALL NOT write out any key, the environment as a whole, or any
setting's value except the two named here: **the port it is listening on and
the network it is configured for**, which somebody needs in order to use it.
Every other setting SHALL be referred to by name only. The exception is a
closed list, so nothing has to be judged sensitive or not.

#### Scenario: Starting up with settings in place

- **GIVEN** a server configured and starting normally
- **WHEN** everything it wrote out is examined
- **THEN** the only setting values in it are the port and the network
- **AND** no other setting's value appears at all

#### Scenario: A refusal to start

- **GIVEN** settings that are wrong
- **WHEN** everything the server wrote out is examined
- **THEN** it names the settings and what each should have been, and contains no
  value at all — not even the port, which was not accepted

#### Scenario: Looking for a way to dump the environment

- **WHEN** the server's code is examined for anything that writes out the
  environment as a whole
- **THEN** there is none

### Requirement: The chain can be stood in for, so tests need no network

Asking the chain SHALL be reachable only through one small interface, so a test
can supply a stand-in that answers without a network. The project's standard
checks SHALL NOT require the internet.

#### Scenario: Testing the status answer without a network

- **GIVEN** a stand-in for the chain that answers immediately
- **WHEN** the status answer is tested
- **THEN** it is tested fully, with nothing reaching the network

#### Scenario: Testing an outage without an outage

- **GIVEN** a stand-in that refuses to answer
- **WHEN** the status answer is tested
- **THEN** it reports the chain unavailable, without anything being unplugged

#### Scenario: Committing on a train

- **GIVEN** a developer with no internet connection
- **WHEN** they run the project's checks and commit
- **THEN** everything passes, because no standard check needs the network

### Requirement: One check does use the real testnet, and says so

The project SHALL keep exactly one clearly marked check that calls the real
Concordium testnet, runnable by hand. It SHALL be excluded from the standard
checks and from the pre-commit hook.

#### Scenario: Running it on purpose

- **GIVEN** a developer who wants to know the testnet still answers
- **WHEN** they run the marked check by hand
- **THEN** it calls the real testnet and reports what it found

#### Scenario: Running the standard checks

- **WHEN** the project's standard checks run
- **THEN** the marked check does not, so nothing fails because the testnet is
  busy or the machine is offline

### Requirement: The server verifies an agent when asked, and decides it itself

The server SHALL offer a request that takes an agent's claimed on-chain token,
or the absence of one, and answers with a verification result. The verdict SHALL
be the server's own, established from the registry.

#### Scenario: Asking for an agent to be verified

- **GIVEN** the server running and an agent's claimed token
- **WHEN** verification is requested for it
- **THEN** the answer is a verification result

#### Scenario: Asking about an agent that claims nothing

- **GIVEN** a request that says the agent claims no token
- **WHEN** verification is requested
- **THEN** the answer is a verification result, reached without the registry
  being asked

### Requirement: A verification request may say nothing but what the agent claims

The request SHALL accept the claimed token and nothing else. A request carrying
any other field — a role, an outcome, a set of checks — SHALL be rejected rather
than ignored, so that nothing can be submitted that looks like a verdict.

#### Scenario: Somebody sending in a verdict

- **GIVEN** a request that includes a role or an outcome alongside the claimed
  token
- **WHEN** the server receives it
- **THEN** it is rejected, and no verification is performed

#### Scenario: Somebody sending extra fields

- **GIVEN** a request carrying a field the server does not expect
- **WHEN** the server receives it
- **THEN** it is rejected rather than ignored, because quietly dropping it would
  hide a misunderstanding

#### Scenario: A request with nothing in it

- **GIVEN** a request that does not say what the agent claims, one way or the
  other
- **WHEN** the server receives it
- **THEN** it is rejected as malformed

### Requirement: A malformed verification request is answered without any outside call

A request the server cannot make sense of SHALL be rejected before the registry
is asked. The rejection SHALL say what was wrong with the request and SHALL NOT
be phrased as a verdict about an agent.

#### Scenario: A claim of the wrong shape

- **GIVEN** a request whose claimed token is not of the expected form
- **WHEN** the server receives it
- **THEN** it is rejected, nothing outside is called, and the answer is not a
  verification result

#### Scenario: Telling the two apart

- **GIVEN** a rejected request and a verification that came back unavailable
- **WHEN** the two answers are compared
- **THEN** they are plainly different: one says the request was wrong, the other
  says the check could not be run

### Requirement: The server pays for an order when asked

The server SHALL offer a request that takes the reference of an order and the
agent to be paid, and answers with a payment outcome. Whether the payment
happened SHALL be the server's own finding, established from the chain.

#### Scenario: Asking for an order to be paid

- **GIVEN** an order and an agent already established as legit
- **WHEN** the server is asked to pay for that order
- **THEN** it answers with the outcome of the payment, carrying the
  transaction's identifier when it succeeded and a reason when it did not

#### Scenario: A request carrying its own answer

- **WHEN** a paying request carries any field that would assert the outcome —
  a success, a transaction identifier, a settled flag
- **THEN** the request is rejected rather than ignored, so nothing can be
  submitted that looks like a receipt

#### Scenario: A request the server cannot make sense of

- **WHEN** a paying request is malformed or names no order
- **THEN** it is rejected before anything is signed or submitted, and the
  rejection says what was wrong with the request rather than reporting a
  failed payment

### Requirement: A paying request carries no key and no account

The keys and accounts a payment is made with SHALL be the server's settings
alone. A paying request SHALL NOT carry a key, an account address, or a choice
of who pays, and a request carrying one SHALL be rejected rather than ignored.
The browser SHALL hold no key at any point.

#### Scenario: A request naming its own payer

- **WHEN** a paying request carries an account address or a key
- **THEN** it is rejected, and nothing it named is used

#### Scenario: Where the payer comes from

- **WHEN** the server pays for an order
- **THEN** the paying account and the fee-paying account are taken from its
  settings, so the browser cannot influence either

### Requirement: The server establishes the agent's legitimacy again before paying

The server SHALL establish for itself, at the time of paying, that the agent
being paid is legit, by asking the registry again. A verdict reached earlier —
by the browser, by an earlier request, or by this server in a previous round —
SHALL NOT be sufficient to move money. A request SHALL NOT be able to assert or
supply a verdict.

#### Scenario: Paying an agent that verifies again

- **GIVEN** a paying request for an agent
- **WHEN** the server establishes the agent as legit by asking the registry
- **THEN** the payment proceeds

#### Scenario: An agent that no longer verifies

- **GIVEN** an agent the browser established as legit earlier
- **WHEN** the registry no longer establishes that agent as legit at the time of
  paying
- **THEN** no payment is made, and the reason says the agent did not verify

#### Scenario: The registry cannot be reached when paying

- **WHEN** the registry cannot be reached at the time of paying
- **THEN** no payment is made, and the outcome is distinguishable from an agent
  that was asked about and found not legit

#### Scenario: A request carrying a verdict

- **WHEN** a paying request carries a role, an outcome, or a set of checks
- **THEN** it is rejected rather than ignored, so a verdict can never arrive
  from outside

### Requirement: The payee is the agent's own on-chain wallet

The account a payment is sent to SHALL be the wallet belonging to the verified
agent, as established by the server's own check of the registry. It SHALL NOT be
taken from the request, from anything the browser holds, or from configuration
naming a recipient.

#### Scenario: Paying the wallet the registry gives

- **GIVEN** an agent the server has just established as legit
- **WHEN** the payment is sent
- **THEN** it goes to the payment wallet the registry gives for that agent, and
  to no other account

#### Scenario: A request naming a recipient

- **WHEN** a paying request carries a recipient address
- **THEN** it is rejected rather than ignored, and the address it named is never
  used

#### Scenario: A verified agent with no wallet to pay

- **WHEN** the agent verifies but the check's result carries no wallet
- **THEN** no payment is made, and the reason says the payee could not be
  established

### Requirement: Paying requires its accounts and keys to be configured

The server SHALL require settings naming the account that pays, the account that
pays the chain fee, and a signing key for each. Any of them absent or malformed
SHALL stop the server from starting, and the refusal SHALL name the settings
without reporting what any of them contained.

#### Scenario: Starting without a key

- **GIVEN** a server whose paying or fee-paying key is absent or malformed
- **WHEN** it starts
- **THEN** it refuses to listen and names the settings that are wrong

#### Scenario: Refusing without leaking

- **WHEN** the server refuses to start because a key is malformed
- **THEN** the refusal names the setting only, and no part of the key's content
  appears in the output

### Requirement: The server reports an order's payment without paying for it

The server SHALL offer a request that takes the reference of an order and
answers with that order's payment outcome. It SHALL establish the answer from
what it recorded and, where that is not yet settled, from the chain. It SHALL
NOT submit anything, sign anything, or make a payment.

#### Scenario: Asking about a settled payment

- **GIVEN** an order whose payment the chain records as successful
- **WHEN** the server is asked about it
- **THEN** the answer says it was paid, carrying the transaction's identifier

#### Scenario: Asking about a payment the chain has since settled

- **GIVEN** an order whose payment was recorded as submitted and unconfirmed
- **WHEN** the server is asked about it and the chain now records it as
  successful
- **THEN** the answer says it was paid
- **AND** what the server recorded is brought up to date, so the next answer
  needs no second look at the chain

#### Scenario: Asking about a payment the chain rejected

- **GIVEN** an order whose transaction the chain records as rejected
- **WHEN** the server is asked about it
- **THEN** the answer says the payment failed

#### Scenario: Asking about one still not confirmed

- **WHEN** the server is asked about an order whose payment is still
  unconfirmed
- **THEN** the answer says it is pending, carrying the transaction's identifier

#### Scenario: Asking never pays

- **WHEN** the server is asked about any order, whatever the answer
- **THEN** nothing is submitted and nothing is signed

#### Scenario: Asking about an order nobody paid for

- **WHEN** the server is asked about an order it has no payment recorded for
- **THEN** the answer says so, and is distinguishable from a payment that failed

#### Scenario: Asking when the record cannot be read

- **WHEN** what the server recorded cannot be read
- **THEN** the answer says the payment could not be established, and does not
  claim the order was never paid for

### Requirement: A request to report a payment carries only the order

The request SHALL accept the order's reference and nothing else. A request
carrying any other field — an outcome, a transaction, an amount, an account, a
key, a verdict — SHALL be rejected rather than ignored.

#### Scenario: A request carrying its own answer

- **WHEN** the request carries an outcome or a transaction
- **THEN** it is rejected rather than ignored, so nothing can be submitted that
  looks like a receipt

#### Scenario: A request carrying a key or an account

- **WHEN** the request carries a key or an account address
- **THEN** it is rejected, and nothing it named is used

#### Scenario: A request that makes no sense

- **WHEN** the request is malformed or names no order
- **THEN** it is rejected before anything is read, and the rejection says what
  was wrong with the request rather than reporting a payment

### Requirement: The server keeps the report it paid for

When a purchase from the agent succeeds, the server SHALL keep what it received
alongside the transaction, and SHALL keep it where a restart does not lose it.
A report SHALL NOT be discarded on the strength of the payment having been
recorded, because obtaining it again costs money.

#### Scenario: A report arrives with the payment

- **GIVEN** a purchase the agent answers with a report
- **WHEN** the purchase succeeds
- **THEN** the report is kept against that order, and the payment is reported as
  it would have been anyway

#### Scenario: The report is still there after a restart

- **GIVEN** an order whose report was kept
- **WHEN** the server is started again
- **THEN** the same report is still held for that order, byte for byte

#### Scenario: An answer that cannot be used

- **WHEN** the agent's answer is not readable as a report, or names a different
  order
- **THEN** nothing is kept for that order, and the answer is rejected as a value
  rather than raised as an error

#### Scenario: The report cannot be kept

- **GIVEN** a purchase that succeeded and a store that cannot be written
- **WHEN** the payment is reported
- **THEN** it still says the money moved, because it did
- **AND** the delivery for that order later fails with a reason distinguishing
  "the report was not kept" from "nothing was ever bought"

### Requirement: The server answers a delivery for an order

The server SHALL answer a request for an order's delivery with either the
delivery — a reference identifying it, plus what is needed to view it and to
download it — or a failure carrying a reason. It SHALL NOT buy anything in the
course of answering, and SHALL NOT report a failure as an error.

#### Scenario: An order that was bought

- **GIVEN** an order whose report the server holds
- **WHEN** its delivery is asked for
- **THEN** the answer carries a reference, a way to view the report and a way to
  download it

#### Scenario: An order nothing was bought for

- **WHEN** a delivery is asked for an order no report is held for
- **THEN** the answer is a failure saying so, and nothing is bought

#### Scenario: Asked twice

- **GIVEN** an order whose delivery has already been answered
- **WHEN** its delivery is asked for again
- **THEN** the same delivery is answered, and no second purchase is made

#### Scenario: The store cannot be read

- **WHEN** what the server holds cannot be read
- **THEN** the answer distinguishes "could not look" from "nothing was bought"

### Requirement: A delivery request carries only the order

A request for a delivery SHALL carry the order and nothing else. A request
carrying anything that would decide the answer — an outcome, a reference, a
report, a price or an account — SHALL be rejected rather than ignored.

#### Scenario: Naming only the order

- **WHEN** a delivery request carries just the order
- **THEN** it is accepted

#### Scenario: Naming no order

- **WHEN** a delivery request names no order
- **THEN** it is rejected, and nothing is looked up

#### Scenario: Carrying an answer with it

- **WHEN** a delivery request carries an outcome, a delivery reference, a report
  or an account
- **THEN** it is rejected, rather than the extra being ignored

#### Scenario: A request too large to be an order reference

- **WHEN** a delivery request is larger than a request naming one order could be
- **THEN** it is rejected without being read to the end

### Requirement: The server serves the report in both of its forms

The server SHALL serve the readable form of a held report for viewing and the
keepable form for downloading, each addressed by the delivery's own reference.
The keepable form SHALL be offered as a file to save, named after the order it
belongs to. Neither SHALL be served for a reference nothing is held for.

#### Scenario: Viewing a report

- **WHEN** the readable form is asked for by a delivery's reference
- **THEN** the report's readable text is served, as the text it is

#### Scenario: Downloading a report

- **WHEN** the keepable form is asked for by a delivery's reference
- **THEN** the report's keepable data is served as a file to save, named after
  its order

#### Scenario: A reference nothing is held for

- **WHEN** either form is asked for by a reference the server holds nothing for
- **THEN** nothing is served, and the answer says so without naming anything
  else the server holds

#### Scenario: Reaching the two forms from the browser

- **GIVEN** the one origin the server answers
- **WHEN** either form is asked for from it
- **THEN** it is served, and neither is required to be asked for in the way the
  deciding requests are

### Requirement: The handles the server answers with carry no address

What the server returns for viewing and for downloading SHALL NOT state where
the server is. The caller SHALL resolve them against the address it already
reaches the server at, so the server never has to be told its own public
address.

#### Scenario: Looking at a handle

- **WHEN** a delivery's handles are examined
- **THEN** neither names a host, a port or a scheme

#### Scenario: Looking for a setting

- **WHEN** the server's settings are examined for its own public address
- **THEN** there is none, because nothing it answers needs one

### Requirement: The server keeps the hash-chained log

The server SHALL hold the log, in a file whose location is derived from the
server's own installed location rather than from the directory it was started
in. An unreadable log SHALL be reported as an outage and SHALL NOT be treated
as an empty log, because mistaking a file it cannot read for a record of
nothing is how a chain silently restarts.

#### Scenario: Started from a different directory

- **WHEN** the server is started from any working directory
- **THEN** it reads and appends to the same log file

#### Scenario: No log exists yet

- **GIVEN** the server has never recorded anything
- **WHEN** the log is read
- **THEN** it answers an empty chain rather than an error

#### Scenario: The log cannot be read

- **GIVEN** a log file the server cannot read
- **WHEN** the log is read
- **THEN** it answers an outage, and does not answer an empty chain

#### Scenario: The last line was half written

- **GIVEN** a log whose final line is an incomplete write
- **WHEN** the log is read and verified
- **THEN** it is reported as a break rather than quietly skipped

### Requirement: The server records each verification, payment and delivery

The server SHALL record an entry when it answers a verification, when a payment
reaches an outcome, and when a delivery is kept, served or refused. A
verification's entry SHALL carry the claimed token, because the server does not
know which round or which agent the game has in mind, and a payment's and a
delivery's SHALL carry the order.

#### Scenario: A verification is answered

- **WHEN** the server answers a verification, whatever the outcome
- **THEN** an entry is recorded carrying the claimed token and the outcome

#### Scenario: A payment is refused before anything was signed

- **WHEN** a payment is refused
- **THEN** an entry is recorded saying so, because a refusal is an outcome the
  server witnessed

#### Scenario: A delivery is refused

- **WHEN** a delivery is asked for and the server does not hold it
- **THEN** an entry is recorded carrying the order and the reason

### Requirement: Failing to record never changes the answer

If an entry cannot be recorded, the server SHALL still do and answer the work.
A verification SHALL still be answered, a payment SHALL still settle, and a
delivery SHALL still be served. The failure SHALL be reported in the server's
own output, and SHALL NOT be reported to the caller as a failure of the work.

#### Scenario: The log cannot be written

- **GIVEN** a log file the server cannot write to
- **WHEN** a verification is requested
- **THEN** it is answered exactly as it would have been, and the failure to
  record is reported in the server's output

#### Scenario: A payment is not held up by the record

- **GIVEN** a log file the server cannot write to
- **WHEN** a payment is made
- **THEN** it settles and is answered as it would have been

### Requirement: The log can be read together with its verdict

The server SHALL answer a request to read the log with its entries, with the
verdict of verifying them, and with the standing of its latest anchor, so a
reader is never shown entries without being told whether they hold together,
and never shown a verdict without being told what the chain can say about it.
The verdict SHALL name the first broken link when the chain is broken.

#### Scenario: Reading an intact log

- **WHEN** the log is read
- **THEN** the answer carries its entries, a verdict of intact, and the
  anchor's standing

#### Scenario: Reading a tampered log

- **GIVEN** a log one of whose entries has been edited outside the server
- **WHEN** the log is read
- **THEN** the answer carries its entries and a verdict naming that entry as
  the first broken link

#### Scenario: Asked for with the wrong method

- **WHEN** the log's path is requested with a method it does not answer
- **THEN** the server refuses the method rather than answering the log

#### Scenario: An intact log contradicted by its anchor

- **GIVEN** a log that was edited and rehashed throughout, so verifying it
  reports it intact
- **WHEN** the log is read
- **THEN** the answer carries the verdict of intact together with a standing
  of contradicted

#### Scenario: Read with no anchor written

- **GIVEN** nothing has been anchored
- **WHEN** the log is read
- **THEN** the answer carries its entries, its verdict, and a standing saying
  nothing is anchored

### Requirement: The server anchors the record after a paid order

When an order is paid for, the server SHALL anchor the record after it has
answered the payment. The payment SHALL NOT wait on the anchor, SHALL NOT fail
because of it, and SHALL NOT be answered differently because of it — anchoring
is work the server does after the answer has gone, exactly as recording is.

#### Scenario: A payment is answered before the anchor

- **WHEN** an order is paid for
- **THEN** the payment is answered, and the anchor is written after that answer

#### Scenario: Anchoring fails

- **GIVEN** a node that will not accept the transaction
- **WHEN** an order is paid for
- **THEN** the payment is answered exactly as it would have been, and the
  failure to anchor is reported in the server's own output

#### Scenario: A payment that did not succeed

- **WHEN** a payment is refused or ends without settling
- **THEN** no anchor is written for it

### Requirement: The server offers a request that anchors on demand

The server SHALL offer a request that anchors the record now and answers what
happened: the anchor that was written, or the reason none was. The request
SHALL carry nothing, because everything anchored comes from the record the
server holds. A request carrying any field SHALL be rejected rather than
having it ignored.

#### Scenario: Anchoring on demand

- **GIVEN** a record holding entries
- **WHEN** the anchor request is made
- **THEN** an anchor is written, and the answer carries its position, hash and
  transaction

#### Scenario: A request carrying a field

- **WHEN** the anchor request carries any field
- **THEN** it is rejected, and nothing is submitted

#### Scenario: Asked for with the wrong method

- **WHEN** the anchor path is requested with a method it does not answer
- **THEN** the server refuses the method rather than anchoring

#### Scenario: Nothing to anchor

- **GIVEN** a record holding no entries
- **WHEN** the anchor request is made
- **THEN** nothing is submitted, and the answer says there was nothing to
  anchor

### Requirement: The server waits no longer than a set time for an anchor

The server SHALL require a setting naming how long it waits for an anchor's
transaction to finalise, and SHALL give up at that deadline rather than wait on
the chain indefinitely. Giving up SHALL leave the anchor unindexed and SHALL
NOT be reported as the record being contradicted.

#### Scenario: The deadline passes

- **GIVEN** a transaction that has not finalised
- **WHEN** the server's deadline passes
- **THEN** it stops waiting, the anchor is not indexed, and the answer says
  the deadline passed

#### Scenario: The setting is missing or wrong

- **WHEN** the server starts with that setting malformed
- **THEN** it refuses to start, naming the setting and never its value

### Requirement: The server holds its anchor index beside the record

The server SHALL hold its index of confirmed anchors in a file whose location
is derived from the server's own installed location rather than from the
directory it was started in. An unreadable index SHALL be reported as an outage
and SHALL NOT be treated as an index holding nothing, because mistaking a file
it cannot read for no anchors would report an anchored record as unanchored.

#### Scenario: Started from a different directory

- **WHEN** the server is started from any working directory
- **THEN** it reads and appends to the same index file

#### Scenario: No index exists yet

- **GIVEN** the server has never anchored
- **WHEN** the standing is read
- **THEN** it says nothing is anchored rather than answering an error

#### Scenario: The index cannot be read

- **GIVEN** an index file the server cannot read
- **WHEN** the standing is read
- **THEN** it answers an outage, and does not say nothing is anchored

### Requirement: The server offers a request that begins an age check

The server SHALL offer a request that begins an age check and answers with a
session reference it minted and the proof request to put to the wallet. The
request body SHALL carry nothing: there is nothing a caller could say that the
server would use, and a body that proposes a session or an outcome SHALL be
ignored rather than honoured.

#### Scenario: Beginning a check

- **WHEN** the request to begin an age check is made
- **THEN** it is answered with a session reference and the proof request to
  put to the wallet

#### Scenario: A caller that proposes a session

- **GIVEN** a request body naming a session reference of the caller's choosing
- **WHEN** the age check is begun
- **THEN** the server's own reference is answered and the caller's is ignored

#### Scenario: The check cannot be begun

- **GIVEN** a chain that will not finalize the request anchor
- **WHEN** the request to begin an age check is made
- **THEN** it is answered with a plain statement that the check could not be
  begun, and no session reference is handed out

### Requirement: The server offers a request that finishes an age check

The server SHALL offer a request that takes a session reference and a proof,
judges the proof itself, and answers the outcome. A body missing either, or
naming a session the server did not mint, SHALL be refused without the chain
being asked anything.

This request's body SHALL be allowed to be as large as a real proof, which is
substantially larger than any identifier the server accepts elsewhere. A proof
a wallet produced SHALL NOT be refused for its size.

#### Scenario: Finishing a check

- **GIVEN** a session the server minted and a proof answering its request
- **WHEN** the request to finish the age check is made
- **THEN** it is answered with the outcome the server judged

#### Scenario: A proof the size a real one is

- **GIVEN** a session the server minted and a proof of the size a wallet
  really produces
- **WHEN** the request to finish the age check is made
- **THEN** it is read and judged, and not refused for its size

#### Scenario: A session the server never minted

- **GIVEN** a session reference the server never minted
- **WHEN** the request to finish an age check is made
- **THEN** it is refused, and nothing was asked of the chain

#### Scenario: A malformed body

- **GIVEN** a body with no proof in it
- **WHEN** the request to finish an age check is made
- **THEN** it is refused, saying what was missing, and nothing was asked of the
  chain

#### Scenario: A body too large even for a proof

- **GIVEN** a body larger than any proof could be
- **WHEN** the request to finish an age check is made
- **THEN** it is refused for its size, and nothing was asked of the chain

#### Scenario: A session finished twice

- **GIVEN** a session whose age check has already been judged
- **WHEN** a further proof is submitted for it
- **THEN** it is refused, and the outcome already reached is unchanged

### Requirement: The server answers whether a session is locked

The server SHALL answer, for a session reference, whether its age-restricted
features are locked or unlocked. A reference it never minted SHALL be answered
locked rather than refused, because a caller learning the difference would
learn which references exist.

#### Scenario: A session that has proved nothing

- **GIVEN** a session the server minted whose check has not been judged
- **WHEN** its state is asked for
- **THEN** it is answered locked

#### Scenario: A session that passed

- **GIVEN** a session whose age proof the server judged as passed
- **WHEN** its state is asked for
- **THEN** it is answered unlocked

#### Scenario: A reference the server never minted

- **GIVEN** a session reference the server never minted
- **WHEN** its state is asked for
- **THEN** it is answered locked, and the answer is no different from that for
  a minted session that has proved nothing

### Requirement: The server refuses to begin more checks than it will pay for

Beginning an age check costs the server a transaction fee, so the server SHALL
refuse to begin one while a configured number of the checks it has already
begun are still unjudged. The refusal SHALL say that too many checks are in
flight, and SHALL NOT submit anything.

#### Scenario: Too many unjudged checks

- **GIVEN** the configured number of begun checks still unjudged
- **WHEN** a further age check is begun
- **THEN** it is refused, saying too many are in flight
- **AND** nothing was submitted to the chain

#### Scenario: Room freed by a judgement

- **GIVEN** the configured number of begun checks still unjudged
- **WHEN** one of them is judged, and a further check is then begun
- **THEN** it begins

#### Scenario: A fresh server

- **GIVEN** a server that has begun no checks
- **WHEN** an age check is begun
- **THEN** it begins

### Requirement: An age check requires the settings only an operator can choose

The server SHALL require the minimum age and the identity providers whose
credentials are accepted, and SHALL refuse to start when either is absent or
out of range, naming the setting and never a value. Neither may be defaulted:
a server that silently chose an age or an issuer would enforce a policy nobody
asked for.

#### Scenario: A setting is missing

- **GIVEN** an environment with no minimum age set
- **WHEN** the server is started
- **THEN** it refuses to start, naming the setting

#### Scenario: A minimum age out of range

- **GIVEN** a minimum age that is not a plausible age
- **WHEN** the server is started
- **THEN** it refuses to start, naming the setting and the range, and never the
  value given

#### Scenario: No identity provider is accepted

- **GIVEN** an environment accepting an empty list of identity providers
- **WHEN** the server is started
- **THEN** it refuses to start, because a check that accepts no issuer can only
  ever fail

### Requirement: A limit an age check needs always falls back to a limit

Every age-check setting that expresses a limit — how long a request anchor is
waited for, how many begun checks may be unjudged at once, and how long a
session lives — SHALL be optional and SHALL fall back to a **finite** default.
A missing limit SHALL NEVER mean no limit: an absent setting is the case most
likely to occur in practice, and it is the one case where falling back to
unbounded would be worst.

#### Scenario: Every limit is absent

- **GIVEN** an environment setting none of these limits
- **WHEN** the server is started
- **THEN** it starts, and each limit holds a finite value

#### Scenario: A limit set out of range

- **GIVEN** one of these limits set outside its range
- **WHEN** the server is started
- **THEN** it refuses to start, naming the setting and the range, and never the
  value given

#### Scenario: No limit can be configured away

- **WHEN** the configured limits are read
- **THEN** none of them is infinite and none of them is zero

### Requirement: Every age-check setting is written down with a placeholder

Every setting an age check reads SHALL appear in the tracked example
environment file with a placeholder, whether it is required or defaulted, so
that the list of what the server reads can be found in one place.

#### Scenario: Every setting is written down

- **WHEN** the tracked example environment file is read
- **THEN** each age-check setting appears in it with a placeholder

### Requirement: The server records each age check it judged

The server SHALL record every age check it judged in the hash-chained log, as
an entry of its own, after the answer has gone out and never before it. A
failure to record SHALL NOT change the outcome, the unlock, or the answer the
caller receives.

#### Scenario: A judged check

- **GIVEN** an age check the server judged
- **WHEN** the answer has gone out
- **THEN** an entry for it has been appended to the record

#### Scenario: Recording fails

- **GIVEN** a record that cannot be written to
- **WHEN** an age check is judged as passed
- **THEN** the caller still receives the outcome, the session is still
  unlocked, and the failure is reported in the server's own output

#### Scenario: The answer comes first

- **WHEN** an age check is judged
- **THEN** the answer is sent before the entry is appended, so recording never
  delays it

### Requirement: An age check can be stood in for, so tests need no network

Everything an age check does against the chain — anchoring, waiting for
finalization, and judging a proof — SHALL be reachable through something a test
can stand in for, so that the whole of an age check can be exercised with no
network and nothing signed or spent.

#### Scenario: A test begins and finishes a check

- **GIVEN** stood-in anchoring and judging
- **WHEN** an age check is begun and finished
- **THEN** both complete with no network call and nothing submitted

#### Scenario: Nothing is spent in a test

- **WHEN** the server's tests are run
- **THEN** no transaction has been signed or submitted

### Requirement: A request body is capped by what its own route could carry

Each route SHALL refuse a request body larger than that route's own largest
legitimate body, read no further than the cap, and answer that the body is too
large. A route whose largest legitimate body is a zero-knowledge proof SHALL
NOT be held to a cap chosen for a route whose largest legitimate body is an
identifier.

The refusal SHALL NOT name the cap and SHALL NOT name the size received: the
cap bounds what an unauthenticated caller may make the server buffer, and is
not a figure to publish.

#### Scenario: A proof larger than an identifier

- **GIVEN** a route that takes a zero-knowledge proof and a route that takes an
  order reference
- **WHEN** a body of several kilobytes is sent to each
- **THEN** the proof route accepts it and the reference route refuses it

#### Scenario: A body past its route's cap

- **WHEN** a body larger than its route's cap is sent
- **THEN** it is refused without being read to the end, and the answer says the
  body is too large

#### Scenario: What the refusal does not say

- **WHEN** a body is refused for being too large
- **THEN** the answer names neither the cap nor the size that was received

### Requirement: The server holds its record of audit anchors beside the record

The server SHALL hold its record of submitted audit anchors in a file of its
own, separate from the record's anchor index, whose location is derived from the
server's own installed location rather than from the directory it was started
in. A file it cannot read SHALL be reported as an outage and SHALL NOT be
treated as a file holding nothing, because mistaking one for the other would
report a written anchor as never written.

#### Scenario: Started from a different directory

- **WHEN** the server is started from any working directory
- **THEN** it appends to the same file

#### Scenario: No audit anchor has been written yet

- **GIVEN** the server has never anchored an age check
- **WHEN** the audit anchors are read
- **THEN** it says there are none rather than answering an error

#### Scenario: The file cannot be read

- **GIVEN** a file the server cannot read
- **WHEN** the audit anchors are read
- **THEN** it answers an outage, and does not say there are none

#### Scenario: Kept apart from the record's index

- **WHEN** the two files are compared
- **THEN** they are different files, and an audit anchor never appears in the
  record's anchor index

### Requirement: The anchor pre-flight submits nothing

The anchor pre-flight SHALL only read. It SHALL NOT submit a transaction, sign
anything or spend anything, in any section and under any argument it is given.

#### Scenario: A whole pre-flight run

- **WHEN** the pre-flight is run
- **THEN** nothing is signed and nothing is submitted, and the fee account's
  balance is unchanged

#### Scenario: Run with an anchor named by hand

- **WHEN** the pre-flight is run with a transaction given to it
- **THEN** it reads that transaction and still submits nothing

### Requirement: The anchor pre-flight lists the audit anchors recently submitted

The pre-flight SHALL report the most recently submitted audit anchors, newest
first and bounded in number, each with its transaction and the audit-record
hash it was recorded under. A file it cannot read SHALL be reported as
unreadable rather than as holding none, and SHALL be named as something needing
attention.

#### Scenario: Some have been submitted

- **GIVEN** a record of audit anchors holding several entries
- **WHEN** the pre-flight is run
- **THEN** it lists the most recent of them, newest first, each with its
  transaction and the hash it was recorded under

#### Scenario: None have been submitted

- **GIVEN** a record of audit anchors holding none
- **WHEN** the pre-flight is run
- **THEN** it says none have been written rather than reporting a problem

#### Scenario: The record of them cannot be read

- **GIVEN** a record of audit anchors that cannot be read
- **WHEN** the pre-flight is run
- **THEN** it reports it as unreadable, does not say there are none, and names
  it as needing attention

#### Scenario: No setting's value is printed

- **WHEN** the pre-flight reports the audit anchors
- **THEN** no setting's value appears, in this section as in every other

### Requirement: The pre-flight confirms each audit anchor it lists against the chain

For each audit anchor it lists, the pre-flight SHALL read that transaction back
off the chain and report whether its registered bytes are a version 1 audit
anchor carrying the hash it was recorded under. Bytes carrying a different hash
SHALL be named as something needing attention. An anchor the chain does not yet
know, or a read that fails, SHALL be reported as unconfirmed and SHALL NOT be
named as needing attention, because an audit anchor waits for no finalisation.

#### Scenario: The chain agrees

- **GIVEN** a listed anchor whose registered bytes carry the hash it was
  recorded under
- **WHEN** the pre-flight is run
- **THEN** it reports that anchor as confirmed

#### Scenario: The chain carries a different hash

- **GIVEN** a listed anchor whose registered bytes carry another hash
- **WHEN** the pre-flight is run
- **THEN** it reports the disagreement and names it as needing attention

#### Scenario: The chain does not know it yet

- **GIVEN** a listed anchor the chain has no record of
- **WHEN** the pre-flight is run
- **THEN** it reports that anchor as unconfirmed and does not name it as
  needing attention

#### Scenario: The bytes are of the other kind

- **GIVEN** a listed anchor whose registered bytes are a request anchor rather
  than an audit anchor
- **WHEN** the pre-flight is run
- **THEN** it says which kind the bytes are and names the disagreement as
  needing attention

### Requirement: The pre-flight resolves an audit anchor named by hand

The pre-flight SHALL accept a transaction given to it and report what that
transaction's registered bytes are and the hash they carry, whether or not it
has any record of that anchor. This is how an anchor written before any record
of them was kept is matched to the audit record it covers.

#### Scenario: An anchor nothing was recorded about

- **GIVEN** a transaction that registered an audit anchor, and no entry for it
- **WHEN** the pre-flight is run with that transaction
- **THEN** it reports the bytes as a version 1 audit anchor and the hash they
  carry

#### Scenario: A transaction that registered nothing of the kind

- **GIVEN** a transaction that is not a registration of data
- **WHEN** the pre-flight is run with that transaction
- **THEN** it says so rather than reporting a hash

#### Scenario: A transaction the chain does not know

- **GIVEN** a transaction the chain has no record of
- **WHEN** the pre-flight is run with that transaction
- **THEN** it says the chain does not know it, and the run does not fail with
  an error
