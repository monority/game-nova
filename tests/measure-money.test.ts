import { describe, expect, it } from "vitest";
import { SHIPPED_WORLD_CONFIG } from "@/content/world.js";
import { canAdvanceAge } from "@/domain/progression/progression.js";
import { emptyTickFlows, type TickFlows } from "@/domain/simulation/tick.js";
import type { GameState } from "@/domain/simulation/state.js";
import {
  playGame,
  SHIPPED_TUNING,
  type GovernorTuning,
} from "./selfplay.governor.js";

/**
 * Piste A + P2 (2026-12-04, opt-in) — d'où vient l'argent, et comment la
 * production peut exister ?
 *
 *   MEASURE_MONEY=1 node node_modules/vitest/vitest.mjs run tests/measure-money.test.ts
 *
 * Piste A (Step149) : le lien argent ↔ travail existe déjà — `economy.ts` paie
 * 1 $ par planche réellement produite — mais il ne paie rien pendant la session
 * parce qu'aucun atelier ne transforme avant la porte. Ce banc mesure ce que
 * coûte de l'ouvrir, et ce que rapporte de la laisser tourner.
 *
 * P2 : la colonie livrée a 10 colons pour 10 postes de survie (5 fermes + 5
 * puits, 2/tick chacun, 1 colon par poste). Il n'y a donc aucun bras pour la
 * chaîne, et la banque de 400 $ interdit tout développement qui en créerait.
 * Le levier mesuré ici est une politique de JOUEUR (`bankingRule: "grow"`), pas
 * un rendement : rien dans `src/` ne lit ce banc.
 *
 * Sept lignes, 600 ticks, un échantillon par tick, sur le plateau livré.
 */

const ENABLED = import.meta.env.MEASURE_MONEY === "1";
const TICKS = 600;
const CONTRACT_GATE = 50;

interface Line {
  name: string;
  campTick: number | null;
  planksProduced: number;
  planksProducedBeforeGate: number;
  woodProduced: number;
  income: number | null;
  incomeTicks: number;
  money: Map<number, number>;
  firstTech: number | null;
  gateTick: number | null;
  gateMoney: number | null;
  gatePlanks: number | null;
  gateBuildings: number | null;
  minPop: number;
  maxPop: number;
  firstLoss: number | null;
  buildingsAt600: number;
}

function measure(
  name: string,
  tuning: GovernorTuning,
  preGateChain = false,
  bankingRule: "shipped" | "grow" = "shipped",
): Line {
  const flows: TickFlows = emptyTickFlows();
  const money = new Map<number, number>();
  const deltas: number[] = [];
  let previous: number | null = null;
  let campTick: number | null = null;
  let woodAdded = 0;
  let planksAdded = 0;
  let planksProducedBeforeGate = 0;
  let firstTech: number | null = null;
  let techs = 0;
  let gateTick: number | null = null;
  let gateMoney: number | null = null;
  let gatePlanks: number | null = null;
  let gateBuildings: number | null = null;
  let minPop = Infinity;
  let maxPop = 0;
  let firstLoss: number | null = null;

  const { state } = playGame(
    -1,
    false,
    14,
    24,
    false,
    (s: GameState) => {
      // `flows` est remis à zéro à chaque tick par `stepTicks` : on accumule.
      woodAdded += flows.woodProduced;
      planksAdded += flows.planksProduced;
      money.set(s.tick, Math.floor(s.resources.money));
      if (previous !== null) deltas.push(Math.floor(s.resources.money) - previous);
      previous = Math.floor(s.resources.money);
      if (campTick === null && Object.values(s.buildings).some((b) => b.type === "lumberCamp")) {
        campTick = s.tick;
      }
      if (s.researchedTechs.length > techs) {
        if (firstTech === null) firstTech = s.tick;
        techs = s.researchedTechs.length;
      }
      if (gateTick === null && canAdvanceAge(s)) {
        gateTick = s.tick;
        gateMoney = Math.floor(s.resources.money);
        gatePlanks = s.resources.planks;
        gateBuildings = Object.keys(s.buildings).length;
        planksProducedBeforeGate = planksAdded;
      }
      if (s.population < 10 && firstLoss === null) firstLoss = s.tick;
      minPop = Math.min(minPop, s.population);
      maxPop = Math.max(maxPop, s.population);
    },
    SHIPPED_WORLD_CONFIG,
    TICKS,
    1,
    4,
    "conditional-wood",
    flows,
    "never",
    tuning,
    "shipped",
    3,
    "stock",
    undefined,
    "shipped",
    undefined,
    undefined,
    preGateChain,
    bankingRule,
  );

  // Le débit d'argent : la variation la plus fréquente du trésor hors achats.
  // Aucune loi n'est lue ici — c'est bien le trésor observé, tick par tick.
  const counts = new Map<number, number>();
  for (const d of deltas) {
    if (d <= 0) continue;
    counts.set(d, (counts.get(d) ?? 0) + 1);
  }
  let income: number | null = null;
  let incomeTicks = 0;
  for (const [value, count] of counts) {
    if (count > incomeTicks || (count === incomeTicks && income !== null && value > income)) {
      income = value;
      incomeTicks = count;
    }
  }

  return {
    name,
    campTick,
    planksProduced: planksAdded,
    planksProducedBeforeGate,
    woodProduced: woodAdded,
    income,
    incomeTicks,
    money,
    firstTech,
    gateTick,
    gateMoney,
    gatePlanks,
    gateBuildings,
    minPop: minPop === Infinity ? state.population : minPop,
    maxPop,
    firstLoss,
    buildingsAt600: Object.keys(state.buildings).length,
  };
}

const CHAIN_TUNING: GovernorTuning = {
  workshops: "managed",
  getters: "managed",
  advance: "shipped",
  ordering: "shipped",
};

/** L'ablation : la même ligne avec UN seul interrupteur basculé. */
const WORKSHOPS_ONLY: GovernorTuning = { ...SHIPPED_TUNING, workshops: "managed" };
const GETTERS_ONLY: GovernorTuning = { ...SHIPPED_TUNING, getters: "managed" };

/** P2 : la hiérarchie de Step115 — ce qui tue d'abord, puis les moyens, puis les lits. */
const SURVIVAL_FIRST: GovernorTuning = { ...CHAIN_TUNING, ordering: "layered" };
/** P2 + P1 : la même colonie, ateliers également gérés. */
const SURVIVAL_FIRST_AWAKE: GovernorTuning = { ...SURVIVAL_FIRST, workshops: "managed" };

describe.skipIf(!ENABLED)("argent, production et P2 (opt-in)", () => {
  const rows = [
    measure("livrée", SHIPPED_TUNING),
    measure("ateliers seuls", WORKSHOPS_ONLY),
    measure("extracteurs seuls", GETTERS_ONLY),
    measure("chaîne éteinte", CHAIN_TUNING),
    measure("chaîne avant porte", CHAIN_TUNING, true),
    measure("croissance d'abord", SURVIVAL_FIRST, false, "grow"),
    measure("croissance d'abord, ordre livré", CHAIN_TUNING, false, "grow"),
    measure("croissance d'abord + ateliers", SURVIVAL_FIRST_AWAKE, false, "grow"),
  ];

  it("prints the measurement table", () => {
    const header =
      `Piste A / P2 — argent et production (${TICKS} ticks, plateau livré, porte du contrat t${CONTRACT_GATE})\n` +
      "| ligne | camp | bois | planches (total) | planches avant porte | +$/tick (mode) | $ t250 | 1re rech. | porte | $ à la porte | $ t600 | +$/tick après | pop min→max | bât. | perte |\n" +
      "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n";
    const body = rows
      .map((r) => {
        const at = (t: number) => (r.money.get(t) === undefined ? "—" : `${r.money.get(t)} $`);
        const gate = r.gateTick;
        const start = gate === null ? undefined : r.money.get(gate);
        const end = r.money.get(TICKS);
        const slope =
          gate === null || start === undefined || end === undefined
            ? "—"
            : ((end - start) / (TICKS - gate)).toFixed(2);
        return `| ${r.name} | ${r.campTick === null ? "—" : `t${r.campTick}`} | ${r.woodProduced} | ${
          r.planksProduced
        } | ${gate === null ? "—" : r.planksProducedBeforeGate} | ${r.income ?? "—"} (${r.incomeTicks}) | ${
          at(250)
        } | t${r.firstTech ?? "—"} | t${gate ?? "—"} | ${at(gate ?? -1)} | ${at(TICKS)} | ${slope} | ${
          r.minPop
        }→${r.maxPop} | ${r.buildingsAt600} | ${r.firstLoss === null ? "0" : `t${r.firstLoss}`} |`;
      })
      .join("\n");
    console.log(header + body);
    expect(rows).toHaveLength(8);
  });

  it("keeps what the comparison is allowed to claim", () => {
    const [
      shipped,
      workshopsOnly,
      gettersOnly,
      chainOff,
      chainOnly,
      grow,
      growShippedOrder,
      growAwake,
    ] = rows;

    // 1. La session livrée : aucun atelier ne transforme avant la porte, donc le
    // bonus de débit (1 $/planche) ne paie rien et le trésor monte à +2/tick
    // (Step150 : la ferme à 3 laisse un colon de plus qu'au rendement 2).
    expect(shipped?.planksProducedBeforeGate).toBe(0);
    expect(shipped?.income).toBe(2);
    expect(shipped?.gateTick).not.toBe(null);
    // Le camp n'apparaît qu'APRÈS la porte.
    expect(shipped?.campTick ?? 0).toBeGreaterThan(shipped?.gateTick ?? Infinity);

    // 2. L'ablation d'après-porte : les extracteurs ne changent rien, les
    // ateliers changent tout.
    expect(gettersOnly?.planksProduced).toBe(shipped?.planksProduced);
    expect(gettersOnly?.money.get(TICKS)).toBe(shipped?.money.get(TICKS));
    expect(workshopsOnly?.planksProduced ?? 0).toBeGreaterThan(shipped?.planksProduced ?? 0);
    expect(workshopsOnly?.money.get(TICKS) ?? 0).toBeGreaterThan(shipped?.money.get(TICKS) ?? 0);

    // 3. Rien de tout cela ne bouge la session : même porte, même débit avant
    // elle, aucune planche avant elle.
    // Step150 : le mode du trésor porte désormais sur les 600 ticks entiers et
    // la porte tombe à t170, donc la période d'après pèse lourd dans le mode —
    // il ne dit plus "le débit de la session". Ce qui reste comparable, c'est
    // la porte elle-même et l'absence de planche avant elle.
    for (const row of [workshopsOnly, gettersOnly, chainOff]) {
      expect(row?.gateTick).toBe(shipped?.gateTick);
      expect(row?.planksProducedBeforeGate).toBe(0);
    }

    // 4. Le camp seul, sous la loi livrée (Step150) : le colon libéré par la
    // ferme à 3 le staffe, et la chaîne tourne AVANT la porte — 40 planches,
    // porte à t305. C'est ce que le rendement 2 interdisait : 0 bois, 0 planche,
    // aucune porte en 600 ticks.
    expect(chainOnly?.campTick).toBe(1);
    expect(chainOnly?.woodProduced).toBeGreaterThan(0);
    expect(chainOnly?.planksProducedBeforeGate).toBeGreaterThan(0);
    expect(chainOnly?.gateTick).not.toBe(null);
    // Il la paie plus tard que la ligne livrée : le camp a coûté la banque.
    expect(chainOnly?.gateTick ?? 0).toBeGreaterThan(shipped?.gateTick ?? 0);

    // 5. P2, mesuré NÉGATIF : un joueur qui construit au lieu de banquer pose
    // 30 bâtiments, vide le trésor à 0 $, ne produit pas une planche et
    // n'ouvre jamais la porte en 600 ticks. Le camp est posé t5 et n'est jamais
    // staffé (bois 0) : ce n'est pas la banque qui manque de largeur, c'est
    // l'effectif qui n'a aucun bras à donner.
    expect(grow?.campTick).toBe(4);
    expect(grow?.money.get(TICKS)).toBe(0);
    expect(grow?.gateTick).toBe(null);
    expect(growAwake?.money.get(TICKS)).toBe(0);
    // L'ordre de construction ne sauve rien : la colonie qui paie ses lits
    // d'abord monte à 14 colons, transforme un peu, et reste à 0 $ sans porte.
    expect(growShippedOrder?.maxPop).toBe(14);
    expect(growShippedOrder?.money.get(TICKS)).toBeLessThan(200);
    expect(growShippedOrder?.gateTick).toBe(null);

    // Personne n'est perdu : ce n'est pas la famine qui arrête ces colonies.
    for (const row of rows) {
      expect(row.firstLoss, `${row.name} a perdu un colon`).toBe(null);
    }
  });
});
