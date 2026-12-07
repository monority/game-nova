/**
 * Session-level words (Step163): the empty opening's first-move note, a halted
 * simulation, and the missing-root error. The behaviour stays in `main.ts`,
 * `boot.ts` and `session.ts`; only the sentences live here.
 */

export function emptyOpeningHint(): string {
  return "Colonie vide — commence : 2 maisons, 1 ferme, 1 puits (chaque poste a besoin d'une route et d'un ouvrier).";
}

export function haltedLine(message: string): string {
  return `Simulation arrêtée : ${message}`;
}

export function missingRootLine(): string {
  return "NOVA : l'élément racine #app est introuvable";
}
