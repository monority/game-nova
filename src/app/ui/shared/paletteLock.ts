import type { BuildingType } from "@/content/buildings.js";

/**
 * Pourquoi une carte de la palette refuse d'être posée (Step179). Le verrou
 * n'est plus un âge nu : il porte son libellé et sa phrase, parce qu'une
 * technologie doit s'appeler par son nom (« Maçonnerie »), pas par un numéro
 * d'âge qui n'a rien débloqué.
 *
 * La session construit la liste (l'âge d'abord, la technologie ensuite) ; la
 * palette et le libellé de prix ne font que la lire.
 */
export interface PaletteLock {
  type: BuildingType;
  /** Le mot affiché sur la carte : « Âge 2 » ou « Maçonnerie ». */
  label: string;
  /** L'infobulle : « Débloqué à l'âge 2 » / « Débloquée par Maçonnerie ». */
  title: string;
}

/** Le verrou d'un type, s'il en a un : âge ou techno, la session a tranché. */
export function lockOf(type: BuildingType, locks: PaletteLock[]): PaletteLock | null {
  return locks.find((lock) => lock.type === type) ?? null;
}

/** Tier2: refreshStats runs every tick — the lock list only changes on real news. */
export function sameLocks(a: PaletteLock[], b: PaletteLock[]): boolean {
  return (
    a.length === b.length &&
    a.every((lock, i) => lock.type === b[i]?.type && lock.label === b[i]?.label)
  );
}
