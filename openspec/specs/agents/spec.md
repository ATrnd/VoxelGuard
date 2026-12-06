# agents Specification

## Purpose

The agent robots the player meets in the scene: the cast of three that steps out
of the gate when a service is chosen, how each one looks before and after its
verification, how it moves, the quest marker above it, and how the player hovers
and selects it.

## Requirements

### Requirement: Stepping out of the gate

When a service is chosen and agents are found, three robots SHALL appear at the
centre of the portal and glide in straight lines to the three slots in front of
the gate, easing out, each one taking a little longer than the last.

#### Scenario: Three agents found

- **WHEN** the round for the chosen service finds its three agents
- **THEN** three robots appear at the portal's centre at the same moment and
  glide out, arriving after about 0.9, 1.35 and 1.8 seconds, as in
  05-robots-stepping-out.png (which shows two)
- **AND** nothing is visible behind or inside the portal before they appear

### Requirement: A cast of three, one of each kind

Every round's cast SHALL hold exactly three agents, one of each kind: an agent
that claims no identity, a legitimate agent that passes, and an agent disguised
as legitimate that fails — so every round shows every outcome.

#### Scenario: One of each kind

- **WHEN** a round's cast is formed
- **THEN** it holds exactly one agent claiming nothing, one legitimate agent and
  one disguised agent
- **AND** no round can be formed with two of a kind or a kind missing

#### Scenario: Positions are shuffled

- **WHEN** many rounds are played
- **THEN** each role appears in each of the three slots, so the slot never hints
  at the role

### Requirement: The cast size comes from the game's service data

The number of agents in a round's cast SHALL be read from the chosen service's
own available-agent count, never stated again where the cast is formed, so the
count the service window shows and the number of robots that arrive can never
disagree.

#### Scenario: The count is not restated

- **WHEN** the cast for the market data report is formed
- **THEN** its size is the service data's available-agent count
- **AND** a cast size written out beside that count instead of read from it
  fails a test

#### Scenario: The window and the floor agree

- **WHEN** the service window says how many agents are available and the player
  chooses that service
- **THEN** exactly that many robots step out of the gate

### Requirement: Identical until verified

Every agent SHALL look exactly the same until its verification has finished:
same model, colours, face, lights, flame and marker colour, and nothing about
its slot or timing SHALL depend on its true role.

#### Scenario: Merchant, villain and stranger side by side

- **WHEN** the three agents have stepped out and none has been verified
- **THEN** their robots, faces, lights, flames and silver markers cannot be told
  apart, apart from the bob phase
- **AND** none shows the verified look, a smile, glowing lights or a gold marker
  before its check

### Requirement: Verification reveals the look

After verification an agent's robot SHALL change at once to the look of its
verdict, and an agent whose check could not be completed SHALL not change at
all.

#### Scenario: Agent passes

- **WHEN** an agent's verification passes
- **THEN** its robot switches at once to the blue verified look with a smile and
  glowing green lights, and its marker turns gold

#### Scenario: Disguise drops

- **WHEN** a disguised agent's verification fails
- **THEN** its robot switches at once to the charcoal-and-red villain look with
  glowing red X eyes and red lights, and its marker turns red, as in
  05-verdict-villain-caught.png

#### Scenario: Agent that claimed nothing fails

- **WHEN** an agent that claimed no identity fails its check
- **THEN** its robot keeps the unverified look and its marker turns red, as in
  05-verdict-stranger-failed.png

#### Scenario: Check unavailable

- **WHEN** an agent's check cannot be completed
- **THEN** its robot and its silver marker stay exactly as they were

### Requirement: The reveal needs no role

Which look a failed agent takes SHALL be decided by whether that agent claimed
an identity, together with a plain pass or fail — never by a role the game's
state does not hold. Nothing SHALL have to state that an agent is legitimate, a
villain or a stranger for the right robot to be drawn.

#### Scenario: A failed check and a claim are enough

- **WHEN** a robot's look is chosen for an agent whose check has failed
- **THEN** an agent that claimed an identity takes the villain look and an agent
  that claimed nothing keeps the unverified look
- **AND** no role is read, passed or reported to choose between them

### Requirement: Idle motion

While standing, every robot SHALL float gently up and down on its flame without
turning, and its flame SHALL shimmer continuously from its core colour at the
nozzle to its edge colour at the tip.

#### Scenario: Waiting robots

- **WHEN** robots stand in their slots
- **THEN** each bobs by less than one voxel about every three seconds, out of
  step with its neighbours, always facing the player, its flame flickering

### Requirement: Quest marker

Every agent waiting for the player SHALL carry a floating, slowly spinning "!"
above its head in the colour of its state, hidden while paying and after
payment.

#### Scenario: Marker visible

- **WHEN** robots stand in their slots before payment
- **THEN** a blocky "!" floats above each head, bobbing and turning slowly, in
  its exact colour regardless of lighting, as in 05-robots-standing.png

#### Scenario: Marker after payment

- **WHEN** the player pays an agent
- **THEN** that agent's marker disappears, and comes back if the payment fails

#### Scenario: Click the marker

- **WHEN** the player clicks a marker
- **THEN** it selects its agent exactly as clicking the robot does

### Requirement: Selection

Clicking a robot or its marker SHALL select that agent and show a green ring on
the floor under it; clicking another robot SHALL move the selection.

#### Scenario: Select an agent

- **WHEN** the player clicks a robot without dragging during a round
- **THEN** a thin green ring appears on the floor around it, as in
  05-robot-selected.png, and "agent selected" is reported with its id

#### Scenario: Hover an agent

- **WHEN** the pointer moves over a robot or its marker while it can be selected
- **THEN** the cursor becomes a pointer and the robot itself does not change

#### Scenario: Robot leaves under the pointer

- **WHEN** a hovered robot leaves or disappears
- **THEN** the cursor returns to the default

#### Scenario: Select another agent

- **WHEN** an agent is selected and the player clicks another robot
- **THEN** the ring moves to the other robot

### Requirement: Leaving

When the round ends, or an agent is sent away, its robot SHALL glide back along
the same line into the portal over 0.8 seconds, easing out, and vanish there.

#### Scenario: Round over

- **WHEN** the round resets
- **THEN** all robots glide back into the portal centre and disappear

#### Scenario: One agent sent away

- **WHEN** the player sends one agent away
- **THEN** only that robot glides back and disappears, and its marker is hidden

### Requirement: Robots take the pointer over the gate

A robot standing in front of the gate SHALL receive the pointer before the gate
behind it.

#### Scenario: Robot in front of the gate

- **WHEN** the player clicks a robot drawn over the gate
- **THEN** the robot is selected and the service window does not open

### Requirement: Agents reach the scene as plain state

An agent SHALL reach the scene as a plain value — its id, its slot, its stage
and its verdict — and the scene SHALL report a selection back as a plain value
carrying the agent's id. No type from the rendering library SHALL cross that
boundary, and the scene SHALL read no service of its own.

#### Scenario: The cast arrives as plain values

- **WHEN** the page hands the round's cast to the scene
- **THEN** it passes plain values through the scene's handle, and no type from
  the rendering library crosses that boundary

#### Scenario: A selection comes back plain

- **WHEN** the player selects an agent
- **THEN** the scene reports the agent's id as a plain value, which the page
  logs

### Requirement: The robots' numbers are pinned without a browser

Every number the robots, their flame, their marker and their ring are built
from SHALL live in a module that imports no rendering library and is read by
both the tests and the scene code, so a value can never be pinned in a test and
written out again where it is drawn.

#### Scenario: The numbers are proven without a renderer

- **WHEN** the tests run with no browser
- **THEN** the model's totals, every look's colours, the flame's cells and
  per-frame shape, the marker, the ring and all the motion are checked against
  that module
- **AND** a test reads the drawing code as text and fails if it writes out a
  number that module already holds

### Requirement: The robot data is drawn from the briefed source

The robot and marker data the game draws SHALL be copies of the files under
`docs/visual-spec/data/`, held where the game may import them, and those copies
SHALL be byte-for-byte identical to the source.

#### Scenario: The copies match the source

- **WHEN** the tests run
- **THEN** each copy is read as text and compared with the file under
  `docs/visual-spec/data/`, and any difference fails

#### Scenario: Only the visible voxels are drawn

- **WHEN** a robot is built
- **THEN** only the 2,212 visible voxels of the 7,224 are drawn, and nothing
  hidden catches the pointer

### Requirement: A verdict reaches the robot and its card together

An agent's verdict SHALL reach its robot and its card from one answer on the
same frame, so neither can show a verdict the other does not. A robot SHALL NOT
be told a verdict by the card, nor the card by the robot.

#### Scenario: Both change on the same frame

- **WHEN** an agent's verification finishes
- **THEN** its robot's look and marker and its card's pill, title and rows all
  change on the next frame, from the same answer

#### Scenario: The player's press is what starts it

- **WHEN** the player presses Verify on an agent's card
- **THEN** that agent's verification is started through the game's own actions,
  and no other agent changes

#### Scenario: An unfinished check changes neither

- **WHEN** an agent's check cannot be completed
- **THEN** its robot and its silver marker stay exactly as they were, and its
  card reveals nothing about it

### Requirement: An agent leaves when it is sent away from its card

An agent SHALL leave the floor when the player sends it away from its card, and
at no other time: not when its card is hidden, not when another agent is
selected, and not when a verdict lands.

#### Scenario: Sent away

- **WHEN** the player sends an agent away
- **THEN** that robot glides back into the portal and the others stay

#### Scenario: Hiding the card leaves the robot standing

- **WHEN** the player hides an agent's card
- **THEN** that robot stays exactly where it is

#### Scenario: A verdict never sends an agent away

- **WHEN** an agent passes, fails or is refused
- **THEN** it stays on the floor until the player sends it away
