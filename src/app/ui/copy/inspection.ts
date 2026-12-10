import { BUILDING_DEFINITIONS, type BuildingType } from "@/content/buildings.js";

/**
 * What a cell says when pointed at or inspected (Step163, out of
 * `app/inspection.ts`): hover text, logistics and pollution lines, the
 * building label and the status sentence. States only — never instructions.
 */

export function hoverBuildingLine(type: string, flags: string[]): string {
  return `${type} · ${flags.join(" · ")}`;
}

export function stoneDepositLine(remaining: number): string {
  return `Gisement de pierre · ${remaining}`;
}

export function roadHoverLine(): string {
  return "Route";
}

export const INSPECTION_ACTION = {
  mothball: "Mettre au repos",
  reactivate: "Réactiver",
  remove: "Retirer",
  removeRoad: "Retirer la case de route",
} as const;

/**
 * The stock a drill-down is about, in the player's words. The query names the
 * resource by its id (`food`, `water`, …) — machine vocabulary — and printing
 * it capitalized read as English on a French screen.
 */
const RESOURCE_LABEL: Record<string, string> = {
  food: "Nourriture",
  water: "Eau",
  wood: "Bois",
  stone: "Pierre",
  planks: "Planches",
  tools: "Outils",
  money: "Argent",
};

export function drillDownHeader(resource: string): string {
  return `${RESOURCE_LABEL[resource] ?? resource} — contributeurs`;
}

export function consumptionLine(perTick: number): string {
  return `Consommation : ${perTick}/tick (population)`;
}

export function noProducersLine(): string {
  return "Aucun bâtiment producteur.";
}

export function colonyCenterNote(): string {
  return "L'ancre du Centre de colonie ne peut être retirée ni mise au repos.";
}

export function producerLine(input: { type: string; id: string; x: number; y: number }): string {
  // The building's own name, when the catalog knows it: a contributor line
  // said "farm · farm-3" next to a palette that says "Ferme".
  const known = Object.hasOwn(BUILDING_DEFINITIONS, input.type)
    ? BUILDING_DEFINITIONS[input.type as BuildingType]
    : undefined;
  const type = known?.displayName ?? input.type;
  return `${type} · ${input.id} @ ${input.x},${input.y}`;
}

export function producerStateLine(active: boolean, staffed: boolean): string {
  return !active ? "au repos" : staffed ? "avec ouvrier" : "sans ouvrier";
}

export function logisticsLineLine(percent: number, where: string): string {
  return `logistique · ${percent}% · ${where} de l'entrepôt`;
}

export function pollutionMothballedLine(): string {
  return "pollution · aucune (au repos)";
}

export function pollutionBuildingLine(): string {
  return "pollution · aucune pendant la construction";
}

export function pollutionEmittedLine(amount: number): string {
  return `pollution · +${amount}/tick émise`;
}

export function pollutionAbsorbedLine(amount: number, loadBearing: string): string {
  return `pollution · -${amount}/tick absorbée${loadBearing}`;
}

/** The consequence a mothballed absorber has, appended to its own line. */
export function loadBearingClause(ticks: number): string {
  return ` · porteur : le mettre au repos ferme l'admission dans ${ticks} ticks`;
}

export function buildingLabel(input: {
  id: string;
  type: string;
  status: string;
  active: boolean;
  levelLine: string;
}): string {
  return `${input.id} — ${input.type} · ${input.status}${input.active ? "" : " · au repos"}${
    input.levelLine === "" ? "" : ` · ${input.levelLine}`
  }`;
}

export function buildingStatusLine(id: string, type: string, status: string): string {
  return `${id} : ${type} · ${status}`;
}

export function roadLabelLine(key: string): string {
  return `Route @ ${key}`;
}

export function roadStatusLine(key: string): string {
  return `Route en ${key}`;
}

/**
 * Le coffre d'une maison (Step176) : ce qu'elle garde, sur quoi, et si elle a
 * de quoi brûler ce soir. Un état, jamais un conseil.
 */
export function houseChestLine(wood: number, capacity: number): string {
  const heat = wood >= 1 ? "chauffée" : "froide";
  return `Coffre à bois : ${wood}/${capacity} · ${heat}`;
}
