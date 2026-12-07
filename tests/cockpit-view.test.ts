import { describe, expect, it } from "vitest";
import { getColonyStats, type ColonyStats } from "@/application/queries/stats.js";
import { ENV_QUALITY_ALERT_THRESHOLD } from "@/domain/environment/environment.js";
import { buildCockpitView } from "@/app/ui/shared/cockpitView.js";
import { stockedState } from "./helpers.js";

/**
 * The cockpit's 40 rows, read without a browser (Step163). The fixture is the
 * shipped colony, patched per case, so a query field that disappears breaks a
 * named test instead of printing `NaN` on a screen nobody unit-tests.
 */

const CONFIG = { seed: "cockpit-view-test", width: 16, height: 16 };
const base = getColonyStats(stockedState(CONFIG));

function view(patch: Partial<ColonyStats> = {}) {
  return buildCockpitView({ ...base, ...patch });
}

describe("cockpit view — losses and reserve", () => {
  it("prints a plain zero, never -0, when nothing was lost", () => {
    const quiet = view({ foodSpoilagePerTick: 0, foodLostPerTick: 0 });
    expect(quiet.foodSpoilage.text).toBe("0");
    expect(quiet.foodLost.text).toBe("0");

    const losing = view({ foodSpoilagePerTick: 3, foodLostPerTick: 2 });
    expect(losing.foodSpoilage.text).toBe("-3");
    expect(losing.foodLost.text).toBe("-2");
  });

  it("distinguishes a missing reserve from a thin one", () => {
    const unknown = view({ foodReserveTicks: null, foodReserveStatus: "funded" });
    expect(unknown.foodReserve.text).toBe("0 / 0 ticks");
    expect(unknown.foodReserve.modifier).toBe("nova-value--ok");

    const thin = view({ foodReserveTicks: 2.44, foodReserveTargetTicks: 5, foodReserveStatus: "thin" });
    expect(thin.foodReserve.text).toBe("2.4 / 5 ticks · réserve mince");
    expect(thin.foodReserve.modifier).toBe("nova-value--danger");

    const funded = view({ foodReserveTicks: 7, foodReserveTargetTicks: 5, foodReserveStatus: "funded" });
    expect(funded.foodReserve.modifier).toBe("nova-value--ok");
  });

  it("shows the crisis clock only while the gauge is critical", () => {
    const normal = view({ waterPressure: 10, waterPressureLevel: "normal", waterCrisisTicks: 0 });
    expect(normal.waterPressure.text).toBe("10 / 100 · normal");
    expect(normal.waterPressure.modifier).toBe("nova-value--ok");

    const critical = view({ waterPressure: 90, waterPressureLevel: "critical", waterCrisisTicks: 4 });
    expect(critical.waterPressure.text).toBe("90 / 100 · critique · 4/10");
    expect(critical.waterPressure.modifier).toBe("nova-value--danger");
  });
});

describe("cockpit view — the two tool bills", () => {
  it("states the deadline, and the shortage only when there is one", () => {
    const funded = view({ toolBillTicksAway: 16, toolBill: 22, toolBillShort: 0 });
    expect(funded.nextBill.text).toBe("22 dans 16 ticks");
    expect(funded.nextBill.modifier).toBe("nova-value--ok");
    expect(funded.nextBillUnpaid.display).toBe(false);

    const short = view({ toolBillTicksAway: 16, toolBill: 22, toolBillShort: 14 });
    expect(short.nextBill.text).toBe("22 dans 16 ticks · 14 manquants");
    expect(short.nextBill.modifier).toBe("nova-value--danger");
    expect(short.nextBillUnpaid.display).toBe(true);
    expect(short.nextBillUnpaid.text).toBe("14 postes au repos pour 1 tick");
  });

  it("says 'post' for a single missing tool and '—' when no bill is due", () => {
    const one = view({ toolBillTicksAway: 3, toolBill: 9, toolBillShort: 1 });
    expect(one.nextBillUnpaid.text).toBe("1 poste au repos pour 1 tick");

    const idle = view({ toolBillTicksAway: null, toolBillShort: 0 });
    expect(idle.nextBill.text).toBe("—");
    expect(idle.nextBillUnpaid.display).toBe(false);
  });

  it("hides the house bill when no house owes one, and warns only if one stock cannot pay both", () => {
    const none = view({ residenceToolBill: 0 });
    expect(none.houseBill.display).toBe(false);

    const short = view({
      residenceToolBill: 3,
      toolBill: 9,
      resources: { ...base.resources, tools: 5 },
    });
    expect(short.houseBill.text).toBe("3 outils, même tick");
    expect(short.houseBill.modifier).toBe("nova-value--danger");

    const covered = view({
      residenceToolBill: 3,
      toolBill: 9,
      resources: { ...base.resources, tools: 20 },
    });
    expect(covered.houseBill.modifier).toBe("nova-value--ok");
  });
});

describe("cockpit view — air and water bills", () => {
  it("signs the pollution net and closes the admission countdown", () => {
    const rising = view({ pollution: 12.4, pollutionNetPerTick: 2 });
    expect(rising.pollution.text).toBe("12 · net +2/tick");
    expect(rising.pollution.modifier).toBe("nova-value--danger");

    const falling = view({ pollution: 8, pollutionNetPerTick: -1 });
    expect(falling.pollution.text).toBe("8 · net -1/tick");
    expect(falling.pollution.modifier).toBe("nova-value--ok");

    const blocked = view({ pollutionTicksToAdmissionBlock: 0 });
    expect(blocked.admissionBlock.text).toBe("bloqué maintenant");
    expect(blocked.admissionBlock.modifier).toBe("nova-value--danger");

    const soon = view({ pollutionTicksToAdmissionBlock: 7 });
    expect(soon.admissionBlock.text).toBe("dans 7 ticks");

    const clean = view({ pollutionTicksToAdmissionBlock: null });
    expect(clean.admissionBlock.text).toBe("—");
    expect(clean.admissionBlock.modifier).toBe("");
  });

  it("colours the air quality at the alert threshold, not half of it", () => {
    const foul = view({ envQuality: ENV_QUALITY_ALERT_THRESHOLD - 1 });
    expect(foul.envQuality.modifier).toBe("nova-value--danger");

    const fine = view({ envQuality: ENV_QUALITY_ALERT_THRESHOLD });
    expect(fine.envQuality.modifier).toBe("nova-value--ok");
  });

  it("says which water bill is inactive instead of a bare zero", () => {
    const inactive = view({ waterEmergencyCostPerTick: 0, waterUnserved: 0 });
    expect(inactive.waterBill.text).toBe("0 · inactif");
    expect(inactive.waterBill.modifier).toBe("nova-value--ok");

    const billed = view({ waterEmergencyCostPerTick: 4, waterUnserved: 3 });
    expect(billed.waterBill.text).toBe("4/tick · 3 non servis");
    expect(billed.waterBill.modifier).toBe("nova-value--danger");
  });
});
