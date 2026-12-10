import type { ColonyStats } from "@/application/queries/stats.js";
import { liveStatRow, type LiveStatRow } from "./../kit.js";
import {
  COCKPIT_KEYS,
  buildCockpitView,
  type CockpitRowKey,
  type CockpitWrittenKey,
} from "./cockpitView.js";

/**
 * The cockpit's row table (Step153 P6, split out of `statsPanel.ts`): WHICH
 * numbers the panel shows, in which visual order, and how a view of them is
 * written onto the nodes. Step163 moved every decision — text, colour, hover,
 * visibility — into `cockpitView.ts`, so this file is the table and the pen.
 *
 * Rows are named, not positional: the literal order below is the visual
 * order (object insertion order is defined) and `writeCockpitStats` reads
 * them by name, so inserting a line cannot shift a value onto its neighbour.
 */

/** The time, the season and the people: the cockpit's opening block. */
function colonyRows() {
  return {
    tick: liveStatRow("Tick"),
    // Step070: the calendar is a rule the player must be able to see — the
    // lean season is why a full granary is a plan and not a waste.
    season: liveStatRow("Saison"),
    // Step070: the season is only fair if it is announced — what it will cost
    // the granary, before it arrives, in units of food.
    leanSeason: liveStatRow("  saison maigre"),
    population: liveStatRow("Population"),
    // Step057 F5: the workforce ratio lives here permanently instead of
    // re-firing an alert every tick of a structural shortage.
    workforce: liveStatRow("Ouvriers"),
    // Step095: the ratio says there is a ceiling; this says where it bites.
    // The list comes from the assignment's own verdict, grouped by catalog
    // name and split by cause, so the panel never names a post the tick
    // staffed — and never hides why a vacant post is vacant (Step143).
    workforceIdle: liveStatRow("  sans poste"),
  };
}

/** What the colony holds and spends, then what the world answers. */
function stockRows() {
  return {
    money: liveStatRow("Argent"),
    food: liveStatRow("Nourriture"),
    // Step067: conservation and storage-cap losses are permanent rows (0
    // included): they explain why a positive balance does not raise the
    // stock, and a line that appears only sometimes reads as noise.
    // Step101 (owner request): the row names WHAT takes the food — a bare
    // "spoiled/tick" was arithmetic without a cause (audit F8).
    foodSpoilage: liveStatRow("  gâté par l'humidité/tick"),
    foodLost: liveStatRow("  perdu, grenier plein/tick"),
    // Step102: the other half of the storage story — when the granary WILL
    // fill, so the waste is announced before the tick that starts it. Shown
    // only while there is a countdown: a permanent "—" would be noise.
    foodFull: liveStatRow("  plein dans"),
    // Step069: the reserve the production actually holds, in the doctrine's
    // own unit (ticks of consumption) with its state — the one line that says
    // whether the colony is funded, still building, thin or in deficit.
    foodReserve: liveStatRow("  réserve"),
    water: liveStatRow("Eau"),
    // Step078: coverage answers "is anyone going thirsty", the gauge answers
    // "how long has this been going on" — two facts, two permanent rows.
    waterCoverage: liveStatRow("  couverture"),
    waterPressure: liveStatRow("  pression"),
    waterFull: liveStatRow("  plein dans"),
    wood: liveStatRow("Bois"),
    stone: liveStatRow("Pierre"),
    planks: liveStatRow("Planches"),
    // D7: the workshop's other product, and the one the workplaces spend.
    tools: liveStatRow("Outils"),
    // D7 legibility: the stock alone hides WHEN it is charged and how much
    // the stock cannot cover — the two facts that explain a falling plank line.
    nextBill: liveStatRow("  prochaine facture"),
    // Step119: the gap says how many tools are missing; this says what a
    // missing tool DOES. Shown only while the gap is real, so a funded colony
    // never pays a row for it.
    nextBillUnpaid: liveStatRow("  si impayée"),
    // Step119: the second bill on the same 20-tick clock. Stated apart because
    // it is paid apart, and impossible to fold into the workplace bill without
    // inventing a total the tick never charges.
    houseBill: liveStatRow("  facture maison"),
    pollution: liveStatRow("Pollution"),
    emitted: liveStatRow("  émise/tick"),
    absorbed: liveStatRow("  absorbée/tick"),
    admissionBlock: liveStatRow("  blocage admission"),
    envQuality: liveStatRow("Qualité de l'air"),
    revenue: liveStatRow("Recettes/tick"),
    taxes: liveStatRow("  impôts"),
    commerce: liveStatRow("  commerce"),
    maintenance: liveStatRow("Entretien/tick"),
    // Step072: the people's upkeep, separate from the buildings' — the line
    // that explains why a big colony stops getting richer by itself.
    crowding: liveStatRow("  habitants"),
    // Step079: the emergency water bill sits with the other expenses, where the
    // money is read: how much, and on how many thirsty colonists (0 = inactive).
    waterBill: liveStatRow("  eau"),
    net: liveStatRow("Net argent/tick"),
  };
}

/**
 * The named rows, each a persistent node the panel appends in table order.
 *
 * The table is split in two blocks that are SPREAD in reading order: object
 * insertion order is defined, so the visual order is still the literal order of
 * the two functions above, read top to bottom (Step171).
 */
export function cockpitRows(): Record<CockpitRowKey, LiveStatRow> {
  return { ...colonyRows(), ...stockRows() };
}

type CockpitRows = ReturnType<typeof cockpitRows>;

/** Every row the view decides; the two cap rows are written by the panel. */
const WRITTEN_KEYS = COCKPIT_KEYS.filter(
  (key): key is CockpitWrittenKey => key !== "foodFull" && key !== "waterFull",
);

/**
 * Write the view onto the nodes: one set per row, plus the two side effects a
 * row can carry (a hover and a visibility). The decisions are in the view.
 */
export function writeCockpitStats(statRows: CockpitRows, stats: ColonyStats): void {
  const view = buildCockpitView(stats);
  for (const key of WRITTEN_KEYS) {
    const row = view[key];
    statRows[key].set(row.text, row.modifier);
    if (row.title !== undefined) statRows[key].element.title = row.title;
    if (row.display !== undefined) statRows[key].element.style.display = row.display ? "" : "none";
  }
}

/** The row that carries a resource's cap countdown, or null when it has none. */
export function capRowFor(statRows: CockpitRows, resource: "food" | "water"): LiveStatRow {
  return resource === "food" ? statRows.foodFull : statRows.waterFull;
}
