import { getColonyStats } from "@/application/queries/stats.js";
import { getAlerts, getResourceSummaries } from "@/application/queries/analysis.js";
import { getStaffingOverview } from "@/application/queries/staffing.js";
import { admissionGate, type AdmissionGate } from "@/domain/environment/environment.js";
import type { FoodReserveForecast } from "@/domain/storage/reserve.forecast.js";
import { evaluateMilestones, canAdvanceAge } from "@/domain/progression/progression.js";
import { AGE_NAMES } from "@/content/progression.js";
import type { Sample, Session } from "./play.session.js";
import { admissionNote, formatReserve, signed } from "./play.report.js";

/**
 * The verdict of the bench (Step153 pas 7): `assess` turns a state into the
 * judgement an agent makes before acting — what is tight, why, and what a
 * stalled colony looks like — and `formatAssessment` states that same
 * judgement as text. Both read the app's own queries, so the verdict cannot
 * drift from the UI; neither writes to the state.
 */
export interface Assessment {
  tick: number;
  age: number;
  ageName: string;
  verdict: "healthy" | "tight" | "critical";
  population: { value: number; housing: number; headroom: number };
  money: { value: number; net: number; ticksToZero: number | null };
  food: {
    stock: number;
    balance: number;
    ticksRemaining: number | null;
    production: number;
    consumption: number;
    spoilage: number;
    net: number;
    /** Step069: the Step068 doctrine applied to this colony. */
    reserve: FoodReserveForecast | null;
  };
  water: { stock: number; balance: number; ticksRemaining: number | null };
  workforce: { workers: number; eligible: number; staffed: number; unconnected: number };
  pollution: { value: number; quality: number; net: number };
  /** Step069 follow-up: the admission gate as the population phase applies it. */
  admission: AdmissionGate;
  storage: { foodPinned: boolean; waterPinned: boolean };
  alerts: Array<{ severity: string; message: string }>;
  pendingMilestones: Array<{ id: string; value: number; threshold: number }>;
  canAdvanceAge: boolean;
  stagnantTicks: number;
  /** Honest caveat: tick 0 has no staffing yet, so forecasts read as if unstaffed. */
  bootNote: string | null;
  reasons: string[];
  timeline: Sample[];
}

export function assess(session: Session): Assessment {
  const state = session.state;
  const stats = getColonyStats(state);
  const summaries = getResourceSummaries(state);
  const alerts = getAlerts(state, summaries);
  const staffing = getStaffingOverview(state);
  const pending = evaluateMilestones(state, state.age)
    .filter((m) => !m.done)
    .map((m) => ({ id: m.id, value: m.value, threshold: m.threshold }));

  const moneyNet = stats.netMoneyPerTick;
  const money = Math.floor(state.resources.money);
  const gate = admissionGate(state);
  const ticksToZero = moneyNet < 0 ? Math.floor(money / -moneyNet) : null;
  const headroom = stats.housingCapacity - state.population;

  const stagnantTicks = ticksSincePopulationChange(session.history, state.tick);
  const reasons: string[] = [];

  const warnings = alerts.filter((a) => a.severity === "warning");
  for (const warning of warnings) reasons.push(warning.message);
  const survivalSqueeze =
    (summaries.food.ticksRemaining !== null && summaries.food.ticksRemaining <= 20) ||
    (summaries.water.ticksRemaining !== null && summaries.water.ticksRemaining <= 20);
  if (survivalSqueeze) reasons.push("stocks under 20 ticks");
  if (moneyNet < 0) reasons.push(`treasury net ${moneyNet}/tick`);
  // Step069 follow-up: the air freezes admission without costing a colonist,
  // so no warning fires and nothing else in the reading notices. A full
  // housing row must not read HEALTHY while every new colonist is refused.
  if (gate.blocked) {
    reasons.push(`growth frozen: air quality ${gate.quality} < admission threshold ${gate.threshold}`);
  }
  if (staffing.unconnected > 0) reasons.push(`${staffing.unconnected} workplace(s) without road access`);
  if (headroom > 0 && stagnantTicks >= session.window) {
    reasons.push(`growth stalled ${stagnantTicks} ticks with ${headroom} housing headroom`);
  }

  const verdict: Assessment["verdict"] =
    warnings.length > 0 || survivalSqueeze || state.population === 0
      ? "critical"
      : moneyNet < 0 ||
          staffing.unconnected > 0 ||
          gate.blocked ||
          (headroom > 0 && stagnantTicks >= session.window)
        ? "tight"
        : "healthy";

  return {
    tick: state.tick,
    age: state.age,
    ageName: AGE_NAMES[state.age] ?? `Age ${state.age}`,
    verdict,
    population: { value: state.population, housing: stats.housingCapacity, headroom },
    money: { value: money, net: moneyNet, ticksToZero },
    food: {
      stock: Math.floor(summaries.food.stock),
      balance: summaries.food.balancePerTick,
      ticksRemaining: summaries.food.ticksRemaining,
      production: summaries.food.productionPerTick,
      consumption: summaries.food.consumptionPerTick,
      spoilage: summaries.food.spoilagePerTick,
      net: summaries.food.netPerTick,
      reserve: summaries.food.reserve ?? null,
    },
    water: {
      stock: Math.floor(summaries.water.stock),
      balance: summaries.water.balancePerTick,
      ticksRemaining: summaries.water.ticksRemaining,
    },
    workforce: {
      workers: staffing.workers,
      eligible: staffing.eligible,
      staffed: staffing.staffed,
      unconnected: staffing.unconnected,
    },
    pollution: { value: Math.round(state.pollution), quality: stats.envQuality, net: stats.pollutionNetPerTick },
    admission: gate,
    storage: {
      foodPinned: summaries.food.balancePerTick > 0 && state.resources.food >= stats.foodCapacity,
      waterPinned: summaries.water.balancePerTick > 0 && state.resources.water >= stats.waterCapacity,
    },
    alerts: alerts.map((a) => ({ severity: a.severity, message: a.message })),
    pendingMilestones: pending,
    canAdvanceAge: canAdvanceAge(state),
    stagnantTicks,
    bootNote:
      state.tick === 0
        ? "tick 0: staffing is assigned at the end of tick 1, so production/forecasts read as unstaffed"
        : null,
    reasons,
    timeline: session.history.slice(-6),
  };
}

function ticksSincePopulationChange(history: Sample[], tick: number): number {
  const current = history[history.length - 1];
  if (!current) return 0;
  for (let i = history.length - 2; i >= 0; i--) {
    const sample = history[i];
    if (!sample) continue;
    if (sample.pop !== current.pop) return tick - sample.tick;
  }
  return tick;
}

export function formatAssessment(session: Session): string {
  const a = assess(session);
  const lines: string[] = [
    `assess t=${a.tick} age${a.age} (${a.ageName}) verdict=${a.verdict.toUpperCase()}`,
    `  pop ${a.population.value}/${a.population.housing} (headroom ${a.population.headroom}) · money ${a.money.value} (net ${signed(a.money.net)}/tick${a.money.ticksToZero === null ? "" : `, zero in ${a.money.ticksToZero}`})`,
    `  food ${a.food.stock} · prod ${a.food.production} · eaten ${a.food.consumption} · spoiled ${a.food.spoilage} · net ${signed(a.food.net)}/tick${formatReserve(a.food.reserve ?? undefined)}${a.food.ticksRemaining === null ? "" : ` · empties in ${a.food.ticksRemaining} ticks`} · water ${a.water.stock} ${signed(a.water.balance)}/tick${a.water.ticksRemaining === null ? "" : ` · ${a.water.ticksRemaining} ticks left`}`,
    `  workforce ${a.workforce.staffed}/${a.workforce.eligible} · no-road ${a.workforce.unconnected} · pollution ${a.pollution.value} (q${a.pollution.quality}, net ${signed(a.pollution.net)})${admissionNote(a.admission)}${a.storage.foodPinned ? " · food pinned" : ""}${a.storage.waterPinned ? " · water pinned" : ""}`,
    `  milestones pending: ${a.pendingMilestones.length === 0 ? "none" : a.pendingMilestones.map((m) => `${m.id} ${m.value}/${m.threshold}`).join(" · ")} · canAdvanceAge=${a.canAdvanceAge}`,
    `  stagnant ${a.stagnantTicks} ticks · timeline ${a.timeline.map((s) => `t${s.tick} pop${s.pop} $${s.money}`).join(" | ")}`,
    `  reasons: ${a.reasons.length === 0 ? "none" : "\n" + a.reasons.map((r) => `    - ${r}`).join("\n")}`,
  ];
  if (a.bootNote) lines.push(`  note: ${a.bootNote}`);
  return lines.join("\n");
}
