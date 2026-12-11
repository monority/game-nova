import { describe, expect, it } from "vitest";
import { createInitialState, type GameState } from "@/domain/simulation/state.js";
import { applyCommand } from "@/domain/simulation/commands.js";
import { validatePlacement } from "@/domain/building/placement.js";
import { BUILDING_DEFINITIONS } from "@/content/buildings.js";
import { parseSave, serialize, SAVE_VERSION } from "@/application/persistence/save.js";
import { freeCell, mustOk, stripToAnchor } from "./helpers.js";

/**
 * Step179 — une technologie peut tenir une carte de la palette. L'Entrepôt est
 * le premier cas livré : sans Maçonnerie, la loi refuse (`techLocked`) avant le
 * sol et le prix ; avec elle, la pose est normale. Aucune sauvegarde n'est
 * migrée : un entrepôt déjà debout reste debout, même sans la techno.
 *
 * La carrière avait été essayée d'abord ; la mesure a montré que la tenir à
 * l'âge 1 cassait les lignes de référence (Step114/Step085). Le verrou de
 * l'entrepôt, lui, ne parle qu'à l'âge 2, où la techno est déjà achetée par le
 * joueur de référence.
 */

const CONFIG = { seed: "tech-lock-test", width: 16, height: 16 };

function bareState(age = 2): GameState {
  const state = createInitialState(CONFIG);
  stripToAnchor(state);
  state.age = age;
  state.resources.wood = 100;
  state.resources.money = 100;
  state.resources.stone = 100;
  state.resources.planks = 100;
  return state;
}

describe("technology-gated placement", () => {
  it("refuses the warehouse without Maçonnerie, and accepts it once researched", () => {
    const state = bareState(2);
    const cell = freeCell(state);

    expect(validatePlacement(state, "warehouse", cell.x, cell.y)).toEqual({
      ok: false,
      reason: "techLocked",
    });

    mustOk(applyCommand(state, { kind: "researchTech", techId: "masonry" }));
    expect(validatePlacement(state, "warehouse", cell.x, cell.y)).toEqual({ ok: true });
  });

  it("reads the age before the technology: the warehouse at Age 1 is ageLocked", () => {
    const state = bareState(1);
    const cell = freeCell(state);
    // The warehouse is both later-age content and tech-gated: the age must be
    // the reason, or the player is sent to a list that cannot sell it yet.
    expect(BUILDING_DEFINITIONS.warehouse.requiredAge).toBe(2);
    expect(validatePlacement(state, "warehouse", cell.x, cell.y)).toEqual({
      ok: false,
      reason: "ageLocked",
    });
  });

  it("keeps a warehouse that a save already carries, without the technology", () => {
    const state = bareState(2);
    const cell = freeCell(state);
    mustOk(applyCommand(state, { kind: "researchTech", techId: "masonry" }));
    mustOk(applyCommand(state, { kind: "placeBuilding", type: "warehouse", x: cell.x, y: cell.y }));

    // A stale save: the building stands, the ledger forgot the tech.
    const stale: GameState = { ...state, researchedTechs: [] };
    const loaded = parseSave(serialize(stale));
    expect(SAVE_VERSION).toBeGreaterThan(0);
    expect(
      Object.values(loaded.buildings).some((building) => building.type === "warehouse"),
    ).toBe(true);
    expect(loaded.researchedTechs).toEqual([]);
  });
});
