/**
 * The cockpit's words (Step163): the row values that are sentences rather than
 * plain numbers. `cockpitView.ts` decides which one is shown and in what
 * colour; this file owns the wording, including the two strings that exist
 * only to say "nothing here" without inventing a number.
 */

/** A row with no value to show: an em dash, never a zero. */
export const COCKPIT_EMPTY = "—";

export function ratioLine(value: number | string, capacity: number): string {
  return `${value} / ${capacity}`;
}

export function percentLine(percent: number): string {
  return `${percent} %`;
}

export function reserveLine(ticks: number | null, target: number, status: string): string {
  return ticks === null ? "0 / 0 ticks" : `${ticks.toFixed(1)} / ${target} ticks · ${status}`;
}

export function pressureLine(pressure: number, level: string, crisisTicks: number | null): string {
  return crisisTicks === null
    ? `${pressure} / 100 · ${level}`
    : `${pressure} / 100 · ${level} · ${crisisTicks}/10`;
}

export function toolBillLine(bill: number, ticksAway: number, short: number): string {
  return `${bill} in ${ticksAway} ticks${short > 0 ? ` · ${short} short` : ""}`;
}

export function restingPostsLine(short: number): string {
  return `${short} ${short === 1 ? "post rests" : "posts rest"} for 1 tick`;
}

export function houseBillLine(bill: number): string {
  return `${bill} ${bill === 1 ? "tool" : "tools"}, same tick`;
}

export function pollutionLine(stock: number, net: number): string {
  return `${stock} · net ${net >= 0 ? "+" : ""}${net}/tick`;
}

export function admissionBlockLine(ticks: number | null): string {
  if (ticks === null) return COCKPIT_EMPTY;
  return ticks === 0 ? "blocked now" : `in ${ticks} ticks`;
}

export function waterBillLine(cost: number, unserved: number): string {
  return cost === 0 ? "0 · inactive" : `${cost}/tick · ${unserved} unserved`;
}

export function nothingIdleLine(): string {
  return "none";
}

/** Step119: where the tools go, on the row that holds the stock. */
export const TOOLS_TITLE =
  "1 tool per staffed workplace every 20 ticks. Nothing is set aside: " +
  "buildings and house upgrades spend the same stock. One workshop batch makes 4 tools.";

/** The cockpit's way back to the player screen (Step144). */
export const VIEW_MODE_COPY = {
  playerLabel: "Player view",
  playerTitle:
    "Only the numbers a player reads: time, people, food, water, air, materials, money.",
} as const;
