import type { GameState } from "@/domain/simulation/state.js";
import {
  WEAR_INTERVAL_TICKS,
  ticksUntilToolBill,
  toolReserveTarget,
} from "@/domain/building/tools.js";
import type { Alert } from "./types.js";

/**
 * The tool bill, stated in its last quarter (D7, 2026-11-21). The panel's
 * `next bill` row states the gap every tick; an alert that copied it would be
 * red for the whole refill after every bill — the reason the water gauge only
 * speaks from "tension" up (Step078).
 *
 * A forecast of the refill was tried and thrown away first: any instantaneous
 * rate lies on the real lines. Measured on the Age-3 reference save (400 ticks):
 * the camp and the workshop alternate their worker every tick, so a read of
 * "what can still be made" promised zero on 162 of 400 ticks while the stock
 * refilled fine and no workplace ever rested. What does not lie is the stock
 * itself in the last quarter: the reserve is exactly one bill, nothing else
 * spends a tool, and the reference colony refills its 22-tool bill in ~11 ticks
 * — the healthy line is never short inside the final 5
 * (`WEAR_INTERVAL_TICKS / 4`), while a colony still short there has stalled for
 * more than half the interval and pays the rest it cannot avoid. States the
 * numbers, never the instruction.
 *
 * Step119: the line also says what a missing tool DOES — the bill takes one
 * tool per workplace and a workplace whose tool cannot be taken loses that
 * tick, so the gap and the resting count are the same integer (`tests/
 * wear.test.ts` pins it on a real bill). Without that half, "5 short" named a
 * quantity and left a falling harvest unexplained.
 */
export function toolBillAlert(state: GameState): Alert | null {
  const away = ticksUntilToolBill(state);
  if (away === null || away > WEAR_INTERVAL_TICKS / 4) return null;
  const short = Math.max(0, toolReserveTarget(state) - Math.floor(state.resources.tools));
  if (short === 0) return null;
  return {
    severity: "warning",
    message: `Outils : ${short} manquant${short === 1 ? "" : "s"} pour la facture dans ${away} ticks — ${
      short === 1 ? "1 poste au repos" : `${short} postes au repos`
    } pour 1 tick`,
  };
}
