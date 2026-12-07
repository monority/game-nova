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
  if (ticks === null) return "0 / 0 ticks";
  // A funded reserve has no status to name (the player screen shows none): the
  // row keeps its ratio and drops the separator, never a dangling "·".
  return status === ""
    ? `${ticks.toFixed(1)} / ${target} ticks`
    : `${ticks.toFixed(1)} / ${target} ticks · ${status}`;
}

export function pressureLine(pressure: number, level: string, crisisTicks: number | null): string {
  return crisisTicks === null
    ? `${pressure} / 100 · ${level}`
    : `${pressure} / 100 · ${level} · ${crisisTicks}/10`;
}

export function toolBillLine(bill: number, ticksAway: number, short: number): string {
  return `${bill} dans ${ticksAway} ticks${short > 0 ? ` · ${short} manquant${short > 1 ? "s" : ""}` : ""}`;
}

export function restingPostsLine(short: number): string {
  return `${short} ${short === 1 ? "poste au repos" : "postes au repos"} pour 1 tick`;
}

export function houseBillLine(bill: number): string {
  return `${bill} ${bill === 1 ? "outil" : "outils"}, même tick`;
}

export function pollutionLine(stock: number, net: number): string {
  return `${stock} · net ${net >= 0 ? "+" : ""}${net}/tick`;
}

export function admissionBlockLine(ticks: number | null): string {
  if (ticks === null) return COCKPIT_EMPTY;
  return ticks === 0 ? "bloqué maintenant" : `dans ${ticks} ticks`;
}

export function waterBillLine(cost: number, unserved: number): string {
  return cost === 0 ? "0 · inactif" : `${cost}/tick · ${unserved} non servis`;
}

export function nothingIdleLine(): string {
  return "aucun";
}

/** Step119: where the tools go, on the row that holds the stock. */
export const TOOLS_TITLE =
  "1 outil par poste occupé tous les 20 ticks. Rien n'est mis de côté : " +
  "constructions et montées de maison dépensent le même stock. Un lot d'atelier fait 4 outils.";

/** The cockpit's way back to the player screen (Step144). */
export const VIEW_MODE_COPY = {
  playerLabel: "Vue joueur",
  playerTitle:
    "Uniquement les chiffres qu'un joueur lit : temps, habitants, nourriture, eau, air, matières, argent.",
} as const;
