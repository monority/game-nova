# Resource attribution, the food economy, and what to do about the surplus

**Audit — v3, 2026-11-23.** Document only: no code, no constant, no save change, no game-design
decision. Decisions belong to the owner (`DECISION-PROTOCOL.md`); this file ranks options and
states what would falsify each.

Baseline: `main`, HEAD `1799e86`, `SAVE_VERSION` 19 (migrations floor 13), 233 unit tests.
Previous versions: v1 (2026-11-12) measured the economy before conservation existed; v2 (same
day) added the literature and case studies. **v3 exists because the code moved underneath v2**:
Step067 shipped proportional food spoilage, Step068 replaced the exact-balance doctrine with a
reserve expressed in ticks, Step069 made the cockpit project the next tick, Step070 raised the
granary to three day-0 stocks and added lean-season farm resting. v2's central
recommendation — "use spoilage as the sink, around 3 %/tick" — is therefore no longer a proposal;
it is the current law, and v3 audits what that law did and did not fix. v1's measurements are kept
where they still explain a decision, and every stale number is marked as such rather than quietly
deleted.

Evidence grades used throughout:

| Tag | Meaning |
|---|---|
| **M** | measured here: a run or a test, with the command and the date |
| **C** | derived from the code: read and computed, not observed |
| **S** | reported by a source in §17 (wiki, patch notes, design essay), or by a project document that measured it |
| **J** | judgement: no measurement behind it, stated as such |

---

## 1. Executive summary

1. **The hole this audit was opened for is closed, and closed properly.** Food now decays at
   **3 %/tick** of the stored stock, after the harvest and before the meal (phase 5a), with the
   fractional part carried in a persisted field (save v19). The colony's steady state is
   `S* = (P(1−r) − C)/r`, the governor plans farms against a **5-tick reserve**, and the cockpit
   shows the exact next-tick projection instead of a linear guess (**C**, §2.3).
2. **Spoilage turned the surplus into a price, and the price is paid in farms.** Holding `T`
   ticks of consumption costs `P/C = (1 + rT)/(1 − r)` of gross production: **+18.6 %** at
   `T = 5, r = 3 %`, +34 % at `T = 10` (**C**, §11). Measured on the repaired age-1 line: 6
   farms, 19 food produced for 16 eaten, a 5.1-tick reserve, 2 spoiled per tick, and a verdict of
   `HEALTHY` (**M**). Overproduction is no longer wasted for free; it is insurance the player
   pays for. That is the decision the design asked for, and it now exists.
3. **Nothing else about the chain changed.** Consumption is still `min(stock, population)` taken
   from **one scalar**, in the same tick, everywhere on the map. There is no household, no
   district, no carrier, and **no distance term on consumption**: a residence thirty tiles from
   the nearest well is fed exactly as cheaply as one next door, while a remote *quarry* already
   pays a distance tax. Farms and wells are explicitly exempt from that tax (**C**, §2.5, §7 F2).
4. **Water did not get the same treatment.** It has no decay and no loss other than an uncapped
   consumption; its only limit is the cap (80 base + 40 per warehouse). Overbuilding wells is
   therefore still free in resource terms — the cost is labour and money, not stock. Food now
   punishes overproduction; water still rewards it (**C**, §7 F3).
5. **The cap is the one constant still not expressed in ticks.** 180 food is 18 ticks at pop 10,
   **11.25** at pop 16 and **7.5** at pop 24 (**C**). The doctrine targets 5 ticks, and a single
   farm moves the steady stock by `yield×(1−r)/r` — **65 units** at yield 2, **97** at yield 3 —
   so the headroom above the target is one farm-step, and "build storage" becomes the answer to a
   granularity artefact rather than to growth (§7 F4/F5).
6. **The witness fleet is rot.** At HEAD the two shipped journeys (`balanced`, age2) end in
   **starvation** while their own headers assert `HEALTHY`: pop 16/16, food 1 and 0, 16 produced
   for 16 eaten, one workplace without road access. Inserting a single road cell at (11,2) before
   the sixth farm restores the documented end state *exactly* (food 40, production 19, reserve
   5.1, `HEALTHY`, 614 $). The self-play governor guards still pass, so **nothing in CI watches
   these files** (**M**, §7 F7 — repaired in Step101 the same day). This is the single most actionable finding in the audit, and it
   is a repair, not a design decision.
7. **The bountiful-harvest event is still the worst-served fiction.** It pays 40 food at phase 11;
   the clamp runs at phase 6 of the next tick, so a granary at 110/180 keeps the 40 only until the
   next harvest pushes it over — Step056 measured **31 of 40 lost** in the pre-spoilage pipeline,
   and decay now taxes what survives (**S**, §7 F6).
8. **What is left to decide is an attribution layer, not another sink.** The sink exists; the
   question the owner actually asked ("who receives what, from where, at what cost") is still
   unanswered: §8 lays out six attribution alternatives, §9 the remaining sink options, §12 scores
   them, §13 sequences them, §15 asks eight questions.
9. **Ranked by cost, the remaining answers are:** cap in ticks and preservation-as-a-player-lever
   (no new state, tiny laws) → water's missing sink (one law, no save field) → distance-priced
   consumption (labour model, no save field) → household larder (save v20) → variety/rations
   (content, invalidates the current journeys).
10. **Recommendation:** repair the witness first (one road cell), then ship **cap in ticks** and
    **preservation** as measurable, reversible laws; treat **distance on consumption** as the real
    attribution layer the design contract asks for; hold the household larder until that
    measurement exists. Do not open variety or rations before the journeys are trustworthy again.

---

## 2. What the simulation actually does today

### 2.1 The tick, as implemented

Phase order is the determinism contract (`ADR-002`), and it decides what a loss means:

| # | Phase | What matters for this audit |
|---|---|---|
| 1 | `advanceConstruction` | buildings finish, then can staff |
| 2 | `produceFood` / `produceWater` | staffed farms × (2 + tech) + Center trickle; wells × (2 nominal, −1 in drought) |
| 3 | `produceWood` / `produceStone` | extraction pays the Step050 distance tax |
| 4 | `producePlanks` | 2 wood → 1 plank |
| **5a** | **`applyFoodSpoilage`** | **stock × 3 % + carry; whole units removed, fraction persisted** |
| 5b | `consumeFood` / `consumeWater` | `min(stock, population)` — one scalar, no location |
| 6 | `clampStorage` | the true surplus above capacity is destroyed, returned and now displayed |
| 7 | `updatePopulation` + hydric gauge + departures | starvation −1/tick unfed; water crisis can expel colonists |
| 8 | `updateEnvironment` | pollution flows, park regrowth |
| 9 | `assignJobs` | next tick's staffing (road access required) |
| 10 | money | revenue → maintenance → water emergency → crowding |
| 11 | `resolveEvents` | windfalls land **after** the clamp they will meet next tick |

Two consequences follow directly. First, **spoilage runs before the meal**, so colonists eat what
survived the granary, not what was just harvested — the exact ordering Step056 recommended, and
the one that makes the loss visible to the player as `spoiled/tick`. Second, **the clamp is now a
backstop, not the main sink**: with 3 % decay, a granary only pins if production overshoots the
fixed point by more than the cap allows, which happens mainly through the farm quantum (§11).

### 2.2 The constants, and what they imply

| Constant | Value | Source | Implication |
|---|---|---|---|
| `BASE_FOOD_CAPACITY` | **180** (3 × `D2_FOOD`) | `storage.ts` (Step070) | 18 / 11.25 / 7.5 ticks at pop 10 / 16 / 24 |
| `FOOD_PER_WAREHOUSE` | 60 | `storage.ts` | one warehouse = +3.75 ticks at pop 16 |
| `BASE_WATER_CAPACITY` / per warehouse | 80 / 40 | `storage.ts` | 8 / 5 / 3.33 ticks at pop 10 / 16 / 24 |
| `FOOD_SPOILAGE_RATE_PER_TICK` | **0.03** | `content/conservation.ts` | +18.6 % gross production for a 5-tick reserve |
| `FOOD_RESERVE_TICKS` | 5 | `storage/reserve.ts` (Step068) | the doctrine's target |
| `FOOD_TRIAGE_TICKS` | 2 | `storage/reserve.ts` | below it, workers are pulled to the farms |
| `FOOD_PER_FARM_PER_TICK` | 2 | `production.ts` | +1 `cropRotation`, +1 `irrigation` |
| `FOOD_PER_COLONIST_PER_TICK` | 1 | `production.ts` | appetite scales linearly with pop |
| `FOOD_PER_COLONY_CENTER_PER_TICK` | 1 | `production.ts` | famine recovery trickle |
| `WATER_PER_WELL_PER_TICK` | 2 nominal, −1 drought | `production.ts`, `events.ts` | `wellShafts` (+1) is shipped off (D1) |
| Lean-season resting | up to 50 % of spare farms, scaled by fullness | `content/seasons.ts` | a second, seasonal flow variation |
| `HARVEST_WINDFALL_FOOD` | 40, one-off, phase 11 | `events.ts` | lands after the clamp |
| Logistics | 12 hops free, 4 %/hop, floor 60 %, farms/wells exempt | `logistics.ts` | prices **extraction only** |
| Water crisis | pressure 0–100, +4 at blackout, −1 recovery, grave ≥ 75, departures every 10 ticks | `water.ts` | water has consequences but no sink |

### 2.3 The doctrine the constants serve

```
S_next = (S + P)(1 − r) − C
S*     = (P(1 − r) − C) / r
P(R)   = (C + r·R) / (1 − r)          production needed to hold reserve R
R      = C · T                         T ticks of autonomy
```

`planFoodReserve` enumerates the farm counts the colony can actually staff and picks the smallest
equilibrium that reaches the target **without overflowing the granary**; if none reaches it, it
takes the largest achievable reserve and reports `capacityShort` (Step068). Granularity is
reported, not hidden: a farm moves the equilibrium by 65–97 units at 3 %.

The doctrine is the most important conceptual change of the whole arc: the economy is no longer
asked "is production equal to appetite?" but **"how many ticks of hunger can this city survive?"**
That is proposition P4 of v1, now implemented.

### 2.4 What the player is shown

- Food forecast: production, need, `spoiled/tick`, balance, **`netPerTick`**, countdown under the
  real law (`null` when the fixed point is positive — Step067/069).
- Reserve block: target, achievable reserve, autonomy, and a status (`deficit`, `thin`,
  `building`, `funded`, `storage-limited`).
- Stats: `spoiled/tick` and `lost at cap/tick` as session measures, never persisted.
- Storage alert: `info`, "the cap is the reason", no longer a warning about a fault (Step066).
- Cockpit forecast: literally the tick's own projection (`projectFoodTick`), pinned by
  `tests/cockpit-forecast.test.ts`.

So the *sink* is legible. What is not legible — because it does not exist — is the *attribution*.

### 2.5 What is still not modelled

| Absent | Consequence | Evidence |
|---|---|---|
| Any per-citizen or per-household stock | a need is a number, not a place; no local shortage, no larder | `consumeFood`, no inventory field on buildings |
| Distance on consumption | the spatial game is extraction-only; outlying houses are free to feed | `logistics.ts` applies to wood/stone; farms/wells exempt |
| Carriers / hauling labour | no workforce cost for moving food or water | no such role in `jobs.ts` |
| District stock | one colony-wide pool; no local storage decision | `state.resources` is a flat record |
| Water decay / loss | overbuilding wells has no resource cost | `spoilage.ts` is food-only |
| Rations, policies, variety | no demand-side lever, no second food good | not in content; design rule §8 unimplemented |
| Historical loss ledger | "this city destroyed X food" cannot be answered after a reload | session stats only |
| Cap expressed in ticks | the doctrine and the cap use different units | `storage.ts` vs `reserve.ts` |

---

## 3. Method and evidence grades

### 3.1 Code read

`domain/production/production.ts`, `domain/storage/{storage,spoilage,reserve}.ts`,
`domain/simulation/{tick,state}.ts`, `domain/water/water.ts`, `domain/logistics/logistics.ts`,
`domain/population/population.ts`, `domain/jobs/jobs.ts`, `content/{conservation,buildings,techs,seasons}.ts`,
`application/queries/{analysis,stats,alerts/food}.ts`, `application/persistence/{save,save-migrations}.ts`,
plus `docs/game/{03-DESIGN-RULES,05-SIMULATION,07-PROGRESSION,08-RESOURCES}.md` and the Step roadmaps
(056, 067, 068, 069, 070, 077–083).

### 3.2 Measurement

The shipped cockpit (`node tools/agent/run.mjs --json --quiet --script …`) replays the real command
layer and the real tick pipeline; nothing in it reimplements a rule. Every figure tagged **M** in
this audit was produced this way on 2026-11-23, HEAD `1799e86`, default seed, and is reproducible
with the commands in Appendix A. The three scenarios were run as shipped, then `balanced` was run
again with one inserted `placeRoads` command (a controlled experiment: one variable, the road).

| Line | Ticks | Pop | Food | Prod | Eaten | Spoiled | Reserve | Verdict |
|---|---|---|---|---|---|---|---|---|
| `opening` | 300 | 10/10 | 22/180 | 11 | 10 | 1 | 2.2/5 (`thin`) | `HEALTHY` |
| `balanced` as shipped | 660 | 16/16 | **1/180** | 16 | 16 | 1 | 0.0/5 (`deficit`) | **`CRITICAL`** |
| `balanced` + road (11,2) | 660 | 16/16 | 40/180 | **19** | 16 | 2 | **5.1/5** | `HEALTHY` |
| `age2` as shipped | 780 | 16/16 | **0/180** | 16 | 16 | 0 | 0.0/5 (`deficit`) | **`CRITICAL`** |

The age-2 line also rejected three commands (`advanceAge` → `milestonesIncomplete`, two techs →
`techRequiresLaterAge`), which is a second symptom of the same under-production: the milestone
gate never opens because the colony cannot feed the population it houses.

### 3.3 Literature method

The literature was fetched on 2026-11-12 and is listed in §17 with what each source is used for and
its limits. I restricted claims to what the pages say; no mechanic was inferred from a review's
tone. Where a figure comes from a community test rather than from the developer (Manor Lords
spoilage bands), it is labelled as such in §5.

### 3.4 Limits

- **Two resources.** Wood, stone, planks and tools are not stored under the same law and are out of
  scope except where they price labour.
- **One seed family, 10–24 colonists.** These are calibration journeys, not a player survey. A
  human who overbuilds pays more decay than any line here; a human who underbuilds starves.
- **The shipped lines are stale** (§7 F7), so the table above is the *actual* behaviour at HEAD,
  not the behaviour their headers promise. Every number was re-measured rather than trusted.
- **The literature is design writing and wikis**, not controlled studies. Its value is the space of
  solutions it documents, not statistical proof that one is better.
- **The spoilage rate is experiment, not balance.** `conservation.ts` says so in its own header:
  3 % was the first rate measured to stop the pin, and it is to be re-measured.

---

## 4. Theory: what a resource economy is, and why this one leaks

### 4.1 The vocabulary

A game economy is a network of five operations: **sources** (create tokens from nothing), **pools**
(hold them), **transforms** (convert them), **sinks** (destroy them), plus **gates** (conditions).
Daniel Cook's value-chain essay is the clearest statement that these form *chains* ending in a player
motivation, and that "if the chain is broken, imbalanced or obfuscated, players stop finding value in the
early steps" (**S**). Czerkawski's textbook definition is blunter: a sink "removes currency, resources or
goods from the economy… permanently", and the designer's job is to keep sources and sinks in proportion
(**S**).

NOVA's food chain today:

```
Farm (source, 2–4/tick) → Granary (pool, 180 + 60/warehouse) → Colonist (sink, 1/tick)
                                    ↘ spoilage, 3 %/tick (sink, named, forecast)
                                    ↘ clampStorage (backstop, measured)
```

The chain is no longer short-circuited: since Step067 it has velocity, a named drain, a forecast and
a price (the reserve the player chooses to insure). v1 and v2 were written against the previous chain,
where the only drain past appetite was an unnamed clamp. What remains short is the *distribution* end
of the chain: one pool feeds every colonist at the same cost regardless of where they live, so the
chain still has no geography.

### 4.2 Constant demand is the property that makes a faucet worth turning

The reason the genre keeps sinks strong is not realism, it is **flow**. Cook: a faucet-and-drain economy
has "a nice velocity of goods flowing through the economy and out via the sinks", which is what lets the
designer "incentivize players to continue engaging in gameplay actions that generate resources". The
F2P literature says the same thing from the other side: if the tap outruns the sink, the surplus "becomes
effectively worthless to the player and they stop interacting with the tap" (**S**, Department of Play),
and GMTK lists "feeding citizens" among the canonical drains that "send players back to the tap" (**S**).

Spoilage is what gives the tap its pull back: measured on the repaired age-1 line, 6 farms produce 19
for 16 mouths and the colony settles at a 5.1-tick reserve, so the last farm built is *doing something*
the player asked for (insurance) rather than feeding the clamp. The old lesson — "do not invest in
food" — is now replaced by "decide how many ticks of hunger you can survive", which is the decision a
city-builder wants to teach. The pull weakens again wherever the cap, not the buffer, is the binding
constraint (§11: at pop 24 the headroom is smaller than one farm step).

### 4.3 Sinks have types, and the types create different decisions

| Sink type | Mechanism | Decision it creates | Genre example |
|---|---|---|---|
| Per-capita consumption | stock −= population × rate | how many mouths to support | everyone |
| Per-stock decay | stock −= stock × rate | how big a buffer to hold | RimWorld, Songs of Syx, Manor Lords |
| Variety / quality | need satisfied only by N distinct goods | what to produce, how far to carry it | Manor Lords, Anno, Against the Storm |
| Transform | inputs consumed into a preserved/other good | process now or eat now | SoS rations, ATS complex food |
| Export | goods leave the map for money | sell the surplus or keep it | Caesar III warehouses, Anno trade |
| One-off projects | stock spent on a building/feast | spend now or grow later | NOVA's plank costs, feast designs |
| Cap + throttle | production stops at a target | automate or micromanage | Manor Lords production limits, NOVA farms |

NOVA implements per-capita consumption, per-stock decay (Step067) and a cap-without-throttle (the clamp,
now a backstop). Variety, transform, export and one-off project sinks are absent (**C**).

### 4.4 Stocks vs flows: the buffer is measured in time, not units

A stock is only meaningful against the flow that drains it. If a colony eats `c` per tick and holds `S`,
its buffer is `S/c` ticks. That is the unit players actually reason in ("we have a winter of grain"), and
it is the unit NOVA's cap ignores: the cap is derived from day-0 *stock* (Step031), so its depth in ticks
falls as the city grows (**C**). The genre states buffer depth explicitly or implicitly everywhere: Manor
Lords' spoilage is per stack per month and its granary is rated in food units against a known monthly
appetite; Caesar III's cartload is defined as "100 units, each of which feeds one person for one month";
Kingdoms Reborn's storage yards are judged by whether they are within 100 tiles of the house that needs
them (**S**). None of those games asks the player to compare an absolute stock to an absolute cap without
a time reference.

There is a second consequence, and it is the one that makes AT3 expensive: **a per-household buffer changes
what the cap means**. If 16 houses hold 12 ticks each, the colony holds 192 food in larders plus whatever
is in the granary. The cap must either become "sum of stores" (and then it is not a cap at all) or be
re-defined as a *granary* limit while households hold their own (**J**). Either way the invariant the
tests assert today (`state.resources.food <= foodCapacity`) stops being the right invariant.

### 4.5 Distribution is a transport problem

The genre splits cleanly:

- **Global pool, no transport** (Anno 1800): needs are fulfilled from island storage as long as the
  residence is road-connected; consumption is computed island-wide from storage at rates set by the
  number of residences (**S**). Carts and loading ramps exist between *buildings*, not between the pool
  and the citizen. Cheap, readable, and it deletes the spatial game — which is why the owner's rejection
  of "a market that distributes" is coherent, and why Anno is the wrong reference for NOVA.
- **Visible hauling** (The Settlers II, Banished, Kingdoms Reborn, Manor Lords, Songs of Syx, Timberborn,
  Ostriv): goods are carried by someone, over a distance, with a capacity, and the player's leverage is
  the network. The Settlers makes it literal — a carrier per road segment between flags, and "pulling out
  all the stops in production just leads to bottlenecks where the transportation infrastructure can't get
  the goods to their destinations" (**S**). Banished's market exists so that "citizens … use the market
  to collect goods, rather than taking long walks to outlying storage areas", and vendors collect the
  *variety* the town produces (**S**). Kingdoms Reborn's market is a paid service with a 30-tile radius
  and 50 units per worker (**S**).
- **District gates** (Timberborn): each district has its own stock, resources are not usable across
  districts, and crossings with workers and per-good import/export rules move goods between them (**S**).
  This is the middle ground between "one global pool" and "per-house larder": state per district, no
  per-citizen state, and the player's decision is where to put storage and how many crossing workers to
  staff.

NOVA's own spec is unambiguous: "The MVP does not simulate every courier. Instead, aggregate flow is
influenced by supply, demand, stock, capacity, network topology, route distance, congestion, priorities"
(`05-SIMULATION` §10). That is the Timberborn/Settlers insight in aggregate form. The implementation has
the aggregate part and none of the influence part: consumption is location-free, so topology and distance
cannot influence it.

### 4.6 Legibility: an unobservable sink is noise

Tynan Sylvester's "Player Model Principle": designers build a game model, players build a mental
model from what they can observe, and "anything in the Game Model that doesn't copy into the Player
Model is worthless" — the ecologies of Ultima Online and BioShock "degraded into noise" (**S**).
NOVA's own design rules say the same at §3–§4: a bottleneck must be observable, explainable,
actionable, and measurable after intervention; the game provides evidence, not instructions.

Judged against that standard, the **clamp** was the worst possible sink: real, invisible,
unexplained, and misattributed. Spoilage is the opposite in three of four respects — it has a rate,
a per-tick figure, a forecast, and a stated reason (`conservation.ts` names it storage loss). What
it still lacks is a **fiction**: the player is told "spoiled 2/tick" and never told *why* a granary
rots. That is a content gap, not a simulation gap, and it is cheap to close (§9 SK2).

The remaining invisible mechanics are the ones this audit is about: **attribution**. The player
cannot see who was fed, from which store, at what distance, because the simulation never decides
it. An unobservable *allocation* is noise of a subtler kind: it looks deterministic because the
totals always add up.

### 4.7 Decisions, hoarding, and what a taxed granary changes

Meier's "a game is a series of interesting decisions" is the usual yardstick (**S**). A cap that
deletes food creates no decision: no choice between two paths, only "build fewer farms". Spoilage
changes that shape: the player now chooses **how deep a buffer to insure**, and pays for it in
production (`P/C = (1 + rT)/(1 − r)`, §11). The hoarding literature is the mirror image — players
hoard because the future is uncertain, and the standard remedies are to make the vital resource
easy to reacquire, to cap what can be held, or to make spending clearly rational (**S**, Josh
Bycer). Proportional decay is the genre's usual "cap what can be held, and say why".

Two cautions follow. First, **the tax must be visible as a choice, not as a leak**: a player who
never learns that a deeper reserve costs production will read `spoiled/tick` as a bug. Second,
**the cap must not become the decision again**: if the only reason to stop building farms is that
the granary overflows, the granularity of one farm (§11) is doing the design work, not the player.

### 4.8 Seven propositions, re-tested

| # | Proposition | Status at HEAD |
|---|---|---|
| P1 | A resource whose only consumer is capped and whose surplus is deleted becomes a formality | **Fixed for food** — decay + reserve turned the surplus into a priced buffer |
| P2 | A sink must scale with whatever grows, or the economy has a wall | **Half fixed** — spoilage scales with stock, but the cap does not scale with population |
| P3 | Distribution cost belongs to labour and distance if the spatial game is the product | **Still violated** — distance taxes extraction only |
| P4 | Buffer depth in ticks, not absolute stock, is the meaningful quantity | **Implemented in the doctrine, not in the cap** |
| P5 | An unobservable mechanic is noise | **Fixed for spoilage, violated for attribution** |
| P6 | A cap or decay without a traceable cause reads as arbitrary punishment | **At risk** — the rate is shown, the reason is not |
| P7 | Mechanics should create decisions, not chores | **Improved** — "how many ticks of insurance" is a decision; "build fewer farms" is gone |

---

## 5. Case studies

Eleven games, chosen because each answers at least one of the two questions differently. The last column
is the only part that is judgement.

### 5.1 Kingdoms Reborn (the owner's reference)

**What food is.** A per-settlement resource produced by farms, eaten by citizens; houses also hold
luxuries and level up while they last.

**Where it lives.** In storage buildings. "When Products are not on a Storage Yard (or Warehouse)
Citizens can not use those Products" (**S**). Houses need such storage "nearby or at least in a range of
100 tiles — the closer, the better" for luxuries (**S**).

**How it moves.** Citizens walk. The Market is a *service building*: 30-tile range, 3 workers (6
upgraded), "Supplies anything a household needs within its radius. Workers carry 50 units" (**S**). It
exists to stop citizens walking to distant warehouses; it is not a shop and it does not create goods.

**What happens to a surplus.** It is stored; the pressure valve is hauling capacity and market throughput,
not deletion. Players report the failure mode as *starvation next to full storage* when the network is
too spread out — "markets only work in their circle" and people "can't walk fast enough to get food"
(**S**). Late game, players describe an import spiral because domestic chains cannot keep up (**S**).

**What the player learns.** Distance is the enemy; storage near housing is a real investment; a market is
a labour purchase, not a magic distribution.

**Cost.** Per-house state, per-trip carrying, hauling as a job line, pathing; players complain that
haulers "get distracted by other general labour duties" (**S**).

**Transfer to NOVA at pop 16–22.** The *fiction* transfers (goods live where stored, distance costs
labour, a household can be hungry while the colony is full). The *market* does not (owner constraint) and
the per-trip hauling does not (F9: 5 farms, 8 wells, 34–46 buildings, 16–24 colonists — a courier model
would be the largest system in the game and the least visible).

### 5.2 Banished

**Where it lives.** Storage barns and stockpiles; the Market holds 10 000 weight and vendors collect from
many barns so that "citizens that live near a market will use the market to collect goods, rather than
taking long walks to outlying storage areas" (**S**).

**How it moves.** Citizens walk; vendors stock the market from outlying storage; the market's value is
variety ("collect the full variety of resources that the town produces") and shorter walks (**S**).

**Surplus.** Stored, not destroyed. The pressure is storage capacity, labour and walking time.

**What the player learns.** Walking distance is the dominant efficiency variable — the community's own
guides say so in one line: "If your citizens have to travel very far to work or get resources, you are
doing it wrong" (**S**).

**Transfer.** Banished is the closest proof that a market can be a *logistics* building rather than a
*shop*: it moves goods and labour, not money. NOVA's constraint forbids even that, which pushes NOVA
towards AT3 (residents fetch for themselves) rather than Banished's vendors.

### 5.3 Caesar III / Pharaoh (Impressions)

**Where it lives.** Food must be in a **granary** to be eaten: "All food to be eaten is stored in
granaries… Your city can also store food in warehouses, but this will never be eaten directly. Any food
at warehouses is deemed to be for export" (**S**). Pharaoh's granary holds 3 200 units and up to four
food types; imported food never enters a granary and goes to a storage yard instead (**S**).

**How it moves.** Market traders walk to granaries (within 40 tiles, per community tests) and "drop
enough food to last each house several months" (**S**). Pharaoh's bazaar buyers do the same; a bazaar more
than 40 tiles from a granary "simply does not collect food from there" (**S**).

**Surplus.** Warehouses are export silos: the game *separates* "food for the city" from "food for trade"
by building type, so overproduction has a legitimate destination. Cart pushers also top granaries up from
warehouses when they fall below half (**S**).

**What the player learns.** Storage type is a decision (eat vs sell); distance from granary to market is
a hard constraint; a city can have enough food overall and still starve a district (**S**, manual).

**Transfer.** The strongest idea for NOVA is not the granary but the **split between edible and
exportable stock** — a cheap way to make a surplus *mean* something without a market that hands goods to
citizens.

### 5.4 Anno 1800

**Where it lives.** In island storage. "Goods-based needs are fulfilled when appropriate goods are
located within island's storage. As long as a residence is connected to the trading post via roads, all
goods from the storage are readily available for the residence" (**S**). Consumption is computed
island-wide, from storage, at rates depending on residences and their maximum population; pausing a need
pauses its consumption (**S**).

**How it moves.** Between buildings by carts to warehouses with loading ramps; warehouses are "a magic
chest" linked together (**S**). The citizen never carries anything.

**Surplus.** Stored; the limits are warehouse capacity and the production/demand ratio, surfaced in the
statistics screen. Anno's answer to "too much" is growth: needs unlock residents who consume more.

**What the player learns.** Ratios, not space: how many tons per minute per house. It is an interface
over a spreadsheet, and deliberately so.

**Transfer.** Almost none for attribution — this is the model the owner rejected. One transferable idea:
**needs as the growth engine** (satisfy a need → the house holds more people → appetite rises), which is
SK4/SK5 territory and would give a surplus somewhere to go without a market.

### 5.5 The Settlers II

**Where it lives.** In storehouses and in transit. Every stretch of road between two flags has one
carrier; goods move segment by segment, visibly (**S**).

**Surplus.** It jams. Production beyond transport capacity piles up at flags; "pulling out all the stops
in production just leads to bottlenecks" (**S**).

**What the player learns.** The network *is* the economy: short roads, more flags, storehouses as hubs,
and transport priority. Rock Paper Shotgun's retrospective: "your towns lived or died based largely on
how well you designed your transport logistics… it's the roads, man" (**S**).

**Cost.** Extreme: per-carrier simulation, congestion, pathing. The genre's most precise logistics and
its least scalable.

**Transfer.** As doctrine, not implementation: a distribution cost that is a function of distance and
volume, computed in aggregate, is the Settlers lesson at NOVA's scale.

### 5.6 Manor Lords

**Where it lives.** Granary (500, upgraded 2 500), storehouse, burgage pantry, market stalls. Families
assigned to a granary set up food stalls and stock them from their own building; each stall serves a
limited number of homes (**S**).

**How it moves.** Workers carry one item per trip, a handcart 10; stalls pool goods so plots "draw what
they need from the market's pooled supply instead of trekking across the map" (**S**).

**Surplus and decay.** Food is eaten at 1 per family per month, *any* food; upgrading a plot requires
**distinct food types** ("fill the granary with nothing but bread and every family eats, no plot
upgrades") (**S**). Since the food-spoilage update (Update 3; patch notes titled 0.8.004, release reported as 0.7.987)
each food type decays per month; storage location changes the rate (granary better than a workplace pantry; a large granary is better still), weather multiplies it,
and there is a difficulty setting for it (**S**). Food sitting in a market stall does not spoil, and
spoilage rolls per stack, so many small stacks rot faster than one large one (**S**, community-tested).

**What the player learns.** "Reach, not supply": a full granary upgrades nobody if the stalls cannot
reach the plots; and a buffer has a *cost per month*, so overproduction is a decision, not a free win.

**Transfer.** The best template for NOVA's SK4+SK1 pair, in both directions: variety is what makes more
than one food chain worth building, and spoilage is what makes the granary size a choice. Note the
coupling: variety without reach is useless, decay without variety is just a smaller cap.

### 5.7 Ostriv

**Where it lives.** Granary for food, warehouse for materials, household money for purchases.

**How it moves.** Families **buy** food, firewood and clothes at market stalls (up to four goods per
stall); carts and hired carters move bulk; residents fetch what they need (**S**). Adults eat ~100 food a
year, children ~50; there are no food preferences — quantity, not variety, except that a varied diet is
needed for immigration/health in the wider design (**S**).

**Surplus.** Sold, or exported through the trading post; households' money circulates and the treasury
taxes it.

**What the player learns.** Market coverage and cart logistics; the internal market is a *distribution
network* with prices, not a sink.

**Transfer.** Confirms that "market" can mean three different things (shop, logistics hub, price
mechanism). NOVA's constraint bans the shop; the logistics hub is what Banished/KR use; the price
mechanism is what Step065 removed.

### 5.8 Songs of Syx

**Where it lives.** Stockpiles, warehouses, food stalls.

**How it moves.** Haulers and transports; food stalls are "open-air Distribution rooms where workers turn
stored Food into simple meals for citizens", with a 100-tile service radius; "citizens choose what they
eat, which raises their food preference" (**S**).

**Surplus and decay.** Goods decay over time; warehouses "significantly decrease the spoil rate" (halved)
while haulers only reduce it by 25 %; food not in a warehouse "will spoil much quicker" (**S**). Rations
(from meat/bread/eggs/fruit/vegetables) have the slowest spoil rate (10 %) and feed the army (**S**).

**What the player learns.** Storage *quality* is a decision (cheap open pile vs warehouse), processing is
a way to convert perishable surplus into durable stock, and distribution points must sit near housing.

**Transfer.** The decay-rate-by-storage-type idea is directly portable as a single multiplier on a
single decay phase; the food-stall service radius is a market by another name and is excluded.

### 5.9 RimWorld

**Where it lives.** Stockpile zones with per-item filters and priorities; shelves; freezers.

**How it moves.** Hauling is a work type; colonists and trained animals carry items; stockpile priority
steers where things end up (**S**).

**Surplus and decay.** Food spoils above 0 °C, slower below 10 °C, and stops when frozen; a cooked meal
spoils in four days regardless of ingredient shelf life (**S**). The counter-play is a freezer, pemmican,
and stockpile discipline.

**What the player learns.** Preservation is infrastructure; overproduction without cold storage is a
countdown; stockpile *priorities* are a policy language.

**Transfer.** Strong on SK1/SK2: decay is legible because it is a rate on a known stack with a known
counter (cold, preservation). Weak on attribution: RimWorld deliberately abstracts carrying into a job,
which is what NOVA's spec forbids at MVP scale.

### 5.10 Against the Storm

**Where it lives.** In Storage, colony-wide per settlement.

**How it moves.** Villagers walk to a Hearth and "try to eat food from your Storage" on each break; if
they cannot, they take a stacking Resolve penalty called Hunger (**S**). No carrying, no per-house stock.

**Surplus and decay.** No spoilage; the sink is **consumption efficiency and need satisfaction**: raw
food feeds one villager inefficiently, complex food "feeds more villagers than raw food" and grants
Resolve; players use Consumption Control to forbid eating an ingredient they want to process, at a
Resolve cost (**S**).

**What the player learns.** Food is a *policy*: what to eat, what to process, who may consume what. The
decision is in the consumption rules, not in the logistics.

**Transfer.** The most important negative result for NOVA: a global pool is perfectly playable *if* the
decisions live in the consumption rules (variety, processing, rationing). NOVA has the pool and none of
the rules, which is precisely why its pool feels empty.

### 5.11 Timberborn

**Where it lives.** Per district, with a District Center and its own path network; "available resources in
one District are not usable by another" (**S**).

**How it moves.** Haulers within a district (double carrying capacity, freed from production); District
Crossings with up to 10 workers per side, 30 units per good, and per-good import/export settings
(`Import always`, `Import if needed`, retention slider) (**S**).

**Surplus.** Balanced between districts by percentage of storage; the bottleneck is crossing workers and
storage near the crossing.

**What the player learns.** Where to draw the boundary of a stock, and how much labour to spend moving
goods across it.

**Transfer.** The most realistic *middle* option for NOVA if per-house state is judged too expensive:
district-level stock + haulers replaces the global pool without a market. It is AT2 in §8, and it costs
roughly AT4-lite (a hauler job pool) plus a notion of district.

### 5.12 Summary matrix

| Game | Stock lives in | Who moves goods | Surplus destination | Player decision | Fits "no market"? |
|---|---|---|---|---|---|
| Kingdoms Reborn | storage buildings (+ house luxuries) | citizens, market workers, haulers | stored; throughput-bound | storage placement, market labour | market excluded, rest fits |
| Banished | barns / market | citizens, vendors | stored | walking distance, market coverage | vendors excluded, rest fits |
| Caesar III / Pharaoh | granary (food) vs warehouse (export) | cart pushers, market traders, bazaar buyers | export silo | eat vs sell, granary/market distance | **yes, via export split** |
| Anno 1800 | island pool | carts building↔warehouse | stored; growth consumes more | ratios, needs tiers | pool fits, growth model needed |
| The Settlers II | storehouse + in transit | carriers per segment | jams | road network | yes (labour, no market) |
| Manor Lords | granary/storehouse/stalls | families, handcarts | spoilage + variety + trade | storage quality, stall reach | stalls are a market (excluded) |
| Ostriv | granary/warehouse + households | families buy, carters | sales/export | stall coverage, prices | shop model excluded |
| Songs of Syx | stockpiles/warehouses | haulers | decay + processing | storage quality, processing | stalls excluded, decay fits |
| RimWorld | stockpiles/freezer | haulers | spoilage | preservation, priorities | **yes** |
| Against the Storm | settlement storage | nobody (abstracted) | consumption rules | what to eat/process | **yes** |
| Timberborn | district storage | haulers, crossing workers | inter-district balance | district boundaries | **yes** |

---

## 6. Cross-case synthesis

### 6.1 Five ways to attribute, ranked by state cost

| Family | Who does it | State added | What it buys | What it costs |
|---|---|---|---|---|
| Global pool | Anno 1800, NOVA today | none | cheap, readable totals | deletes the spatial game |
| Distance on flows | Step050-style extraction tax, Anno's trade routes | none (labour share) | makes layout matter, no new save field | needs a workforce model that bites |
| District stock | Timberborn | per-district stock (a few fields) | local scarcity, storage placement becomes a decision | migration, UI, import/export rules |
| Per-household larder | Kingdoms Reborn, Banished (pantry), Manor Lords (market) | per-building stock | local shortage, the ability to starve a district | biggest migration, biggest UI, governor needs local information |
| Carriers as jobs | Settlers II, Songs of Syx | none (jobs only) | hauling labour becomes a real constraint | pathfinding/throughput cost, hard to keep legible at 24 colonists |

NOVA sits in the first row and its design contract asks for the second
(`05-SIMULATION` §10: flows "influenced by supply, demand, stock, capacity, network topology,
route distance, congestion, priorities"). The cheapest honest step toward the contract is the
second row, not the fourth.

### 6.2 Five ways to dispose of a surplus, and which one shipped

| Answer | Reference | What NOVA did |
|---|---|---|
| Nothing (cap only) | Banished, most builders | **retired** (v1/v2's finding) |
| Decay proportional to stock | RimWorld, Songs of Syx, Manor Lords (perishables) | **shipped**: 3 %/tick, food only (Step067) |
| Variety as the drain | Manor Lords, Ostriv, Against the Storm | not shipped: one food good |
| Processing / preservation | Songs of Syx rations, ATS complex food, Anno 1800 luxury needs | not shipped: no preservation tech, no rations |
| Export / growth / district rebalancing | Caesar III warehouses, Timberborn crossings | not shipped: market removed (Step065), no trade |

The shipped answer is the one the genre uses when it wants a **constant, legible, stateless**
drain — and it came with the price the theory predicts (higher required production, a deeper
target stock, and a doctrine rewrite). The rows that remain are *choice* sinks: they let the
player convert surplus into something, where decay only makes surplus expensive.

### 6.3 What the genre converges on, now that NOVA has it

1. **Buffer in ticks, not units.** Banished players speak in "days of food", Anno in "tons per
   minute"; NOVA's `FOOD_RESERVE_TICKS = 5` is the same idea and the same unit.
2. **The cap is a backstop, not the mechanic.** Games with decay rarely also pin the store; the
   cap exists to bound memory and prevent degenerate hoarding. NOVA still lets the cap bind at the
   top of a farm step (§11).
3. **Granularity must be reported.** One farm = 65–97 units of steady stock is a large quantum;
   the honest move is what Step068 did (report the achievable reserve and `capacityShort`), and the
   next one is to let the player see the step size before buying.
4. **A loss without a story is a bug in the player's head.** Every genre example that ships decay
   also ships a *reason* (rot, rats, season). NOVA ships the number only (§7 F8).

### 6.4 What the genre says about the next step

- **Water is the asymmetry to fix first**: RimWorld and Banished treat water as a resource with
  the same storage logic as food; NOVA's water is an unlimited-flow resource with a cap.
- **Distance on consumption** is what separates a city builder from a spreadsheet; every
  visible-logistics game in §5 prices the *last mile*, and NOVA prices only the first.
- **Households are the expensive destination**, not the first step: KR and Banished both pay for
  local stock with a large state model, and both make it worth it only because a *variety* of
  needs exists to fill the larder with.

---

## 7. Findings

Severity is product risk, not code quality. Confidence is M/C/S/J per the tag table.

### F1 — There is still no attribution layer (severity: high, owner-visible)

`consumeFood` takes `min(stock, population)` from the colony scalar in the same tick, and
`consumeWater` does the same. No building holds an inventory, no colonist has a location for
consumption, no request/delivery pair exists. The audit's original question — *who receives what,
from where, at what cost* — is answered only by "everyone, from the pile, for free" (**C**).

### F2 — Distance is priced on extraction and never on consumption (severity: high)

Step050 taxes wood and stone by road hops (12 free, 4 %/hop, floor 60 %) and explicitly exempts
farms and wells. A remote quarry loses yield; a remote house loses nothing. The asymmetry is
implementation residue, not doctrine: `05-SIMULATION` §10 asks for flows driven by distance, and
the design's own claim is that the network is the game (**C**/S).

### F3 — Water has no sink and no loss (severity: medium-high)

Water is capped at 80 + 40 per warehouse and never decays. Overbuilding wells costs labour and
25 $, not stock, so the resource has no self-limiting behaviour: the player's only feedback is the
cap and, in crisis, the pressure gauge. Food now pays for overproduction; water does not (**C**).

### F4 — The cap is the last constant not expressed in ticks (severity: medium-high)

`BASE_FOOD_CAPACITY = 180` is 18 ticks at pop 10, 11.25 at pop 16, 7.5 at pop 24. The doctrine
targets 5 ticks, so the headroom above target is 13 / 6.25 / 2.5 ticks — and it shrinks exactly
when the city grows, which is when the player is told to build warehouses. The two halves of the
same system use different units (**C**).

### F5 — One farm is larger than the whole headroom (severity: medium, measured)

At 3 %, one farm moves the equilibrium by `yield × (1−r)/r` = **65 units** (yield 2) or **97**
(yield 3). Above target, a single farm step can therefore land on or above the cap; Step068
measured pop 16 with a 10-tick target as `capacityShort` even with a warehouse, because no farm
count fits. Granularity — not the rate — decides when the granary pins, and `capacityShort` is
sometimes a quantum artefact rather than a real storage need (**S**/C, Step068 §3).

### F6 — The bountiful-harvest windfall is still eaten by the cap (severity: medium)

40 food at phase 11, clamp at phase 6 of the next tick: Step056 measured **31 of 40** lost at
110/120 (the cap was 120 then) in the pre-spoilage pipeline, and decay now taxes what survives. The event whose fiction is
"extra food" is the one the pipeline absorbs worst (**S**, Step056 §10; **C** for the ordering).

### F7 — The shipped witness lines rot un-gated (severity: high, methodological; measured today)

At HEAD, `balanced` and `age2` end `CRITICAL` with food 1 and 0, while their headers assert
`HEALTHY` with food 40. The cause is one missing road: the sixth farm has no adjacent road, the
allocation law leaves it unstaffed, and production falls from 19 to 16 for 16 mouths. Inserting
`placeRoads ["11,2"]` restores the documented end state exactly (food 40, prod 19, reserve 5.1,
`HEALTHY`). The self-play guardrails pass because they run the governor, not these scripts (**M**).
Consequence: every published journey number is currently unverified, and an audit that trusted them
would have been wrong.

**Fixed the same day** in [`Step101`](../roadmap/Step101-journeys-and-legibility.md): one road cell in each of
the three shipped lines (`age3` shared the arc, and one park was refused silently), headers re-measured,
and `check-scenarios.mjs` now replays the shipped files as `journey-balanced`/`journey-age2`/
`journey-age3`. A copy without the road fails with `no CRITICAL reading`, `ends HEALTHY` and
`1 unconnected` — the fault this section describes is now a red CI step, not a late discovery.
Lot C3 (2026-11-24) closes the player-facing half: an operating workplace no road reaches now
carries a red exclamation over its roof in the scene, selected by the assignment's own
`isEligibleWorkplace` rule, so the defect is visible where it is instead of only counted in an
alert line.

### F8 — Spoilage is legible but cause-less (severity: medium)

The cockpit shows `spoiled/tick` and `lost at cap/tick`, with no fiction and no distinction between
stores. Design rule §6 (traceability) is satisfied arithmetically and not narratively. Cheap fix:
one line of copy and one inspection row (§9 SK2), not a mechanic (**C**/J).

**Fixed 2026-11-24** ([`Step101`](../roadmap/Step101-journeys-and-legibility.md) lot C1, owner
decision): the two panel rows now name what takes the food (`spoiled by damp/tick`, `lost to full
granary/tick`) and an `info` line in the alert stream states the cause and the rate
(`Granary: 2/tick spoils in storage (damp and rodents · 3% of stock)`). No constant moved.

### F9 — There is no historical loss ledger (severity: low)

Losses are session statistics; a reload forgets them. The design rules like cumulative, comparable
evidence ("this city destroyed X food") and the save format has room for one derived number. This
is an observability gap, not a balance one (**C**).

### F10 — No demand-side lever exists (severity: medium)

Design rule §8 (policies/rations) is unimplemented: food demand is exactly `population`, with no
way to eat less, eat worse, or eat better. Every sink in §9 is a supply-side answer, so the player
has no way to *choose* to be efficient under pressure — the ATS/RimWorld answer to a shortage
(**S**/C).

### F11 — One food good makes the decay cost uniform (severity: medium)

With a single food, the equilibrium arithmetic is one line and "process it" is unavailable: no
flour, no preserved food, no variety need. Variety is the strongest long-term sink in the genre
(§6.2), and it is the one that would give households something to hold (**S**/C).

### F12 — The decay rate is a law, not a lever (severity: medium)

`FOOD_SPOILAGE_RATE_PER_TICK` is a content constant with no player interaction: no granary
upgrade, no preservation tech, no climate effect. The player pays the insurance premium but cannot
reduce it, which makes the premium a tax rather than a decision (**C**).

### F13 — The opening is taxed from tick 0 (severity: low, legibility)

The shipped opening starts at 60 food with one working farm (production 1/tick, appetite 10), so
the very first readings include `spoiled 1` and a negative net. A new player meets a loss before
meeting a farm. It is arithmetically honest and pedagogically backwards (**M**, `opening` @300:
`HEALTHY`, reserve 2.2/5 `thin`, spoiled 1).

**Decided 2026-11-24** (owner, [`Step101`](../roadmap/Step101-journeys-and-legibility.md) lot C2):
no conservation loss while `population === 0` — the empty opening's 60 food is no longer drained
before the first colonist arrives. The D2 opening still loses 1/tick from tick 0 because its ten
inhabitants are present; a grace period on that opening was not decided and is not implemented.

---

## 8. Attribution options (AT0–AT6)

v2 called these `D0–D6` and the sinks `S0–S10`; v3 renames them because the rebalance dossiers already
use `D1`–`D7` for other decisions (well tech, well policy, stone, money sinks, endgame, workshop rate,
tools). One namespace per document beats a footnote.

The owner's constraint is explicit: **no market that distributes to citizens** (the Age-2 market was
removed in Step065). Every option below respects it; none adds a shop that hands goods out.

| Id | Option | What the player decides | State | Save |
|---|---|---|---|---|
| **AT0** | Status quo: one colony scalar, `min(stock, pop)` | nothing spatial | none | — |
| **AT1** | **Distance-priced consumption**: feeding a house costs hauling labour by road hops beyond a free radius, surfaced as a workforce share ("distribution: N workers") | where to put storage and housing; whether to pave | none (labour share) | — |
| **AT2** | **District stores**: each warehouse area holds its own stock; goods do not teleport across the map | storage placement, import/export priorities | per-district stock | v20 |
| **AT3** | **Household larder** (Kingdoms Reborn fiction): each residence holds N units, refilled by its own residents walking to the nearest store | how deep each house's pantry is, and where the store sits | per-residence stock | v20 |
| **AT4** | **Carriers as jobs**: hauling is a worker role with throughput, like Settlers II | how many workers to spare for logistics | none (jobs) | — |
| **AT5** | **Quotas / priorities, state-free**: the player sets per-district or per-building priority and a reserve floor; the governor allocates the aggregate flow by distance and priority | priorities under scarcity | none (policy fields) | v20 (policy) or session |
| **AT6** | **Self-provision**: residences grow a little food (village gardens) | how much to rely on houses | none | — |

Why AT1 is the cheapest honest step: it needs no save field, it uses the road graph that already
exists, and it prices exactly the thing the genre prices (the last mile). Its hazard is that the
calibration journeys run at workforce saturation (15/16, 24/24), so any labour tax re-anchors them —
which is why it is measured in a headless prototype before it ships.

Why AT3 is the destination and not the first step: it is the only option that can produce a *local*
famine (a district the player forgot), which is the KR fiction; but it needs a per-residence field,
a migration, a refill algorithm, governor logic that reasons about local stock, and a UI that shows
per-house depth without lying. It is also worthless until a **variety** of needs exists to fill a
larder with (SK4) — otherwise every larder is the same one good.

AT6 is listed for completeness: it adds a faucet to a system that just learned to price one, and
the literature is unambiguous that house-level production removes the network decision rather than
creating one (**S**, §5.2 Banished's "no passive food from houses" debate).

## 9. Sink options (SK1–SK11)

| Id | Option | Player decision | State | Verdict |
|---|---|---|---|---|
| **SK1** | **Spoilage at 3 %/tick** (shipped, Step067) | how deep a buffer to insure | carry (v19) | **in place** |
| **SK2** | **Preservation**: tech or building lowers `r` (and/or raises the effective reserve) | spend to reduce the premium | none | **best next lever** |
| **SK3** | **Rations / policies**: eat less or worse under pressure (design rule §8) | trade satisfaction for survival | policy fields | medium term |
| **SK4** | **Variety**: a second food good with its own need | what to grow, what to process | content + needs | long term |
| **SK5** | **Growth ceiling**: food surplus raises the population ceiling instead of being stored | how fast to grow | needs model | weak alone |
| **SK6** | **Feast / ritual**: a command that converts stock into morale or growth | when to spend a buffer | none (cooldown) | cheap flavour |
| **SK7** | **Compost**: part of the loss returns as a field bonus | whether to cycle | none | weakens the cost |
| **SK8** | **Export**: sell surplus to an off-map buyer | when to sell | trade model | reopens Step065 |
| **SK9** | **Water loss**: evaporation/leak at a stated rate | how much water to store | carry (v20) or ceil-rounded | **fixes F3** |
| **SK10** | **Cap in ticks**: capacity = `population × N` (plus warehouses for headroom) | how many ticks of granary to buy | none | **fixes F4/F5** |
| **SK11** | **Plan transparency**: show the next farm's effect on the reserve before buying | whether the next farm is worth it | none | cheap, no balance change |

SK2 matters more than it looks: it turns the premium from a tax into a **purchase**. If a
preservation tech lowers `r`, the player can buy a deeper buffer without more farms — but see §11,
where lowering `r` *raises* the equilibrium and can bring the cap back. That coupling is the
reason SK10 and SK2 belong together.

SK10 has one real cost: if capacity scales with population, warehouses stop being the answer to
growth. The honest version is `capacity = max(base, population × N)` **plus** warehouses for
headroom beyond N ticks — which keeps the warehouse as the way to exceed the doctrine's target.

## 10. Costs in this codebase, concretely

| Option | Files touched | Save | Re-anchors | Tests to write |
|---|---|---|---|---|
| Fix the witness (F7) | `tools/agent/scenarios/{balanced,age2}.jsonl` (one `placeRoads` line) | no | their own headers only | scenario check in CI |
| SK10 cap in ticks | `storage.ts` (capacity function), `reserve.ts` (`capacityShort`), UI copy | **no** (derived) | every stored-stock figure in docs and scenarios | capacity-at-pop unit test; reserve plan test at pop 10/16/24 |
| SK2 preservation | `content/conservation.ts`, `content/techs.ts`, `reserve.ts` (already reads `r`), forecast copy | no (derived) | every equilibrium and every journey | rate-change test: equilibrium, pin, forecast |
| SK9 water loss | `domain/storage/spoilage.ts` (generalise), `water.ts`, `state.ts` + migration if carry | **v20** (carry) or none (ceil) | water figures in journeys | conservation test for water, carry round-trip |
| AT1 distance on consumption | `jobs.ts`, `production`/`logistics`, staffing overview, UI | **no** | all journeys (labour) | hops → labour share; no tax inside radius |
| AT3 household larder | `state.ts` (per-building stock), save + migration, `consumeFood`, governor, UI | **v20** | everything | refill, local famine, migration |

The save-version arithmetic matters: **v19 is taken** by the spoilage carry, so any new persisted
field starts at v20 and its migration floor must stay at 13 (a v13 save must still load).

## 11. Buffer arithmetic at the shipped rate

Let `c` = appetite, `p` = gross production, `r` = decay rate, `B` = buffer depth in ticks.

```
S* = (p(1 − r) − c) / r          steady stock
p/c = (1 + r·B) / (1 − r)        production needed to hold B ticks
```

| Rate `r` | B = 2 | B = 5 (shipped target) | B = 10 | B = 20 |
|---|---|---|---|---|
| 3 %/tick (shipped) | +9.3 % | **+18.6 %** | +34.0 % | +64.9 % |
| 2 % | +6.1 % | +12.2 % | +22.4 % | +42.9 % |
| 1 % | +3.0 % | +6.1 % | +11.1 % | +21.2 % |

**The insurance premium is 18.6 % of gross production** for the shipped doctrine, and it is paid in
whole farms: at pop 16, 16 appetite needs 19 production because `(16 + 0.03·80)/0.97 = 18.97`.

**The quantum problem.** One farm moves the equilibrium by `yield × (1 − r)/r`:

| Yield | Step at 3 % | Consequence |
|---|---|---|
| 2 (base) | **65 units** | a 5-tick target (80 at pop 16) sits between two farm counts |
| 3 (+1 tech) | **97 units** | the step is larger than the 5-tick target itself at pop 16 |
| 4 (+2 techs) | **129 units** | one farm can overshoot the cap from below target |

This is why `capacityShort` appears in Step068's measurements even with a warehouse: the plan
cannot always *land* on the target, only step over it. It also means the pin has not disappeared —
it has moved from "always pinned" to "pinned when the next farm step crosses the cap", which at
pop 16 with yield 3 and a 180 cap is a real possibility.

**Cap depth is the other half of the same problem.** 180 units is:

| Pop | Cap in ticks | Above the 5-tick target | One farm step (yield 2) |
|---|---|---|---|
| 10 | 18 | 13 ticks | 65 units (6.5 ticks) |
| 16 | 11.25 | 6.25 ticks | 65 units (4.1 ticks) |
| 24 | 7.5 | 2.5 ticks | 65 units (2.7 ticks) |

At pop 24 the headroom is smaller than one farm step: a single overshoot lands on the cap and the
clamp returns. The doctrine is right; the capacity it is measured against is not in the same unit.

**Coupling with preservation (testable).** At pop 16 with 19 production:

| `r` | `S*` | Ticks | Outcome |
|---|---|---|---|
| 3 % (shipped) | 81 | 5.06 | targets held, no pin |
| 2 % | 131 | 8.2 | deeper buffer, still under 180 |
| **1 %** | **281** | 17.6 | **crosses the 180 cap → pins again, ~1/tick wasted** |

So a preservation tech that looks like a pure gift **reintroduces the clamp** unless capacity grows
with the buffer (SK10) or production is reduced. That is the single most useful prediction in this
audit, and it is cheap to test (**C**).

---

## 12. Scoring

Weights repeat this project's stated priorities (design rules: decision value first, legibility
second, then the complexity budget). Scores 1–5, 5 = best; "Calib." and "Save" are inverse
(5 = no re-anchor, no migration).

| Weight | Criterion |
|---|---|
| 30 % | Decision value |
| 25 % | Legibility |
| 15 % | Cost (inverse) |
| 10 % | Calibration damage (inverse) |
| 10 % | Reversibility |
| 10 % | Save/state risk (inverse) |

| Option | Value | Leg. | Cost | Calib. | Rev. | Save | **Weighted** |
|---|---|---|---|---|---|---|---|
| **SK10 cap in ticks** | 5 | 5 | 4 | 2 | 5 | 5 | **4.55** |
| **SK2 preservation** | 5 | 5 | 3 | 3 | 5 | 5 | **4.50** |
| SK1 spoilage (keep) | 4 | 4 | 5 | 3 | 5 | 5 | **4.25** |
| SK11 plan transparency | 3 | 5 | 4 | 4 | 5 | 5 | **4.15** |
| SK9 water loss | 4 | 4 | 4 | 3 | 5 | 5 | **4.10** |
| AT1 distance on consumption | 5 | 3 | 3 | 2 | 5 | 5 | **3.90** |
| AT5 quotas/priorities | 4 | 4 | 3 | 3 | 4 | 5 | **3.85** |
| SK6 feast | 3 | 4 | 3 | 3 | 4 | 4 | 3.45 |
| SK3 rations | 5 | 3 | 2 | 1 | 3 | 4 | 3.35 |
| AT0 status quo | 1 | 3 | 5 | 5 | 5 | 5 | 3.30 |
| AT2 districts | 4 | 3 | 2 | 2 | 4 | 3 | 3.15 |
| AT3 household larder | 5 | 3 | 2 | 1 | 3 | 1 | 3.05 |
| SK8 export | 4 | 3 | 2 | 2 | 3 | 3 | 3.05 |
| SK4 variety | 5 | 3 | 1 | 1 | 2 | 3 | 3.00 |
| SK7 compost | 2 | 3 | 3 | 3 | 4 | 5 | 3.00 |
| AT6 self-provision | 2 | 2 | 4 | 4 | 4 | 5 | 3.00 |
| SK5 growth ceiling | 2 | 3 | 3 | 2 | 3 | 4 | 2.70 |
| AT4 carriers | 3 | 2 | 1 | 1 | 2 | 4 | 2.25 |

Three results deserve comment.

- **The four cheapest options are all sink or observability work**, and the top two (cap in ticks,
  preservation) are the two that fix the arithmetic the shipped sink left behind. This is not a
  coincidence: the expensive options are expensive because they add state, and state is the thing
  this codebase prices highest (migration, tests, governor).
- **The household larder still scores below the status quo** (3.05 vs 3.30) under these weights —
  for the same reason as in v2: its value is unrealised until a variety of needs exists, and it is
  the only option that costs a save migration *and* per-residence state.
- **Sensitivity**, computed rather than asserted. With **equal weights**, four options tie at the
  top (SK1, SK2, SK10, SK11 — 4.33 each), then SK9 4.17 and the status quo 4.00: the cheap cluster
  wins under any weighting, because all four pay in arithmetic rather than in state. AT3 falls to
  2.67. If the owner weights decision value at 50 % and save risk at 0, AT3 rises to 3.55 — still
  behind AT1 (3.75) and SK10 (4.35), i.e. **the larder becomes plausible exactly when the household
  is declared the unit of care, and even then it is not the first step**. No weighting makes SK4,
  SK5 or AT4 competitive.

---

## 13. Recommendation and staged roadmap

The order below is chosen for *measurement*, not for ambition: each phase exists to make the next
decision cheaper.

### Phase 0 — repair the witness (no design change)

**Done** — [`Step101`](../roadmap/Step101-journeys-and-legibility.md) lots A and B: the three shipped lines are
repaired, re-measured and replayed by `check-scenarios.mjs` (9/9 in 7.5 s).

Add the missing road to `balanced.jsonl` and `age2.jsonl` (`placeRoads ["11,2"]` before the sixth
farm), re-measure both, and replace the stale header numbers. Add a scenario check to CI so the
journeys cannot rot again. **Acceptance:** both lines end `HEALTHY` with the documented figures;
a deliberately broken copy (no road) fails the check.

### Phase 1 — SK10: capacity in ticks (headless prototype)

Replace `BASE_FOOD_CAPACITY = 180` with a capacity expressed in ticks (`population × N`, plus
warehouses for headroom) and measure on all four lines. **Kill criterion:** if warehouses become
useless (nobody ever builds one), the formula is wrong; if the doctrine can no longer be met at
pop 24 without two warehouses, the chosen `N` is too small. **Acceptance:** the pin disappears at
every population, `capacityShort` only appears for real storage needs, and the warehouse still has
a decision.

### Phase 2 — SK2: preservation as a lever

Make `r` reducible by one tech (e.g. 3 % → 2 %), measure against Phase 1's capacity. **Kill
criterion:** if the tech is a pure gift (always bought, never a trade-off), it needs a cost that
bites; if it reintroduces the cap, Phase 1's formula is wrong (§11). **Acceptance:** the player can
see the premium fall, and the deeper buffer does not pin.

### Phase 3 — SK9: water's missing sink

Either give water a stated loss (with a carry, save v20) or state explicitly that water is
"unlimited flow, capped" by design. **Kill criterion:** if the loss makes water macro-management
a chore in the opening (wells staffed, stock evaporating), use a leak that applies only above a
threshold. **Acceptance:** overbuilding wells has a visible cost, and the water crisis fiction
(§5.12 case, Steps 077–080) still reads.

### Phase 4 — AT1: distance on consumption (headless prototype)

Price the last mile in labour, surface it as a workforce share, and measure on the same lines.
**Kill criterion:** an unbounded tax causes a sprawl death-spiral on the age-3 line; the free
radius and floor must be calibrated like Step050's. **Acceptance:** the cost is visible, improving
the road network measurably reduces it, and no line starves for a reason the player cannot see.

### Phase 5 — AT3 / SK4: the household decision (owner decision, not an agent decision)

Only after Phase 4's measurement: if local shortage is a product goal, the larder is the answer;
if not, skip it and put the same budget into variety. Do not do both at once — AT3 changes the
state model, SK4 changes the content model, and each needs its own witness set.

### Explicitly not recommended now

- **AT4 carriers** (cost/benefit at pop 16–24; the Settlers fiction needs throughput UI NOVA does
  not have).
- **SK8 export** (reopens the Step065 market question in a new costume).
- **SK7 compost** (recovers part of the loss, weakening the decision the sink just created).
- **SK4/AT3 before Phase 4** (invalidates both journeys and the milestones with no measurement to
  say it helped).

---

## 14. Predictions and falsification

If the analysis is right:

1. **Cap in ticks** removes the pin at pop 24 without changing the 5-tick doctrine, and the
   warehouse remains a purchase for headroom beyond N ticks. Sub-prediction: `capacityShort` at
   pop 16 (measured in Step068 with a 10-tick target) disappears.
2. **Preservation at 2 %** raises the pop-16 equilibrium from 81 to 131 (8.2 ticks) and stays under
   the 180 cap, so it is a pure gain at that population; **at 1 %** the equilibrium crosses 180 and
   the clamp returns with ~1 unit/tick wasted. If 1 % does *not* pin, the fixed-point arithmetic
   (not the code) is wrong.
3. **Distance on consumption** costs the shipped journeys labour they do not have (15/16 and 24/24
   workers), so the prototype will *fail* its journeys until they are re-anchored — the same shape
   as Step050, which is why Step050 exempted subsistence buildings.
4. **A repaired witness fleet** would have caught the current starvation at HEAD; a CI scenario
   check therefore finds real regressions, not just documentation drift.

What would falsify the recommendation:

- If capacity in ticks makes the warehouse a dead building, SK10 is the wrong shape and the answer
  is warehouses-only with a tick readout.
- If preservation lowers `r` and players still pin, the granularity (not the rate) is the binding
  constraint, and fractional yields or per-building rates are the real fix.
- If the governor needs per-household information to keep a colony alive after Phase 4, AT3 is not
  optional and the order is wrong.
- If spoilage turns out to be unlearnable in playtests (players read `spoiled/tick` as a bug),
  the fiction (F8) is the blocker, not the law.

---

## 15. Decisions requested from the owner

- **Q1.** Should capacity be expressed in ticks (`population × N`) instead of the three day-0
  stocks, and what happens to the warehouse's role if it is?
- **Q2.** Should the decay rate be reducible by the player (a preservation tech/building), and in
  what range (e.g. 3 % → 2 %)? Note the coupling in §11: a lower rate raises the equilibrium.
- **Q3.** Does water get a loss law of its own (evaporation/leak), or is "unlimited flow, capped"
  the intended design? If a loss, is a save field (v20) acceptable?
- **Q4.** Which attribution layer is intended: distance-priced consumption in labour (AT1),
  priorities/quotas (AT5), districts (AT2), or household larders (AT3)? This is the question the
  original audit was opened for.
- **Q5.** If AT3: is a per-residence save field (v20) acceptable, and may the governor read local
  stock?
- **Q6.** Do rations/policies (design rule §8) belong to the MVP or to Age 2+?
- **Q7.** May the bountiful-harvest windfall be re-specified so the clamp does not eat it
  (temporary capacity, instant conversion, or a feast)?
- **Q8.** Should the loss ledger be persisted (a "this city destroyed X food" history) or remain
  session-only?

---

## 16. Out of scope

- No code, no constant, no re-anchoring in this document; the roadmap waits for Q1–Q5.
- Money, taxes and commerce (Step065 record; the D1/D4 rebalance dossiers).
- Wood, stone, planks and tools storage (not clamped under this law; separate question).
- Housing quality/satisfaction as a growth input (Step021/Step053 territory).
- Rendering work implied by carriers, districts or household stock.
- Multiplayer/performance beyond the existing `avgUpdateMs < 10` budget.

---

## 17. Sources

Fetched 2026-11-12. Each entry says what it is used for and its limit.

**Economy design**

- Daniel Cook (Lostgarden), *Value chains* — sources/pools/transforms/sinks, "strong sinks" create
  constant demand, big pools "reduce pull", broken/obfuscated chains kill early-step value.
  https://lostgarden.com/2021/12/12/value-chains/ · design essay, not empirical.
- Charlie Czerkawski, *Game Economy Design* (excerpt) — source/sink definitions and the balance mandate.
  https://www.gamedeveloper.com/design/book-excerpt-game-economy-design-metagame-monetization-and-live-operations
- Department of Play, *The Principles of Building A Game Economy* — excess makes a resource "effectively
  worthless" and players stop interacting with the tap.
  https://departmentofplay.net/the-principles-of-building-a-game-economy
- Mark Brown (GMTK), *How Video Games Economies are Designed* — drains "send players back to the tap";
  "feeding citizens" is listed as a drain. https://gmtk.substack.com/p/how-video-games-economies-are-designed
- Josh Bycer, *How to Stop Hoarding in Video Games* — hoarder syndrome, cap/limit remedies, vital resources
  should be easy to reacquire. https://www.gamedeveloper.com/game-platforms/how-to-stop-making-hoarders-in-video-games
- Stephanie Preston, *Your brain evolved to hoard supplies…* — stockpiling as an adaptive response to
  uncertainty. https://daily.jstor.org/your-brain-evolved-hoard-supplies-shame-others-doing-same
- Tynan Sylvester, *The Simulation Dream* — the Player Model principle; unobserved model content "degrades
  into noise". https://tynansylvester.com/2013/06/the-simulation-dream
- Sid Meier, "a game is a series of interesting decisions" — interviews/keynote summaries.
  https://www.thegamer.com/sid-meier-interview/ · https://venturebeat.com/technology/quotes-from-sid-meiers-keynote-gdc-speech

**Case studies**

- Kingdoms Reborn wiki — Market (30 tiles, 3→6 workers, 50 units, "supplies anything a household needs"):
  https://kingdomsreborn.fandom.com/wiki/Market
- Kingdoms Reborn wiki — Buildings (Market, Hauling Services, Storage Depot, Warehouse):
  https://kingdomsreborn.fandom.com/wiki/Buildings
- Kingdoms Reborn wiki — House (luxuries need storage within ~100 tiles, "the closer, the better"):
  https://kingdomsreborn.fandom.com/wiki/House
- Kingdoms Reborn wiki — Storage Yard (off-storage products unusable):
  https://kingdomsreborn.fandom.com/wiki/Storage_Yard
- Kingdoms Reborn Steam — starvation with spread-out storage; markets only work in their circle:
  https://steamcommunity.com/app/1307890/discussions/0/3882723164275588345
- Kingdoms Reborn Steam — market stock not counted in totals; players cap luxury stock at 20:
  https://steamcommunity.com/app/1307890/discussions/0/5733650980533136360
- Banished Info wiki — Market (vendors collect variety from barns/stockpiles, 10 000 weight):
  https://banishedinfo.com/wiki/Market
- Banished Steam guide — walking distance as the dominant efficiency variable:
  https://steamcommunity.com/sharedfiles/filedetails?id=2354760242
- Caesar III Augustus handbook — food (cartload = 100 person-months; granaries only; warehouse food is
  export-only; traders drop several months at each house):
  https://www.caesar3augustus.com/book/farmingindustry/food
- Caesar III Augustus handbook — storage & distribution (granaries, warehouses, market, auto top-up):
  https://www.caesar3augustus.com/book/farmingindustry/storagedistribution
- Pharaoh wiki — Granary (3 200 units, four food types, bazaar range):
  https://impressionsgames.fandom.com/wiki/Granary_(Pharaoh)
- Anno 1800 wiki — Needs (island storage, road connection, island-wide consumption):
  https://anno1800.fandom.com/wiki/Needs
- Anno Union devblog — consumption needs calculated island-wide from storage; pausing a need pauses
  consumption. https://www.anno-union.com/devblog-fulfil-needs-your-way
- Anno 1800 wiki — Warehouse (carts, loading ramps, linked storage):
  https://anno1800.fandom.com/wiki/Warehouse
- The Settlers II guide — roads, carriers, flags, storehouses, transport jams:
  https://settlers2.net/guides/roads
- Rock Paper Shotgun on The Settlers — logistics as the whole design:
  https://www.rockpapershotgun.com/i-was-a-fool-for-skipping-widelands-the-only-game-as-good-as-the-settlers
- Manor Lords planner — stalls stocked by granary/storehouse families, each stall serves limited homes:
  https://manor-planner.com/guides/market-placement
- Manor Lords needs guide — 1 food/family/month, variety by group, spoilage bands, pantry/granary modifiers,
  stalls do not spoil, rolls per stack: https://manorlordsguide.com/town-needs
- Manor Lords official wiki, 0.8.004 patch notes — food decay per type, storage-dependent, weather
  multiplier, difficulty setting: https://wiki.hoodedhorse.com/Manor_Lords/0.8.004_-_Update_3
- Ostriv Steam guide — adults 100 food/year, children 50, market stalls, no preferences:
  https://steamcommunity.com/sharedfiles/filedetails?id=2243217692
- Songs of Syx wiki — Logistics (decay; warehouses halve it; haulers 25 %):
  https://songsofsyx.wiki.gg/wiki/Logistics
- Songs of Syx wiki — Food Stall (distribution room, 100-tile service radius, food preference):
  https://songsofsyx.wiki.gg/wiki/Food_Stall
- Songs of Syx wiki — Rations (preserved food, 10 % spoil rate): https://songsofsyx.com/wiki/index.php/Rations
- RimWorld wiki — Food (spoilage above 0 °C, slower below 10 °C, frozen stops; meals spoil in 4 days):
  https://www.rimworldwiki.com/wiki/Food
- RimWorld wiki — Stockpile zone (filters, priorities, hauling):
  https://rimworldwiki.com/wiki/Stockpile_zone
- Against the Storm wiki — Resources (eat from Storage at hearth breaks, stacking Hunger):
  https://wiki.hoodedhorse.com/Against_the_Storm/Resources
- Against the Storm — Rationing update (Consumption Control, resolve penalties for denied needs):
  https://eremitegames.com/rationing-update
- Timberborn wiki — Districts (per-district stock, crossings, haulers):
  https://timberborn.wiki.gg/wiki/Districts
- Timberborn wiki — District Crossing (30 slots/good, import/export, retention):
  https://timberborn.wiki.gg/wiki/District_Crossing
- Timberborn wiki — Hauling Post (double capacity, frees producers):
  https://timberborn.wiki.gg/wiki/Hauling_Post

**Repository evidence**

`src/domain/{production,population,storage,logistics}`, `src/content/{buildings,techs}.ts`,
`src/domain/events/events.ts`, `src/application/queries/analysis.ts`, `src/domain/simulation/tick.ts`,
`docs/game/{03-DESIGN-RULES,05-SIMULATION,07-PROGRESSION,08-RESOURCES}.md`,
`tools/agent/scenarios/{age2,age3}.jsonl`, `tests/selfplay.governor.ts`, commits `8d89aea` (market removal),
`626410c` (storage legibility, Step066).

---

## Appendix A — measurement recipe

```bash
# the three shipped lines, exactly as shipped (HEAD 1799e86, 2026-11-23)
node tools/agent/run.mjs --json --quiet --script tools/agent/scenarios/opening.jsonl
node tools/agent/run.mjs --json --quiet --script tools/agent/scenarios/balanced.jsonl
node tools/agent/run.mjs --json --quiet --script tools/agent/scenarios/age2.jsonl
```

The runner prints one JSON object per input line; the readable report is the object whose `text`
starts with `assess`. It carries `pop`, `food`, `prod`, `eaten`, `spoiled`, `net`, the reserve
(`x.y/5 ticks (status)`), `water`, `workforce`, `no-road`, and the verdict.

The controlled experiment of §7 F7:

```bash
# same line, one inserted road between the fifth and sixth farm
grep -v '^#' tools/agent/scenarios/balanced.jsonl \
  | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{const l=d.trim().split("\n");
      const i=l.findIndex(x=>x.includes("\"farm\""));
      l.splice(i,0,JSON.stringify({cmd:"do",command:{kind:"placeRoads",cells:["11,2"]}}));
      console.log(l.join("\n"))})' > /tmp/balanced-road.jsonl
node tools/agent/run.mjs --json --quiet --script /tmp/balanced-road.jsonl
```

Expected: `HEALTHY`, pop 16/16, food 40, prod 19, eaten 16, spoiled 2, reserve 5.1/5 (`building`),
workforce 16/17, `no-road 0`. If the road does not restore those numbers, the cause is not the
road and the finding must be withdrawn.

For a surplus probe (not shipped, for Phase 1): the opening (`opening.jsonl`) is the only line with
a stock the doctrine has not already trimmed, so it is the cheapest place to watch `spoiled/tick`
and the reserve status move.

## Appendix B — constants at a glance

| Constant | Value | Source |
|---|---|---|
| `BASE_FOOD_CAPACITY` | 180 (3 × day-0 stock) | `storage.ts` (Step070) |
| `FOOD_PER_WAREHOUSE` / `BASE_WATER_CAPACITY` / `WATER_PER_WAREHOUSE` | 60 / 80 / 40 | `storage.ts` |
| `FOOD_SPOILAGE_RATE_PER_TICK` | 0.03 (experimental) | `content/conservation.ts` |
| `FOOD_RESERVE_TICKS` / `FOOD_TRIAGE_TICKS` | 5 / 2 | `storage/reserve.ts` |
| `FOOD_PER_FARM_PER_TICK` (+1 `cropRotation`, +1 `irrigation`) | 2 / 3 / 4 | `production.ts`, `content/techs.ts` |
| `FOOD_PER_COLONIST_PER_TICK` / `WATER_PER_SERVED_COLONIST_PER_TICK` | 1 / 1 | `production.ts` |
| `FOOD_PER_COLONY_CENTER_PER_TICK` | 1 | `production.ts` |
| `WATER_PER_WELL_PER_TICK` | 2 nominal, −1 drought | `production.ts`, `events.ts` |
| Lean season | up to 50 % of spare farms rest, scaled by fullness | `content/seasons.ts` |
| `LOGISTICS_FREE_RADIUS` / decay / floor | 12 hops / 4 %/hop / 60 % | `logistics.ts` |
| `HARVEST_WINDFALL_FOOD` | 40, phase 11 | `events.ts` |
| Water pressure | max 100, +4 at blackout, −1/tick recovery, grave ≥ 75, departures every 10 ticks | `water.ts` |
| `SAVE_VERSION` / migration floor | 19 / 13 | `persistence/save.ts` |
| Cap depth (food) | 18 / 11.25 / 7.5 ticks at pop 10 / 16 / 24 | derived |
| Insurance premium at `T = 5, r = 3 %` | +18.6 % gross production | derived (§11) |

## Appendix C — glossary

- **Faucet / source**: a mechanic that creates a resource from nothing (farms, wells).
- **Sink / drain**: a mechanic that removes it permanently (eating, spoilage, export).
- **Pool**: a stock (granary, cistern).
- **Transform**: a conversion (2 wood → 1 plank; later, grain → flour).
- **Buffer depth**: stock ÷ consumption, in ticks.
- **Reserve doctrine**: plan production so the steady stock reaches `T` ticks of appetite.
- **Equilibrium `S*`**: the stock a given production settles at under decay; negative means the
  granary empties whatever it holds.
- **Insurance premium**: the extra production `(1 + rT)/(1 − r)` the player pays for a `T`-tick
  buffer.
- **Quantum**: the stock step one farm moves the equilibrium by, `yield × (1 − r)/r`.
- **Attribution**: who receives what, from where, at what cost.
- **Pinned**: stock at its cap with production still positive.
- **Clamp**: `clampStorage`'s truncation of a stock at capacity — now a backstop, not the sink.
- **Exact balance**: production = appetite; the pre-Step068 doctrine, now retired.
