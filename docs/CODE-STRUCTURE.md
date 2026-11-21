# NOVA — Code Structure

## 1. Objective

Keep the repository understandable as the simulation grows without forcing a premature enterprise architecture.

## 2. Recommended top-level structure

```text
src/
├── domain/
│   ├── simulation/
│   ├── population/
│   ├── economy/
│   ├── logistics/
│   ├── environment/
│   ├── progression/
│   ├── world/
│   └── shared/
├── application/
│   ├── commands/
│   ├── queries/
│   └── services/
├── rendering/
│   ├── scene/
│   ├── entities/
│   ├── camera/
│   └── presentation/
├── ui/
│   ├── components/
│   ├── panels/
│   ├── overlays/
│   └── state/
├── content/
│   ├── buildings/
│   ├── resources/
│   ├── technologies/
│   └── ages/
├── persistence/
├── config/
└── main.tsx

tests/
├── unit/
├── integration/
├── e2e/
└── fixtures/
```

The exact folders may differ if the actual repository has a better established structure. Do not reorganize solely to match this document.

The presentation layer is `src/renderer/` here, with its builders in
`src/renderer/scene/` — one module per builder (`terrain`, `deposits`,
`roads`, `buildings`) plus `groups.ts` for the rebuild/dispose lifecycle
and `grid.ts` for the tile scale they share.

## 3. Dependency direction

Preferred direction:

```text
UI ────────────────┐
Rendering ─────────┤
Application ───────┤
                   ↓
                Domain
                   ↓
              Shared primitives
```

Domain must not depend upward on UI, rendering or application presentation concerns.

## 4. Domain modules

A domain module owns rules for one coherent concept.

Avoid a single `game.ts`, `simulation.ts`, or `utils.ts` becoming a dumping ground.

Do not split files merely to achieve small file sizes.

## 5. Commands and queries

Player actions should enter the simulation through explicit application commands.

Examples:

- `PlaceBuilding`
- `RemoveBuilding`
- `BuildRoad`
- `SetSimulationSpeed`
- `ChooseTechnology`
- `AdvanceAge`

Queries expose read-only information for UI/analysis.

A query that composes many small rules — the alert stream — keeps each rule
in its own domain module (`src/application/queries/alerts/food.ts`, `water.ts`,
…), every rule returning `null` when it has nothing to say, and declares the
**order** in one place (`getAlerts`). The order is behaviour: the panel renders
it as it arrives, so it must be readable without opening the rule modules.

## 6. Content vs rules

Content data should define values such as:

- building costs;
- production recipes;
- resource metadata;
- technology definitions;
- age availability.

Domain code defines behavior and invariants.

Do not encode large catalogues as scattered conditionals.

## 7. Naming

Prefer domain vocabulary over technical jargon.

Good:

- `populationCapacity`
- `foodBalance`
- `storageCapacity`
- `pollutionLevel`
- `productionRate`

Avoid vague names such as:

- `data`
- `thing`
- `manager`
- `helper`
- `processStuff`

## 8. Utilities

A utility is justified when it has a stable, reusable responsibility.

Do not create `utils/` as a dumping ground.

## 9. UI components

UI components (vanilla DOM) should primarily:

- display state;
- collect user intent;
- dispatch commands;
- manage presentation-local state.

They should not calculate the civilization simulation.

## 10. Three.js

Three.js objects are presentation resources.

Never place them in canonical save/simulation state.

Scene builders are pure functions of `GameState` (plus presentation
arguments such as the age atmosphere or the overlay mode) that return a
`THREE.Group`; they own no renderer, no canvas and no camera. `renderer.ts`
owns those, calls the builders once per tick, and disposes what they built
(`scene/groups.ts`). A builder that needs a material cache declares it as a
parameter — never as module state, which would outlive a renderer.

## 11. Public APIs

Keep module boundaries explicit.
Avoid exporting internal implementation details unless required.
