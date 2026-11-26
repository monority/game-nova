# NOVA — Roadmap Steps

This folder holds the implementation step history. The durable product
contract lives in `../game/` and `../adr/`; steps record what was done,
why, and what was measured.

## Naming

```text
docs/roadmap/Step000-baseline-audit.md
docs/roadmap/Step001-<short-name>.md
```

Three digits, zero-padded, chronological. Never reuse a number.

## Step report format

Every step follows the evidence-driven workflow:

```text
AUDIT
→ OBSERVATIONS
→ DECISION
→ IMPLEMENTATION
→ VALIDATION
→ RESULT
```

## Rules

- One step = one coherent scope. No unrelated cleanup inside a step.
- Audit-only steps touch no `src/` code.
- Product decisions that change the contract update `../game/` or
  `../adr/` in the same step and say so explicitly.
- Validation claims must cite commands actually executed.
- Current step: **Step114 (the governor works its build order out every tick, 2026-11-26)** — the owner's « il faut rendre le gouverneur intelligent » named what Step113 exposed and left standing: the scripted player carried a written order and ran it identically at tick 1 and tick 2 400, so it could only win on the board that order was written for. `urgencyOrder` now gives the five growth groups a deficit — food ticks against the reserve target, wells or water ticks, beds, the worst chain stock, pollution above 60 — and the player builds the biggest gap first, as a fourth `BuildOrder` (`urgency`) and a named posture (`ADAPTIVE_TUNING`), never as a new default. Measured on the three Step113 maps, 36 written + 12 computed postures, 180 games: **0.833** mean against 0.804 for the written winner, worst map **0.826 against 0.792** (`mirror` 0.795 → 0.841, `far` 0.792 → 0.832, `base` identical at 0.826), rank 1 under Step109's stricter targets at 0.785 against 0.761. The gain is robustness, not a better colony — what still costs it (`feed`, `tools`) lives in the reserve doctrine or the granary. A guard plays the same three boards (`BENCH_MAPS`, moved out of the learner so both read one copy); no game rule, price, target, weight or `SHIPPED_TUNING` moved. Report: `Step114-smart-governor.md`. Previous: **Step113 (teach the governor: the learner plays the shipped budget, 2026-11-26)** — the owner's « il faut bien enseigné et régler gouvernor pour qu'il joue correctement » closed two harness defects: the learner's three maps now carry the shipped 720 stone and 100 wood instead of the self-play seed's 60/60, and the trial now includes the `depth` ladder order Step111 measured as the only one that reaches the last rung (36 postures + baseline, 111 games). Measured: best **0.804** mean (`get:managed houses:prefer foodFirst`), the shipped player **last of 37** (0.521, 0.379 stricter), and a guard pins the taught player at **0.826 against 0.531 with 57 beds on the last rung against 0**. Three teachings were rejected on measurement (warehouse sizing, blocking the rung, a two-farm cushion that starves the colony); `feed` 1.8/5 and the D7-sampled `tools` 0/8 remain the winner's misses, and they live in the reserve doctrine or the granary, not in a posture. No game rule, price, target, weight or `SHIPPED_TUNING` moved. Report: `Step113-teach-the-governor.md`. Previous: **Step112 (the top rung gets a price: stone, quality tax, material upkeep, 2026-11-26)**, committed locally and unpushed, like Steps 106–111. The owner answered Step111's three open figures with three rulings, and they are now rules: the shipped map carries **720 stone** (three 240 deposits), a house pays **one coin per level above the first** so level 1 keeps the shipped roll, and each level-3 house owes **2 stone + 1 tool every 20 ticks** after the workplace bill. Measured: the top rung stops being a wall — 8 of 18 runs fill the 18-bed goal (0 of 18 before), best mean 0.835 against 0.704 — the quality tax alone lifts the old 360 map to 3/18 and 9/18, and stone still ends at 0 with `insufficientStone` the dominant door, so height keeps competing with sprawl. Open: the exact figures (720/600 stone, one coin or 1/2/3 per level, the upkeep's weight and what happens when it cannot be paid), and the target once the row can be filled. Since Step101 every step has its own report here (`StepNNN-*.md`) and a one-row summary in `../STATE.md`; this line is the pointer, `STATE.md` is the state. Steps 001–006 describe the pre-reset repository; this repository was rebuilt from their contracts (see Step007).
- Missing reports: Step044, Step045, Step047, Step049 and Step051 were not preserved. Steps 045, 047 and 049 are referenced by the Phase 10 plan; the gap is recorded rather than reconstructed.
