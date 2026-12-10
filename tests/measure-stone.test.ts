import { describe, expect, it } from "vitest";
import type { GameState } from "@/domain/simulation/state.js";
import { emptyTickFlows } from "@/domain/simulation/tick.js";
import { buildingMaterialCost, buildingStoneCost } from "@/content/prices.js";
import { playGame } from "./selfplay.governor.js";

/**
 * La pierre, les planches et les outils : produit, dépensé, laissé en pile.
 *
 *   MEASURE_STONE=1 npx vitest run tests/measure-stone.test.ts
 *
 * Ce n'est pas une porte de régression : sans la variable, elle ne fait rien.
 * Aucune loi n'est touchée ; la sonde ne lit que des stocks, des gisements et
 * les flux que le tick publie déjà.
 *
 * Comptabilité, et pourquoi elle se referme exactement :
 *  - pierre produite  = baisse des gisements de pierre (le même delta que le
 *    flux de bois du tick) ; planches et outils = `TickFlows` ;
 *  - dépense de construction = somme des prix du CATALOGUE des bâtiments posés
 *    pendant la partie (le plateau de départ est gratuit et donc exclu) ;
 *  - le bouclage est VÉRIFIÉ (assertion, pas un avertissement imprimé) :
 *    produit − chantiers − facture = stock final.
 * Une dépense lue en delta de stock serait fausse : la production du même tick
 * l'annule en partie (mesuré : −70 planches et −4 pierre d'écart, entièrement
 * expliqués par ce chevauchement, pas par une loi).
 *
 * Mesure du 2026-12-10 (demande du propriétaire sur la pierre) : voir le
 * rapport — la pierre ne trouve que 32 à 40 unités d'acheteur sur toute une
 * partie, et 71 à 85 % des planches produites ne sont jamais dépensées.
 */

const ENABLED = import.meta.env.MEASURE_STONE === "1";

interface Totals {
  stoneProduced: number;
  planksProduced: number;
  toolsProduced: number;
  constructionStone: number;
  constructionPlanks: number;
  /** Ce que la facture du palier 3 EXIGE, additionné sur ses ticks de facture. */
  upkeepDemandedPlanks: number;
  upkeepDemandedTools: number;
}

function depositsLeft(state: GameState): number {
  let total = 0;
  for (const deposit of Object.values(state.stoneDeposits)) total += deposit.remaining;
  return total;
}

function run(campCap: number, tickBudget: number): { totals: Totals; state: GameState } {
  const flows = emptyTickFlows();
  let first = true;
  let prevDeposits = 0;
  const known = new Set<string>();
  const totals: Totals = {
    stoneProduced: 0,
    planksProduced: 0,
    toolsProduced: 0,
    constructionStone: 0,
    constructionPlanks: 0,
    upkeepDemandedPlanks: 0,
    upkeepDemandedTools: 0,
  };

  const { state } = playGame({
    stopEarly: false,
    housingCap: 240,
    growthCap: 86,
    campCap,
    tickBudget,
    flows,
    onTick: (s) => {
      // La facture du palier 3, telle que `residenceUpkeepDue` la compte.
      if (s.tick % 20 === 0) {
        const houses = Object.values(s.buildings).filter(
          (b) => b.type === "residence" && b.active && b.level >= 3,
        ).length;
        // 2 planches + 1 outil par maison de palier 3 (2026-12-10 : la pierre
        // quitte la facture, une grande maison se réagence en bois scié).
        totals.upkeepDemandedPlanks += houses * 2;
        totals.upkeepDemandedTools += houses;
      }
      for (const building of Object.values(s.buildings)) {
        if (known.has(building.id)) continue;
        known.add(building.id);
        if (first) continue; // plateau de départ : posé gratuitement, aucun prix
        totals.constructionStone += buildingStoneCost(building.type, s.age);
        totals.constructionPlanks += buildingMaterialCost(building.type, s.age).planks;
      }
      const nowDeposits = depositsLeft(s);
      if (first) {
        prevDeposits = nowDeposits;
        first = false;
        return;
      }
      totals.stoneProduced += Math.max(0, prevDeposits - nowDeposits);
      totals.planksProduced += flows.planksProduced;
      totals.toolsProduced += flows.toolsProduced;
      prevDeposits = nowDeposits;
    },
  });

  return { totals, state };
}

interface Line {
  totals: Totals;
  stoneLeft: number;
  planksLeft: number;
}

function report(campCap: number, tickBudget: number): Line {
  const { totals, state } = run(campCap, tickBudget);
  const types = Object.values(state.buildings);
  const count = (type: string) => types.filter((b) => b.type === type).length;
  const level3 = types.filter((b) => b.type === "residence" && b.level >= 3).length;
  const stoneLeft = state.resources.stone;
  const planksLeft = state.resources.planks;
  console.log(
    [
      `--- campCap=${campCap}, ${tickBudget} ticks : bouches ${state.population} · âge ${state.age} ---`,
      `pierre   : produite ${totals.stoneProduced} · construction ${totals.constructionStone} · stock fin ${stoneLeft}`,
      `planches : produites ${totals.planksProduced} · construction ${totals.constructionPlanks} · stock fin ${planksLeft}`,
      `outils   : produits ${totals.toolsProduced} · stock fin ${state.resources.tools}`,
      `facture palier 3 : exigeait ${totals.upkeepDemandedPlanks} planches + ${totals.upkeepDemandedTools} outils`,
      `bâtis    : carrières ${count("quarry")} · ateliers ${count("workshop")} · entrepôts ${count("warehouse")} · maisons palier 3 ${level3}/${count("residence")}`,
    ].join("\n"),
  );
  return { totals, stoneLeft, planksLeft };
}

describe.skipIf(!ENABLED)("la pierre et les planches d'une partie de référence", () => {
  it("mesure les deux postures sur 1 500 ticks", () => {
    const one = report(1, 1500);
    expect(one.stoneLeft).toBe(one.totals.stoneProduced - one.totals.constructionStone);
    expect(one.planksLeft).toBe(
      one.totals.planksProduced - one.totals.constructionPlanks - one.totals.upkeepDemandedPlanks,
    );
    const two = report(2, 1500);
    expect(two.stoneLeft).toBe(two.totals.stoneProduced - two.totals.constructionStone);
    expect(two.planksLeft).toBe(
      two.totals.planksProduced - two.totals.constructionPlanks - two.totals.upkeepDemandedPlanks,
    );
  }, 900000);

  it("mesure la posture à deux camps sur 3 000 ticks", () => {
    const line = report(2, 3000);
    expect(line.stoneLeft).toBe(line.totals.stoneProduced - line.totals.constructionStone);
    expect(line.planksLeft).toBe(
      line.totals.planksProduced - line.totals.constructionPlanks - line.totals.upkeepDemandedPlanks,
    );
  }, 900000);
});
