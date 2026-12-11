import type { TechEffect } from "@/content/techs.js";

/**
 * Ce que le panneau Technologie affiche d'une techno (Step179). La session
 * remplit la vue depuis le catalogue et le stock ; le panneau ne décide de
 * rien, il peint.
 */
export interface TechView {
  id: string;
  displayName: string;
  /** Prix en argent (0 à l'âge 1, où la connaissance se paie en bois). */
  cost: number;
  /** Prix en bois (âge 1 uniquement). */
  woodCost: number;
  /** Le stock couvre-t-il le prix ? Peint le prix en vert, jamais ne bloque. */
  affordable: boolean;
  effect: TechEffect;
  /**
   * Nom de la techno préalable quand elle MANQUE (null sinon) : le panneau dit
   * « Requiert : … » et la ligne disparaît dès qu'elle est acquise.
   */
  requires: string | null;
  /** Noms des bâtiments que cette techno ouvre (vide si elle n'ouvre rien). */
  unlocks: string[];
}
