/**
 * The progression panel's words (Step163): the age header, the research
 * buttons, the advance action, the milestone value and the researched line.
 */

export function ageTitle(ageName: string, age: number): string {
  return `${ageName} (âge ${age})`;
}

export function techButtonLabel(displayName: string, price: string): string {
  return `${displayName} (${price})`;
}

export function advanceAgeLabel(nextAge: number): string {
  return `Passer à l'âge ${nextAge}`;
}

export function milestoneValue(value: number, threshold: number): string {
  return `${value}/${threshold}`;
}

export function researchedTechsLine(names: string[]): string {
  return names.length > 0 ? `Recherché : ${names.join(", ")}` : "Recherché : aucune";
}

export const PROGRESSION_SECTION = {
  milestones: "Jalons",
  research: "Recherche",
  finalAge: "Âge final",
} as const;
