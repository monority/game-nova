import type { ColonyStats } from "@/application/queries/stats.js";
import { PLAYER_LABEL, PLAYER_TITLE } from "../../copy/player.js";
import { RESOURCE_GROUP } from "../../copy/resources.js";
import { createResourceItem } from "./resourceItem.js";
import { buildResourceBarView, type ResourceBarView } from "./resourceView.js";

/**
 * Le bandeau de ressources (Step178) : le haut de l'écran, visible dans les deux
 * vues. Il répond à la première question d'un joueur — « qu'est-ce que j'ai ? » —
 * avant les panneaux d'analyse, et il porte le bois avec son icône partout :
 * jamais « 3w », jamais un nombre nu.
 *
 * Les trois groupes sont séparés par un trait : matières, vivres, économie.
 * Le bandeau est un seul nœud permanent ; `update` ne réécrit que les valeurs
 * qui ont changé.
 */

interface ResourceBar {
  element: HTMLDivElement;
  update(stats: ColonyStats): void;
}

function group(label: string, kinds: HTMLDivElement[]): HTMLDivElement {
  const element = document.createElement("div");
  element.className = "nova-res-group";
  element.setAttribute("role", "group");
  element.setAttribute("aria-label", label);
  element.append(...kinds);
  return element;
}

function divider(): HTMLDivElement {
  const element = document.createElement("div");
  element.className = "nova-res-divider";
  element.setAttribute("aria-hidden", "true");
  return element;
}

export function createResourceBar(): ResourceBar {
  const element = document.createElement("div");
  element.id = "resources";
  element.className = "nova-resources";
  element.setAttribute("role", "group");
  element.setAttribute("aria-label", "Ressources de la colonie");

  const wood = createResourceItem("wood", PLAYER_LABEL.wood);
  const stone = createResourceItem("stone", PLAYER_LABEL.stone);
  const planks = createResourceItem("planks", PLAYER_LABEL.planks);
  const tools = createResourceItem("tools", PLAYER_LABEL.tools);
  const food = createResourceItem("food", PLAYER_LABEL.food);
  const water = createResourceItem("water", PLAYER_LABEL.water);
  const money = createResourceItem("money", PLAYER_LABEL.money);

  const season = document.createElement("div");
  season.className = "nova-res-season";
  season.title = PLAYER_TITLE.clock;

  element.append(
    group(RESOURCE_GROUP.materials, [wood.element, stone.element, planks.element, tools.element]),
    divider(),
    group(RESOURCE_GROUP.survival, [food.element, water.element]),
    divider(),
    group(RESOURCE_GROUP.economy, [money.element]),
    season,
  );

  function write(view: ResourceBarView): void {
    wood.set(view.wood);
    stone.set(view.stone);
    planks.set(view.planks);
    tools.set(view.tools);
    food.set(view.food);
    water.set(view.water);
    money.set(view.money);
    if (season.textContent !== view.season) season.textContent = view.season;
  }

  return {
    element,
    update(stats: ColonyStats): void {
      write(buildResourceBarView(stats));
    },
  };
}
