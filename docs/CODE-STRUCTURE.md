# NOVA — Code Structure

Status: **describes this repository.** Re-measured 2026-12-07 at HEAD after
Step163 (view-models, copy in one house, no function over 90 lines).

Enforced, not just described: `tests/structure.test.ts` fails when a layer
imports upward, when a panel imports another panel, when a `src/app` file grows
past 300 lines, or when player copy and unused exports grow past their ratchet.
This page and that test must agree; if they disagree, **the test wins**.

**This page carries no line counts and no file counts.** It used to, and every
one of them was stale within three days — a volume in a reference page is a
measurement with no owner. Budgets live in the test (300 lines per `src/app`
file, ratchets for copy and exports); the tree below describes *where things
go*, not how big they are. Any figure quoted in a roadmap step is a dated
measurement of that step, never a contract.

## 1. The tree, as it is

```text
src/
├── domain/                 pure rules, no I/O, no DOM
│   ├── simulation/          state, opening (day-0 composition), commands, tick
│   ├── building/            placement (+ spiralSpot), activity, residence levels, tools
│   ├── population/          admission, growth, departure
│   ├── production/          farms, wells, gathering, extraction, transformation
│   ├── storage/             caps, reserve doctrine, spoilage
│   ├── resource/            stock, deposits, the forest projection
│   ├── world/               seeded terrain, deposits, bounds, foraging grounds
│   ├── jobs/                assignment order, reserve locks
│   ├── economy/             taxes, commerce, maintenance, crowding
│   ├── environment/         pollution stock, absorption, admission gate
│   ├── progression/         ages, milestones, techs
│   ├── season/ events/ logistics/ network/ road/ water/ shared/
├── application/            reads + persistence
│   ├── queries/             stats (five sections), staffing, analysis, forest
│   │   └── alerts/          one rule per file, order declared once
│   └── persistence/         save-format, migrations, guards, save, preferences
├── app/                    composition root + DOM UI
│   ├── main.ts              thin browser entry
│   ├── boot.ts              state, renderer, UI, loop, diagnostics
│   ├── loop.ts              the tick driver
│   ├── input.ts             wiring only; `input/` holds pointer, keyboard,
│   │                        placement, inspection and their types
│   ├── ui.ts                facade: assemble panels, expose the Ui surface
│   ├── callbacks.ts         wiring only — one line per handler
│   ├── handlers/            session, colony, progression, view (+ context/withUi)
│   ├── session.ts           the session record and `refreshStats`
│   ├── details.ts           residence price logic (prose lives in ui/copy/)
│   ├── refusals.ts          re-export of the refusal table in ui/copy/
│   ├── diagnostics.ts       dev handle (`window.__nova`)
│   └── ui/                  panels + kit
│       ├── status.ts tooltip.ts viewSwitch.ts alertsAnnouncer.ts
│       ├── shared/          player/ (view, facts, render), cockpitView,
│       │                    cockpitRows, forecastBlock, palette, alerts,
│       │                    controls/ (scenarios, overlays, speed, events,
│       │                    reset), inspection/ (building, drilldown,
│       │                    actions), panels (assembler)
│       └── copy/            every player sentence: player, cockpit, controls,
│                            commands, refusals, progression, forecast,
│                            session, buildings, inspection, announcements,
│                            season, workforce, objective
├── renderer/                3D presentation only
│   ├── renderer.ts         orchestrator: stage, content, overlay, dispose
│   ├── stage.ts            scene, camera, WebGL renderer, resize, lights
│   ├── content.ts          terrain, dynamic groups, signatures, atmosphere
│   ├── picking.ts          screen point → cell
│   ├── loop.ts             the repaint loop
│   ├── perf.ts             profiling counters
│   ├── hover.ts            the single reusable hover mesh
│   ├── orbit.ts            camera pose + framing math (pure, tested)
│   ├── atmosphere.ts overlay.ts shapes.ts (one builder per type)
│   └── scene/              terrain, deposits, roads, buildings, grid,
│                           groups (rebuild/dispose), signature (cache key)
├── content/                catalogues and opening specs, not behaviour
│   ├── buildings.ts progression.ts techs.ts world.ts seasons.ts
│   ├── conservation.ts gathering.ts
│   └── openings.ts         the shipped day-0 settlement (`D2_OPENING`)
└── styles/nova.css         tokens + classes, one file
```

Supporting directories:

```text
tests/     unit + integration specs, harness modules and the scripted player
e2e/       Playwright journeys
tools/     agent + dev read-only file browser + benches; not shipped
```

## 2. Dependency direction

```text
app ───────────────► application ──────► domain
 │                        │                ▲
 └──────────► renderer ───┘                │
                 └─────────────────────────┘
```

- `domain` imports nothing from `app`, `application` or `renderer`.
- `application` imports `domain` and `content`; never `app` or `renderer`.
- `renderer` imports `domain` and `content`; never `application` or `app`.
- `app` may import everything: it is the only place that composes.

**Why renderer may not read a query:** a scene builder that asks
`application/queries` would make presentation depend on the shape of a panel's
data, and the two would drift. Builders take `GameState` plus presentation
arguments (age atmosphere, overlay mode) and return a `THREE.Group`.

## 3. Domain — one module, one concept

- A domain module owns the rules of one coherent concept and exports functions,
  not classes with hidden state. `GameState` is one plain object with exactly
  two writers: the tick pipeline (`domain/simulation/tick.ts`, which derives and
  replaces state) and the command layer (`domain/simulation/commands.ts`, which
  validates first and then deducts stocks through `deduct*`).
- Do not split a module to hit a line count. `storage/reserve.ts` is one
  doctrine — plan, status, forecast, sustainable population — and cutting it
  would separate facts that must stay consistent (Step146 §10).
- Do not create `utils.ts`. A shared primitive goes in `domain/shared/` only
  when two modules genuinely need it (today: `cells.ts`, `rng.ts`).
- **Content is data, not behaviour** (Step162). The shipped opening lives in
  `content/openings.ts` as `D2_OPENING`; `state.ts` composes the colony from it
  and `storage.ts` derives its base capacities from the same stocks. The
  placement algorithm it needs (`spiralSpot`: nearest free cell by Chebyshev
  ring, row-major tie-break) lives in `domain/building/placement.ts`, where the
  other placement rules already are.

## 4. Application — commands in, queries out

- A player action enters through `applyCommand(state, command)` in
  `domain/simulation/commands.ts` — one `Command` variant per action, validation
  before mutation, atomic deduction — and returns either the new state or a
  typed refusal. There is no separate `application/commands/` folder: the
  commands are pure rules, so they live with the rules they guard. The UI never
  mutates state.
- A query returns read-only view data and composes domain rules. **The alert
  stream is the model to imitate:** one file per rule in
  `application/queries/alerts/` (`food.ts`, `water.ts`, …), each returning
  `null` when it has nothing to say, and the **order declared once** in
  `getAlerts`. The order is behaviour: the panel renders as it arrives.
- `getColonyStats` follows the same shape (Step162): one `readInputs` pass, then
  one reader per question — people, survival, bills, environment, money — so a
  surface reads the ledger without walking the harvest.
- Persistence is versioned: the current version and the migration floor are
  owned by `application/persistence/save-format.ts` and documented in
  `docs/SAVE-FORMAT.md`; a field added since the floor is optional on read, so a
  stale save loads without inventing a number. Migrations live in
  `save-migrations.ts`, one function per step.

## 5. App — composition, then presentation

`boot.ts` is the composition root: it owns the state, the renderer, the UI, the
loop and the diagnostics. The button behaviour is not there: `callbacks.ts` is
wiring only and delegates to `handlers/`, one module per family — session
(speed, save, load, scenario), colony (build, remove, mothball, ladder),
progression (research, age) and view (overlay, drill-down, events). The single
nullable-UI guard lives in `handlers/context.ts` (`withUi`), written once
instead of in every handler.

`app/ui/` holds vanilla-DOM panels. A panel:

- displays view data, collects intent, dispatches commands, keeps only
  presentation-local state;
- imports `./kit.js` (DOM factories), `./viewMode.js`, `./shared/*` and
  `./copy/*` — **never another panel**. `ui.ts` is the facade that assembles
  them and is the only exemption.

A panel is assembled from named builders and one renderer per block, not one
long function: `playerPanel.ts` (Step162) builds header, people, survival,
materials and money separately, then renders them. A new fact is one builder
line plus one renderer line, and the DOM order is stated where it is created.

`app/ui/copy/` is the only home for player sentences; the structural test
ratchets how many may sit elsewhere, and the number only ever goes down.

## 6. Renderer — presentation resources only

- Three.js objects live here and in no save or domain type.
- Scene builders are pure functions `(GameState, presentation args) → Group`;
  they own no renderer, canvas, camera or module-level material cache — a
  builder that needs a cache takes it as a parameter.
- `renderer.ts` orchestrates: it composes the stage, the terrain, the rebuilt
  groups and the signatures, and it owns the frame loop. The fixed equipment
  (scene, camera, WebGL renderer, resize observer, lights) lives in `stage.ts`;
  the hover mesh lives in `hover.ts`. `scene/groups.ts` disposes what the
  builders built, and `scene/signature.ts` decides whether a rebuild is needed
  at all.
- `orbit.ts` is pure math and is tested by `tests/orbit-framing.test.ts`.

## 7. Naming

Prefer domain vocabulary: `populationCapacity`, `foodBalance`, `storageCapacity`,
`pollutionLevel`, `productionRate`. Avoid `data`, `thing`, `manager`, `helper`,
`processStuff`.

## 8. Public interfaces that must not be renamed

Two contracts are read from outside the module that owns them:

1. **The save format** (`docs/SAVE-FORMAT.md`): keys and `formatVersion` are
   persistent data, and migrations exist because they are public.
2. **The DOM hooks the journeys use**: the `data-action` values and the ids
   `#ui`, `#stats`, `#player`. The P2 shell may move their containers behind a
   menu, but the attributes and ids stay in the document. Full list in
   `Step146` §8.

## 9. Which file for a new feature

| You are adding… | It goes in |
| --- | --- |
| a rule (cost, yield, gate, order) | `domain/<concept>/`, with a test in `tests/` |
| a player action | `domain/simulation/commands.ts`, one `Command` variant |
| a button behaviour | `app/handlers/<family>.ts`, wired in `callbacks.ts` |
| something the UI reads | `application/queries/`, one file; alerts get one file each |
| a number, cost, label of content | `content/` |
| a day-0 composition | `content/openings.ts` |
| a panel or a widget | `app/ui/`, through `kit.ts` |
| a scene element | `renderer/scene/`, pure builder + `groups` |
| a player sentence | `app/ui/copy/` |

If it fits none of these, the concept is missing — name it before writing code.
