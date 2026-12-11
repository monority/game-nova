/**
 * Les mots du panneau Technologie (Step179, lot 2).
 *
 * Une techno n'affichait que son nom et son prix : le joueur achetait
 * « Maçonnerie — 10 bois » sans savoir ce qu'il gagnait. Ce fichier dit
 * l'effet en une ligne, dans la langue du HUD (« +1 nourriture par ferme »).
 *
 * Le nombre affiché est `TECH_GAIN` : la valeur qu'UNE techno de cet effet
 * ajoute à sa loi. Elle est vérifiée par `tests/tech-copy.test.ts`, qui
 * construit un état avec et sans la techno et compare le delta réel de la loi.
 * Une valeur recopiée qui ne suit plus la loi fait donc échouer le test.
 *
 * La brouette n'ajoute pas 1 mais un rayon mesuré en cases : son gain est LU
 * sur la constante de la logistique, jamais réécrit ici.
 */

import type { TechEffect } from "@/content/techs.js";
import { WHEELBARROW_FREE_RADIUS_BONUS } from "@/domain/logistics/logistics.js";

/** Ce qu'une techno de cet effet ajoute à sa loi (jamais un pourcentage). */
export const TECH_GAIN: Record<TechEffect, number> = {
  farmFood: 1,
  wellWater: 1,
  quarryStone: 1,
  workshopCommerce: 1,
  logisticsRadius: WHEELBARROW_FREE_RADIUS_BONUS,
};

/** L'unité de l'effet, au singulier et au pluriel (le gain 6 se lit « cases »). */
const EFFECT_UNIT: Record<TechEffect, { one: string; many: string }> = {
  farmFood: { one: "nourriture par ferme", many: "nourriture par ferme" },
  wellWater: { one: "eau par puits", many: "eau par puits" },
  quarryStone: { one: "pierre par carrière", many: "pierre par carrière" },
  workshopCommerce: { one: "commerce par atelier relié", many: "commerce par atelier relié" },
  logisticsRadius: { one: "case de rayon logistique", many: "cases de rayon logistique" },
};

/** « +1 nourriture par ferme », « +6 cases de rayon logistique ». */
export function techEffectLine(effect: TechEffect): string {
  const gain = TECH_GAIN[effect];
  const unit = EFFECT_UNIT[effect];
  return `+${String(gain)} ${gain > 1 ? unit.many : unit.one}`;
}

/**
 * « Requiert : Rotation des cultures » (2026-12-11). Affiché seulement quand le
 * prérequis MANQUE : une fois acquis, la ligne disparaît au lieu de rester en
 * gris sur chaque techno. Le nom vient du catalogue, jamais recopié.
 */
export function techRequiresLine(name: string): string {
  return `Requiert : ${name}`;
}

export const TECH_TAB = {
  age: "Âge",
  label: "Technologies",
  title: "Technologies de cet âge",
  empty: "Toutes les technologies de cet âge sont acquises.",
  /** Infobulle du prix : le prix coloré ne dit pas pourquoi il est vert. */
  affordable: "Payable avec le stock actuel.",
} as const;

/**
 * « Débloque : Entrepôt » — ce que la techno OUVRE, sous son effet. Une
 * techno qui n'ouvre rien ne dit rien (null), plutôt qu'une ligne vide.
 */
export function techUnlockLine(names: string[]): string | null {
  if (names.length === 0) return null;
  return `Débloque : ${names.join(", ")}`;
}

/** Les technos des âges passés, repliées sous la liste de l'âge courant. */
export function pastGroupLabel(count: number): string {
  return `Âges précédents (${String(count)})`;
}

/** Les technos déjà achetées, repliées : un nom par ligne, rien de plus. */
export function acquiredGroupLabel(count: number): string {
  return `Acquises (${String(count)})`;
}
