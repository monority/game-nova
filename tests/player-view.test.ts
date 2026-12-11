import { describe, expect, it } from "vitest";
import { getColonyStats, type ColonyStats } from "@/application/queries/stats.js";
import type { ResourceForecast, SurvivalResource } from "@/application/queries/analysis.js";
import { ENV_QUALITY_ALERT_THRESHOLD } from "@/domain/environment/environment.js";
import { buildPlayerView } from "@/app/ui/shared/player/view.js";
import { buildResourceBarView } from "@/app/ui/shared/hud/resourceView.js";
import { stockedState } from "./helpers.js";

/**
 * The player screen's laws, read without a browser (Step163). Each case sets
 * the fields the law reads on a REAL stats object — the fixture is the shipped
 * colony, not a hand-written record — so a query that stops producing a field
 * breaks this file instead of a silent `undefined` on screen.
 */

const CONFIG = { seed: "player-view-test", width: 16, height: 16 };
const base = getColonyStats(stockedState(CONFIG));

function view(
  patch: Partial<ColonyStats> = {},
  forecasts: Array<[SurvivalResource, ResourceForecast]> = [],
) {
  return buildPlayerView({ ...base, ...patch }, new Map(forecasts));
}

function forecast(resource: SurvivalResource, ticksRemaining: number | null): ResourceForecast {
  return {
    resource,
    productionPerTick: 0,
    consumptionPerTick: 0,
    spoilagePerTick: 0,
    balancePerTick: 0,
    netPerTick: 0,
    stock: 0,
    ticksRemaining,
    ticksToFull: null,
  };
}

describe("player view — people", () => {
  it("announces a full colony only when the beds are taken", () => {
    const room = view({ population: 4, housingCapacity: 10 });
    expect(room.people.population.value).toBe("4 / 10");
    expect(room.people.population.detail).toBeNull();

    // Step179 L6: no bed built yet — the denominator does not exist, so the
    // row shows the headcount alone instead of "60 / 0".
    const roofless = view({ population: 5, housingCapacity: 0 });
    expect(roofless.people.population.value).toBe("5");
    expect(roofless.people.population.hidden).toBeFalsy();

    const full = view({ population: 10, housingCapacity: 10 });
    expect(full.people.population.detail).toBe("couchages pleins — aucun nouveau colon");
    expect(full.people.population.detailModifier).toBe("nova-value--warn");
  });

  it("shows the satisfaction as a percentage, its band, and the cause that lowers it", () => {
    // Step167 P3: the owner asked for a percentage with a bar, and the band name
    // is one of the four the doors will read (`precaire` under 50 %).
    const content = view({
      satisfaction: 92,
      satisfactionPalier: "prospere",
      discontentTicksAway: null,
      population: 4,
      housingCapacity: 8,
    });
    expect(content.people.satisfaction.value).toBe("92 % · Prospère");
    expect(content.people.satisfaction.valueModifier).toBe("");
    expect(content.people.satisfaction.detail).toBeNull();
    expect(content.people.satisfactionBar).toBe(92);
    expect(content.people.satisfactionBand).toBe("prospere");

    const unhappy = view({
      satisfaction: 20,
      satisfactionPalier: "precaire",
      discontentTicksAway: 42,
      population: 5,
      housingCapacity: 1,
    });
    expect(unhappy.people.satisfaction.value).toBe("20 % · Précaire");
    expect(unhappy.people.satisfaction.valueModifier).toBe("nova-value--danger");
    expect(unhappy.people.satisfaction.detail).toBe(
      "un habitant partira dans 42 ticks · 4 sans toit",
    );
  });

  it("names the vacant posts and their cause, in danger colour", () => {
    const parts = view({
      idleWorkplaces: [
        {
          type: "farm",
          name: "Ferme",
          count: 2,
          causes: [{ reason: "no_workers", label: "no workers", count: 2 }],
        },
      ],
      spareWorkers: 0,
    });
    expect(parts.people.workers.detail).toBe("2 Ferme");
    expect(parts.people.workers.detailModifier).toBe("nova-value--danger");
    expect(parts.people.workers.title).toMatch(/Postes laissés vides par l'affectation/);
  });

  it("counts the spare hands when no post is vacant", () => {
    const parts = view({ idleWorkplaces: [], spareWorkers: 3 });
    expect(parts.people.workers.detail).toBe("3 colons sans poste");
    expect(parts.people.workers.detailModifier).toBe("nova-value--warn");
  });

  it("keeps the row silent when every post is held", () => {
    const parts = view({ idleWorkplaces: [], spareWorkers: 0, eligibleWorkplaces: 12 });
    expect(parts.people.workers.detail).toBeNull();
    expect(parts.people.workers.hidden).toBe(false);
    expect(parts.people.workers.title).toMatch(/Chaque colon peut tenir un poste/);
  });

  it("hides the workforce row when the colony has no post at all", () => {
    // Step179 L6: "0 / 0 occupés" on a fresh village said nothing; the row
    // comes back with the first workplace.
    const empty = view({ eligibleWorkplaces: 0, staffedWorkplaces: 0 });
    expect(empty.people.workers.hidden).toBe(true);

    const working = view({ eligibleWorkplaces: 1, staffedWorkplaces: 1 });
    expect(working.people.workers.hidden).toBe(false);
  });
});

describe("player view — survival", () => {
  it("reports the granary and the reserve in one line", () => {
    const funded = view({ foodReserveStatus: "funded", resources: { ...base.resources, food: 40.7 } });
    expect(funded.survival.food.value).toBe(`40 / ${base.foodCapacity}`);
    expect(funded.survival.food.detail).toBeNull();

    const deficit = view({ foodReserveStatus: "deficit" });
    expect(deficit.survival.food.detail).toBe("réserve en déficit");
    expect(deficit.survival.food.detailModifier).toBe("nova-value--danger");

    const limited = view({ foodReserveStatus: "storage-limited" });
    expect(limited.survival.food.detail).toBe("le grenier limite la réserve");
    expect(limited.survival.food.detailModifier).toBe("nova-value--warn");
  });

  it("puts the forecast and the reserve status on the same line", () => {
    const parts = view({ foodReserveStatus: "thin" }, [["food", forecast("food", 7)]]);
    expect(parts.survival.food.detail).toBe("vide dans 7 ticks · réserve mince");

    const empty = view({ foodReserveStatus: "funded" }, [["food", forecast("food", 0)]]);
    expect(empty.survival.food.detail).toBe("vide maintenant");
  });

  it("says whether the lean season is affordable before it arrives", () => {
    const covered = view({
      seasonLean: false,
      leanSeasonTicksAway: 12,
      leanSeasonCovered: true,
      leanSeasonShortfall: 9,
    });
    expect(covered.survival.lean.value).toBe("dans 12 ticks");
    expect(covered.survival.lean.detail).toBe("9 nourriture stockée");
    expect(covered.survival.lean.valueModifier).toBe("");

    const short = view({
      seasonLean: true,
      leanSeasonCovered: false,
      leanSeasonShortfall: 9,
    });
    expect(short.survival.lean.value).toBe("maintenant");
    expect(short.survival.lean.detail).toBe("9 nourriture manquante");
    expect(short.survival.lean.detailModifier).toBe("nova-value--danger");
  });

  it("prefers the thirsty count over the tank forecast", () => {
    const thirsty = view(
      { waterCoveragePercent: 80, waterUnserved: 2 },
      [["water", forecast("water", 5)]],
    );
    expect(thirsty.survival.water.detail).toBe("2 colons assoiffés");

    const served = view({ waterCoveragePercent: 100 }, [["water", forecast("water", 0)]]);
    expect(served.survival.water.detail).toBe("citerne vide");

    const quiet = view({ waterCoveragePercent: 100 }, [["water", forecast("water", null)]]);
    expect(quiet.survival.water.detail).toBeNull();
  });

  it("shows air from the age where it counts, and only from there", () => {
    // Step179 L6: needs.ts opens air at Age 2; Age 1 keeps the row out of the
    // panel instead of displaying a quality that weighs nothing.
    expect(view({ age: 1 }).survival.air.hidden).toBe(true);
    expect(view({ age: 2 }).survival.air.hidden).toBe(false);
    expect(view({ age: 3 }).survival.air.hidden).toBe(false);
  });

  it("tells apart blocked admission, worsening air and merely foul air", () => {
    const blocked = view({
      pollutionTicksToAdmissionBlock: 0,
      envQuality: 40,
      pollutionNetPerTick: 0,
    });
    expect(blocked.survival.air.detail).toBe("nouveaux colons bloqués maintenant");
    expect(blocked.survival.air.detailModifier).toBe("nova-value--danger");

    const soon = view({
      pollutionTicksToAdmissionBlock: 9,
      envQuality: 40,
      pollutionNetPerTick: 0,
    });
    expect(soon.survival.air.detail).toBe("nouveaux colons bloqués dans 9 ticks");

    const rising = view({
      pollutionTicksToAdmissionBlock: null,
      envQuality: 60,
      pollutionNetPerTick: 2,
    });
    expect(rising.survival.air.detail).toBe("air qui se dégrade (+2/tick)");
    expect(rising.survival.air.detailModifier).toBe("nova-value--warn");

    const foul = view({
      pollutionTicksToAdmissionBlock: null,
      envQuality: ENV_QUALITY_ALERT_THRESHOLD - 1,
      pollutionNetPerTick: 0,
    });
    expect(foul.survival.air.detail).toBe("air vicié");
    expect(foul.survival.air.valueModifier).toBe("nova-value--danger");

    const clean = view({
      pollutionTicksToAdmissionBlock: null,
      envQuality: 90,
      pollutionNetPerTick: 0,
    });
    expect(clean.survival.air.detail).toBe("pur");
    expect(clean.survival.air.detailModifier).toBe("nova-muted");
  });
});

/**
 * Les stocks ont quitté le panneau joueur pour le bandeau (Step178) : les
 * mêmes lois se lisent désormais sur `buildResourceBarView`, avec la même
 * exigence — des nombres entiers, une trésorerie signée, une saison datée.
 */
describe("resource strip — materials, money and season", () => {
  function strip(patch: Partial<ColonyStats> = {}) {
    return buildResourceBarView({ ...base, ...patch });
  }

  it("floors every material and prints it as a whole number", () => {
    const parts = strip({
      resources: { ...base.resources, wood: 3.9, stone: 0.4, planks: 12, tools: 2.2 },
    });
    expect(parts.wood.value).toBe("3");
    expect(parts.stone.value).toBe("0");
    expect(parts.planks.value).toBe("12");
    expect(parts.tools.value).toBe("2");
  });

  it("signs the treasury movement and colours it by direction", () => {
    const rising = strip({ resources: { ...base.resources, money: 900.8 }, netMoneyPerTick: 4 });
    expect(rising.money.value).toBe("900");
    expect(rising.money.delta).toBe("+4 / tick");
    expect(rising.money.deltaLevel).toBe("nova-value--ok");
    expect(rising.money.title).toContain(`Recettes ${base.revenuePerTick}/tick`);

    const falling = strip({ netMoneyPerTick: -3 });
    expect(falling.money.delta).toBe("-3 / tick");
    expect(falling.money.deltaLevel).toBe("nova-value--danger");

    const flat = strip({ netMoneyPerTick: 0 });
    expect(flat.money.delta).toBe("+0 / tick");
    expect(flat.money.deltaLevel).toBe("nova-muted");
  });

  it("puts the season and its remaining ticks on the strip", () => {
    const parts = strip({ seasonLabel: "Autumn", seasonTicksLeft: 17 });
    expect(parts.season).toBe("Autumn · 17 ticks restants");
  });
});
