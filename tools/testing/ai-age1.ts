/**
 * Âge 1 seul, tick par tick (lecture seule, plateau vide).
 *
 * Le jeu livre depuis Step167 une carte vide : cinq colons, un Centre à poser,
 * et un kit de départ. L'âge 1 est donc le premier écran que le joueur voit, et
 * c'est celui qu'on veut perfectionner avant d'ouvrir quoi que ce soit d'autre.
 * Ce banc ne juge pas : il relève, tick par tick, ce que le joueur peut lire et
 * ce qu'il peut faire.
 *
 * Pour chaque tick : habitants, lits, nourriture, eau, bois, satisfaction et la
 * durée du palier courant (les deux jalons de la porte), les bâtiments que le
 * joueur de référence vient de poser, les types qu'il POURRAIT poser avec le
 * bois qu'il a, et l'état de la porte (jalons remplis, ouverte ou non).
 *
 * Aucune ligne de `src/` n'est réimplémentée : les prix viennent de
 * `buildingMaterialCost` à l'âge joué, les jalons de `evaluateMilestones`, les
 * lits de `housingCapacity`, exactement ce que la palette et le panneau lisent.
 *
 * Usage : node tools/testing/ai-age1.mjs [--ticks N] [--hold-age1] [--housing N] [--json]
 *
 * Défaut : 60 ticks = 60 secondes à 1×. La porte s'ouvre au t41 mesuré, donc la
 * fenêtre par défaut laisse aussi voir ce qui se passe juste après.
 *
 * `--hold-age1` interdit le passage à l'âge 2 : le gouverneur continue de jouer
 * l'âge 1 aussi longtemps que `--ticks` le demande. C'est la mesure de fond —
 * un départ qui tient 41 s ne dit rien de l'économie de départ, un départ qui
 * tient 1 000 s dit si elle a un état stable ou seulement une façade.
 */
import { BUILDING_DEFINITIONS, type BuildingType } from "@/content/buildings.js";
import { buildingMaterialCost } from "@/content/prices.js";
import { SHIPPED_WORLD_CONFIG } from "@/content/world.js";
import { housingCapacity } from "@/domain/population/population.js";
import { foodCapacity, waterCapacity } from "@/domain/storage/storage.js";
import { canAdvanceAge, evaluateMilestones } from "@/domain/progression/progression.js";
import type { GameState } from "@/domain/simulation/state.js";
import { SHIPPED_TUNING, playGame } from "../../tests/selfplay.governor.js";

const DEFAULT_TICKS = 60;
/** One game tick is one second at 1x (`BASE_TICK_MS`), so ticks are seconds. */
const TICK_SECONDS = 1;
/**
 * The starting colony is 5 mouths with no producer; the Age-1 door asks 20
 * people, so the housing cap has to be able to reach it. The governor's own
 * default (14 beds) is the old D2 size and would measure a door that cannot
 * open.
 */
const DEFAULT_HOUSING_CAP = 24;

interface Tick {
  tick: number;
  age: number;
  population: number;
  housing: number;
  food: number;
  water: number;
  foodCap: number;
  waterCap: number;
  wood: number;
  satisfaction: number;
  palier: number;
  built: BuildingType[];
  /** Buildings with a hand on them: a free camp nobody staffs produces nothing. */
  staffed: number;
  /** Road cells laid: a post needs a CONNECTED road, not just an adjacent one. */
  roads: number;
  /** Every building with its cell and staffing, for a stuck colony. */
  posts: string;
  affordable: BuildingType[];
  milestonesDone: number;
  milestonesTotal: number;
  doorOpen: boolean;
}

/** The types a player could pay for RIGHT NOW, at this age's prices. */
function affordableTypes(state: GameState): BuildingType[] {
  const wood = state.resources.wood;
  const planks = state.resources.planks;
  const out: BuildingType[] = [];
  for (const [key, definition] of Object.entries(BUILDING_DEFINITIONS)) {
    const type = key as BuildingType;
    if (type === "colonyCenter") continue; // placed by the opening, never bought
    if ((definition.requiredAge ?? 1) > state.age) continue;
    const cost = buildingMaterialCost(type, state.age);
    if (cost.wood <= wood && cost.planks <= planks) out.push(type);
  }
  return out;
}

function playAge1(
  tickBudget: number,
  { holdAge1, housingCap }: { holdAge1: boolean; housingCap: number },
): Tick[] {
  const ticks: Tick[] = [];
  let seen = new Set<string>();
  /** Age 1 ends at the door: everything after it is another age's story. */
  let doorSeen = false;
  playGame({
    opening: "village",
    stopEarly: false,
    tickBudget,
    housingCap,
    config: SHIPPED_WORLD_CONFIG,
    tuning: SHIPPED_TUNING,
    // Tenir l'âge 1 doit être une décision du banc, pas un effet de bord :
    // sans plafond le gouverneur franchit la porte et la mesure change d'âge.
    advanceCeiling: holdAge1 ? 1 : undefined,
    onTick: (state) => {
      if (doorSeen && !holdAge1) return;
      const built: BuildingType[] = [];
      for (const building of Object.values(state.buildings)) {
        if (seen.has(building.id)) continue;
        seen.add(building.id);
        if (building.type === "colonyCenter") continue;
        built.push(building.type);
      }
      const milestones = evaluateMilestones(state, state.age);
      ticks.push({
        tick: state.tick,
        age: state.age,
        population: state.population,
        housing: housingCapacity(state),
        food: Math.floor(state.resources.food),
        water: Math.floor(state.resources.water),
        foodCap: foodCapacity(state),
        waterCap: waterCapacity(state),
        wood: Math.floor(state.resources.wood),
        satisfaction: state.satisfaction,
        palier: state.satisfactionPalierTicks,
        built,
        staffed: Object.values(state.buildings).filter((b) => b.staffed).length,
        roads: Object.keys(state.roads).length,
        posts: Object.values(state.buildings)
          .map((b) => `${b.type}@${String(b.x)},${String(b.y)}:${b.staffed ? "S" : "-"}`)
          .join(" "),
        affordable: affordableTypes(state),
        milestonesDone: milestones.filter((m) => m.done).length,
        milestonesTotal: milestones.length,
        doorOpen: canAdvanceAge(state),
      });
      seen = new Set(Object.keys(state.buildings));
      if (canAdvanceAge(state)) doorSeen = true;
    },
  });
  return ticks;
}

const NAME: Record<BuildingType, string> = Object.fromEntries(
  Object.entries(BUILDING_DEFINITIONS).map(([key, definition]) => [key, definition.displayName]),
) as Record<BuildingType, string>;

const short = (types: BuildingType[]): string =>
  types.length === 0 ? "—" : types.map((type) => NAME[type]).join(", ");

function printRow(tick: Tick): void {
  const built = tick.built.length > 0 ? `+${short(tick.built)}` : "";
  const door = tick.doorOpen
    ? "OUVERTE"
    : `${String(tick.milestonesDone)}/${String(tick.milestonesTotal)}`;
  console.log(
    `  ${String(tick.tick).padStart(4)} · ${String(tick.population)}/${String(tick.housing)} · ` +
      `${String(tick.satisfaction)} % (${String(tick.palier)}) · ${String(tick.food)} · ` +
      `${String(tick.water)} · ${String(tick.wood)} · ${String(tick.staffed)} postes · ${String(tick.roads)} routes · ${built} · ${short(tick.affordable)} · ${door}`,
  );
}

function printReport(ticks: Tick[], holdAge1: boolean): void {
  const first = ticks[0];
  const lastTick = ticks[ticks.length - 1];
  if (!first || !lastTick) {
    console.log("aucun tick joué");
    return;
  }
  const ages = [...new Set(ticks.map((tick) => tick.age))];
  console.log(
    `Âge${ages.length > 1 ? "s" : ""} ${ages.join("→")}${holdAge1 ? " (tenu)" : ""} sur le plateau vide — ` +
      `${String(ticks.length)} ticks (1 tick = 1 s à 1×)`,
  );
  console.log("  t · pop/lits · sat (palier) · food · eau · bois · [postes · routes] · bâtis ce tick · abordables · porte");
  // Une fenêtre longue se lit par échantillon : 1 000 lignes ne se lisent pas.
  const step = ticks.length > 60 ? 10 : 1;
  for (let index = 0; index < ticks.length; index += step) printRow(ticks[index] as Tick);
  if (step > 1) console.log(`  (1 ligne sur ${String(step)} ; dernier tick ci-dessous)`);
  printRow(lastTick);

  const doorTick = ticks.find((tick) => tick.doorOpen);
  const firstBuild = ticks.find((tick) => tick.built.length > 0);
  const firstAdmission = ticks.find((tick) => tick.population > 5);
  const satAt70 = ticks.find((tick) => tick.satisfaction >= 70);
  const sat70Held = ticks.find(
    (tick) =>
      tick.milestonesDone === tick.milestonesTotal && tick.milestonesTotal > 0 && !tick.doorOpen,
  );
  const choices = ticks.filter((tick) => tick.affordable.length >= 2);
  const anchor = ticks[0] as Tick; // non-empty, gardé en tête de fonction
  const minBy = (pick: (tick: Tick) => number): Tick =>
    ticks.reduce((best, tick) => (pick(tick) < pick(best) ? tick : best), anchor);
  const maxBy = (pick: (tick: Tick) => number): Tick =>
    ticks.reduce((best, tick) => (pick(tick) > pick(best) ? tick : best), anchor);
  const count = (predicate: (tick: Tick) => boolean): number =>
    ticks.filter((predicate)).length;

  console.log("\nRésumé");
  console.log(`  bâtiments : ${lastTick.posts}`);
  if (firstBuild) console.log(`  premier bâtiment : t${String(firstBuild.tick)}`);
  if (firstAdmission) console.log(`  premier colon admis : t${String(firstAdmission.tick)}`);
  if (satAt70) console.log(`  satisfaction ≥ 70 % : t${String(satAt70.tick)}`);
  if (sat70Held) {
    console.log(`  les deux jalons remplis, palier en cours de tenue : t${String(sat70Held.tick)}`);
  }
  if (doorTick) {
    console.log(
      `  PORTE À t${String(doorTick.tick)} = ${String(doorTick.tick * TICK_SECONDS)} s à 1× · ` +
        `${String(doorTick.population)} habitants · ${String(doorTick.housing)} lits · ` +
        `food ${String(doorTick.food)} · eau ${String(doorTick.water)} · bois ${String(doorTick.wood)}`,
    );
    if (holdAge1) console.log("  porte ouverte mais RETENUE : le banc mesure l'âge 1, il ne le quitte pas");
  } else {
    console.log("  porte jamais ouverte dans la fenêtre");
  }
  console.log(
    `  ticks avec au moins DEUX types abordables : ${String(choices.length)} / ${String(ticks.length)}`,
  );
  console.log(
    `  bois : ${String(first.wood)} au t${String(first.tick)} → ${String(lastTick.wood)} au t${String(lastTick.tick)}`,
  );

  // Ce que seule une fenêtre longue peut dire : l'état tient-il, ou s'effondre-t-il lentement ?
  const minSat = minBy((tick) => tick.satisfaction);
  const minFood = minBy((tick) => tick.food);
  const minWater = minBy((tick) => tick.water);
  const maxPop = maxBy((tick) => tick.population);
  const minStaffed = minBy((tick) => tick.staffed);
  const maxStaffed = maxBy((tick) => tick.staffed);
  console.log(`\nSur ${String(ticks.length)} ticks (t${String(first.tick)} → t${String(lastTick.tick)})`);
  console.log(
    `  bouches : ${String(first.population)} → max ${String(maxPop.population)} (t${String(maxPop.tick)}) · lits max ${String(maxPop.housing)}`,
  );
  console.log(
    `  satisfaction : min ${String(minSat.satisfaction)} % (t${String(minSat.tick)}) · ` +
      `ticks < 50 % : ${String(count((tick) => tick.satisfaction < 50))} · ` +
      `ticks à 100 % : ${String(count((tick) => tick.satisfaction >= 100))}`,
  );
  console.log(
    `  nourriture : min ${String(minFood.food)} (t${String(minFood.tick)}) · ` +
      `ticks à 0 : ${String(count((tick) => tick.food <= 0))} · ` +
      `au plafond (${String(lastTick.foodCap)}) : ${String(count((tick) => tick.food >= tick.foodCap))} ticks`,
  );
  console.log(
    `  eau : min ${String(minWater.water)} (t${String(minWater.tick)}) · ` +
      `ticks à 0 : ${String(count((tick) => tick.water <= 0))} · ` +
      `au plafond (${String(lastTick.waterCap)}) : ${String(count((tick) => tick.water >= tick.waterCap))} ticks`,
  );
  console.log(
    `  postes staffés : ${String(minStaffed.staffed)} (t${String(minStaffed.tick)}) → ${String(maxStaffed.staffed)}`,
  );
  console.log(
    `  croissance gelée (bouches = lits) : ${String(count((tick) => tick.population >= tick.housing))} ticks`,
  );
}

export function run(argv: string[]): number {
  const numberFlag = (name: string, fallback: number): number => {
    const flag = argv.indexOf(name);
    const value = flag >= 0 && argv[flag + 1] ? Number(argv[flag + 1]) : fallback;
    if (!Number.isInteger(value) || value <= 0) throw new Error(`${name} needs a positive integer`);
    return value;
  };
  const ticks = numberFlag("--ticks", DEFAULT_TICKS);
  const housingCap = numberFlag("--housing", DEFAULT_HOUSING_CAP);
  const holdAge1 = argv.includes("--hold-age1");
  const report = playAge1(ticks, { holdAge1, housingCap });
  if (argv.includes("--json")) console.log(JSON.stringify(report, null, 2));
  else printReport(report, holdAge1);
  return 0;
}
