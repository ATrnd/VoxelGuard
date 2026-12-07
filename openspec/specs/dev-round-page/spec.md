# dev-round-page Specification

## Purpose

Describes the developer harness for playing a whole round by hand against the
stand-in services: when it may load, how it reaches the game, the cast it can
assemble, the controls it offers, what it shows, and the limits on what it is
allowed to look like.

## Requirements

### Requirement: The harness never reaches players

The harness SHALL live where the production build cannot include it, and nothing
outside development SHALL be able to use it. It SHALL load only in development.

#### Scenario: Looking for it in what players receive

- **GIVEN** a production build of the web app
- **WHEN** the build is searched for the harness
- **THEN** no part of it appears

#### Scenario: Trying to use it from the game

- **GIVEN** any part of the game, the services, the scene or the real interface
- **WHEN** it tries to use the harness
- **THEN** it is not permitted, so the harness cannot be wired in by accident

### Requirement: The harness opens only when it is asked for

In development the harness SHALL load only when the person at the browser asks
for it, by a marker in the address. It SHALL have a page of its own, which is
not the root URL and which shows nothing of the game, and without the marker
that page SHALL stay empty. The harness SHALL place itself in its own area of
that page and SHALL NOT replace or decorate anything else on it.

#### Scenario: An ordinary development page

- **GIVEN** the web app running in development
- **WHEN** the harness page is opened without the marker
- **THEN** the harness does not appear and the page is empty

#### Scenario: Asking for the harness

- **GIVEN** the web app running in development
- **WHEN** the harness page is opened with the marker in the address
- **THEN** the harness appears in its own area, on a page with nothing else on
  it

#### Scenario: The marker is not a way in from the game

- **GIVEN** the root URL, which opens the game page
- **WHEN** it is opened with the marker in the address
- **THEN** the game page appears as it always does, and the harness does not

#### Scenario: Somebody opening it for the first time

- **GIVEN** a developer who has never seen the harness
- **WHEN** they read the development README
- **THEN** it names the address that opens the harness and says what the harness
  is for and what it is not

### Requirement: The harness drives the real round, through the real way in

The harness SHALL play the round by driving the same runtime the real interface
will drive, built from the stand-in services. Exactly one place in the harness
SHALL build that runtime; every control and every readout SHALL reach the game
only through the runtime's own interface.

#### Scenario: Pressing a control

- **GIVEN** the harness with a round under way
- **WHEN** any control is pressed
- **THEN** the action is taken by asking the runtime, and nothing else decides it

#### Scenario: Reaching past the runtime

- **GIVEN** the harness
- **WHEN** a control or readout tries to use a stand-in service, a payment or
  delivery service, or the rules directly
- **THEN** it is not permitted, because that would no longer rehearse how the
  real interface is wired

### Requirement: The cast of a round is chosen before it starts

The harness SHALL let whoever is running it choose which agents arrive and what
each one turns out to be when verified — legit, villain, stranger, or a check
that cannot be run — and whether payments fail and whether deliveries fail. It
SHALL NOT decide how many agents arrive or in what order.

#### Scenario: Choosing a villain and a legit agent

- **GIVEN** the harness before a round starts
- **WHEN** a villain and a legit agent are chosen as the cast
- **THEN** those two are the agents available to arrive in that round
- **AND** verifying each reveals exactly what it was chosen to be

#### Scenario: Making a delivery fail

- **GIVEN** the harness with deliveries set to fail
- **WHEN** a payment goes through
- **THEN** the delivery that follows fails, and the order says why

#### Scenario: Nobody arrives on their own

- **GIVEN** a cast that has been chosen
- **WHEN** the round is requested
- **THEN** no agent has arrived yet, because each arrival is a control somebody
  presses

### Requirement: Every action the runtime offers has a control

The harness SHALL offer a control for each of: request a round, choose a
service, an agent arrives, pick an agent, verify an agent, pay an agent, send an
agent away, end the round, collect a delivery, and try a failed delivery again.

#### Scenario: Playing a round by hand

- **GIVEN** the harness with a cast chosen
- **WHEN** request, choose a service, arrive, pick, verify and pay are pressed in
  turn
- **THEN** each action is taken and the round moves on accordingly

#### Scenario: Collecting what was delivered

- **GIVEN** a round whose payment went through and whose delivery has arrived
- **WHEN** the collect control is pressed for that order
- **THEN** the order reads as collected

### Requirement: Nothing is hidden to keep the player from being refused

Every control SHALL stay available whether or not the action would be allowed,
and the answer SHALL come from the runtime. The harness SHALL NOT decide for
itself which actions are allowed, because a control it hid could never be used
to exercise a refusal.

#### Scenario: Paying an agent that was never verified

- **GIVEN** an agent that has arrived but has not been verified
- **WHEN** the pay control is pressed for that agent
- **THEN** the control was available, the attempt was refused, and the refusal is
  shown with its reason

#### Scenario: Ending a round too early

- **GIVEN** a round that has not yet reached picking an agent
- **WHEN** the end-round control is pressed
- **THEN** it is refused with the rules' own reason, and the round is unchanged

#### Scenario: Watching something the runtime has only just started

- **GIVEN** a payment that has been asked for and not yet answered
- **WHEN** the readouts are read
- **THEN** they say a payment is running, rather than catching up only once it
  has finished

### Requirement: An answer that has not arrived yet can be watched

The harness SHALL be able to hold the stand-ins' answers back and release them
on demand, one waiting step at a time, so a verification, payment or delivery can
be seen in progress. Releasing SHALL let through only what is waiting at that
moment.

#### Scenario: Watching a verification in progress

- **GIVEN** the harness with answers held back
- **WHEN** an agent is verified
- **THEN** that verification shows as in flight and no outcome has been recorded
- **AND** pressing release produces the outcome

#### Scenario: Two steps watched one after the other

- **GIVEN** a verification that has been released and its outcome recorded
- **WHEN** a payment is then asked for
- **THEN** the payment is held back in its turn, rather than answering
  immediately

### Requirement: What is shown is only ever what the runtime says

Every readout SHALL be built from what the runtime reports when it reports a
change, and the harness SHALL keep no separate copy of the round, the orders or
what is in flight. A readout SHALL NOT be able to disagree with the runtime.

#### Scenario: A change anywhere

- **GIVEN** the harness showing a round
- **WHEN** anything about the round, the orders or what is in flight changes
- **THEN** every readout is rebuilt from the runtime and matches it

#### Scenario: Something that happened without a control being pressed

- **GIVEN** a payment that has just gone through
- **WHEN** its delivery arrives by itself, with nobody pressing anything
- **THEN** the readouts show it, because they follow the runtime rather than the
  controls

### Requirement: The round, the agents, the orders and what is in flight are all visible

The harness SHALL show, as plain text: which step the round is on with its number
and label, each agent in the round with its status, every order with its status,
and which verifications, payments and deliveries are in flight.

#### Scenario: Reading where the round stands

- **GIVEN** a round that has reached verifying
- **WHEN** the readouts are read
- **THEN** the step shows as number 4 and its label, and the picked agent shows
  as being verified

#### Scenario: An order that outlived its round

- **GIVEN** a round that was paid for and then ended, with its delivery still
  running
- **WHEN** the readouts are read
- **THEN** the round reads as finished and the order is still listed, with its
  delivery in flight

### Requirement: Everything that happened is listed with its reason

The harness SHALL keep a running list, newest activity included, of every event
the rules accepted, every event they refused, and every action the runtime
refused before asking a service — each with the reason given for it.

#### Scenario: A villain caught

- **GIVEN** a round in which a villain has been verified
- **WHEN** the list is read
- **THEN** it shows the verification starting and then failing, revealing villain

#### Scenario: A reason for every refusal

- **GIVEN** any action that was refused
- **WHEN** the list is read
- **THEN** the entry names the reason it was refused, exactly as the runtime or
  the rules gave it

### Requirement: The harness can be started over without a reload

A reset control SHALL discard the runtime, the round and the orders and build a
fresh session with the currently chosen cast, so one experiment can follow
another without the page being reloaded.

#### Scenario: Running a second experiment

- **GIVEN** a round that was played to a collected delivery
- **WHEN** reset is pressed
- **THEN** the round reads as a fresh first round, no orders are listed, the
  activity list is empty, and nothing is in flight

### Requirement: A whole round can be played through the controls alone

The harness's controls SHALL be sufficient to take a round from being requested
to a delivery collected, with nothing else touched. This SHALL be checked
automatically, so the harness cannot stop working as the game changes without
somebody noticing.

#### Scenario: One round, start to finish

- **GIVEN** the harness mounted with a legit agent in the cast
- **WHEN** its controls are pressed in turn — request, choose a service, arrive,
  pick, verify, pay, collect
- **THEN** the round ends with the order collected and its delivery reference
  shown

#### Scenario: The game changes underneath it

- **GIVEN** a change elsewhere that breaks how the harness drives a round
- **WHEN** the project's checks are run
- **THEN** they fail, rather than the harness quietly no longer working

### Requirement: The harness looks like a harness and nothing more

The harness SHALL present only plain controls and plain text readouts. It SHALL
NOT present the roadmap, the Agent Card, the service window, the order tracker
or any other player-facing screen, and SHALL NOT imply their layout or visuals.
Whether an agent appears at all is a matter of text here, never of appearance.

#### Scenario: Looking for a design in it

- **GIVEN** the harness on screen
- **WHEN** it is examined for the real interface
- **THEN** none of the player-facing screens is present, in part or in outline

#### Scenario: It starts to look designed

- **GIVEN** work on the harness that begins to arrange it like a real screen
- **WHEN** that is noticed
- **THEN** the work stops and the real screen is specified instead, because UI is
  never invented

### Requirement: The harness can verify against the stand-in or the real thing

The harness SHALL let whoever is running it choose whether verification is
answered by the stand-in or by the real service, with payment and delivery still
answered by stand-ins either way.

#### Scenario: Choosing the stand-in

- **GIVEN** the harness set to verify against the stand-in
- **WHEN** an agent is verified
- **THEN** the answer is the configured one, with nothing leaving the machine

#### Scenario: Choosing the real service

- **GIVEN** the harness set to verify against the real service, and that service
  running
- **WHEN** an agent whose badge is valid is verified
- **THEN** the answer says it passed, revealing legit

#### Scenario: A whole round against the real check

- **GIVEN** the harness set to verify against the real service
- **WHEN** a round is played from request to a collected delivery
- **THEN** the verification was real and the payment and delivery were stood in,
  so a whole round can be watched before a payment service exists

#### Scenario: The real service is not running

- **GIVEN** the harness set to verify against the real service, which is not
  running
- **WHEN** an agent is verified
- **THEN** the round shows the check as unavailable and the agent is not branded
- **AND** the harness keeps working, so the stand-in can be chosen instead

### Requirement: A request the harness got wrong is in the activity list

When verification fails because the request itself was wrong, the harness SHALL
show that in its activity list, distinctly from the service being unavailable.

#### Scenario: Reading the log after a bad request

- **GIVEN** a verification refused because the request was malformed
- **WHEN** the activity list is read
- **THEN** it says the request was wrong, not merely that the check could not be
  run

### Requirement: The harness shows why a verification turned out as it did

The agents readout SHALL show, beside each agent's status, what that agent's
most recent verification found: which check did not hold when it failed, or the
reason when it could not be run.

#### Scenario: An agent that failed

- **GIVEN** an agent whose verification failed because one check did not hold
- **WHEN** the agents readout is read
- **THEN** it shows that agent as failed and names the check that did not hold

#### Scenario: An agent that could not be checked

- **GIVEN** an agent whose verification came back unavailable
- **WHEN** the agents readout is read
- **THEN** it gives the reason and shows no checks

#### Scenario: An agent that passed

- **GIVEN** an agent whose verification passed
- **WHEN** the agents readout is read
- **THEN** it shows that it passed, with nothing presented as having failed

#### Scenario: An agent nobody has verified yet

- **GIVEN** an agent that has arrived and not been verified
- **WHEN** the agents readout is read
- **THEN** it shows the agent's status with no finding beside it

#### Scenario: Answering the question without the console

- **GIVEN** somebody watching a round who wants to know why an agent failed
- **WHEN** they read the page
- **THEN** the answer is on it, rather than only in the browser's console

### Requirement: A real delivery can be switched on, and only over a real payment

The harness SHALL offer a switch between the stood-in delivery and the real
one. Because a real delivery exists only for an order that was really bought,
switching the real delivery on SHALL switch the real payment on with it, and
switching the real payment off SHALL switch the real delivery off with it.

#### Scenario: Turning the real delivery on

- **WHEN** the real delivery is switched on
- **THEN** the real payment is on as well, and the round buys for real before it
  delivers

#### Scenario: Turning the real payment off

- **WHEN** the real payment is switched off
- **THEN** the real delivery is off too, rather than left asking the server
  about an order nothing bought

#### Scenario: Staying with the stand-in

- **WHEN** neither switch is touched
- **THEN** the stood-in delivery answers, and no server is needed to play a
  round

### Requirement: A delivered report can be viewed and downloaded from the page

For an order the runtime reports as delivered, the harness SHALL offer a way to
view the report and a way to download it. The readable form SHALL be shown as
the text it is, unrendered, and the download SHALL be the browser's own, so
what is proven is the handle rather than a copy of it. Neither SHALL be offered
for an order the runtime does not report as delivered.

#### Scenario: Viewing a delivered report

- **GIVEN** an order the runtime reports as delivered
- **WHEN** it is asked to be viewed
- **THEN** the report's readable text appears on the page, exactly as it was
  served

#### Scenario: Downloading a delivered report

- **GIVEN** an order the runtime reports as delivered
- **WHEN** it is asked to be downloaded
- **THEN** the browser saves the file the handle points at, rather than the page
  assembling one

#### Scenario: An order that has not been delivered

- **WHEN** an order that is unpaid, paid and awaiting delivery, or failed is
  looked at
- **THEN** neither a view nor a download is offered for it

#### Scenario: A delivery that failed

- **GIVEN** an order whose delivery failed
- **WHEN** the page is read
- **THEN** it says the delivery failed and why, and still offers to try again

### Requirement: The harness shows what has been recorded

The harness SHALL show the entries the log holds, each with its position, its
source, and what its payload says, so the record can be read beside the work
that produced it. It SHALL show the log as the server holds it rather than a
copy the page kept, because a page showing its own recollection of the log
could not show the log being tampered with.

#### Scenario: A round is played

- **GIVEN** a round played in the harness against the real server
- **WHEN** the log readout is read
- **THEN** it lists the verification, payment and delivery entries the server
  recorded, in order, each with its position

#### Scenario: A verification's checks

- **GIVEN** a verification the server answered
- **WHEN** the log readout is read
- **THEN** its entry shows the checks behind the outcome, or the reason when
  there was no verdict

#### Scenario: Each entry says where it came from

- **WHEN** the log readout is read
- **THEN** each entry shows its source

#### Scenario: Nothing recorded yet

- **GIVEN** an empty log
- **WHEN** the log readout is read
- **THEN** it says that nothing has been recorded, rather than showing nothing

### Requirement: The harness shows whether the chain is intact

The harness SHALL show the verdict of verifying the log beside the entries.
When the chain is broken it SHALL name the first broken entry and what is wrong
with it. When nothing is anchored the readout SHALL make clear that an intact
verdict means the record is consistent with itself and not that it is the
record that was written; when an anchor confirms the record the readout SHALL
say what the anchor proves instead.

#### Scenario: An intact chain

- **GIVEN** a log that has not been edited and no anchor
- **WHEN** the log readout is read
- **THEN** it reports the chain intact, how many entries it holds, and that
  intact means consistent with itself

#### Scenario: A tampered chain

- **GIVEN** a log one of whose entries was edited by hand
- **WHEN** the readout is refreshed
- **THEN** it reports the chain broken, names that entry as the first broken
  link, and says what is wrong with it

#### Scenario: The log cannot be reached

- **GIVEN** a server that is not running
- **WHEN** the log readout is refreshed
- **THEN** it says the log could not be read, and does not report a verdict

#### Scenario: An intact chain the anchor confirms

- **GIVEN** a log that has not been edited and a confirmed anchor
- **WHEN** the log readout is read
- **THEN** it reports the chain intact and no longer says that is only
  consistency with itself, because the anchor says otherwise

### Requirement: The harness shows the anchor's standing

The harness SHALL show the anchor's standing beside the log's verdict, in plain
text: that nothing is anchored, or the position proven with how many entries
were written after it, or that the record is contradicted, or that the anchor
could not be confirmed. It SHALL name the latest anchor's transaction, so
whoever is at the browser can look it up on the chain themselves.

#### Scenario: Nothing anchored yet

- **GIVEN** a server that has never anchored
- **WHEN** the readout is read
- **THEN** it says nothing is anchored

#### Scenario: An anchored record

- **GIVEN** a record anchored at an earlier position
- **WHEN** the readout is read
- **THEN** it says up to which position the record is anchored, how many
  entries were written after it, and names the transaction

#### Scenario: A contradicted record

- **GIVEN** a record the chain contradicts
- **WHEN** the readout is read
- **THEN** it says the record is contradicted, names the position, and does not
  report it as merely broken or merely intact

#### Scenario: The anchor could not be confirmed

- **GIVEN** an anchor whose transaction the node could not be asked about
- **WHEN** the readout is read
- **THEN** it says the anchor could not be confirmed, and claims nothing either
  way about the record

### Requirement: The harness offers a control that anchors now

The harness SHALL offer a control that asks the server to anchor the record,
and SHALL show what the server answered. The control SHALL stay available
whether or not anchoring would succeed, as every other control does, and the
page SHALL send nothing of its own with the request — what gets anchored is the
server's record, never the page's idea of it.

#### Scenario: Anchoring from the page

- **GIVEN** a record holding entries
- **WHEN** the anchor control is pressed
- **THEN** the server anchors, and the readout shows the new standing with its
  transaction

#### Scenario: Anchoring fails

- **GIVEN** a server that cannot reach the node
- **WHEN** the anchor control is pressed
- **THEN** the page says the anchor was not written and why, and shows no
  standing it did not get from the server

#### Scenario: The control is always there

- **GIVEN** an empty record
- **WHEN** the page is read
- **THEN** the anchor control is present and pressable, and pressing it says
  there was nothing to anchor

### Requirement: The readout describes every kind of entry the record can hold

The harness's log readout SHALL describe every payload kind the record's
vocabulary allows. A kind it cannot describe SHALL fail the build rather than
be shown as a blank or a partial line, because a readout that quietly stops
describing one kind of entry misrepresents the record by omission.

#### Scenario: An age check in the record

- **GIVEN** a record holding an age check the server judged
- **WHEN** the log is read in the harness
- **THEN** the entry is described in one line, naming the outcome

#### Scenario: A passed age check

- **GIVEN** a record holding a passed age check
- **WHEN** the log is read
- **THEN** the line names the request anchor's transaction and the hash of the
  audit record

#### Scenario: A new payload kind with no line written for it

- **WHEN** a payload kind is added to the record's vocabulary and the readout
  is not given a line for it
- **THEN** the harness fails to compile

### Requirement: The readout tells an outage apart from a failed age check

An age check that reached no judgement SHALL be described as not having been
checked, and SHALL NOT be described as failed. A node that could not be asked
is not a player who is too young, and the readout is where somebody would
otherwise read it as one.

#### Scenario: A check that reached no judgement

- **GIVEN** a record holding an age check whose outcome is that no judgement
  was reached
- **WHEN** the log is read
- **THEN** the line says it could not be checked, and does not say failed

#### Scenario: A failed check

- **GIVEN** a record holding a failed age check
- **WHEN** the log is read
- **THEN** the line says failed, and carries the reason

### Requirement: The readout shows nothing personal about a player

The line describing an age check SHALL show no date of birth and no attribute
value. The entry has nowhere to put one, so this is a property of the record
rather than of the readout — and it is where a reader would see one if it ever
existed.

#### Scenario: Reading a passed age check

- **GIVEN** a record holding a passed age check
- **WHEN** the log is read
- **THEN** no date and no attribute value appears in the line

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
