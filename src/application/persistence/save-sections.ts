/**
 * Les lecteurs de section d'une sauvegarde : chacun répond à une seule
 * question — « ce morceau du document décrit-il une colonie plausible ? ».
 *
 * Extrait de `save.ts` le 2026-12-05 (où `parseSave` faisait 257 lignes de
 * validations enchaînées), puis découpé en trois le 2026-12-09 (Step168) parce
 * qu'un fichier de 486 lignes n'est pas un lecteur, c'est un classeur :
 *
 * - `sections/world.ts` — le terrain regénéré et ses gisements ;
 * - `sections/colony.ts` — les bâtiments et les routes ;
 * - `sections/society.ts` — compteurs, environnement, technologies, événements,
 *   usure et satisfaction.
 *
 * Cette couture suit le DOCUMENT, pas la longueur. `save.ts` garde ce qui doit
 * rester à un seul endroit : l'ordre des vérifications et l'assemblage de
 * l'état, c'est-à-dire la seule décision « qu'est-ce qu'une colonie valide ».
 * Ce fichier reste la façade : mêmes exports, mêmes messages, même ordre.
 */
export { readResources, readWorld } from "./sections/world.js";
export { readBuildings, readRoads } from "./sections/colony.js";
export {
  readCounters,
  readDifficulty,
  readEnvironment,
  readEvents,
  readSatisfaction,
  readTechs,
  readWear,
} from "./sections/society.js";
