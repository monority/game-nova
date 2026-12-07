import type { GameState } from "@/domain/simulation/state.js";
import {
  ENV_QUALITY_ALERT_THRESHOLD,
  environmentalQuality,
} from "@/domain/environment/environment.js";
import { housingCapacity } from "@/domain/population/population.js";
import { computeCauseWarnings, type OverlayMode } from "../overlay.js";

/**
 * What each dynamic scene group depends on, as comparable strings (Step105).
 *
 * The renderer used to dispose and rebuild every building, road and deposit
 * geometry on every simulation tick, whether or not anything visible had
 * changed — measured at 3.34 ms per update on the shipped opening at 8×, and
 * 6.70 ms on a 136-building colony (Step103), i.e. the one real cost in the
 * loop. A tick that only moves food through the granary changes none of it.
 *
 * One signature per group, not one for the scene: the Colony Center drains a
 * wood deposit every tick, so a shared signature would rebuild the buildings
 * because a log pile shrank. Each group answers only for its own meshes.
 *
 * What is deliberately NOT here: `constructionTicksLeft` (a site looks the
 * same until it is finished), production, stocks, money, tick counters — no
 * mesh reads them. Anything added here that no mesh reads only costs a rebuild;
 * anything a mesh reads and this omits is a stale scene.
 */

interface SceneSignatures {
  buildings: string;
  roads: string;
  deposits: string;
}

/** Buildings: identity, cell, status, mothball, staffing, level, overlay. */
function buildingSignature(state: GameState, overlayMode: OverlayMode): string {
  const parts: string[] = [
    overlayMode,
    // the overlay tints read these two facts for the whole colony
    environmentalQuality(state) < ENV_QUALITY_ALERT_THRESHOLD ? "dirty" : "clean",
    state.population >= housingCapacity(state) ? "capped" : "room",
  ];
  for (const building of Object.values(state.buildings)) {
    parts.push(
      `${building.id},${building.type},${String(building.x)},${String(building.y)},` +
        `${building.status},${building.active ? "1" : "0"},` +
        `${building.staffed ? "1" : "0"},${String(building.level)}`,
    );
  }
  // The "needs a road" sign is drawn on the building, and it is a fact about
  // the road graph: without the cells here, laying a road would leave the
  // exclamation mark floating over a workplace that is now connected.
  for (const road of Object.values(state.roads)) {
    parts.push(`${road.id}:${road.cells.join(" ")}`);
  }
  // The cause signs read stocks (wood, planks, tools) as well as the building
  // row above, so the marks themselves are the signature in that mode: a
  // workshop that starts producing the tick timber arrives must lose its sign
  // without waiting for an unrelated change.
  if (overlayMode === "causes") {
    for (const mark of computeCauseWarnings(state)) parts.push(`${mark.key}:${mark.cause}`);
  }
  return parts.join("|");
}

/**
 * Roads: the cells themselves, plus the age — the atmosphere palette reaches
 * the road meshes and nothing else does.
 */
function roadSignature(state: GameState): string {
  const parts: string[] = [String(state.age)];
  for (const road of Object.values(state.roads)) {
    parts.push(`${road.id}:${road.cells.join(" ")}`);
  }
  return parts.join("|");
}

/** Deposits: the remaining amount is the pile height, nothing else matters. */
function depositSignature(state: GameState): string {
  const parts: string[] = [];
  for (const [cell, deposit] of Object.entries(state.woodDeposits)) {
    parts.push(`w${cell}:${String(deposit.remaining)}`);
  }
  for (const [cell, deposit] of Object.entries(state.stoneDeposits)) {
    parts.push(`s${cell}:${String(deposit.remaining)}`);
  }
  // Foraging grounds (Step152): the patch thins as it is eaten, so the meshes
  // must rebuild on the amount like the other deposits.
  for (const [cell, deposit] of Object.entries(state.foodDeposits)) {
    parts.push(`f${cell}:${String(deposit.remaining)}`);
  }
  return parts.join("|");
}

export function sceneSignatures(state: GameState, overlayMode: OverlayMode): SceneSignatures {
  return {
    buildings: buildingSignature(state, overlayMode),
    roads: roadSignature(state),
    deposits: depositSignature(state),
  };
}
