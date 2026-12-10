import { TECH_DEFINITIONS } from "@/content/techs.js";
import { maxAge } from "@/content/progression.js";
import {
  DEFAULT_DIFFICULTY,
  isDifficultyId,
  type DifficultyId,
} from "@/content/difficulties.js";
import type { SatisfactionRules, WaterRules } from "@/domain/rules/rules.js";
import { POLLUTION_MAX } from "@/domain/environment/environment.js";
import {
  EVENT_FREQUENCIES,
  EVENT_KINDS,
  type ActiveEvent,
  type EventFrequency,
} from "@/domain/events/events.js";
import {
  MAX_SAVE_EVENTS,
  SaveValidationError,
} from "../save-format.js";
import {
  expectBoolean,
  expectNonNegativeInt,
  expectNonNegativeNumber,
  expectPositiveInt,
  expectString,
  isRecord,
} from "../save-guards.js";

/**
 * Les compteurs et la société d'une sauvegarde (Step168) : temps, stocks,
 * environnement, technologies, événements, usure et satisfaction. Lus après la
 * grille, dans le même ordre qu'avant la découpe.
 */

export function readCounters(doc: Record<string, unknown>): {
  population: number;
  ageStartPopulation: number;
  tick: number;
  buildingCounter: number;
  roadCounter: number;
} {
  const population = expectNonNegativeInt(doc.population, "population");
  return {
    population,
    // v26 (Step158, lot C): the age's starting population, read by the
    // end-of-age bilan. A save written before v26 never recorded one, and the
    // only baseline its file can support is the colony it saved — claiming a
    // loss from a number the save never held would be an invented reading.
    ageStartPopulation:
      doc.ageStartPopulation === undefined
        ? population
        : expectNonNegativeInt(doc.ageStartPopulation, "ageStartPopulation"),
    tick: expectNonNegativeInt(doc.tick, "tick"),
    buildingCounter: expectPositiveInt(doc.buildingCounter, "buildingCounter"),
    roadCounter: expectPositiveInt(doc.roadCounter, "roadCounter"),
  };
}

/** Pollution, eau sous pression, âge — les stocks bornés par une loi. */
/**
 * La difficulté de la partie (Step170). Un identifiant inconnu est une donnée
 * corrompue — ou une sauvegarde d'une version qui livrait une difficulté que ce
 * build ne connaît plus : on refuse plutôt que de rejouer la partie sous
 * d'autres règles que celles qu'elle a vécues. Absente (v26 et avant), c'est
 * `standard` : c'est exactement sous ces règles que la colonie a été jouée.
 */
export function readDifficulty(doc: Record<string, unknown>): DifficultyId {
  if (doc.difficulty === undefined) return DEFAULT_DIFFICULTY;
  if (!isDifficultyId(doc.difficulty)) {
    throw new SaveValidationError(
      `save.difficulty is not a known difficulty: ${String(doc.difficulty)}`,
    );
  }
  return doc.difficulty;
}

export function readEnvironment(doc: Record<string, unknown>, rules: WaterRules): {
  pollution: number;
  waterPressure: number;
  waterCrisisTicks: number;
  waterReserveLatched: boolean;
  age: number;
} {
  const pollution = expectNonNegativeNumber(doc.pollution, "pollution");
  // Hydric pressure (Step078): a bounded integer — a float, a negative value
  // or anything above the ceiling is corrupt data, never plausible state.
  const waterPressure = expectNonNegativeInt(doc.waterPressure, "save.waterPressure");
  if (waterPressure > rules.pressureMax) {
    throw new SaveValidationError(
      `waterPressure must be <= ${rules.pressureMax}`,
    );
  }
  // Critical-tick counter (Step081): a bounded integer. A value it can never
  // hold is corrupt data, not a plausible crisis.
  const waterCrisisTicks = expectNonNegativeInt(doc.waterCrisisTicks, "save.waterCrisisTicks");
  if (waterCrisisTicks > rules.crisisMaxTicks) {
    throw new SaveValidationError(
      `waterCrisisTicks must be <= ${rules.crisisMaxTicks}`,
    );
  }
  // Reserve latch (Step082b): a pure boolean. Anything else is corrupt data,
  // never a plausible staffing decision.
  const waterReserveLatched = expectBoolean(doc.waterReserveLatched, "save.waterReserveLatched");
  // Tier1: the domain documents pollution as a 0–100 stock
  // (domain/environment/environment.ts); reject out-of-range saves.
  if (pollution > POLLUTION_MAX) {
    throw new SaveValidationError(`pollution must be <= ${POLLUTION_MAX}`);
  }
  // Step153: an age past the last one with content is repaired, not rejected.
  // A build shipped with the "Advance to Age 4" button could legitimately
  // save at Age 4, and there is nothing in that age to lose — clamping keeps
  // the colony, refusing would destroy the save over a UI bug.
  const age = Math.min(expectPositiveInt(doc.age, "age"), maxAge());
  return { pollution, waterPressure, waterCrisisTicks, waterReserveLatched, age };
}

/** Les technologies achetées, sans doublon et connues du contenu. */
export function readTechs(doc: Record<string, unknown>): string[] {
  if (!Array.isArray(doc.researchedTechs)) {
    throw new SaveValidationError("save.researchedTechs must be an array");
  }
  const researchedTechs: string[] = [];
  for (const techId of doc.researchedTechs) {
    if (typeof techId !== "string") {
      throw new SaveValidationError("researchedTechs entries must be strings");
    }
    if (!TECH_DEFINITIONS[techId]) {
      throw new SaveValidationError(`unknown tech: ${techId}`);
    }
    if (researchedTechs.includes(techId)) {
      throw new SaveValidationError(`duplicate tech: ${techId}`);
    }
    researchedTechs.push(techId);
  }
  return researchedTechs;
}

/** Les événements contrôlés (Step047) : forme stricte, kinds connus. */
export function readEvents(doc: Record<string, unknown>): {
  events: ActiveEvent[];
  eventsEnabled: boolean;
  eventFrequency: EventFrequency;
  eventsDrawn: number;
  nextEventTick: number;
} {
  // Controlled events (Step047): strict shape — unknown kinds/frequencies
  // are corrupt data, never plausible state.
  if (!Array.isArray(doc.events)) throw new SaveValidationError("save.events must be an array");
  if (doc.events.length > MAX_SAVE_EVENTS) {
    throw new SaveValidationError(
      `save.events holds ${doc.events.length} events, more than the ${MAX_SAVE_EVENTS} a colony can carry`,
    );
  }
  const events: ActiveEvent[] = [];
  for (const raw of doc.events) {
    if (!isRecord(raw)) throw new SaveValidationError("event must be an object");
    const kind = expectString(raw.kind, "event.kind");
    if (!EVENT_KINDS.includes(kind as never)) {
      throw new SaveValidationError(`unknown event kind: ${kind}`);
    }
    const ticksLeft = expectNonNegativeInt(raw.ticksLeft, "event.ticksLeft");
    if (ticksLeft < 1) throw new SaveValidationError("event.ticksLeft must be >= 1");
    events.push({ kind: kind as ActiveEvent["kind"], ticksLeft });
  }
  const eventsEnabled = expectBoolean(doc.eventsEnabled, "save.eventsEnabled");
  const eventFrequency = expectString(doc.eventFrequency, "save.eventFrequency");
  if (!EVENT_FREQUENCIES.includes(eventFrequency as never)) {
    throw new SaveValidationError(`unknown event frequency: ${eventFrequency}`);
  }
  const eventsDrawn = expectNonNegativeInt(doc.eventsDrawn, "save.eventsDrawn");
  const nextEventTick = expectNonNegativeInt(doc.nextEventTick, "save.nextEventTick");
  return {
    events,
    eventsEnabled,
    eventFrequency: eventFrequency as EventFrequency,
    eventsDrawn,
    nextEventTick,
  };
}

/**
 * L'usure des outils. v23 (D7, 2026-11-21): wear ships ON (from Age 3 —
 * `WEAR_START_AGE`; this comment used to say Age 2), so a
 * save written before the flag existed adopts the shipped law instead of
 * freezing a law the game no longer plays. Ages 1 and 2 are unaffected either
 * way — the bill starts at 3.
 */
export function readWear(doc: Record<string, unknown>): boolean {
  return doc.wearEnabled === undefined ? true : expectBoolean(doc.wearEnabled, "save.wearEnabled");
}

/**
 * La satisfaction (Step167 P3) : le pourcentage, la durée du palier courant et
 * le compteur de mécontentement. Trois champs bornés — un pourcentage hors
 * 0–100 ou un compteur au-delà de la loi est une donnée corrompue, jamais un
 * état plausible.
 *
 * Absents d'une sauvegarde plus ancienne : le chargeur lit ce que cette colonie
 * pouvait honnêtement affirmer (100, 0, 0), puisqu'aucune loi de satisfaction ne
 * l'a jamais punie.
 */
export function readSatisfaction(
  doc: Record<string, unknown>,
  rules: SatisfactionRules,
): {
  satisfaction: number;
  satisfactionPalierTicks: number;
  mecontentementTicks: number;
} {
  const satisfaction =
    doc.satisfaction === undefined
      ? 100
      : expectNonNegativeInt(doc.satisfaction, "save.satisfaction");
  if (satisfaction > 100) {
    throw new SaveValidationError("satisfaction must be <= 100");
  }
  const satisfactionPalierTicks =
    doc.satisfactionPalierTicks === undefined
      ? 0
      : expectNonNegativeInt(doc.satisfactionPalierTicks, "save.satisfactionPalierTicks");
  const mecontentementTicks =
    doc.mecontentementTicks === undefined
      ? 0
      : expectNonNegativeInt(doc.mecontentementTicks, "save.mecontentementTicks");
  if (mecontentementTicks > rules.departureTicks) {
    throw new SaveValidationError(
      `mecontentementTicks must be <= ${rules.departureTicks}`,
    );
  }
  return { satisfaction, satisfactionPalierTicks, mecontentementTicks };
}

