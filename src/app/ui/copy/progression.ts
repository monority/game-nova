/**
 * The progression panel's words (Step163): the age header, the research
 * buttons, the advance action, the milestone value and the researched line.
 */

export function ageTitle(ageName: string, age: number): string {
  return `${ageName} (Age ${age})`;
}

export function techButtonLabel(displayName: string, price: string): string {
  return `${displayName} (${price})`;
}

export function advanceAgeLabel(nextAge: number): string {
  return `Advance to Age ${nextAge}`;
}

export function milestoneValue(value: number, threshold: number): string {
  return `${value}/${threshold}`;
}

export function researchedTechsLine(names: string[]): string {
  return names.length > 0 ? `Researched: ${names.join(", ")}` : "Researched: none";
}

export const PROGRESSION_SECTION = {
  milestones: "Milestones",
  research: "Research",
  finalAge: "Final age",
} as const;
