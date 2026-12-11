import type { ColonyStats } from "@/application/queries/stats.js";
import { clockLine, moneyDetailLine, moneyTitleLine } from "../../copy/player.js";
import { RESOURCE_TITLE } from "../../copy/resources.js";

/**
 * Le bandeau de ressources comme données (Step178) : quelles valeurs, quelles
 * jauges, quels seuils, quelles infobulles. Aucun DOM ici, donc les seuils se
 * lisent dans un test Node — le bandeau ne fait qu'écrire cet objet.
 */

type ResourceLevel = "" | "nova-value--warn" | "nova-value--danger";

export interface ResourceView {
  value: string;
  /** `600 / 600` pour un stock à capacité, `null` sinon. */
  capacity: string | null;
  /** Remplissage de la jauge, 0–100, ou `null` quand il n'y a pas de jauge. */
  percent: number | null;
  level: ResourceLevel;
  title: string;
  /** Variation par tick (argent), `null` pour un stock. */
  delta: string | null;
  deltaLevel: string;
}

export interface ResourceBarView {
  wood: ResourceView;
  stone: ResourceView;
  planks: ResourceView;
  tools: ResourceView;
  food: ResourceView;
  water: ResourceView;
  money: ResourceView;
  season: string;
}

/** Mille séparateurs : `1 111` se lit, `1111` se compte. */
const AMOUNT = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

function formatAmount(value: number): string {
  return AMOUNT.format(Math.floor(Math.max(0, value)));
}

/** Un stock bas change de couleur ; la jauge donne le même fait sans couleur. */
function stockLevel(percent: number): ResourceLevel {
  if (percent < 10) return "nova-value--danger";
  if (percent < 25) return "nova-value--warn";
  return "";
}

function stockView(
  stock: number,
  capacity: number,
  title: string,
): ResourceView {
  const percent = capacity > 0 ? Math.min(100, Math.max(0, (stock / capacity) * 100)) : 0;
  return {
    value: formatAmount(stock),
    capacity: "/ " + formatAmount(capacity),
    percent,
    level: stockLevel(percent),
    title,
    delta: null,
    deltaLevel: "",
  };
}

function plainView(stock: number, title: string): ResourceView {
  return {
    value: formatAmount(stock),
    capacity: null,
    percent: null,
    level: "",
    title,
    delta: null,
    deltaLevel: "",
  };
}

export function buildResourceBarView(stats: ColonyStats): ResourceBarView {
  const net = stats.netMoneyPerTick;
  return {
    wood: plainView(stats.resources.wood, RESOURCE_TITLE.wood),
    stone: plainView(stats.resources.stone, RESOURCE_TITLE.stone),
    planks: plainView(stats.resources.planks, RESOURCE_TITLE.planks),
    tools: plainView(stats.resources.tools, RESOURCE_TITLE.tools),
    food: stockView(stats.resources.food, stats.foodCapacity, RESOURCE_TITLE.food),
    water: stockView(stats.resources.water, stats.waterCapacity, RESOURCE_TITLE.water),
    money: {
      ...plainView(
        stats.resources.money,
        moneyTitleLine({
          money: Math.floor(stats.resources.money),
          revenue: stats.revenuePerTick,
          taxes: stats.taxesPerTick,
          commerce: stats.commercePerTick,
          maintenance: stats.maintenancePerTick,
          crowding: stats.crowdingPerTick,
          water: stats.waterEmergencyCostPerTick,
        }),
      ),
      delta: moneyDetailLine(net),
      deltaLevel: net > 0 ? "nova-value--ok" : net < 0 ? "nova-value--danger" : "nova-muted",
    },
    season: clockLine(stats.seasonLabel, stats.seasonTicksLeft),
  };
}
