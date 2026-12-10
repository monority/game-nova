/**
 * The player screen's words (Step163): every label, title and sentence the
 * panel shows lives here, next to the cockpit's copy. The view-model decides
 * WHEN a line is shown and in which colour; this file owns WHAT it says, so a
 * wording change is one file and the copy ratchet can reach zero.
 */

export const PLAYER_SECTION = {
  people: "Habitants",
  survival: "Survie",
  materials: "Matières",
  money: "Argent",
} as const;

import type { SatisfactionPalier } from "@/domain/population/satisfaction.js";
import { DISCONTENT_THRESHOLD } from "@/domain/population/needs.js";
import { DISCONTENT_DEPARTURE_TICKS } from "@/domain/population/satisfaction.js";

export const PLAYER_LABEL = {
  population: "Population",
  satisfaction: "Satisfaction",
  workers: "Ouvriers",
  food: "Nourriture",
  lean: "Saison maigre",
  water: "Eau",
  air: "Air",
  wood: "Bois",
  stone: "Pierre",
  planks: "Planches",
  tools: "Outils",
  money: "Argent",
  cockpitButton: "Tous les chiffres",
} as const;

export const PLAYER_TITLE = {
  clock: "Saison et ticks restants avant la suivante.",
  population:
    "Colons / couchages. Un nouveau colon n'arrive que si un lit est libre, la satisfaction au-dessus du seuil et l'air respirable.",
  // Step170 : les deux nombres sont LUS sur la loi. Ce texte promettait encore
  // « sous 50 % pendant 60 ticks » alors que le délai est passé à 90 au Step169.
  satisfaction: `Part des habitants dont les besoins sont couverts : manger, boire et un lit. Sous ${String(DISCONTENT_THRESHOLD)} % pendant ${String(DISCONTENT_DEPARTURE_TICKS)} ticks, un habitant part.`,
  workers:
    "Postes couverts par un ouvrier / postes de la colonie. Chaque colon peut tenir un poste.",
  food: "Nourriture stockée / capacité du grenier. Un colon mange 1 nourriture par tick.",
  lean: "La saison maigre éclaircit la récolte : les fermes s'arrêtent tant que le grenier paie. Cette ligne annonce ce qu'elle coûtera, en nourriture, avant qu'elle n'arrive.",
  water: "Eau stockée / capacité de la citerne. Un colon boit 1 eau par tick.",
  air: "Qualité de l'air (0–100). Les parcs la nettoient.",
  wood: "Le bois est coupé par les camps de bûcherons et transformé en planches par les ateliers.",
  stone: "La pierre est extraite par les carrières et dépensée en bâtiments avancés.",
  planks: "Les planches paient presque toutes les constructions.",
  tools: "Les outils paient les constructions et la facture des postes. Un lot d'atelier fait 4.",
  money:
    "Trésorerie. Les recettes sont les impôts et le commerce ; l'entretien, les bâtiments et les habitants. La trésorerie ne descend jamais sous zéro.",
  cockpitButton: "Le cockpit complet : factures d'outils, part des impôts, émissions, compte à rebours d'admission.",
} as const;

/** Reserve status in the player's words, not the doctrine's. */
export const SATISFACTION_PALIER_LABEL: Record<SatisfactionPalier, string> = {
  precaire: "Précaire",
  fragile: "Fragile",
  correct: "Correct",
  prospere: "Prospère",
};

/** The reserve status in the player's words, not the doctrine's. */
export const RESERVE_DETAIL = {
  deficit: "réserve en déficit",
  thin: "réserve mince",
  building: "réserve en construction",
  funded: null,
  "storage-limited": "le grenier limite la réserve",
} as const;

/**
 * The admission threshold is a rule, not a sentence: the tooltip reads it
 * instead of repeating a number that drifted (it said 50 while the gate shut
 * at 25).
 */
export function airTitle(admissionThreshold: number): string {
  return `${PLAYER_TITLE.air} Sous ${admissionThreshold}, aucun nouveau colon n'arrive.`;
}

export function clockLine(seasonLabel: string, ticksLeft: number): string {
  return `${seasonLabel} · ${ticksLeft} ticks restants`;
}

export function ratioLine(value: number | string, capacity: number): string {
  return `${value} / ${capacity}`;
}

export function staffedLine(staffed: number, eligible: number): string {
  return `${staffed} / ${eligible} occupés`;
}

export function housingFullLine(): string {
  return "couchages pleins — aucun nouveau colon";
}

/**
 * The bar's own line: the percentage the player asked for, and the band its
 * name gives to the age doors. One line, because the panel has no height to
 * spend — the band is part of the value, not a second sentence.
 */
export function satisfactionValueLine(percent: number, palier: string): string {
  return `${percent} % · ${palier}`;
}

/**
 * WHY the bar is where it is, when there is a cause to act on this tick: the
 * countdown before a departure, and how many have no roof. `null` while the
 * village is content — a line that always speaks becomes furniture.
 */
export function satisfactionDetailLine(input: {
  departure: number | null;
  homeless: number;
}): string | null {
  const pieces: string[] = [];
  if (input.departure !== null) {
    pieces.push(
      input.departure === 0
        ? "un habitant part maintenant"
        : `un habitant partira dans ${input.departure} ticks`,
    );
  }
  if (input.homeless > 0) pieces.push(`${input.homeless} sans toit`);
  return pieces.length > 0 ? pieces.join(" · ") : null;
}

export function spareHandsLine(count: number): string {
  return `${count} colons sans poste`;
}

/** A stock a player can run out of: the one sentence both bars share. */
export function forecastLine(ticksRemaining: number): string {
  return ticksRemaining === 0 ? "vide maintenant" : `vide dans ${ticksRemaining} ticks`;
}

export function tankEmptyLine(): string {
  return "citerne vide";
}

export function thirstyLine(count: number): string {
  return `${count} colons assoiffés`;
}

export function leanValueLine(lean: boolean, ticksAway: number): string {
  return lean ? "maintenant" : `dans ${ticksAway} ticks`;
}

export function leanDetailLine(shortfall: number, covered: boolean): string {
  return `${shortfall} nourriture ${covered ? "stockée" : "manquante"}`;
}

export function airValueLine(quality: number): string {
  return `${quality} / 100`;
}

export function airDetailLine(input: {
  blockTicks: number | null;
  netPerTick: number;
  foul: boolean;
}): string {
  if (input.blockTicks !== null) {
    return input.blockTicks === 0
      ? "nouveaux colons bloqués maintenant"
      : `nouveaux colons bloqués dans ${input.blockTicks} ticks`;
  }
  if (input.netPerTick > 0) return `air qui se dégrade (+${input.netPerTick}/tick)`;
  return input.foul ? "air vicié" : "pur";
}

export function moneyDetailLine(netPerTick: number): string {
  return `${netPerTick >= 0 ? "+" : ""}${netPerTick} / tick`;
}

export function moneyTitleLine(input: {
  money: number;
  revenue: number;
  taxes: number;
  commerce: number;
  maintenance: number;
  crowding: number;
  water: number;
}): string {
  return (
    `Argent ${input.money}. Recettes ${input.revenue}/tick ` +
    `(impôts ${input.taxes}, commerce ${input.commerce}) − entretien ` +
    `${input.maintenance}/tick (habitants ${input.crowding}, eau ${input.water}).`
  );
}
