import type { Rules } from "@/domain/rules/rules.js";
import {
  BASE_FOOD_CAPACITY,
  BASE_WATER_CAPACITY,
  FOOD_PER_WAREHOUSE,
  WATER_PER_WAREHOUSE,
} from "@/domain/storage/storage.js";
import {
  DISCONTENT_DEPARTURE_TICKS,
  SATISFACTION_DECAY_PER_TICK,
  SATISFACTION_RECOVERY_PER_TICK,
} from "@/domain/population/satisfaction.js";
import { COMFORT_POPULATION_PER_PARK, DISCONTENT_THRESHOLD } from "@/domain/population/needs.js";
import {
  WATER_CRISIS_MAX_TICKS,
  WATER_PRESSURE_GAIN_AT_BLACKOUT,
  WATER_PRESSURE_MAX,
  WATER_PRESSURE_RECOVERY_PER_TICK,
} from "@/domain/water/water.js";

/**
 * Les difficultés (Step170) — CONTENU, pas comportement.
 *
 * Ce fichier est le seul endroit qui décide « à quel point c'est dur ». Une
 * difficulté n'est qu'un jeu de `Rules` ; la simulation ne connaît que
 * `state.rules`, donc en ajouter une est un ajout de données, jamais une
 * modification de loi.
 *
 * `standard` NE REDÉFINIT RIEN : il compose les constantes livrées par les
 * modules de loi, qui restent la référence citée par les tests et les docs. Une
 * valeur recopiée ici serait une seconde vérité, et c'est exactement ce que ce
 * lot veut rendre impossible.
 *
 * Comment en ajouter une, plus tard, sans toucher au moteur :
 * 1. ajouter l'identifiant à `DifficultyId` ;
 * 2. ajouter une entrée à `DIFFICULTIES` avec ses `Rules` (et, quand le besoin
 *    viendra, son kit de départ et sa carte — la porte est `DifficultyDefinition`,
 *    pas `Rules` seule) ;
 * 3. la résoudre au démarrage : `createInitialState(config, { difficulty })`.
 *
 * Ce qui restera à faire à ce moment-là : exposer le choix dans le menu, et
 * décider si une partie existante garde sa difficulté (elle la garde déjà : la
 * sauvegarde la persiste et la relit).
 */
export type DifficultyId = "standard";

interface DifficultyDefinition {
  id: DifficultyId;
  /** Nom montré au joueur (le menu de départ le lira). */
  label: string;
  rules: Rules;
}

/**
 * La difficulté livrée : exactement les nombres du jeu d'avant Step170.
 *
 * Elle est écrite ici en une seule table pour qu'on puisse la lire d'un coup
 * d'œil — c'est la photographie de ce qu'est « normal » aujourd'hui, et le point
 * de comparaison de toute difficulté future.
 */
export const DIFFICULTIES: Record<DifficultyId, DifficultyDefinition> = {
  standard: {
    id: "standard",
    label: "Standard",
    rules: {
      storage: {
        foodBaseCapacity: BASE_FOOD_CAPACITY,
        waterBaseCapacity: BASE_WATER_CAPACITY,
        foodPerWarehouse: FOOD_PER_WAREHOUSE,
        waterPerWarehouse: WATER_PER_WAREHOUSE,
      },
      satisfaction: {
        decayPerTick: SATISFACTION_DECAY_PER_TICK,
        recoveryPerTick: SATISFACTION_RECOVERY_PER_TICK,
        discontentThreshold: DISCONTENT_THRESHOLD,
        departureTicks: DISCONTENT_DEPARTURE_TICKS,
      },
      needs: {
        comfortPopulationPerPark: COMFORT_POPULATION_PER_PARK,
      },
      water: {
        pressureMax: WATER_PRESSURE_MAX,
        pressureGainAtBlackout: WATER_PRESSURE_GAIN_AT_BLACKOUT,
        pressureRecoveryPerTick: WATER_PRESSURE_RECOVERY_PER_TICK,
        crisisMaxTicks: WATER_CRISIS_MAX_TICKS,
      },
    },
  },
};

export const DEFAULT_DIFFICULTY: DifficultyId = "standard";

export function isDifficultyId(value: unknown): value is DifficultyId {
  return typeof value === "string" && Object.hasOwn(DIFFICULTIES, value);
}

/**
 * Les règles d'une difficulté, en COPIE : l'état possède ses règles, il ne
 * partage pas l'objet du contenu (un état modifié par une commande ou un test
 * ne doit pas pouvoir réécrire le contenu du jeu).
 */
export function resolveRules(id: DifficultyId = DEFAULT_DIFFICULTY): Rules {
  // Une identité inconnue est une erreur de programmation (le chargement d'une
  // sauvegarde la rejette en amont, `readDifficulty`). Lever ici, avec un
  // message lisible, plutôt que de laisser un `undefined.rules` plus loin.
  if (!isDifficultyId(id)) throw new Error(`unknown difficulty: ${String(id)}`);
  const rules = DIFFICULTIES[id].rules;
  return {
    storage: { ...rules.storage },
    satisfaction: { ...rules.satisfaction },
    needs: { ...rules.needs },
    water: { ...rules.water },
  };
}
