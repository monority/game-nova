import type { GameState } from "@/domain/simulation/state.js";
import type { BuildingActivityReason } from "@/domain/building/activity.js";
import type { BuildingType } from "@/content/buildings.js";
import type { SatisfactionPalier } from "@/domain/population/satisfaction.js";
import type { FoodReserveStatus } from "@/domain/storage/reserve.js";
import type { WaterPressureLevel } from "@/domain/water/water.js";

/**
 * The shape of the colony ledger (Step168). Split out of `stats.ts` so the
 * readers and the assembler can both name it without importing each other.
 */

/** How many vacant posts of one kind share one cause. */
export interface IdleCause {
  /** The assignment's own verdict (`buildingActivity`), never a re-reading. */
  reason: BuildingActivityReason;
  /** Player-facing English tag (`IDLE_CAUSE_TAG`). */
  label: string;
  count: number;
}

/** Visiting kinds of workplace that hold NO worker — a count, never a list. */
export interface IdleWorkplace {
  type: BuildingType;
  /** Player-facing name from the catalog (`displayName`), never a re-label. */
  name: string;
  /** Vacant posts of this kind — the sum of `causes`. */
  count: number;
  /** Per-cause split, biggest group first (Step143). */
  causes: IdleCause[];
}

export interface ColonyStats {
  tick: number;
  /**
   * Step179 L6 : l'âge ouvre les besoins (l'air à l'âge 2, le confort à 3), et
   * le panneau joueur ne montre une ligne que là où elle compte.
   */
  age: number;
  population: number;
  /** Step070: the season the clock is in, and how long it lasts. */
  seasonLabel: string;
  seasonTicksLeft: number;
  /** The lean season: the harvest runs only as far as the granary pays. */
  seasonLean: boolean;
  /**
   * Step173 : bûches que le chauffage des maisons demande ce tick, lues sur la
   * saison courante. Zéro quand aucune maison active n'est allumée (ou quand
   * l'arrondi bas de la saison ne réclame rien) : la ligne du panneau reste
   * alors muette, plutôt que d'afficher un « feu 0 » permanent.
   */
  heatingWoodPerTick: number;
  /** Farms that work this tick, out of those staffed (differs in the lean season). */
  workingFarms: number;
  /**
   * Gathering huts that work this tick (Step152). A stone-age colony has no
   * farms at all, so a season row that only counted farms would read "0" over
   * five working food posts.
   */
  workingGatheringHuts: number;
  /** Ticks until the lean season starts (0 while it runs). */
  leanSeasonTicksAway: number;
  /** Food the lean season will take from the granary, conservation included. */
  leanSeasonShortfall: number;
  /** The granary holds what the coming lean season will cost. */
  leanSeasonCovered: boolean;
  housingCapacity: number;
  /**
   * Step167 P3: the share of the colony whose needs are covered, 0–100, as the
   * tick wrote it. Read, never recomputed — a second estimate is how the bar
   * and the departure would drift apart.
   */
  satisfaction: number;
  /** The band under the bar (precaire · fragile · correct · prospere). */
  satisfactionPalier: SatisfactionPalier;
  /** Ticks until the announced departure; null when nobody is unhappy. */
  discontentTicksAway: number | null;
  foodCapacity: number;
  waterCapacity: number;
  resources: GameState["resources"];
  /**
   * Conservation loss the coming tick will apply (Step067; exact post-harvest
   * basis since Step069, the same number the forecast reads).
   */
  foodSpoilagePerTick: number;
  /**
   * Food destroyed by the storage cap on the LAST tick; 0 before any tick.
   * Nothing is charged while the colony has no inhabitants (Step101): the
   * granary is then provisioning, nobody keeps it, and its overflow never
   * lowers the stock — the same rule that switches conservation off.
   */
  foodLostPerTick: number;
  /**
   * Step069: the Step068 reserve as the production actually holds it, in
   * ticks of consumption (`equilibrium / need`) — the number the doctrine is
   * written in. Null when the colony has no consumption to measure against.
   */
  foodReserveTicks: number | null;
  /** Target the reserve is measured against (`FOOD_RESERVE_TICKS`). */
  foodReserveTargetTicks: number;
  /** deficit / storage-limited / thin / building / funded. */
  foodReserveStatus: FoodReserveStatus;
  /** Water destroyed by the storage cap on the LAST tick. */
  waterLostPerTick: number;
  /** Colonists the coming tick can serve, over the need — 100 when nobody is thirsty. */
  waterCoveragePercent: number;
  /** Hydric pressure gauge (Step078), integer 0–100. */
  waterPressure: number;
  /** Band of the gauge: normal · tension · crisis · grave · critical. */
  waterPressureLevel: WaterPressureLevel;
  /**
   * Step079: colonists the coming tick cannot serve — the emergency bill's
   * basis, read with the water law's own served count (same as coverage).
   */
  waterUnserved: number;
  /** Step079: the emergency water bill in money/tick (0 below 75, 0 if all served). */
  waterEmergencyCostPerTick: number;
  /**
   * Step081, reworked Step169: consecutive ticks at maximum pressure, 0–10.
   * A MEASURE since Step169 — thirst no longer removes a colonist, the
   * satisfaction gauge does.
   */
  waterCrisisTicks: number;
  /** Workforce fact (Step057 F5): replaces the former permanent alert. */
  staffedWorkplaces: number;
  eligibleWorkplaces: number;
  /**
   * Step143 R1: the third term, `population − staffed` — colonists that no
   * post employs. "22 / 26 staffed" reads the SAME whether 22 colonists fill
   * 22 of 26 posts, or 26 fill 22 of 26 with 4 hands standing idle; only
   * this number tells the two apart. It is not the vacant posts (that is
   * `eligible − staffed`, and the ratio already reads it). Never negative: a
   * colony can hold more posts than people, never more workers than people.
   */
  spareWorkers: number;
  /**
   * The ceiling's cost, by kind (Step095): workplaces the assignment left
   * without a worker, counted from its OWN verdict, so the panel cannot list a
   * post the tick staffed. "22 / 25 staffed" says a ratio; this says 2
   * workshops and a camp are not producing.
   *
   * Step143: exhaustive by CAUSE, not only "no hands". Reading `activity ===
   * "no_workers"` alone erased a workshop skipped by the conditional wood
   * budget (`insufficient_input`), a well off the road (`disconnected`) and a
   * post the player mothballed (`inactive`) — the vacant posts a player most
   * needs to find, since the first is the one the tick created and the other
   * two only they can undo. Each group carries the split, so the row names
   * why instead of blaming the workforce for a workshop defect.
   */
  idleWorkplaces: IdleWorkplace[];
  /**
   * D7 legibility: the tools the next bill will ask for, i.e. the workplaces
   * the tick will charge (0 while the law is off, and then no deadline).
   */
  toolBill: number;
  /** Ticks until the next tool bill lands; null while the law is off. */
  toolBillTicksAway: number | null;
  /**
   * Tools the coming bill cannot pay with the stock on hand — the workplaces
   * that would rest if nothing changed. Stable between bills, unlike the
   * rest itself, which lasts exactly one tick (D7's lost tick).
   *
   * Step119: this is ALSO the number of workplaces that rest, and the panel
   * says so. Not a second estimate — the bill charges one tool per staffed
   * workplace in canonical order and a workplace rests exactly when its own
   * tool cannot be taken, so "tools missing" and "posts that rest" are the
   * same integer by law. `tests/wear.test.ts` pins the equality on a real tick.
   */
  toolBillShort: number;
  /**
   * Step119: tools the level-3 houses will take at their own bill, on the same
   * 20-tick clock, charged AFTER the workplace bill (`housesOwingUpkeep` ×
   * `RESIDENCE_UPKEEP_TOOLS_PER_HOUSE`). The panel states it separately instead
   * of folding it into `toolBill`: the two bills are not paid in one pass, and
   * the houses' shortfall has no consequence in the shipped law yet (plan E).
   */
  residenceToolBill: number;
  pollution: number;
  envQuality: number;
  pollutionEmissionsPerTick: number;
  pollutionAbsorptionPerTick: number;
  pollutionNetPerTick: number;
  /** Ticks until air quality closes admission; null while pollution falls. */
  pollutionTicksToAdmissionBlock: number | null;
  taxesPerTick: number;
  commercePerTick: number;
  revenuePerTick: number;
  maintenancePerTick: number;
  /** What the people cost on top of the buildings (Step072). */
  crowdingPerTick: number;
  netMoneyPerTick: number;
  connectedWorkshops: number;
  operationalBuildings: number;
}
