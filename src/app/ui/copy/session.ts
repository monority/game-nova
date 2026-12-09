/**
 * Session-level words (Step163): the empty opening's first-move note, a halted
 * simulation, and the missing-root error. The behaviour stays in `main.ts`,
 * `boot.ts` and `session.ts`; only the sentences live here.
 */

export function emptyOpeningHint(): string {
  return "Colonie vide — commence : 2 maisons, 1 ferme, 1 puits (chaque poste a besoin d'une route et d'un ouvrier).";
}

/** The village start (Step167) opens on an empty board: one act, and it is the
 * Center. Step167-bis: the land is already on the board (nothing is seeded by
 * the pose) and the Center now connects the buildings around it — the note says
 * what the gesture actually does. */
export function villageOpeningHint(): string {
  // Une ligne, mesurée : le panneau du joueur tient sans défilement à 1280×720,
  // et la phrase à deux lignes le faisait déborder de 22 px.
  return "Place ton Centre : les bâtiments autour de lui sont reliés.";
}

export function haltedLine(message: string): string {
  return `Simulation arrêtée : ${message}`;
}

export function missingRootLine(): string {
  return "NOVA : l'élément racine #app est introuvable";
}
