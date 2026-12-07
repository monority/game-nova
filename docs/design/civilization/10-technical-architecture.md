# 10 — Architecture technique et compatibilité

Statut : **PROPOSITION TECHNIQUE**, contrainte par les ADR existants
(ADR-001 à 007, 015, 016) et par l'état réel du code au HEAD `7fbddad`. Aucune
ligne de `src/` n'est modifiée par ce document.

## 1. Principes non négociables

1. **Un seul état canonique** (`GameState`), sérialisable, sans objet de rendu
   ni d'UI.
2. **Tick fixe et déterministe** (ADR-002) ; l'ordre des phases fait partie du
   contrat.
3. **Simulation indépendante du rendu** (ADR-001).
4. **Population et logistique agrégées** (ADR-003, ADR-004).
5. **Persistance versionnée** avec migrations explicites (ADR-006).
6. **Pas d'abstraction prématurée** : les registres de contenu sont des
   données typées, pas un moteur générique.
7. **Une seule source par chiffre** : l'UI lit les queries, elle ne recalcule
   pas les lois.

## 2. État actuel vérifié (FAIT)

| Élément | Réalité | Contrainte pour la cible |
| --- | --- | --- |
| `GameState` | objet plat, `ResourceStock` à 7 clés | étendre sans casser la forme |
| `BuildingDefinition` | record de 10 types, `requiredAge?` écrit (atelier, âge 2) | ajouter des champs optionnels |
| `TechDefinition` | 9 définitions dont 8 livrées, 5 effets additifs, `shipped?` | ajouter prérequis et déblocages |
| `AGE_MILESTONES` | record d'âges 1–3, dimensions fermées | remplacer par des conditions typées |
| Tick | 11 phases documentées dans `tick.ts` | ajouter des phases sans réordonner |
| Sauvegarde | `SAVE_VERSION = 26`, migration depuis 13 | tout nouveau champ arrive optionnel, lu avec un défaut |
| Staffing | glouton, `jobCapacity = 1`, ordre ferme/puits/reste | ajouter demande et hystérésis |
| Commerce | plancher de présence, pas de marché | nouveau module, pas une réparation |

## 3. Carte des modules

```text
src/content/
  resources.ts      nouveau : registre des ressources
  recipes.ts        nouveau : recettes (entrées/sorties/ticks)
  buildings.ts      étendu : âge, techno, secteur, recettes, upgrade
  techs.ts          étendu : prérequis, matériaux, durée, déblocages
  ages.ts           nouveau : définitions d'âges, portes, paliers
  markets.ts        nouveau : marchés, prix de référence, connexions
  progression.ts    remplacé à terme par ages.ts

src/domain/
  resource/         étendu : stock typé, ajout/retrait par ResourceId
  production/       étendu : moteur de recettes, extraction inchangée
  building/         étendu : définitions lues, upgrade, centre
  jobs/             étendu : demande par secteur, hystérésis
  market/           nouveau : prix, clearing, transport
  progression/      étendu : évaluation des portes, latchs
  simulation/       étendu : phases marché + recherche

src/application/
  queries/          étendu : prix, demande, capacité, raisons
  persistence/      étendu : v25, migration, marchés, latchs
```

**Règle de dépendance.** `content` ne dépend que de types ; `domain` peut
importer `content` ; `application` orchestre ; `app/ui` et `renderer` lisent
l'application. Aucun import de `domain` depuis `content` (sauf types), aucun
import de `three` ou du DOM dans `domain`.

## 4. Modèles de données proposés

### 4.1 Ressources

```ts
export const RESOURCE_DEFINITIONS = {
  food:   { name: "Food",   category: "food",   age: 1, storage: "perishable" },
  grain:  { name: "Grain",  category: "food",   age: 2, storage: "perishable" },
  // ...
} as const;

export type ResourceId = keyof typeof RESOURCE_DEFINITIONS;
export type ResourceStock = { [K in ResourceId]: number };
```

**Compatibilité.** `ResourceStock` garde les clés existantes (`food`, `water`,
`money`, `wood`, `stone`, `planks`, `tools`) ; les nouvelles clés sont ajoutées
avec `0` à la migration. Aucune clé n'est renommée.

**Énergie.** `electricity` n'est pas dans `ResourceStock` : c'est une capacité
calculée (`powerCapacity`, `powerDemand`), stockée nulle part.

### 4.2 Bâtiments

```ts
export interface BuildingDefinition {
  type: BuildingType;
  displayName: string;
  requiredAge?: number;          // désormais renseigné
  requiredTechs?: TechId[];      // nouveau
  sector: Sector;                // nouveau
  recipeIds?: RecipeId[];        // nouveau
  upgradeOf?: BuildingType;      // nouveau
  constructionTicks: number;
  moneyCost: number;
  plankCost: number;
  stoneCost: number;
  waterCost: number;
  jobCapacity: number;
  housingCapacity: number;
}
```

**Décision.** `requiredAge` reste, mais il est **renseigné** : le code mort
T9 du Step140 devient vivant. Un bâtiment sans âge est un bâtiment de l'âge 1.

### 4.3 Technologies

```ts
export type TechUnlock =
  | { kind: "building"; building: BuildingType }
  | { kind: "recipe"; recipe: RecipeId }
  | { kind: "resource"; resource: ResourceId }
  | { kind: "policy"; policy: PolicyId }
  | { kind: "capacity"; capacity: CapacityId; amount: number }
  | { kind: "modifier"; modifier: ModifierId; amount: number };

export interface TechDefinition {
  id: TechId;
  displayName: string;
  age: number;
  prerequisites: TechId[];
  materialCost?: Partial<Record<ResourceId, number>>;
  moneyCost: number;
  durationTicks: number;
  requiresBuilding?: BuildingType;
  unlocks: TechUnlock[];
}
```

**Compatibilité.** Les 8 identifiants livrés sont conservés ; leur `age` peut
augmenter, leurs effets restent lus par `techLevel()` tant que la migration
n'a pas lieu. `wellShafts` reste `shipped: false`.

### 4.4 Recettes

```ts
export interface RecipeDefinition {
  id: RecipeId;
  buildingType: BuildingType;
  inputs: Partial<Record<ResourceId, number>>;
  outputs: Partial<Record<ResourceId, number>>;
  ticks: number;
  workers: number;
  tech?: TechId;
  priority: "survival" | "enabler" | "transformation";
}
```

**Décision.** Les recettes sont des **données**, exécutées par un moteur
unique. Le build actuel a des fonctions codées (`produceWood`,
`producePlanks`) ; la cible les conserve comme première implémentation et
migre chaîne par chaîne, sans réécriture globale.

### 4.5 Âges et portes

```ts
export interface AgeDefinition {
  index: number;
  id: AgeId;
  displayName: string;
  centerStage: CenterStage;
  marketStage: 0 | 1 | 2 | 3 | 4;
  gates: MilestoneCondition[];
  softObjectives: MilestoneCondition[];
}

export type MilestoneCondition =
  | { kind: "tech"; tech: TechId }
  | { kind: "building"; building: BuildingType; count: number }
  | { kind: "population"; min: number }
  | { kind: "stock"; resource: ResourceId; min: number }
  | { kind: "capacity"; capacity: "housing" | "power" | "logistics"; min: number }
  | { kind: "foodReached"; min: number }; // latch D3
```

Chaque condition est **évaluée depuis l'état canonique** ; aucune n'est
stockée, sauf le latch `foodReached` (un booléen par âge, persisté).

### 4.6 Marché

```ts
export interface GoodState {
  stock: number;
  priceCenti: number;      // entier, centi-pièces
  referenceCenti: number;  // entier
  lastDemand: number;
  lastSupply: number;
  updatedTick: number;
}

export interface MarketState {
  id: MarketId;
  goods: Partial<Record<ResourceId, GoodState>>;
  connected: MarketId[];
}
```

`GameState.markets: Record<MarketId, MarketState>` est **canonique** ;
`demand` et `supply` sont **dérivées** et ne sont pas sauvegardées (elles sont
recalculées au chargement).

### 4.7 Main-d'œuvre

```ts
export interface AllocationHold {
  sector: Sector;
  ticksAtDeficit: number;
}

// GameState
allocationHold: Record<Sector, AllocationHold>;
```

`staffed` reste dérivé chaque tick ; seuls les verrous d'hystérésis sont
persistés, pour ne pas réinitialiser la stabilité au chargement.

## 5. Ordre du tick (proposition)

L'ordre actuel (FAIT, `tick.ts`) est conservé. Les phases nouvelles s'insèrent
sans déplacer les existantes.

| # | Phase | Changement |
| --- | --- | --- |
| 1 | construction | inchangé |
| 2 | food / water production | lit la demande de main-d'œuvre |
| 3 | wood / stone extraction | inchangé |
| 4 | recettes de transformation | généralise `producePlanks`, garde les anciennes |
| 5a | conservation alimentaire | inchangé |
| 5b | consommation | inchangé |
| 6 | clamp stockage | inchangé |
| 7 | population + crise hydrique | ajoute le test de capacité D2 |
| 8 | environnement | inchangé |
| 9 | **marché** (tous les 5 ticks) | nouveau, no-op si aucun marché |
| 10 | affectation | nouvelle demande/hystérésis |
| 11 | revenus / entretien | ajoute les lignes de marché |
| 12 | événements | inchangé |
| 13 | **recherche** (progression) | nouveau : avance les projets |

**Règle.** Une phase nouvelle est **inerte** quand son système n'existe pas
(âge < 3 pour le marché, aucune recherche en cours). Les lignes de référence
des trois âges livrés doivent rester identiques tant que les nouveaux systèmes
sont désactivés.

## 6. Déterminisme

1. **Entiers.** Prix en centi-pièces ; stocks, coûts et rendements entiers.
2. **Ordre total.** Toute itération sur un record est triée par clé (id, puis
   `y`, `x`), jamais par ordre d'insertion.
3. **Aucun aléatoire.** Le marché, l'affectation et les portes n'utilisent pas
   `Math.random` ; les événements restent semés (ADR-007).
4. **Pas d'horloge murale.** Le tick est la seule horloge.
5. **Recalcul au chargement.** Les valeurs dérivées ne sont pas sauvegardées ;
   les latches le sont.
6. **Test de rejeu.** Même graine + mêmes commandes ⇒ état profondément égal
   (le harnais existant le vérifie déjà).

## 7. Persistance et migration

### 7.1 Version cible

`SAVE_VERSION = 26`, migration depuis 13 via la chaîne existante. Toute
version suivante suit la même règle : un champ ajouté est optionnel, lu avec un
défaut qui préserve la valeur que la colonie avait, et n'ajoute pas d'étape.

### 7.2 Champs ajoutés

| Champ | Type | Défaut à la migration |
| --- | --- | --- |
| `resources` | `ResourceStock` étendu | clés nouvelles = 0 |
| `markets` | `Record<MarketId, MarketState>` | marchés vides, prix de référence |
| `research` | `{ techId, ticksLeft }?` | absent |
| `allocationHold` | record | 0 pour chaque secteur |
| `centerStage` | entier 1–6 | déduit de l'âge |
| `milestoneLatch` | `{ food30Armed: boolean }` | `food30Armed = false` |
| `road.level` | 1–3 (optionnel) | 1 |

### 7.3 Migration 24 → 25

```text
1. Lire la sauvegarde v24.
2. Ajouter les clés de ressources manquantes à 0.
3. Conserver l'âge (1–3) et les technologies ; appliquer les alias d'identifiants.
4. Déduire le palier du centre de l'âge.
5. Initialiser les marchés au palier de l'âge (0–1) et les prix de référence.
6. Initialiser les verrous à 0.
7. Ne rien détruire : aucune ressource, aucun bâtiment, aucune technologie.
8. Écrire la version 25.
```

**Règle d'or.** Une migration ne perd jamais de progression. Si un champ est
inconnu, il est conservé ou ignoré explicitement, jamais écrasé.

### 7.4 Compatibilité des identifiants

- Les identifiants de technologie existants sont conservés.
- Les identifiants de ressource existants sont conservés.
- Les identifiants de bâtiment existants sont conservés.
- Tout renommage passe par une table d'alias (`LEGACY_TECH_ALIASES`).
- Un test de migration charge une sauvegarde v24 réelle et vérifie l'égalité
  des stocks, bâtiments, technologies et population.

## 8. Performance

| Poste | Coût attendu | Mesure requise |
| --- | --- | --- |
| Recettes | O(bâtiments) par tick | tick à 200 bâtiments |
| Marché | 45 biens × 6 marchés / 5 ticks | < 0,1 ms/tick |
| Affectation | O(postes) | < 0,1 ms/tick |
| Portes | O(conditions) à la lecture | négligeable |
| Sauvegarde | +~30 Ko JSON | < 10 ms |

**Budget.** Le tick doit rester sous **2 ms** à 200 bâtiments (référence
actuelle : 0,156 ms à 136 bâtiments, FAIT Step103). Aucune optimisation avant
mesure (règle P14 du contrat).

## 9. Tests

| Niveau | Test | Critère |
| --- | --- | --- |
| Unitaire | recette | conservation entrées/sorties, pas de perte |
| Unitaire | prix | bornes, déterminisme, pas de flottant |
| Unitaire | affectation | pas d'oscillation sur 1 000 ticks |
| Unitaire | portes | chaque âge atteignable, refus explicite |
| Unitaire | food30 | latch armé par le manque, pas offert au boot |
| Intégration | sauvegarde | aller-retour v25 égal |
| Intégration | migration | v24 → v25 sans perte |
| Intégration | rejeu | même graine, même état |
| Bench | 200 bâtiments | tick < 2 ms |
| UI | inspecteur | chaque poste non staffé a une raison |

## 10. Risques techniques

1. **Explosion du modèle.** 46 ressources × recettes × bâtiments peut devenir
   illisible et lent. Parade : introduction par âge, registres typés, tests de
   charge.
2. **Migration.** Une sauvegarde v24 doit rester jouable. Parade : migration
   explicite, test de fixture, aucune perte.
3. **Double source.** Le marché et la production peuvent calculer la même
   demande. Parade : une seule fonction de demande, lue par les deux.
4. **Ordre des phases.** Déplacer une phase change tous les journaux de bench.
   Parade : phases nouvelles inertes, tests de non-régression.
5. **Identifiants instables.** Un renommage casse les sauvegardes. Parade :
   alias, jamais de suppression silencieuse.
6. **Performance.** 46 ressources à chaque tick. Parade : calculs par lot,
   intervalle de marché, mesure avant optimisation.

## 11. Ce qui n'est pas proposé

- Pas de Web Worker, WASM, ECS ou base de données : aucune mesure ne le
  justifie.
- Pas de moteur de contenu générique (script, DSL) : des registres typés
  suffisent.
- Pas de seconde simulation pour le commerce : le marché lit le même état.
- Pas de réécriture globale : migration chaîne par chaîne, fonction par
  fonction.

## 12. Points à arbitrer

- **Q1.** La recherche doit-elle être **instantanée** (comme aujourd'hui) ou
  **projet à durée** ? Le dossier recommande le projet à partir de l'âge 4.
- **Q2.** Les recettes doivent-elles être **par lot** ou par tick ? Le dossier
  recommande le lot pour les transformations, le tick pour l'extraction.
- **Q3.** Les prix doivent-ils être **par marché** (recommandé) ou globaux ?
- **Q4.** Les ports et marchés doivent-ils être **connectés par route** ou par
  un graphe abstrait ? Le dossier recommande le graphe de routes existant.
- **Q5.** La migration doit-elle accepter les sauvegardes **antérieures à
  v24** ? Le dossier recommande de conserver la chaîne existante (13–24) et
  d'ajouter 24 → 25.
