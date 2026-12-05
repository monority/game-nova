# NOVA — Session Contract (first playable)

Status: **PROPOSED — retained for execution, not owner-validated.** Date: 2026-12-04.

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
> reste sur le sol pourrit et rien ne repousse. La porte de l'Âge 2 demande
> trois technologies ; le reste de la colonie t'appartient.

One session is **50 to 120 ticks — 25 to 60 seconds of simulation at 1×**, and
longer only because a player reads and thinks (wall-clock time is not measured;
no human playtest has happened). The measured minimum is executable:
`tests/session-contract.test.ts` opens the wood chain at tick 0 — two farms and
one lumber camp, three gathering huts stood down to staff them — then buys the
three technologies with the timber it cuts, and the gate is open at **tick 16**
with all ten colonists and 54 food.

Since Step152 (2026-12-04) the door to the wood chain is **agriculture**: ten
mouths fill ten posts exactly, so the hand that works the camp has to be freed by
a farm (three mouths per hand) instead of a fifth field of berries. That is the
age's own lesson, and the contract's measured line now states it. `SPEED_SETTINGS` (`src/app/ui/kit.ts:14`)
runs 1× at 2 ticks per second. This page claimed "15 minutes" until 2026-12-04;
that number was never measured and is withdrawn rather than reworded.

Re-measured 2026-12-04 (Step151, "l'âge 1 est l'âge de pierre"): the price of an
Age-1 technology is **timber**, not money, and the opening ships none of the
productive chain — so the cheapest line is no longer research alone.

The player wins the session by reaching Age 2 with every colonist they started
with. Nothing else is scored, and losing colonists is not a game over — the
existing rule removes one colonist per unfed tick (`docs/STATE.md`, Needs), so
the session degrades instead of ending.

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
| Technology | none researched | Age 1 gate needs 3, paid in wood (10 / 10 / 12) |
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

Measured, the first session has exactly **two required actions: open the wood
chain, then research three technologies (32 wood)**. The other arbitrations the
plan advertised are available in the engine, but none of them binds before the
gate opens. The table records both halves of that sentence, because a contract
that sells three decisions and requires one repeats the defect of a 15-minute
session that lasts one minute.

| Decision | In the first session | Measured evidence |
| --- | --- | --- |
| **Open the wood** (1 camp + 1 road + 1 freed hand) | **REQUIRED** — it is the only timber the gate can be paid with | the opening ships 12 wood and cuts none: research alone buys **one** technology and stalls for ever (executable, 120 ticks) |
| **Research** (32 wood, 3 techs) | **REQUIRED** — it is the gate | the wood-then-research line opens it at **tick 14**: 3 techs, 10 colonists, food 148 |
| **House or farm** | available, **not required** | `cropRotation` alone lifts the five starting farms above consumption: food 60 → 100 by tick 120 with **no building placed**, against 23 with no research |
| **Water and air** | available, **never binds** | over 120 ticks, on both the passive and the active line: coverage 100 % (10 produced / 10 consumed), pollution 0, hydric pressure 0 |

Age 1's gate is the session's spine, and it is **not** met at boot: 3
technologies are required (`src/content/progression.ts`, `AGE_MILESTONES[1]` —
population 8, 8 operational buildings, food 30, 3 techs). Day 0 satisfies three
of the four, so the session's required work is the wood chain and the 32 wood of
research — nothing else.

Correction carried here from the audit that produced this page: `Step147` F2
said one farm was required to meet `food 30`. The executable contract measured
that it is not — the audited line built a farm and finished with 11 planks and
food 100, but the same line without any building also finishes at food 100 and
opens the gate. A dry opening stock is the reason: `cropRotation` is worth more
than the single colonist's worth of mouths it feeds.

Consequence for P2/P3, stated rather than hidden: as measured, the first session
is a 14-tick wood-and-research purchase, not the colony game the promise
implies. C4 of `Step147` is open on exactly this point — accept the short
session and say so, or aim the gate at Age 3 after measuring that line. P2 must
not paint a longer session than the engine delivers.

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
| Q1 | Session goal | open the Age 2 gate with the ten starting colonists; the wood chain and research (32 wood) are the only required spend, the winter is a guard | **RETAINED DEFAULT** — option A of `Step145` §5.1, re-scoped to the measured gate (C1, 2026-12-04; re-measured after Step151) |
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
| §1 promise on screen | P2 (`objectivePanel`) | capture: the promise, the three-tech gate and the winter countdown are visible at boot |
| §2 start state readable | P1 (framing) + P2 (resource strip) | capture: 22 buildings legible, 6 types recognised without hover |
| §3 required decision unmistakable | P2 + P3 | timed walkthrough: research is named as the gate, the other three are shown as available |
| §4 four sentences | P3 | 15-minute walkthrough by a reader who has not read the code |
| §5 transition | P3 | capture: the Age 2 gate, milestone by milestone |
| §6 S1/S3 | R1 | `tests/structure.test.ts` copy ratchet lowered; `src/app/ui/copy/` exists |

Captures and the ten measured numbers come from lot G ("one command renders
the ten figures and the captures"). Until G exists, every claim above is checked
by hand and dated in the lot's report.

## 8. What this page does not do

- It does not decide D9/D10 (the map and the wood chain) or the size of D2;
  those block P3 and are listed in `Step145` §8.
- It does not claim a duration. 50–120 ticks is measured; wall-clock time depends
  on the reader and has never been observed.
- It does not claim a human playtest happened. None has.
- It does not present a retained default as an owner decision. The four
  `RETAINED DEFAULT` rows above are exactly that: executed, reversible, and to
  be confirmed or replaced by the owner.
