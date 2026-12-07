/**
 * What the status line says after a command (Step163): placement guidance,
 * confirmations and refusals. Every sentence takes the piece it needs (a
 * building name, a refusal line) so the handlers hold no prose and a wording
 * change is one file.
 */

export function placingLine(displayName: string): string {
  return `Placing ${displayName} — click a free cell`;
}

export function placedLine(displayName: string): string {
  return `${displayName} placed.`;
}

export function cannotPlaceLine(sentence: string): string {
  return `Cannot place — ${sentence}.`;
}

export function cannotPlaceHereLine(sentence: string): string {
  return `Cannot place here — ${sentence}.`;
}

export function roadRejectedLine(sentence: string): string {
  return `Road rejected — ${sentence}.`;
}

export function removedLine(): string {
  return "Removed.";
}

export function cannotRemoveLine(sentence: string): string {
  return `Cannot remove — ${sentence}.`;
}

export function roadCellRemovedLine(): string {
  return "Road cell removed.";
}

export function cannotRemoveRoadLine(sentence: string): string {
  return `Cannot remove road — ${sentence}.`;
}

export function reactivatedLine(): string {
  return "Reactivated — takes effect next tick.";
}

export function mothballedLine(): string {
  return "Mothballed — maintenance relief next tick.";
}

export function cannotChangeStateLine(sentence: string): string {
  return `Cannot change state — ${sentence}.`;
}

export function houseUpgradedLine(level: number): string {
  return `House upgraded to level ${level} — the new slot admits at the next tick.`;
}

export function cannotUpgradeLine(sentence: string): string {
  return `Cannot upgrade — ${sentence}.`;
}

export function researchedLine(techId: string): string {
  return `Researched ${techId}.`;
}

export function cannotResearchLine(sentence: string): string {
  return `Cannot research — ${sentence}.`;
}

export function welcomeLine(ageName: string): string {
  return `Welcome to ${ageName}.`;
}

export function cannotAdvanceLine(sentence: string): string {
  return `Cannot advance — ${sentence}.`;
}

export function loadRejectedLine(message: string): string {
  return `Load rejected: ${message}`;
}

export function resetFailedLine(): string {
  return "Reset failed: storage unavailable.";
}

export function newGameLine(): string {
  return "New game — the shipped day-0 colony.";
}

export function eventsEnabledLine(): string {
  return "Events enabled — first event next tick.";
}

export function eventsDisabledLine(): string {
  return "Events disabled.";
}

export function overlayLine(mode: string): string {
  return `Overlay: ${mode}`;
}

export function colonySavedLine(): string {
  return "Colony saved.";
}

export function colonyLoadedLine(): string {
  return "Colony loaded.";
}

export function noSavedColonyLine(): string {
  return "No saved colony found.";
}

export function saveFailedLine(error: string): string {
  return `Save failed: ${error}`;
}

export function loadFailedLine(error: string): string {
  return `Load failed: ${error}`;
}

export function saveSlotClearedLine(): string {
  return "Save slot cleared.";
}
