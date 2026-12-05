# 05 — Chaînes de production et recettes

Statut : **PROPOSITION**, contrainte par **D9 (validée)** : l'industrie évolue
de l'artisanat primitif vers des chaînes reliées aux ressources, technologies
et besoins. Le build livré n'a **qu'une** transformation (2 bois → 1 planche,
FAIT) ; la cible en propose une quarantaine, introduites par âge.

## 1. Modèle de recette

Une recette est une **donnée**, pas une fonction codée en dur :

```text
RecipeDefinition
  id            identifiant stable (camelCase)
  buildingType  bâtiment qui exécute la recette
  inputs        entrées entières, consommées au début du lot
  outputs       sorties entières, produites à la fin du lot
  ticks         durée du lot (>= 1)
  workers       bras nécessaires (0 ou 1 dans le modèle actuel)
  tech          technologie requise (optionnelle)
  priority      classe de priorité pour la main-d'œuvre
```

**Règles.**

1. **Entiers uniquement.** Un lot consomme et produit des quantités entières :
   pas de fraction, pas d'arrondi implicite. Les ratios sont portés par
   `ticks`, pas par des décimales.
2. **Un lot est atomique.** Si les entrées manquent au début du lot, rien n'est
   consommé et le bâtiment est « en attente d'intrant » (raison lisible).
3. **Une recette par bâtiment et par état.** Un four peut avoir deux recettes
   (poterie, briques) ; le joueur choisit, ou la priorité décide.
4. **Pas de recette sans usage.** Chaque sortie a au moins un consommateur
   (population, autre recette, construction, commerce).
5. **Pas de chaîne > 3 transformations.** Minerai → fer → acier = 3 ; au-delà,
   la chaîne est fusionnée ou refusée.

## 2. Ce que le build fait déjà (FAIT)

| Chaîne | Recette actuelle | Rythme | Limite |
| --- | --- | --- | --- |
| Bois | camp → `wood` | 2/tick, gisement fini | pas de transport, gisement adjacent |
| Pierre | carrière → `stone` | 2/tick, gisement fini | idem |
| Planches | 2 `wood` → 1 `plank` | 2/tick | une seule transformation |
| Outils | atelier → `tools` | lot de 4, réserve avant planches | usure à partir de l'âge 3 |
| Nourriture | ferme + centre → `food` | 2/ferme + 1 centre | pas de chaîne |
| Eau | puits → `water` | 2/puits | pas de chaîne |

La cible **conserve** ces lois comme premières recettes ; elle n'introduit pas
un second moteur. Les nouvelles recettes utilisent le même pipeline.

## 3. Vue d'ensemble des chaînes

```text
BOIS ──▶ planches ──▶ construction / meubles
  │
  └──▶ papier ──▶ livres ──▶ recherche

ARGILE ──▶ poterie ──▶ stockage / commerce
   └────▶ briques ──▶ construction

GRAIN ──▶ farine ──▶ pain ──▶ population
  └────▶ semence (non stockée)

LAINE ──▶ tissu ──▶ vêtements / biens
COTON ──▶ tissu
CUIR ──▶ vêtements / équipement

CUIVRE + ÉTAIN ──▶ bronze ──▶ outils / ornements
FER + CHARBON ──▶ fer ──▶ acier ──▶ rails / machines
CALCAIRE ──▶ chaux ──▶ béton
SABLE ──▶ verre ──▶ vitres / fioles
SABLE + CUIVRE + CHIMIE ──▶ électronique ──▶ automatisation

SEL + VIANDE/POISSON ──▶ conserves

CHARBON ──▶ électricité (flux)
PÉTROLE ──▶ chimie / carburant

CHIMIE ──▶ engrais ──▶ rendement agricole
FER/ACIER + OUTILS ──▶ machines ──▶ usines / automatisation
TISSU + CUIR + POTERIE ──▶ biens de consommation ──▶ satisfaction
VERRE + TISSU + BRONZE ──▶ biens de luxe ──▶ prestige / export
BIENS USAGÉS + MACHINES ──▶ matières recyclées ──▶ substitution
```

## 4. Catalogue des recettes

`T` = ticks par lot. `B` = bras. Les coûts de construction ne sont pas ici
(voir doc 06).

### 4.1 Survie et alimentation

| ID | Entrées | Bâtiment | T | Sorties | B | Techno | Usage |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `forage` | — | cabane de cueillette | 1 | `food` 2 | 1 | — | manger |
| `fishing` | — | cabane de pêche | 1 | `fish` 2 | 1 | `cordage` | manger, saler |
| `farmGrain` | — | ferme | 1 | `grain` 2 | 1 | `agriculture` | manger, moudre |
| `farmIrrigated` | `water` 1 | ferme irriguée | 2 | `grain` 5 | 1 | `irrigation` | rendement supérieur |
| `herdMilk` | `grain` 1 | enclos | 3 | `milk` 2, `hides` 1 | 1 | `animalHusbandry` | manger, cuir |
| `herdWool` | `grain` 1 | enclos | 4 | `wool` 2 | 1 | `animalHusbandry` | tissu |
| `millFlour` | `grain` 2 | moulin | 2 | `flour` 2 | 1 | `waterMill` | pain |
| `bakeBread` | `flour` 2 | boulangerie | 2 | `bread` 3 | 1 | `plough` | manger (satisfaction) |
| `saltMeat` | `meat` 2 + `salt` 1 | salaison | 3 | `preservedFood` 3 | 1 | `salting` | manger hors saison |
| `saltFish` | `fish` 2 + `salt` 1 | salaison | 3 | `preservedFood` 3 | 1 | `salting` | manger hors saison |

**Note.** `farmGrain` produit le `grain` qui alimente la chaîne ; le besoin
« Nourriture » peut aussi consommer directement `grain`, `fish`, `meat`,
`milk` ou `produce`. Le pain et les conserves sont des **biens de
satisfaction**, pas des substituts obligatoires.

### 4.2 Matériaux et construction

| ID | Entrées | Bâtiment | T | Sorties | B | Techno | Usage |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `sawPlanks` | `wood` 2 | atelier | 1 | `planks` 2 | 1 | `knapping` | construction |
| `firePottery` | `clay` 2 + `wood` 1 | four de potier | 3 | `pottery` 1 | 1 | `pottery` | stockage, commerce |
| `fireBricks` | `clay` 2 + `wood` 1 | four à briques | 3 | `bricks` 2 | 1 | `masonry` | construction |
| `smeltBronze` | `copperOre` 2 + `tinOre` 1 | atelier de bronze | 3 | `bronze` 1 | 1 | `bronzeWorking` | outils, ornements |
| `smeltIron` | `ironOre` 2 + `coal` 1 | fonderie | 3 | `iron` 1 | 1 | `ironWorking` | outils, acier |
| `makeSteel` | `iron` 2 + `coal` 2 | aciérie | 4 | `steel` 1 | 1 | `steel` | rails, machines |
| `makeGlass` | `sand` 2 + `coal` 1 | verrerie | 3 | `glass` 1 | 1 | `glassmaking` | vitres, fioles |
| `makeConcrete` | `limestone` 2 + `coal` 1 | bétonnière | 3 | `concrete` 2 | 1 | `concrete` | construction |
| `makeTools` | `bronze` 1 + `wood` 1 | atelier | 3 | `tools` 2 | 1 | `bronzeWorking` | entretien, construction |
| `makeToolsIron` | `iron` 1 + `wood` 1 | forge | 3 | `tools` 2 | 1 | `ironWorking` | entretien |

### 4.3 Textile, cuir et biens

| ID | Entrées | Bâtiment | T | Sorties | B | Techno | Usage |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `weaveCloth` | `wool` 2 | métier à tisser | 3 | `cloth` 1 | 1 | `weaving` | vêtements |
| `weaveCotton` | `cotton` 2 | métier à tisser | 2 | `cloth` 2 | 1 | `weaving` | vêtements de masse |
| `tanLeather` | `hides` 2 + `salt` 1 | tannerie | 3 | `leather` 1 | 1 | `animalHusbandry` | vêtements, équipement |
| `makeLuxury` | `glass` 1 + `cloth` 1 + `bronze` 1 | atelier | 5 | `luxuryGoods` 1 | 1 | `patronage` | prestige, export |

### 4.4 Savoir, chimie et industrie

| ID | Entrées | Bâtiment | T | Sorties | B | Techno | Usage |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `makePaper` | `wood` 2 + `water` 1 | papeterie | 4 | `paper` 2 | 1 | `paper` | livres |
| `printBooks` | `paper` 2 + `leather` 1 | imprimerie | 4 | `books` 2 | 1 | `printing` | recherche, culture |
| `makeChemicals` | `coal` 1 + `salt` 1 | laboratoire | 4 | `chemicals` 1 | 1 | `chemistry` | engrais, remèdes |
| `makeFertilizer` | `chemicals` 1 + `coal` 1 | usine d'engrais | 4 | `fertilizer` 2 | 1 | `fertilizers` | rendement agricole |
| `makeMachinery` | `steel` 1 + `tools` 1 | atelier mécanique | 5 | `machinery` 1 | 1 | `mechanics` | usines, transport |
| `makeElectronics` | `sand` 1 + `copperOre` 1 + `chemicals` 1 | usine d'électronique | 5 | `electronics` 1 | 1 | `computing` | automatisation |
| `makeGoods` | `cloth` 1 + `pottery` 1 | usine | 3 | `consumerGoods` 2 | 1 | `factorySystem` | satisfaction, export |
| `recycle` | `consumerGoods` 1 + `machinery` 1 | usine de recyclage | 6 | `recycledMaterials` 2 | 1 | `circularEconomy` | substitution |

### 4.5 Énergie et transport

| ID | Entrées | Bâtiment | T | Sorties | B | Techno | Usage |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `mineCoal` | — | mine de charbon | 1 | `coal` 2 | 1 | `coalPower` | énergie, acier |
| `pumpOil` | — | puits de pétrole | 2 | `oil` 2 | 1 | `combustionEngine` | chimie, carburant |
| `powerCoal` | `coal` 2 | centrale | 3 | `electricity` 4 (flux) | 1 | `electrification` | usines, données |
| `powerOil` | `oil` 2 | centrale | 3 | `electricity` 5 (flux) | 1 | `combustionEngine` | réseau |
| `powerRenewable` | — | parc renouvelable | 1 | `electricity` 2 (flux) | 0 | `renewableEnergy` | réseau propre |
| `breedHorses` | `grain` 2 | écurie | 5 | `horses` 1 | 1 | `horseCollar` | capacité de transport |

**Note sur l'électricité.** Les recettes `power*` ne remplissent pas un stock :
elles alimentent `powerCapacity` du tick. Le détail est dans
`04-resources.md` §3.2 et `07-economy-and-trade.md`.

## 5. Dépendances entre chaînes

| Chaîne | Dépend de | Est requise par |
| --- | --- | --- |
| planches | bois, atelier | construction, papier, machines |
| poterie | argile, four | stockage, biens, commerce |
| briques | argile, four | bâtiments civils, béton |
| bronze | cuivre, étain, atelier | outils, luxe, commerce |
| fer | minerai, charbon, fonderie | acier, machines, outils |
| acier | fer, charbon, aciérie | rails, machines, bâtiments |
| verre | sable, charbon | vitres, luxe, chimie |
| béton | calcaire, charbon | aqueduc, bâtiments de masse |
| tissu | laine/coton, métier | vêtements, biens, voiles |
| cuir | peaux, sel | vêtements, livres |
| farine/pain | grain, moulin, boulangerie | satisfaction, croissance |
| conserves | sel, viande/poisson | autonomie hors saison |
| papier/livres | bois, eau, imprimerie | recherche, culture |
| chimie | charbon, sel, laboratoire | engrais, électronique |
| engrais | chimie, charbon | rendement agricole |
| machines | acier, outils | usines, automatisation |
| électronique | sable, cuivre, chimie | automatisation, données |
| énergie | charbon/pétrole/renouvelable | usines, services, données |

**Réseau, pas cascade.** Une pénurie de charbon ne bloque pas seulement
l'électricité : elle remonte à l'acier, donc aux rails, donc au commerce. C'est
voulu, mais chaque dépendance doit être **visible** dans l'inspecteur et dans
les alertes (P1).

## 6. Rendements et ratios (provisoires)

| Chaîne | Ratio entrée → sortie | Lecture |
| --- | --- | --- |
| bois → planches | 2 → 2 (1/tick par atelier staffé, 2/tick dans le build) | conservation du build |
| argile → poterie | 2 + 1 bois → 1 | la poterie vaut plus que l'argile |
| cuivre + étain → bronze | 2 + 1 → 1 | l'étain est rare, donc coûteux |
| minerai + charbon → fer | 2 + 1 → 1 | le charbon entre dans le métal |
| fer + charbon → acier | 2 + 2 → 1 | l'acier est un investissement |
| grain → farine → pain | 2 → 2 → 3 | la transformation nourrit plus qu'elle ne coûte |
| laine → tissu | 2 → 1 | chaîne courte, valeur ajoutée |
| sable + cuivre + chimie → électronique | 1 + 1 + 1 → 1 | chaîne industrielle tardive |

Ces ratios sont **des points de départ**, pas des mesures. Ils seront calibrés
sur les lignes de référence et le bench (phase H).

## 7. Chaîne de référence du début de partie

La chaîne qui doit rester accessible à l'âge 1–2, et qui sert de test de
non-régression :

```text
camp de bûcherons → bois → atelier → planches → construction
                                   └→ outils (avec bronze/fer plus tard)
```

**Critère.** Une colonie de l'âge 1 doit pouvoir produire des planches et des
outils avec **au moins un** atelier staffé, sans dépendre d'une technologie
d'âge 3. C'est le minimum vital de l'industrie artisanale (D9).

## 8. Ce que le joueur doit pouvoir lire

Pour chaque chaîne, l'interface doit montrer :

- les **entrées** et leur stock ;
- la **sortie** et son rythme ;
- le **bâtiment** et son état (staffé, en attente d'intrant, en attente de bras) ;
- la **technologie** qui l'a débloquée ;
- le **débouché** (qui consomme la sortie) ;
- la **dépendance amont** qui manque, le cas échéant.

Un bâtiment qui ne produit pas doit toujours dire **pourquoi** : c'est la
traduction de P1 et du constat Step140 (chaîne vivante mais sans mode d'emploi).

## 9. Points à arbitrer

- **Q1.** Les recettes doivent-elles être **par lot** (recommandé) ou par tick
  comme le build actuel ? Le lot simplifie les ratios entiers mais change le
  rythme de production.
- **Q2.** Faut-il un **choix de recette** par bâtiment (poterie vs briques) ou
  des bâtiments distincts ? Le dossier recommande le choix pour les fours, des
  bâtiments distincts pour les chaînes lourdes.
- **Q3.** La chaîne `grain → farine → pain` doit-elle être **obligatoire** pour
  la nourriture, ou le grain consommable directement ? Le dossier recommande
  consommable directement, le pain étant un bonus de satisfaction.
- **Q4.** Les recettes doivent-elles être **débloquées par technologie** ou par
  bâtiment ? Le dossier recommande les deux : la technologie débloque le
  bâtiment, le bâtiment porte la recette.
