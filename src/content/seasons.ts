/**
 * The year (Step070, gameplay): four seasons of thirty ticks, one of them lean.
 *
 * Step167-quater (owner, 2026-12-09): « les saisons vont beaucoup trop vite ».
 * Fifteen ticks was written when a tick was half a second, so a season lasted
 * 7,5 s and a year 30 s — a calendar that read as a flicker, not as a season
 * the colony plans for. Doubled, with the clock at one tick per second: a season
 * is 30 s, a year two minutes. The laws attached to the season did not change
 * (a share of the yield, a slower regrowth, a conservation surcharge); only the
 * time they apply for doubled, which is what makes winter a real plan.
 *
 * Only the harvest is seasonal, and only in the lean season. Why it exists —
 * with the market gone, a colony at exact balance had nothing to store and
 * nothing to decide: the surplus was destroyed every tick and no building could
 * buy it back. A season that takes food away gives the granary a job, because
 * it makes "produce more than you eat" a plan instead of a waste.
 *
 * The lean season does NOT shut a fixed share of the farms, because that kills.
 * Measured on the self-play line, a fixed half at pop 24 is a 17/tick deficit
 * for fifteen ticks — 255 units plus 3%/tick conservation against a granary
 * that holds 180 at best, so the colony starved every spring (pop 24 → 15). The
 * rule that cannot starve is the one the fiction already implies: THE COLONY
 * FARMS WHAT ITS GRANARY CAN AFFORD. Winter parks up to half the farms, scaled
 * by how full the granary is, so as the stock falls the farms wake up on their
 * own and the store settles instead of emptying. The season costs the player a
 * dip they plan for, never a colony they lose.
 */
export interface SeasonDefinition {
  id: "spring" | "summer" | "autumn" | "winter";
  label: string;
  /** Ticks this season lasts; the year is four of them. */
  ticks: number;
  /** The lean season: farms rest as far as the granary allows. */
  lean: boolean;
  /**
   * Bois brûlé par maison active et par tick pour se chauffer (Step173).
   *
   * Step173 (propriétaire, 2026-12-10) : « le bois peut être utilisé pour
   * chauffer les habitations en hiver. En été, la consommation de bois est
   * moindre car il n'y a pas besoin de chauffer. » Le taux vit donc DANS la
   * saison, pas dans une condition « if winter » recopiée aux quatre coins :
   * ajouter une saison ou retoucher l'hiver est une ligne de données.
   *
   * Mesuré sur la ligne d'âge 1 du banc (13 maisons au premier hiver, ~10
   * bois/tick produits) : un feu d'hiver coûte 13/tick — plus que la coupe,
   * donc la pile fond et l'hiver se prépare. **Hors hiver, le taux est zéro,
   * et c'est une mesure, pas une facilité** : un quart de bûche par maison
   * (2/tick dès le premier tick, dix maisons) brûlait la clairière de 60 bois
   * semée par le Centre avant que le camp soit staffé ; la colonie ne montait
   * plus (self-play bloqué à 40 bouches, plus d'âge 2). On ne chauffe pas en
   * été — la phrase du propriétaire le dit elle-même — et l'ouverture reste
   * intacte : le premier feu s'allume au premier hiver, quand le bois existe.
   */
  heatingWoodPerHousePerTick: number;
}

export const SEASON_LENGTH_TICKS = 30;

/** Canonical order; the year starts at `tick` 0 in the first entry. */
export const SEASONS: readonly SeasonDefinition[] = [
  {
    id: "spring",
    label: "Printemps",
    ticks: SEASON_LENGTH_TICKS,
    lean: false,
    heatingWoodPerHousePerTick: 0,
  },
  {
    id: "summer",
    label: "Été",
    ticks: SEASON_LENGTH_TICKS,
    lean: false,
    // No fire in summer: measured, a quarter-log per house from tick 1 burned
    // the 60-wood clearing the Center seeds before the camp was staffed, and
    // the colony stopped growing (self-play stuck at 40 mouths, no Age 2).
    heatingWoodPerHousePerTick: 0,
  },
  {
    id: "autumn",
    label: "Automne",
    ticks: SEASON_LENGTH_TICKS,
    lean: false,
    heatingWoodPerHousePerTick: 0,
  },
  {
    id: "winter",
    label: "Hiver",
    ticks: SEASON_LENGTH_TICKS,
    lean: true,
    // One log per four houses: measured on the Age-1 line, the first winter
    // (13 houses, ~10 wood/tick cut) burns ~90 wood, visible in the pile and
    // never a crisis. Winter is the only season that asks, so the discovery is
    // a date, not a permanent tax.
    heatingWoodPerHousePerTick: 0.25,
  },
];

/**
 * Share of the staffed farms that rest in the lean season, at a granary that
 * can afford it. Halved again by the affordability below.
 */
export const LEAN_SEASON_IDLE_FARM_SHARE = 0.5;

/**
 * The granary level, as a share of its capacity, at which the colony rests the
 * full lean-season share. Below it the parked farms scale down linearly, so a
 * colony entering winter at 108 food (of 180) parks everything, and one at 54
 * parks half of that. Measured so the store never reaches the starvation band.
 */
export const LEAN_SEASON_AFFORDABLE_STOCK_SHARE = 0.6;
