import type { GameState } from "@/domain/simulation/state.js";
import type { Building } from "@/domain/building/building.js";
import { currentSeason } from "@/domain/season/season.js";
import { isActive } from "./building.js";
import { isAdjacentToCells } from "@/domain/network/network.js";
import { villageAccessCells } from "@/domain/jobs/jobs.access.js";
import { BUILDING_DEFINITIONS } from "@/content/buildings.js";
import {
  HOUSES_PER_CARRIER,
  HOUSE_CHEST_WOOD_BY_AGE,
  POPULATION_PER_CARRIER,
  WOOD_PER_CARRIER_PER_TICK,
} from "@/content/heating.js";

/**
 * Le chauffage au bois, par MAISON (Step176) — une loi pure, un coffre par
 * foyer.
 *
 * Step173 avait donné aux maisons un feu global : une facture de saison, prise
 * dans la pile commune. Step175 a mesuré ce que la règle valait encore (le feu
 * prenait au plus la moitié de la pile) et Step176 en change la NATURE sur la
 * demande du propriétaire : « un inventaire, une sorte de coffre par maison qui
 * stocke un peu les éléments pour le foyer ».
 *
 * Ce que ça change, et pourquoi ce n'est pas un habillage :
 *
 * 1. **Le bois qui n'est pas dans la maison ne la chauffe pas.** La pile
 *    centrale n'est plus un radiateur : c'est un magasin, et il faut des
 *    porteurs pour l'acheminer. La décision du joueur existe enfin — le bois
 *    gardé pour les planches n'est pas du bois de chauffage.
 * 2. **Les porteurs coûtent des bras.** Ils sont pris sur la population avant
 *    le staffage des postes (`carrierCount`, lu par `jobs.ts`) : une colonie
 *    qui livre beaucoup travaille un peu moins. La livraison n'est ni gratuite
 *    ni instantanée : `WOOD_PER_CARRIER_PER_TICK` par porteur.
 * 3. **Chaque maison brûle UNE bûche à son tour.** Le taux de la saison
 *    (0,25 / maison / tick) est un rythme, pas une fraction : une maison qui
 *    brûle un quart de bûche n'existe pas, mais quatre maisons qui brûlent
 *    chacune une bûche tous les quatre ticks, oui. Le rang de la maison décale
 *    sa phase (`(tick + rang) % période`), donc la facture par tick reste
 *    lisse au lieu de tomber en bloc une fois sur quatre.
 * 4. **Aucune punition.** Une maison froide ne perd rien : elle ne donne pas le
 *    bonus de satisfaction (Step176). Le feu reste un coût matériel.
 *
 * Rien de tout cela n'écrit dans `GameState` : le coffre est un champ du
 * BÂTIMENT, la livraison déplace de la pile vers ce champ, le feu le vide.
 */

/** Ce que le feu a demandé, pris et couvert ce tick. */
interface HeatingBurn {
  /** Maisons actives. */
  houses: number;
  /** Bûches que la saison réclame CE tick (les maisons dont c'est le tour). */
  demand: number;
  /** Bûches réellement prises dans les coffres. */
  burned: number;
  /**
   * Part des demandes couvertes ce tick — une INFORMATION pour l'écran et les
   * bancs, jamais lue par la jauge de satisfaction (qui lit `heatingWarmth`).
   * `null` quand la saison ne demande aucun feu.
   */
  warmth: number | null;
}

/** Ce que la livraison a déplacé ce tick. */
interface DeliveryRun {
  /** Porteurs détachés ce tick. */
  carriers: number;
  /** Bûches déplacées de la pile vers les coffres. */
  delivered: number;
  /** Maisons servies (au moins une bûche). */
  houses: number;
}

/** Les maisons actives, en ordre canonique (id) : la phase s'y lit sans
 *  dépendre de l'ordre d'insertion du dictionnaire. */
function activeHouses(state: GameState): Building[] {
  return Object.values(state.buildings)
    .filter((building) => building.type === "residence" && isActive(building))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/**
 * Le coffre d'une maison à l'âge courant. La table est indexée par âge, bornée
 * aux deux extrémités : un âge 0 (sauvegarde ancienne) lit le premier palier,
 * un âge futur lit le dernier au lieu de `undefined`.
 */
export function houseChestCapacity(state: GameState): number {
  const last = HOUSE_CHEST_WOOD_BY_AGE.length - 1;
  const index = Math.min(Math.max(0, state.age - 1), last);
  return HOUSE_CHEST_WOOD_BY_AGE[index] ?? 0;
}

/** Le taux de la saison courante, bûches par maison et par tick. */
function heatingRate(state: GameState): number {
  return currentSeason(state).heatingWoodPerHousePerTick;
}

/**
 * Ticks entre deux bûches d'une même maison (4 pour le taux d'hiver 0,25).
 * Zéro quand la saison ne demande pas de feu : aucune période à définir.
 */
function heatingTickPeriod(state: GameState): number {
  const rate = heatingRate(state);
  return rate > 0 ? Math.max(1, Math.round(1 / rate)) : 0;
}

/** La maison de rang `rank` brûle-t-elle ce tick ? (déterministe) */
function burnsThisTick(state: GameState, rank: number, period: number): boolean {
  return period > 0 && (state.tick + rank) % period === 0;
}

/** Bûches que la saison réclame CE tick : les maisons dont c'est le tour. */
export function heatingDemand(state: GameState): number {
  const period = heatingTickPeriod(state);
  if (period === 0) return 0;
  let demand = 0;
  const houses = activeHouses(state);
  for (let rank = 0; rank < houses.length; rank += 1) {
    if (burnsThisTick(state, rank, period)) demand += 1;
  }
  return demand;
}

/**
 * Mains que les postes du village peuvent employer — la capacité, pas
 * l'affectation : tout poste actif et relié à une route prend un bras.
 *
 * C'est la borne du portage : on ne détache un porteur que parmi les bras dont
 * les postes n'ont PAS besoin. « Les habitants travaillent, donc ils ne peuvent
 * pas acheminer » (propriétaire) : la charrette ne prend jamais le dernier bras
 * d'une ferme, elle prend celui qui reste.
 */
function postedHands(state: GameState): number {
  const roadCells = villageAccessCells(state);
  let hands = 0;
  for (const building of Object.values(state.buildings)) {
    if (!isActive(building)) continue;
    const capacity = BUILDING_DEFINITIONS[building.type].jobCapacity;
    if (capacity > 0 && isAdjacentToCells(roadCells, building.x, building.y)) {
      hands += capacity;
    }
  }
  return hands;
}

/**
 * Le nombre de porteurs que la colonie détache — « en fonction du besoin ».
 *
 * Trois bornes, dans cet ordre : le bâti (un porteur pour quatre maisons), les
 * bras LIBRES (population moins les postes), et le sixième de la population au
 * plus — un porteur reste une exception, pas un métier. Zéro quand il n'y a
 * rien à faire : pas de maison, pas de stock, tous les coffres pleins, ou hors
 * de la saison du portage.
 */
export function carrierCount(state: GameState): number {
  const houses = activeHouses(state);
  if (houses.length === 0) return 0;
  if (!hasDeliveryWork(state, houses)) return 0;
  if (state.population === 0) return 0;
  const free = Math.max(0, state.population - postedHands(state));
  if (free === 0) return 0;
  const want = Math.ceil(houses.length / HOUSES_PER_CARRIER);
  const share = Math.max(1, Math.floor(state.population / POPULATION_PER_CARRIER));
  return Math.max(0, Math.min(want, free, share));
}

/**
 * La saison du portage : l'AUTOMNE seulement.
 *
 * Step176, mesuré : rentrer du bois en été est un geste gratuit qui priverait
 * les fermes d'un bras pour une réserve que rien ne menace ; le rentrer en
 * hiver brûlait la production du tick au lieu de la laisser aux planches. Un
 * coffre plein (8 bûches) tient l'hiver entier, donc l'automne suffit : il
 * rentre, l'hiver brûle, et le printemps retrouve tous ses bras.
 */
function haulingSeason(state: GameState): boolean {
  return currentSeason(state).id === "autumn";
}

/** Y a-t-il une bûche à rentrer quelque part, et de quoi la prendre ? */
function hasDeliveryWork(state: GameState, houses: Building[]): boolean {
  if (!haulingSeason(state)) return false;
  if (Math.floor(state.resources.wood) < 1) return false;
  const capacity = houseChestCapacity(state);
  return houses.some((house) => house.wood < capacity);
}

/**
 * Les maisons qu'un porteur peut atteindre : celles que le réseau de routes
 * touche, la même règle que le staffage d'un poste (`villageAccessCells`).
 * Une maison hors réseau n'est pas desservie — le prix de l'isolement, et ce
 * qui donne aux routes un second usage.
 */
function reachableHouses(state: GameState, houses: Building[]): Building[] {
  const roadCells = villageAccessCells(state);
  return houses.filter((house) => isAdjacentToCells(roadCells, house.x, house.y));
}

/**
 * Phase de livraison : les porteurs versent la pile dans les coffres, la
 * maison la plus vide d'abord (à égalité, l'ordre canonique).
 *
 * Appelée AVANT le feu : une maison livrée ce tick peut brûler ce tick. Elle
 * ne crée ni ne détruit de bois — elle déplace.
 */
export function deliverWood(state: GameState): DeliveryRun {
  const carriers = carrierCount(state);
  if (carriers === 0) return { carriers: 0, delivered: 0, houses: 0 };
  const capacity = houseChestCapacity(state);
  const targets = reachableHouses(state, activeHouses(state))
    .filter((house) => house.wood < capacity)
    .sort((a, b) => a.wood - b.wood || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  let budget = carriers * WOOD_PER_CARRIER_PER_TICK;
  let delivered = 0;
  let served = 0;
  for (const house of targets) {
    const take = Math.min(capacity - house.wood, budget, Math.floor(state.resources.wood));
    if (take <= 0) break;
    house.wood += take;
    state.resources.wood -= take;
    budget -= take;
    delivered += take;
    served += 1;
  }
  return { carriers, delivered, houses: served };
}

/**
 * Prélève le bois du chauffage, maison par maison, dans SON coffre.
 *
 * Appelée par la phase de récolte APRÈS la coupe et la livraison, et AVANT les
 * ateliers : le feu passe avant l'industrie, comme la survie avant le
 * commerce. Une maison au coffre vide reste froide — et seule : sa voisine ne
 * la chauffe pas.
 */
export function burnHeatingWood(state: GameState): HeatingBurn {
  const houses = activeHouses(state);
  const period = heatingTickPeriod(state);
  if (period === 0 || houses.length === 0) {
    return { houses: houses.length, demand: 0, burned: 0, warmth: null };
  }
  let demand = 0;
  let burned = 0;
  for (let rank = 0; rank < houses.length; rank += 1) {
    if (!burnsThisTick(state, rank, period)) continue;
    demand += 1;
    const house = houses[rank];
    if (!house) continue;
    // A partial log is not a log: only a whole one burns (a hand-edited save
    // cannot put 0,3 bûche in a chest and have it count).
    if (house.wood >= 1) {
      house.wood -= 1;
      burned += 1;
    }
  }
  return { houses: houses.length, demand, burned, warmth: demand === 0 ? null : burned / demand };
}

/**
 * Part des maisons qui ont du bois dans leur coffre, ou `null` quand la saison
 * ne chauffe pas (été, printemps, automne).
 *
 * C'est la lecture de la jauge de satisfaction (Step176) : elle ne compte pas
 * les bûches qui ont brûlé CE tick — une maison qui a brûlé sa dernière bûche
 * est froide, une qui en a encore une est chaude. Le fait est lisible sur la
 * carte, pas dans une horloge de phase.
 */
export function heatingWarmth(state: GameState): number | null {
  if (heatingRate(state) === 0) return null;
  const houses = activeHouses(state);
  if (houses.length === 0) return null;
  const warm = houses.filter((house) => house.wood >= 1).length;
  return warm / houses.length;
}
