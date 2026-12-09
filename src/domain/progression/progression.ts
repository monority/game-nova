import type { GameState } from "@/domain/simulation/state.js";
import { isActive } from "@/domain/building/building.js";
import { TECH_DEFINITIONS, type TechEffect } from "@/content/techs.js";
import {
  AGE_MILESTONES,
  maxAge,
  type MilestoneDefinition,
  type MilestoneDimension,
} from "@/content/progression.js";
import { housingCapacity } from "@/domain/population/population.js";

/**
 * Progression domain (docs/game/07-PROGRESSION.md): technologies with
 * system effects, milestones evaluated from canonical facts, age
 * transition gated on the full milestone set (player-triggered).
 */

export function hasTech(state: GameState, techId: string): boolean {
  return state.researchedTechs.includes(techId);
}

/** Number of researched techs carrying the given effect (additive stacking). */
export function techLevel(state: GameState, effect: TechEffect): number {
  let level = 0;
  for (const id of state.researchedTechs) {
    if (TECH_DEFINITIONS[id]?.effect === effect) level += 1;
  }
  return level;
}

function milestoneValue(state: GameState, definition: MilestoneDefinition): number {
  const dimension: MilestoneDimension = definition.dimension;
  switch (dimension) {
    case "population":
      return state.population;
    case "buildings": {
      let count = 0;
      for (const building of Object.values(state.buildings)) {
        if (!isActive(building)) continue;
        // Step024: optional type filter reuses the buildings dimension
        // (mothballed buildings un-complete, like upkeep and commerce).
        if (definition.buildingType !== undefined && building.type !== definition.buildingType) continue;
        count += 1;
      }
      return count;
    }
    case "housing":
      // Step104: an age that asks "do you house N people" must read the slots
      // the ladder actually grants, not the footprint that used to imply them.
      return housingCapacity(state);
    case "treasury":
      return state.resources.money;
    case "stock":
      // Step070: the stored good an age asks for. A `stock` milestone without
      // a resource reads 0 rather than inventing one.
      return definition.resource === undefined ? 0 : state.resources[definition.resource];
    case "techs":
      return state.researchedTechs.length;
    case "satisfaction":
      // Step167 P4 : le pourcentage de la barre, écrit par le tick lui-même
      // (`updateSatisfaction`) — aucune seconde formule ici.
      return state.satisfaction;
  }
}

/**
 * How long the reading has HELD. For every other dimension the question is a
 * stock, so the hold is unlimited; a `satisfaction` milestone asks the village
 * to stay in its band, and `satisfactionPalierTicks` is the counter the tick
 * already keeps (it restarts whenever the band changes, so a bar that falls and
 * climbs again has to earn the door again).
 */
function milestoneHeldTicks(state: GameState, definition: MilestoneDefinition): number {
  return definition.dimension === "satisfaction" ? state.satisfactionPalierTicks : Infinity;
}

export interface MilestoneStatus {
  id: string;
  label: string;
  threshold: number;
  value: number;
  done: boolean;
}

export function evaluateMilestones(state: GameState, age: number): MilestoneStatus[] {
  const definitions = AGE_MILESTONES[age] ?? [];
  return definitions.map((definition) => {
    const value = milestoneValue(state, definition);
    return {
      id: definition.id,
      label: definition.label,
      threshold: definition.threshold,
      value,
      done:
        value >= definition.threshold &&
        milestoneHeldTicks(state, definition) >= (definition.ticks ?? 0),
    };
  });
}

export function canAdvanceAge(state: GameState): boolean {
  // A last age is a last age (Step153): no set to complete is not a set
  // completed. Without this, the button appeared at Age 3 and Age 4 existed
  // with no milestones, no content and no way back.
  if (state.age >= maxAge()) return false;
  const milestones = evaluateMilestones(state, state.age);
  return (
    milestones.length > 0 && milestones.every((m) => m.done)
  );
}
