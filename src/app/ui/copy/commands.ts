/**
 * What the status line says after a command (Step163): placement guidance,
 * confirmations and refusals. Every sentence takes the piece it needs (a
 * building name, a refusal line) so the handlers hold no prose and a wording
 * change is one file.
 */

export function placingLine(displayName: string): string {
  return `Placement : ${displayName} — clique une case libre`;
}

export function placedLine(displayName: string): string {
  return `Posé : ${displayName}.`;
}

export function cannotPlaceLine(sentence: string): string {
  return `Placement impossible — ${sentence}.`;
}

export function cannotPlaceHereLine(sentence: string): string {
  return `Impossible de construire ici — ${sentence}.`;
}

export function roadRejectedLine(sentence: string): string {
  return `Route refusée — ${sentence}.`;
}

export function removedLine(): string {
  return "Retiré.";
}

export function cannotRemoveLine(sentence: string): string {
  return `Retrait impossible — ${sentence}.`;
}

export function roadCellRemovedLine(): string {
  return "Case de route retirée.";
}

export function cannotRemoveRoadLine(sentence: string): string {
  return `Retrait de route impossible — ${sentence}.`;
}

export function reactivatedLine(): string {
  return "Réactivé — effet au prochain tick.";
}

export function mothballedLine(): string {
  return "Mis au repos — allègement de l'entretien au prochain tick.";
}

export function cannotChangeStateLine(sentence: string): string {
  return `Changement d'état impossible — ${sentence}.`;
}

export function houseUpgradedLine(level: number): string {
  return `Maison montée au niveau ${level} — le couchage ouvre au prochain tick.`;
}

export function cannotUpgradeLine(sentence: string): string {
  return `Montée impossible — ${sentence}.`;
}

export function researchedLine(techId: string): string {
  return `Recherché : ${techId}.`;
}

export function cannotResearchLine(sentence: string): string {
  return `Recherche impossible — ${sentence}.`;
}

export function welcomeLine(ageName: string): string {
  return `Bienvenue à ${ageName}.`;
}

export function cannotAdvanceLine(sentence: string): string {
  return `Passage impossible — ${sentence}.`;
}

export function loadRejectedLine(message: string): string {
  return `Chargement refusé : ${message}`;
}

export function resetFailedLine(): string {
  return "Effacement impossible : stockage indisponible.";
}

export function newGameLine(): string {
  return "Nouvelle partie — la colonie du jour 0.";
}

export function eventsEnabledLine(): string {
  return "Événements activés — premier événement au prochain tick.";
}

export function eventsDisabledLine(): string {
  return "Événements désactivés.";
}

export function overlayLine(mode: string): string {
  return `Overlay : ${mode}`;
}

export function colonySavedLine(): string {
  return "Colonie sauvegardée.";
}

export function colonyLoadedLine(): string {
  return "Colonie chargée.";
}

export function noSavedColonyLine(): string {
  return "Aucune colonie sauvegardée.";
}

export function saveFailedLine(error: string): string {
  return `Sauvegarde impossible : ${error}`;
}

export function loadFailedLine(error: string): string {
  return `Chargement impossible : ${error}`;
}

export function saveSlotClearedLine(): string {
  return "Sauvegarde effacée.";
}
