# NOVA — Progression, Ages and Technology

> **Direction of record:** [`00-GAME-DESIGN-CONTRACT.md`](00-GAME-DESIGN-CONTRACT.md).
> This document owns the values: ages, milestones and technologies. Sections 1–9
> describe the long-term target; **§10 states what the build implements today**.
>
> **Cible Step141 (2026-12-03).** Le propriétaire a validé D6/D10/D11 : la
> cible est une progression historique de 10 à 12 âges, avec des technologies
> qui débloquent des inventions concrètes. Le dossier de conception
> [`../design/civilization/`](../design/civilization/README.md) propose douze
> âges, 80 technologies et des portes multi-dimensionnelles. **Ce document
> reste la description du build livré** (trois âges, huit technologies) tant
> que les phases d'implémentation n'ont pas eu lieu ; il ne décrit pas la
> cible comme un état.

## 1. Long-term age structure

Target:

- approximately 8–10 major ages;
- sub-ages inside major ages;
- first age shorter;
- later ages progressively longer.

Illustrative future sequence:

1. Primitive
2. Bronze
3. Iron
4. Medieval
5. Renaissance
6. Industrial
7. Modern
8. Digital
9. Futuristic

Names and exact count remain subject to implementation validation. This is a
long-term target, not a commitment: the current build ships **three ages**
(§10.1), and no further age is scheduled.

## 2. Age philosophy

An age is a chapter, not a reskin.

Every age should introduce:

- new problems;
- new systems;
- new optimization opportunities;
- new infrastructure;
- strong visual transformation.

## 3. Milestones

Each age has its own milestone set.

A transition should depend on multiple dimensions rather than one arbitrary number.

Possible dimensions:

- population;
- infrastructure;
- economy;
- production;
- services;
- technology;
- environment;
- strategic development.

## 4. Player agency

Once the conditions are met, the player can force/accelerate the transition where the design calls for it, potentially with a cost.

The player should not wait passively for an invisible timer.

## 5. Technology

Technology is organized as:

```text
Age unlocks
    ↓
Available technology priorities
    ↓
Player-selected development
    ↓
System changes
```

Most technologies should eventually be obtainable.

Some choices create durable specialization.

## 6. Technology design

Prefer effects such as:

- new production method;
- new transport method;
- new resource substitution;
- new building category;
- new logistics capacity;
- new service;
- new energy source;
- new environmental solution.

Avoid making the majority of technology simply “+10% production”.

## 7. Specialization

Long-term specialization occurs at two levels:

- civilization orientation;
- sector/region orientation.

Specialization should shape optimization rather than lock the player into an unrecoverable build.

## 8. Building evolution

Buildings can evolve automatically with age and also receive specific modernization projects.

Historic structures can remain relevant.

## 9. Major projects

Each age can eventually contain several large projects.

Major projects can alter:

- infrastructure capacity;
- energy;
- transport;
- city identity;
- economic capability;
- environmental capability.

## 10. Implemented progression (save v22, corrected 2026-11-20)

Correction du 20/11/2026 : the milestone table and the tech catalogue below had
drifted from the code (they still carried the treasury gates removed by Step070
and a six-entry catalogue). They are restated from `src/content/progression.ts`
and `src/content/techs.ts`; the save version moved from v18 to v22.

The build ships **three ages**: *Age of Founding*, *Age of Expansion*, *Age of
Prosperity* (`AGE_NAMES`). Every milestone of the current age must be met, and
the transition is then **player-triggered** — there is no automatic advance and no
timer.

### 10.1 Milestones

All entries of an age are required; each reads a canonical fact.

| Age | Milestones |
| --- | --- |
| 1 — Founding | population 20; satisfaction 70 held 30 ticks; 1 technology |
| 2 — Expansion | population 50; satisfaction 85 held 60 ticks; 2 technologies |
| 3 — Prosperity | population 20; food 75; 30 operational buildings; 20 housing slots |

What this table is meant to be read as:

- **First form of maturity, not the final expression.** The values were calibrated
  against measured endgames and are kept; improving them later is allowed, a
  redesign is not in flight.
- **Age 2 no longer has a market milestone.** It carried one until the market was
  removed (Step065); the age is back to its four dimensions population /
  buildings / food / technology. Step070 later removed the treasury gate it
  still carried.
- **Age 3 has no technology dimension** (Step179 L5: Ages 1 and 2 already ask
  for one and two technologies, so a third row would measure nothing new) and
  **no warehouse milestone** (plank-starved endgames cannot guarantee one), by
  deliberate calibration.
- **The Age-3 housing row counts slots, not houses** (Step104). It asked for
  twenty residences while a house held one colonist; with the residence ladder
  a colony that upgrades has fewer houses for the same people, so the same
  question — do you house twenty? — is now read from the slots themselves
  (`housingCapacity`), threshold unchanged.
- **Age 3 is terminal.** `AGE_MILESTONES` has no entry for age 4, so no transition
  is offered. The command handler increments the age without an explicit guard
  (`applyAdvanceAge`); this is a known technical limit, not a design statement,
  and it is deliberately left unchanged.

### 10.2 Technology catalogue

Eight technologies are shipped (a ninth, `wellShafts`, is kept out of the
catalogue by D1). Each has exactly one additive, system-wide effect, gated by
minimum age. Effects stack within the same family. Prices are read from
`src/content/techs.ts`; Age 1 has no money, so it pays in timber.

| Technology | Cost | Min age | Requires | Effect |
| --- | --- | --- | --- | --- |
| Crop Rotation | 10 wood | 1 | — | +1 food per staffed farm per tick |
| Masonry | 10 wood | 1 | — | +1 stone per staffed quarry per tick |
| Trade Routes | 150 $ | 2 | — | +1 money per connected workshop per tick |
| Irrigation | 150 $ | 2 | Crop Rotation | +1 food per staffed farm per tick |
| Deep Mining | 150 $ | 2 | Masonry | +1 stone per staffed quarry per tick |
| Wheelbarrow | 150 $ | 2 | — | +6 cells of free logistics radius |
| Cobbled Roads | 800 $ | 3 | Wheelbarrow | +6 cells of free logistics radius |
| Winter Wheat | 1200 $ | 3 | Irrigation | +1 food per staffed farm per tick |

**Prerequisites (2026-12-11).** `requires` is an identifier, not a name: the
law reads `hasTech`, the panel prints the catalogue's `displayName`. The order
is refused BEFORE the price is charged (`techRequiresTech`), so an unaffordable
attempt costs nothing, and a technology of an earlier age stays buyable later
(its age is a minimum, not a window). The Technologies tab prints
« Requiert : … » only while the prerequisite is missing. No currency was added:
the cost of a technology is still its price plus the order it imposes.

The domain reads these through `techLevel()`; no technology is a flat percentage
bonus on everything, and none introduces a resource of its own. The catalogue is
deliberately small — see the contract (§6.5): technology is a selection with
system effects, not a tree. The prerequisites make it a short ladder (culture →
irrigation → winter wheat, masonry → deep mines, wheelbarrow → cobbled roads),
not a fourth currency.

Step179 L5 makes technologies part of the doors: Age 1 asks for one of the two
it offers at 10 timber, Age 2 for two of the four it offers at 150 money. The
measured Age-1 door of the reference player (`tools/testing/ai-age1.mjs`) did
not move: it opens at t41 before and after, because the governor buys its
first technology at t18 with wood it had banked.

## 11. Deferred factions

Playable factions with unique bonuses/maluses are post-MVP.

The architecture should avoid hard-coding the assumption that all civilizations are identical, but no faction content is required in the first playable build.
