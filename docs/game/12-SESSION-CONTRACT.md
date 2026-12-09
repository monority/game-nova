# NOVA — Session Contract (first playable)

Status: **PROPOSED — retained for execution, not owner-validated.** Date: 2026-12-04;
re-measured 2026-12-05 (Step154: two-technology door, reference line at tick 37).

This page is the answer to one measured finding: the simulation is sound and the
product has no goal. `docs/roadmap/Step145-playable-base-plan.md` §1.2 measured
it (a player who leaves the shipped opening alone for 431 ticks at 8× sees
population stuck at 10, zero alerts and unchanged stocks). Nothing here changes
a rule: every line describes what the engine already does, and names the file
that does it. Where a decision belongs to the owner, the status says so.

Status vocabulary, per `docs/DECISION-PROTOCOL.md`: **FACT** (measured in this
repository), **DECISION** (owner-validated), **RETAINED DEFAULT** (the plan's
recommended option, executed so the work can proceed, reversible without cost),
**OPEN**.

---

## 1. The promise

The UI copy, in the retained language (see §6 Q2):

> **« Tiens ta colonie jusqu'à l'Âge de l'Expansion. »**
>
> Jour 0 : 10 colons, 5 huttes de cueillette sur 5 coins, 5 puits, 1 parc,
> aucune ferme, aucun atelier — l'âge 1 est l'âge de pierre, on y paie tout en
> bois et on y mange ce que la terre donne. L'hiver arrive au tick 45 : ce qui
> reste sur le sol pourrit et rien ne repousse. La porte de l'Âge 2 demande un
> vrai village : 14 colons, 24 bâtiments, un grenier de 100 et deux découvertes ;
> le reste de la colonie t'appartient.

One session is **50 to 120 ticks — 25 to 60 seconds of simulation at 1×**, and
longer only because a player reads and thinks (wall-clock time is not measured;
no human playtest has happened). The measured minimum is executable:
`tests/session-contract.test.ts` plays the shipped board with the repository's
player, and the gate is open at **tick 37** — in the first season — with **17
colonists, 38 buildings, two technologies and 100 food** (the door asks 14
colonists; the reference line grows to 17 by the tick it opens, and the
"14 colonists, 34 buildings" this page cited until 2026-12-07 is the **t30**
state). The session is no longer a research race: it is the age's own economy
(`Step154`, 2026-12-05).

Since Step152 (2026-12-04) the door to the wood chain is **agriculture**: ten
mouths fill ten posts exactly, so the hand that works the camp has to be freed by
a farm (three mouths per hand) instead of a fifth field of berries. That is the
age's own lesson, and the contract's measured line now states it. `SPEED_SETTINGS` (`src/app/ui/kit.ts:14`)
runs 1× at **1 tick per second** (halved on 2026-12-09: the app ran twice as
fast as a slow city builder should, a year going by in 30 seconds). This page claimed "15 minutes" until 2026-12-04;
that number was never measured and is withdrawn rather than reworded.

Re-measured 2026-12-04 (Step151, "l'âge 1 est l'âge de pierre"): the price of an
Age-1 technology is **timber**, not money, and the opening ships none of the
productive chain — so the cheapest line is no longer research alone.

The player wins the session by reaching Age 2 with every colonist they started
with. Nothing else is scored, and losing colonists is not a game over — the
existing rule removes one colonist per unfed tick (`docs/STATE.md`, Needs), so
the session degrades instead of ending.

Since Step158 (2026-12-07) that clause is **read, not only written**: the colony
keeps the population each age began with (`GameState.ageStartPopulation`, saved
as v26) and the objective banner shows an end-of-age bilan the moment the door
opens — `Bilan de l'âge 1 — tick 37 · 10/10 colons gardés · 2 technologies ·
100 nourritures`. The line disappears when the player advances; the domain
fact is asserted by `tests/session-contract.test.ts` (all ten starting
colonists still there at the Age-1 gate).

## 2. The start state — FACT

`createInitialState` composes this colony (`src/domain/simulation/state.ts`,
`D2_POPULATION` … `D2_WATER`), and the shipped board carries two wood deposits
(120 + 120) and three stone piles (240 each, `src/content/world.ts`).

| Reading | Value | Where it comes from |
| --- | --- | --- |
| Colonists | 10, of 10 beds | 10 residences, 1 slot each |
| Food / water | 60 / 40 | `D2_FOOD`, `D2_WATER`; caps 180 / 80 |
| Wood / money / planks | 12 / 0 / 0 | `D2_WOOD`, `INITIAL_TREASURY` = 0, `D2_PLANKS` = 0 |
| Workplaces | 10 (5 gathering huts, 5 wells) | + 1 park, + the Colony Center |
| Buildings | 22 | 10 houses + 5 huts + 5 wells + 1 park + center |
| Foraging grounds | 5 cells × 250 food | `src/content/gathering.ts`, seeded in rings around the hearth |
| Technology | none researched | Age 1 gate needs 2, paid in wood (10 each); `tradeRoutes` is Age 2, priced in money (150 $) |
| Season | spring, tick 0 | a year is 4 × 15 ticks (`src/content/seasons.ts`) |

**Money does not exist in Age 1** (`MONEY_START_AGE = 2`, `src/domain/economy/economy.ts`):
taxes, commerce, upkeep and the crowding charge all read zero, and the treasury
is minted when the settlement enters Age 2 — the age that unlocks the workshop.

**FACT — the first lean season is winter, ticks 45–59.** Winter does not shut a
fixed share of the farms: it rests up to half of them *as far as the granary
can afford* (`LEAN_SEASON_IDLE_FARM_SHARE`, `LEAN_SEASON_AFFORDABLE_STOCK_SHARE`),
so the stock settles instead of emptying. That is why the session can promise
"no colonist lost" without a new rule.

## 3. What the session actually asks

Measured, the first session asks for **the age's economy, not a research race**:
open the wood chain, pay two technologies (20 wood), then grow to 14 colonists
and hold 100 food. The table records what binds and when, because a contract
that sells three decisions and requires one repeats the defect of a 15-minute
session that lasts one minute.

| Decision | In the first session | Measured evidence |
| --- | --- | --- |
| **Open the wood** (1 camp + 1 road + 1 freed hand) | **REQUIRED** — it is the only timber the gate can be paid with | the opening ships 12 wood and cuts none: research alone buys **one** technology and stalls for ever (executable, 120 ticks) |
| **Research** (20 wood, 2 techs) | **REQUIRED** — it is half the gate | the reference player opens the door at **tick 37**: 2 techs, 17 colonists, 100 food |
| **Houses and farms** | **REQUIRED** — the other half of the gate | 4 more houses and the farms that feed them; the gate asks 14 colonists and 100 food, so the colony must actually grow into it |
| **Water and air** | available, **never binds** | over 120 ticks, on both the passive and the active line: coverage 100 % (10 produced / 10 consumed), pollution 0, hydric pressure 0 |

Age 1's gate is the session's spine, and it is **not** met at boot: 14 colonists,
24 buildings, 100 food and 2 technologies are required
(`src/content/progression.ts`, `AGE_MILESTONES[1]`). The opening satisfies **none**
of the four (10 colonists, 22 buildings, 60 food, no technology), so the session
is the age's whole economy: the wood chain, two discoveries, four more houses and
the farms that fill the granary.

Step154 replaced the audit's reading: `Step147` F2 said one farm was enough to
meet `food 30`, and the old door could indeed be opened without a building. It
cannot any more — the door asks 14 colonists and 100 food, so houses and farms
are not optional. Consequence for P2/P3, stated rather than hidden: the session
is now the colony game the promise implies (gate at tick 37 of the first
season), and the reference line is measured, not hand-written.

## 4. What the player must be able to say after the session

These four sentences are the acceptance test of the whole product plan
(`Step145` §4.3); each one is checked on a capture plus a timed walkthrough, not
by asking the player. The session is 50–120 ticks of simulation; the walkthrough
is measured in wall-clock minutes and that measurement does not exist yet.

1. "I know why my population is not growing." → a full housing row and a packed
   granary both name themselves on screen.
2. "I know what is missing for the next building." → the cost is refused with a
   reason, not a disabled button.
3. "I know which season is coming and what it will cost." → the winter
   countdown is visible before tick 45.
4. "I changed a choice and saw the result." → one decision (§3) produces a
   visible reading within one season.

## 5. Session end — FACT

The transition is player-triggered once every Age 1 milestone holds; nothing
advances on its own (`docs/game/07-PROGRESSION.md` §4). The session ends when
the player presses it, and the UI shows the Age 2 name and the new gate.

Out of the first session, deliberately: goods and services, narrative events,
new buildings, any engine rewrite, any balance change. The list is `Step145`
§4.4 and it is binding for the lots P0–P2.

## 6. Owner decisions this page depends on

| # | Question | Retained default | Status |
| --- | --- | --- | --- |
| Q1 | Session goal | open the Age 2 gate with the colony the age asks for (14 colonists, 24 buildings, 100 food, 2 technologies); the winter is a guard | **RETAINED DEFAULT** — option A of `Step145` §5.1, re-scoped to the measured gate (C1, 2026-12-04; re-measured after Steps 151 and 154) |
| Q2 | UI language | French | **RETAINED DEFAULT** — reversible once copy lives in `src/app/ui/copy/` |
| Q3 | Visual degree | readable maquette: colony framing, one ground slab, soft shadows, silhouettes, sky | **RETAINED DEFAULT** — option A, 2 sessions |
| S1 | No player sentence outside `src/app/ui/copy/` | yes | **RETAINED DEFAULT** — enforced as a ratchet in `tests/structure.test.ts` |
| S2 | Executable structure guard | yes | **DECISION — executed** (`tests/structure.test.ts`, 2026-12-04) |
| S3 | 300-line budget per `src/app` file | yes, as a ratchet with recorded ceilings for the four files already above it | **RETAINED DEFAULT — enforced** |
| S4 | `R` slices between `P` lots | yes | **DECISION — executed** (R0 before P1) |

Changing a retained default costs one edit of this table plus the copy file it
names — that is the point of S1. None of them changes a game rule.

## 7. Which lot implements which line

| Line of this contract | Lot | Evidence of completion |
| --- | --- | --- |
| §1 promise on screen | P2 (`objectivePanel`) | **DELIVERED 2026-12-06 (Step155 lot A)**: `#objective` shows the promise, the measured first move and the door's state at boot in both views; the four-row Age-1 gate stays in the always-visible `#progression`; the winter countdown is the player panel's season/lean-season rows. Capture 1280×720 in `docs/roadmap/Step155-objective-panel.md`. |
| §2 start state readable | P1 (framing) + P2 (resource strip) | capture: 22 buildings legible, 6 types recognised without hover |
| §3 required decision unmistakable | P2 + P3 | timed walkthrough: research and housing are named as the gate, water and air are shown as available |
| §4 four sentences | P3 | 15-minute walkthrough by a reader who has not read the code |
| §5 transition | P3 | capture: the Age 2 gate, milestone by milestone |
| §6 S1/S3 | R1 | `tests/structure.test.ts` copy ratchet lowered; `src/app/ui/copy/` exists |

Step158 (2026-12-07, lot C) makes §1's win condition visible: the end-of-age
bilan reads the starting population against the colony at the gate, with the
technologies, the granary and the tick. Report:
`docs/roadmap/Step158-age-bilan.md`.

Step156 (2026-12-07, lot B) adds the labour-ceiling evidence §3 was missing: the
alert stream now names a workplace the assignment left without a worker and
states the two levers that free a hand (a house adds one; a mothballed staffed
post frees one). The line is `info`, so a colony built ahead stays healthy; the
amber `idle` row beneath it still carries the alarm. Report:
`docs/roadmap/Step156-workforce-alert.md`.

Captures and the ten measured numbers come from lot G ("one command renders
the ten figures and the captures"). Until G exists, every claim above is checked
by hand and dated in the lot's report.

The timed walkthrough of §4 (P3) has **not** happened: the objective banner is
on screen and the Age-1 → Age-2 → Age-3 path is now exercised by
`e2e/progression.spec.ts` (green 2026-12-06), but no reader who has not seen the
code has played the session, and the wall-clock minutes are still unmeasured.

## 8. What this page does not do

- It does not decide D9/D10 (the map and the wood chain) or the size of D2;
  those block P3 and are listed in `Step145` §8.
- It does not claim a duration. 50–120 ticks is measured; wall-clock time depends
  on the reader and has never been observed.
- It does not claim a human playtest happened. None has.
- It does not present a retained default as an owner decision. The four
  `RETAINED DEFAULT` rows above are exactly that: executed, reversible, and to
  be confirmed or replaced by the owner.
