import type { BuildingType } from "@/content/buildings.js";
import { RESIDENCE_LEVELS } from "@/content/residence.js";
import {
  BASE_FOOD_CAPACITY,
  BASE_WATER_CAPACITY,
  FOOD_PER_WAREHOUSE,
  WATER_PER_WAREHOUSE,
} from "@/domain/storage/storage.js";
import {
  FOOD_PER_COLONIST_PER_TICK,
  FOOD_PER_FARM_PER_TICK,
  WATER_PER_SERVED_COLONIST_PER_TICK,
  WATER_PER_WELL_PER_TICK,
} from "@/domain/production/production.js";
import { FOOD_PER_GATHERING_HUT_PER_TICK } from "@/domain/production/gathering.js";
import {
  STONE_PER_QUARRY_PER_TICK,
  WOOD_PER_COLONY_CENTER_PER_TICK,
  WOOD_PER_LUMBER_CAMP_PER_TICK,
} from "@/domain/production/extraction.js";
import {
  PLANKS_PER_WORKSHOP_PER_TICK,
  WOOD_PER_PLANK_BATCH,
} from "@/domain/production/transformation.js";
import { COMMERCE_PER_CONNECTED_WORKSHOP_PER_TICK } from "@/domain/economy/economy.js";
import { pollutionContributionPerTick } from "@/domain/environment/environment.js";
import { WOOD_REGROWTH_PER_PARK_PER_TICK } from "@/domain/resource/forest.js";

/**
 * What a building type means, in the player's words (Step163, out of
 * `app/details.ts`). The rules behind each line are in the domain; this file
 * only says them, so the inspection panel has no prose of its own.
 */

/** A number and its word, pluralised by the number itself. */
function counted(value: number, word: string): string {
  return `${String(value)} ${word}${value > 1 ? "s" : ""}`;
}

/** The house's beds, one per rung: the ladder is content, read not copied. */
function residenceBeds(): string {
  const rungs = RESIDENCE_LEVELS.map(
    ({ level, housing }) => `${String(housing)} lits en âge ${String(level)}`,
  );
  return rungs.join(", ");
}

/**
 * What a building type means, in the player's words (Step163, out of
 * `app/details.ts`). The rules behind each line are in the domain; this file
 * only says them, so the inspection panel has no prose of its own.
 *
 * Step172 : les nombres sont LUS dans la loi qui les applique, jamais recopiés.
 * Le texte de l'entrepôt avait déjà été corrigé ainsi ; les onze autres lignes
 * portaient encore des chiffres écrits à la main, qui auraient menti au premier
 * rééquilibrage. `tests/building-copy.test.ts` compare chaque nombre affiché à
 * celui de sa source : une valeur dérivée suit, une valeur recopiée échoue.
 */
export const BUILDING_DETAIL: Record<BuildingType, string> = {
  residence: `${residenceBeds()} · ${counted(FOOD_PER_COLONIST_PER_TICK, "nourriture")} et ${counted(WATER_PER_SERVED_COLONIST_PER_TICK, "eau")}/tick par habitant`,
  // The full story — staffed, a finite ground — is on the board: red berries
  // whose patch thins, and the "insufficient input" activity reason once the
  // ground is empty.
  gatheringHut: `${String(FOOD_PER_GATHERING_HUT_PER_TICK)} nourriture/tick depuis les terrains à portée (ils s'épuisent, puis repoussent)`,
  farm: `+${String(FOOD_PER_FARM_PER_TICK)} nourriture/tick avec un ouvrier (la technologie ajoute) · ne s'épuise jamais`,
  well: `+${String(WATER_PER_WELL_PER_TICK)} eau/tick avec un ouvrier`,
  workshop: `+${String(COMMERCE_PER_CONNECTED_WORKSHOP_PER_TICK)} commerce/tick s'il est relié (fonctionne sans ouvriers) · +${String(PLANKS_PER_WORKSHOP_PER_TICK)}/tick en produisant des planches · ${String(WOOD_PER_PLANK_BATCH)} bois → ${String(PLANKS_PER_WORKSHOP_PER_TICK)} planches · émet ${String(pollutionContributionPerTick("workshop"))} pollution/tick`,
  lumberCamp: `+${String(WOOD_PER_LUMBER_CAMP_PER_TICK)} bois/tick depuis les gisements à portée (avec un ouvrier)`,
  quarry: `+${String(STONE_PER_QUARRY_PER_TICK)} pierre/tick depuis les gisements adjacents (avec un ouvrier ; la technologie ajoute) · émet de la pollution`,
  park: `Absorbe ${String(-pollutionContributionPerTick("park"))} pollution/tick, régénère ${String(WOOD_REGROWTH_PER_PARK_PER_TICK)} bois adjacent/tick`,
  warehouse: `+${String(FOOD_PER_WAREHOUSE)} nourriture / +${String(WATER_PER_WAREHOUSE)} eau de stockage (base ${String(BASE_FOOD_CAPACITY)} / ${String(BASE_WATER_CAPACITY)}) · sans ouvrier`,
  colonyCenter: `+${String(WOOD_PER_COLONY_CENTER_PER_TICK)} bois/tick · toujours actif · ne peut être retiré ni mis au repos`,
};

/**
 * The price in words, for the cursor preview (Step164). The palette keeps its
 * compact `3w / 3pl` form; under the pointer a player reads what they are
 * about to spend, in the same words as the rest of the screen.
 */
export function buildingPriceLabel(input: {
  money: number;
  wood: number;
  planks: number;
  stone: number;
}): string {
  const parts = [
    input.money > 0 ? `${input.money} argent` : "",
    input.wood > 0 ? `${input.wood} bois` : "",
    input.planks > 0 ? `${input.planks} planche${input.planks > 1 ? "s" : ""}` : "",
    input.stone > 0 ? `${input.stone} pierre` : "",
  ].filter((part) => part !== "");
  return parts.length > 0 ? parts.join(" + ") : "gratuit";
}

/**
 * What a gathering hut would work from where the pointer stands
 * (Step167-quater). The reach used to be invisible: the player placed a hut,
 * saw 0/tick, and learned the rule from the inspector's refusal.
 */
export function gatheringReachLine(grounds: number, units: number, reach: number): string {
  if (grounds === 0) return `aucun terrain à ${reach} cases`;
  const label = grounds > 1 ? `${grounds} terrains` : "1 terrain";
  return `${label} à portée · ${units} nourriture`;
}

/**
 * What a lumber camp would work from where the pointer stands
 * (Step167-sexies). Same promise as the hut's line: the cells it drains are on
 * the board before the click, not discovered after.
 */
export function woodReachLine(grounds: number, units: number, reach: number): string {
  if (grounds === 0) {
    return `aucun gisement à ${reach} case${reach > 1 ? "s" : ""}`;
  }
  const label = grounds > 1 ? `${grounds} gisements` : "1 gisement";
  return `${label} à portée · ${units} bois`;
}

/** The hut's inspector line: what it pays per tick, and what it can walk to. */
export function detailWithGroundLine(detail: string, ground: string): string {
  return `${detail} · ${ground}`;
}

/**
 * What the pointer says while a building is selected: name, price, and the
 * reason when the cell refuses. The click is no longer the first time the
 * player learns either.
 */
export function placementPreviewLine(
  displayName: string,
  price: string,
  refusal: string | null,
): string {
  return refusal === null
    ? `${displayName} · ${price}`
    : `${displayName} · ${price} — ${refusal}`;
}

/**
 * A palette entry held back by a later age. The button shows the name and its
 * price (icons, `shared/costLabel.ts`); this is the only word it adds.
 */
export function paletteLockLabel(requiredAge: number): string {
  return `Âge ${String(requiredAge)}`;
}

/** A palette entry that costs nothing (the lumber camp is the only one). */
export function paletteFreeLabel(): string {
  return "gratuit";
}

export function ageLockedTitle(requiredAge: number): string {
  return `Débloqué à l'âge ${requiredAge}`;
}

/** Le verrou d'une carte tenue par une technologie (Step179). */
export function techLockedTitle(techName: string): string {
  return `Débloquée par ${techName}`;
}

export function residenceLevelText(level: number, housing: number): string {
  return `niveau ${level} · ${housing} couchages`;
}
