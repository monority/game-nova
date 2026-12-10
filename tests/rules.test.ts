import { describe, expect, it } from "vitest";
import { createInitialState } from "@/domain/simulation/state.js";
import { parseSave, parseSaveString, saveToString } from "@/application/persistence/save.js";
import { SaveValidationError } from "@/application/persistence/save-format.js";
import {
  DEFAULT_DIFFICULTY,
  DIFFICULTIES,
  isDifficultyId,
  resolveRules,
} from "@/content/difficulties.js";
import { satisfactionTarget, type NeedInputs } from "@/domain/population/needs.js";
import { updateSatisfaction } from "@/domain/population/satisfaction.js";
import {
  advanceWaterCrisis,
  isGravePressure,
  waterEmergencyCost,
  waterPressureLevel,
} from "@/domain/water/water.js";
import { satisfactionPalier } from "@/domain/population/satisfaction.js";
import { waterPressureAlert } from "@/application/queries/alerts/water.js";
import { clampStorage } from "@/domain/storage/storage.js";

/**
 * La couture des difficultés (Step170).
 *
 * Ce fichier ne teste PAS les nombres du jeu : il teste que le moteur les lit
 * là où une difficulté les met. Un objet `Rules` que la simulation stockerait
 * sans le lire passerait tous les autres tests du dépôt et ne servirait à rien —
 * c'est exactement l'abstraction morte que ce lot doit rendre impossible.
 *
 * Chaque cas modifie les règles d'UN état et vérifie que la loi suit, sans
 * toucher une constante de module.
 */

const CONFIG = { seed: "rules-test", width: 16, height: 16 };

function village() {
  return createInitialState(CONFIG, { opening: "village" });
}

describe("rules — la difficulté livrée", () => {
  it("résout `standard` et le donne à l'état", () => {
    const state = createInitialState(CONFIG);
    expect(state.difficulty).toBe(DEFAULT_DIFFICULTY);
    expect(state.rules).toEqual(DIFFICULTIES.standard.rules);
  });

  it("rend une copie : modifier les règles d'une partie ne réécrit pas le contenu", () => {
    const state = createInitialState(CONFIG);
    state.rules.storage.foodBaseCapacity = 1;
    expect(DIFFICULTIES.standard.rules.storage.foodBaseCapacity).toBe(600);
    expect(createInitialState(CONFIG).rules.storage.foodBaseCapacity).toBe(600);
  });

  it("ne reconnaît que les difficultés du contenu", () => {
    expect(isDifficultyId("standard")).toBe(true);
    expect(isDifficultyId("impossible")).toBe(false);
    expect(isDifficultyId(42)).toBe(false);
  });
});

describe("rules — la simulation les lit", () => {
  it("laisse la jauge descendre au pas de SES règles", () => {
    const standard = village();
    updateSatisfaction(standard, 0, 0);
    expect(standard.satisfaction).toBe(98); // pente livrée : 2 points

    const harsh = village();
    harsh.rules.satisfaction.decayPerTick = 7;
    updateSatisfaction(harsh, 0, 0);
    expect(harsh.satisfaction).toBe(93);
  });

  it("fait partir un colon au délai de SES règles", () => {
    const state = village();
    state.rules.satisfaction.departureTicks = 2;
    state.satisfaction = 0;
    state.mecontentementTicks = 0;

    updateSatisfaction(state, 0, 0);
    expect(state.population).toBe(5);
    updateSatisfaction(state, 0, 0);
    expect(state.population).toBe(4);
  });

  it("plafonne le stock à SES capacités et perd le surplus", () => {
    const state = createInitialState(CONFIG);
    state.rules.storage.foodBaseCapacity = 100;
    state.resources.food = 500;

    expect(clampStorage(state)).toEqual({ foodWasted: 400, waterWasted: 0 });
    expect(state.resources.food).toBe(100);
  });

  it("compte la crise hydrique jusqu'à SON plafond", () => {
    const state = createInitialState(CONFIG);
    state.rules.water.crisisMaxTicks = 3;
    state.waterPressure = state.rules.water.pressureMax;

    for (let tick = 0; tick < 5; tick++) advanceWaterCrisis(state);
    expect(state.waterCrisisTicks).toBe(3);
  });

  it("demande le confort au chiffre de SES règles", () => {
    const inputs: NeedInputs = {
      population: 20,
      fed: 20,
      served: 20,
      beds: 20,
      parks: 1,
      airOk: true,
      age: 3,
      comfortPopulationPerPark: 20,
      warmth: null,
      warmthBonus: 10,
    };
    expect(satisfactionTarget(inputs)).toBe(100);
    expect(satisfactionTarget({ ...inputs, comfortPopulationPerPark: 10 })).toBe(90);
  });
});

describe("rules — les bandes et la copie suivent la partie", () => {
  it("garde les bandes de pression atteignables quand le plafond baisse", () => {
    const rules = resolveRules().water;
    const shortFuse = { ...rules, pressureMax: 60 };
    expect(waterPressureLevel(60, shortFuse)).toBe("critical");
    expect(waterPressureLevel(45, shortFuse)).toBe("grave"); // 75 % de 60
    expect(waterPressureLevel(30, shortFuse)).toBe("crisis");
    expect(waterPressureLevel(15, shortFuse)).toBe("tension");
    expect(waterPressureLevel(14, shortFuse)).toBe("normal");
    expect(isGravePressure(45, shortFuse)).toBe(true);
    expect(isGravePressure(44, shortFuse)).toBe(false);
    expect(waterEmergencyCost(44, 3, shortFuse)).toBe(0);
    expect(waterEmergencyCost(45, 3, shortFuse)).toBe(3);
  });

  it("relève la bande `precaire` avec le seuil de mécontentement", () => {
    expect(satisfactionPalier(60, 60)).toBe("fragile");
    expect(satisfactionPalier(59, 60)).toBe("precaire");
    expect(satisfactionPalier(50, 50)).toBe("fragile");
  });

  it("écrit le compteur de crise sur SON plafond, pas sur 10", () => {
    const state = createInitialState(CONFIG);
    state.rules.water.crisisMaxTicks = 3;
    state.waterPressure = state.rules.water.pressureMax;
    state.waterCrisisTicks = 2;
    expect(waterPressureAlert(state)?.message).toContain("2/3 ticks");
  });
});

describe("rules — la sauvegarde", () => {
  it("recharge la difficulté qu'elle a jouée", () => {
    const state = createInitialState(CONFIG);
    state.difficulty = "standard";
    const reloaded = parseSaveString(saveToString(state));
    expect(reloaded.difficulty).toBe("standard");
    expect(reloaded.rules).toEqual(state.rules);
  });

  it("lit une sauvegarde d'avant Step170 comme `standard`", () => {
    const doc = JSON.parse(saveToString(createInitialState(CONFIG))) as Record<string, unknown>;
    doc.formatVersion = 26;
    delete doc.difficulty;

    const reloaded = parseSave(doc);
    expect(reloaded.difficulty).toBe("standard");
    expect(reloaded.rules).toEqual(resolveRules("standard"));
  });

  it("refuse une difficulté que ce build ne connaît plus", () => {
    const doc = JSON.parse(saveToString(createInitialState(CONFIG))) as Record<string, unknown>;
    doc.difficulty = "impossible";
    expect(() => parseSave(doc)).toThrow(SaveValidationError);
  });
});
