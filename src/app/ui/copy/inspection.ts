/**
 * What a cell says when pointed at or inspected (Step163, out of
 * `app/inspection.ts`): hover text, logistics and pollution lines, the
 * building label and the status sentence. States only — never instructions.
 */

export function hoverBuildingLine(type: string, flags: string[]): string {
  return `${type} · ${flags.join(" · ")}`;
}

export function stoneDepositLine(remaining: number): string {
  return `Stone deposit · ${remaining}`;
}

export function roadHoverLine(): string {
  return "Road";
}

export const INSPECTION_ACTION = {
  mothball: "Mothball",
  reactivate: "Reactivate",
  upgrade: "Upgrade",
  remove: "Remove",
  removeRoad: "Remove road cell",
} as const;

export function drillDownHeader(resource: string): string {
  return `${resource.charAt(0).toUpperCase() + resource.slice(1)} — contributors`;
}

export function consumptionLine(perTick: number): string {
  return `Consumption: ${perTick}/tick (population)`;
}

export function noProducersLine(): string {
  return "No producing buildings.";
}

export function colonyCenterNote(): string {
  return "The Colony Center anchor cannot be removed or mothballed.";
}

export function producerLine(input: { type: string; id: string; x: number; y: number }): string {
  return `${input.type} · ${input.id} @ ${input.x},${input.y}`;
}

export function producerStateLine(active: boolean, staffed: boolean): string {
  return !active ? "mothballed" : staffed ? "staffed" : "idle";
}

export function logisticsLineLine(percent: number, where: string): string {
  return `logistics · ${percent}% · ${where} to warehouse`;
}

export function pollutionMothballedLine(): string {
  return "pollution · none (mothballed)";
}

export function pollutionBuildingLine(): string {
  return "pollution · none while under construction";
}

export function pollutionEmittedLine(amount: number): string {
  return `pollution · +${amount}/tick emitted`;
}

export function pollutionAbsorbedLine(amount: number, loadBearing: string): string {
  return `pollution · -${amount}/tick absorbed${loadBearing}`;
}

/** The consequence a mothballed absorber has, appended to its own line. */
export function loadBearingClause(ticks: number): string {
  return ` · load-bearing: mothballing it closes admission in ${ticks} ticks`;
}

export function buildingLabel(input: {
  id: string;
  type: string;
  status: string;
  active: boolean;
  levelLine: string;
}): string {
  return `${input.id} — ${input.type} · ${input.status}${input.active ? "" : " · mothballed"}${
    input.levelLine === "" ? "" : ` · ${input.levelLine}`
  }`;
}

export function buildingStatusLine(id: string, type: string, status: string): string {
  return `${id}: ${type} · ${status}`;
}

export function roadLabelLine(key: string): string {
  return `Road @ ${key}`;
}

export function roadStatusLine(key: string): string {
  return `Road at ${key}`;
}
