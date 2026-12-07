/**
 * The player screen's words (Step163): every label, title and sentence the
 * panel shows lives here, next to the cockpit's copy. The view-model decides
 * WHEN a line is shown and in which colour; this file owns WHAT it says, so a
 * wording change is one file and the copy ratchet can reach zero.
 */

export const PLAYER_SECTION = {
  people: "People",
  survival: "Survival",
  materials: "Materials",
  money: "Money",
} as const;

export const PLAYER_LABEL = {
  population: "Population",
  workers: "Workers",
  food: "Food",
  lean: "Lean season",
  water: "Water",
  air: "Air",
  wood: "Wood",
  stone: "Stone",
  planks: "Planks",
  tools: "Tools",
  money: "Money",
  cockpitButton: "Show all numbers",
} as const;

export const PLAYER_TITLE = {
  clock: "Season and ticks left before the next one.",
  population:
    "Colonists / beds. A new colonist arrives only while a bed, food and water are available.",
  workers:
    "Posts covered by a worker / posts in the colony. Every colonist can hold one post.",
  food: "Food stored / granary capacity. One colonist eats 1 food per tick.",
  lean: "The lean season thins the harvest: farms stop as far as the granary pays. This line announces what it will cost, in food, before it arrives.",
  water: "Water stored / tank capacity. One colonist drinks 1 water per tick.",
  air: "Air quality (0–100). Parks clean it.",
  wood: "Wood is cut by lumber camps and turned into planks by workshops.",
  stone: "Stone is quarried by quarries and spent on advanced buildings.",
  planks: "Planks pay for almost every construction.",
  tools: "Tools are spent on building and on the workplaces' bill. One workshop batch makes 4.",
  money:
    "Treasury. Revenue is taxes and commerce; upkeep is buildings and people. The treasury never goes below zero.",
  cockpitButton: "The full cockpit: tool bills, tax split, emissions, admission countdown.",
} as const;

/** Reserve status in the player's words, not the doctrine's. */
export const RESERVE_DETAIL = {
  deficit: "reserve in deficit",
  thin: "reserve thin",
  building: "reserve still building",
  funded: null,
  "storage-limited": "granary limits the reserve",
} as const;

/**
 * The admission threshold is a rule, not a sentence: the tooltip reads it
 * instead of repeating a number that drifted (it said 50 while the gate shut
 * at 25).
 */
export function airTitle(admissionThreshold: number): string {
  return `${PLAYER_TITLE.air} Below ${admissionThreshold}, no new colonists arrive.`;
}

export function clockLine(seasonLabel: string, ticksLeft: number): string {
  return `${seasonLabel} · ${ticksLeft} ticks left`;
}

export function ratioLine(value: number | string, capacity: number): string {
  return `${value} / ${capacity}`;
}

export function staffedLine(staffed: number, eligible: number): string {
  return `${staffed} / ${eligible} staffed`;
}

export function housingFullLine(): string {
  return "housing full — no new colonists";
}

export function spareHandsLine(count: number): string {
  return `${count} colonists without a post`;
}

/** A stock a player can run out of: the one sentence both bars share. */
export function forecastLine(ticksRemaining: number): string {
  return ticksRemaining === 0 ? "empty now" : `runs out in ${ticksRemaining} ticks`;
}

export function tankEmptyLine(): string {
  return "tank empty";
}

export function thirstyLine(count: number): string {
  return `${count} colonists thirsty`;
}

export function leanValueLine(lean: boolean, ticksAway: number): string {
  return lean ? "now" : `in ${ticksAway} ticks`;
}

export function leanDetailLine(shortfall: number, covered: boolean): string {
  return `${shortfall} food ${covered ? "stored" : "short"}`;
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
      ? "new colonists blocked now"
      : `new colonists blocked in ${input.blockTicks} ticks`;
  }
  if (input.netPerTick > 0) return `air worsening (+${input.netPerTick}/tick)`;
  return input.foul ? "foul air" : "clean";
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
    `Money ${input.money}. Revenue ${input.revenue}/tick ` +
    `(taxes ${input.taxes}, commerce ${input.commerce}) − upkeep ` +
    `${input.maintenance}/tick (people ${input.crowding}, water ${input.water}).`
  );
}

