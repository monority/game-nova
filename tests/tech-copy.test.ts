import { describe, expect, it } from "vitest";
import { createInitialState, type GameState } from "@/domain/simulation/state.js";
import type { TechEffect } from "@/content/techs.js";
import { TECH_DEFINITIONS } from "@/content/techs.js";
import { TECH_GAIN, techEffectLine, techUnlockLine } from "@/app/ui/copy/techs.js";
import { buildingsRequiringTech, BUILDING_DEFINITIONS } from "@/content/buildings.js";
import { foodPerFarm, nominalWaterPerWell } from "@/domain/production/production.js";
import { stonePerQuarry } from "@/domain/production/extraction.js";
import { commercePerWorkshop } from "@/domain/economy/economy.js";
import { freeLogisticsRadius } from "@/domain/logistics/logistics.js";
import { stripToAnchor } from "./helpers.js";

/**
 * Step179, lot 2 — « +1 nourriture par ferme » est une PROMESSE, pas une
 * décoration. Chaque ligne du panneau est comparée à la loi qu'elle décrit :
 * on construit un état sans la techno, on lit la loi, on ajoute la techno, on
 * relit. Une valeur recopiée qui ne suit plus la loi fait échouer ce test,
 * exactement comme `building-copy` pour les textes de bâtiment.
 */

const CONFIG = { seed: "tech-copy-test", width: 16, height: 16 };

/** Une techno du catalogue qui porte l'effet mesuré. */
const TECH_OF: Record<TechEffect, string> = {
  farmFood: "cropRotation",
  // Out of the shipped catalogue (D1), but its lever still applies: it is the
  // only wellWater definition, and this test measures the LAW, not the shelf.
  wellWater: "wellShafts",
  quarryStone: "masonry",
  workshopCommerce: "tradeRoutes",
  logisticsRadius: "wheelbarrow",
};

/** Le gain réel d'UNE techno sur sa loi, mesuré et non supposé. */
function measuredGain(effect: TechEffect, read: (state: GameState) => number): number {
  const state = createInitialState(CONFIG);
  stripToAnchor(state);
  const before = read(state);
  state.researchedTechs.push(TECH_OF[effect]);
  const after = read(state);
  state.researchedTechs.pop();
  return after - before;
}

describe("technology copy", () => {
  it("measures every effect's gain against the law it describes", () => {
    expect(measuredGain("farmFood", foodPerFarm)).toBe(TECH_GAIN.farmFood);
    expect(measuredGain("wellWater", nominalWaterPerWell)).toBe(TECH_GAIN.wellWater);
    expect(measuredGain("quarryStone", stonePerQuarry)).toBe(TECH_GAIN.quarryStone);
    expect(measuredGain("workshopCommerce", commercePerWorkshop)).toBe(
      TECH_GAIN.workshopCommerce,
    );
    expect(measuredGain("logisticsRadius", freeLogisticsRadius)).toBe(
      TECH_GAIN.logisticsRadius,
    );
  });

  it("says the measured number and its unit, pluralised by the number", () => {
    expect(techEffectLine("farmFood")).toBe("+1 nourriture par ferme");
    expect(techEffectLine("wellWater")).toBe("+1 eau par puits");
    expect(techEffectLine("quarryStone")).toBe("+1 pierre par carrière");
    expect(techEffectLine("workshopCommerce")).toBe("+1 commerce par atelier relié");
    // The wheelbarrow adds six cells, not one: the line must not read "+1 case".
    expect(techEffectLine("logisticsRadius")).toBe("+6 cases de rayon logistique");
  });

  it("names the buildings a technology opens, from the catalog itself", () => {
    // Step179 : Maçonnerie est le premier verrou livré, et l'Entrepôt le
    // premier client. La ligne affichée vient de `requiresTech`, pas d'une
    // liste parallèle.
    expect(buildingsRequiringTech("masonry")).toEqual(["warehouse"]);
    expect(techUnlockLine([BUILDING_DEFINITIONS.warehouse.displayName])).toBe(
      "Débloque : Entrepôt",
    );
    expect(techUnlockLine([])).toBeNull();
  });

  it("has a gain for every effect a shipped technology can carry", () => {
    const effects = new Set(
      Object.values(TECH_DEFINITIONS).map((definition) => definition.effect),
    );
    for (const effect of effects) {
      expect(TECH_GAIN[effect], `${effect} has no gain in the copy`).toBeGreaterThan(0);
    }
  });
});
