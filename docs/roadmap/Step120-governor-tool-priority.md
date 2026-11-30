# Step120 — Le gouverneur anticipe et protège la réserve d'outils (pas C du plan, côté joueur)

Statut : politique élue par la mesure, validée, **non commitée**. Aucune règle de simulation, aucun
rendement, aucun prix, aucun seuil, aucune constante de jeu, aucune sauvegarde ne bouge : le
changement vit dans `tests/` (le joueur scripté) et se déclenche par un argument explicite.
Date : 27 novembre 2026.
Voir : `PLAN-corrections-2026-11-27.md` (pas C), `Step119-tool-reserve-visibility.md` (la loi rendue
lisible), `Step118-camp-cap-measurement.md` (le verrou mesuré à `campCap ≥ 2`),
`Step115-reference-order.md` (la posture de référence), `docs/rebalance/v0.1/decisions/D7-tools-wear.md`
(la loi D7).

---

## 1. État initial du gouverneur

Le joueur scripté est `tests/selfplay.governor.ts`. Ses décisions vivent dans deux mécanismes, et
dans deux seulement :

| Mécanisme | Ce qu'il décide | Ce qu'il lisait avant l'étape |
|---|---|---|
| `manageMothballs(state, tuning)` | bande d'eau des ateliers, bande de triage des bûcherons/carrières, bande des puits, bande des parcs, nombre de fermes actives (réserve de nourriture) | eau, nourriture, pollution, population, `planFoodReserve`, stocks bois/planches/**outils** (`shortsInputs`, seuil `pop`) |
| `playGame` (liste de priorités + `upgradeCheapestResidence`) | construction, recherche, embauche indirecte, **palier de maison** | argent, planches, pierre, places, âge, `validateResidenceUpgrade` |

Autrement dit le gouverneur connaissait l'existence des outils par un seul seuil (`tools < pop`,
Step107) et **ne lisait jamais** :

- la taille de la prochaine facture (`toolReserveTarget`) ;
- son échéance (`ticksUntilToolBill`) ;
- le nombre de postes qui allaient se reposer (le déficit) ;
- la capacité réelle de fabrication d'outils (ateliers staffés qui ont du bois) ;
- la dépense secondaire qui prend des outils sur le même stock (le palier 3 d'une maison, 2 outils).

Les données existaient pourtant toutes : ce sont celles que Step119 publie dans le panneau. Le
harnais ne les lisait pas, et `campCap = 1` le lui permettait — c'est exactement ce que Step118 a
mesuré en poussant à 2.

## 2. Cause précise du problème

Deux défauts distincts, tous les deux dans des décisions **existantes**.

### 2.1 La bande d'eau des ateliers est un piège à sens unique

```ts
// avant Step120 (inchangé pour `shipped`)
if (water < pop)                    → met TOUS les ateliers au repos ;
else if (water > pop * 2 || ...)    → les réveille.
```

Or les ateliers sont la **seule** source d'outils (`producePlanks` : réserve d'abord, 4 outils par
lot). Une fois la facture impayée, elle repose des puits (Step119 §4 : fermes et puits paient comme
les autres), la production d'eau saute un tick sur vingt, `water < pop` s'installe, et les ateliers
ne se réveillent plus avant `water > 2 × pop` — seuil qu'une colonie vivant à l'équilibre n'atteint
jamais (c'est le constat Step085, déjà écrit dans le code). Le verrou est donc :

```text
pas d'outils → facture impayée → puits au repos → eau < population
→ ateliers au repos → pas d'outils → …
```

Step118 l'a mesuré à `campCap = 2` sur `base` : 39 postes au repos à chaque tick de facture,
`tools` à 0, eau 0 ↔ 20 pour 48 habitants, les quatre ateliers finissant en `active: false`. Le
même mécanisme se produit à `campCap = 1` sur certaines postures du banc — voir §7.3.

### 2.2 Le palier 3 dépense la réserve sans la regarder

`upgradeCheapestResidence` achète le palier au premier fer à cheval venu : `validateResidenceUpgrade`
vérifie seulement que le stock couvre les 2 outils, pas que la **facture** qui tombe dans deux ticks
pourra encore être payée. Un achat la veille de la facture repose donc des postes — et parmi eux des
puits.

Aucune de ces deux causes n'est une règle fausse : ce sont deux décisions du joueur prises sans lire
un fait que le jeu publiait déjà.

## 3. Politique choisie et justification

### 3.1 La lecture (aucune recette parallèle)

```ts
readToolReserve(state) → { bill, eta, stock, short, capacity, urgent }
```

| Champ | Source |
|---|---|
| `bill` | `toolReserveTarget(state)` — le même entier que le panneau (`toolBill`) |
| `eta` | `ticksUntilToolBill(state)` — la même échéance que le panneau |
| `stock` | `state.resources.tools` |
| `short` | `max(0, bill − floor(stock))` — par la loi, aussi le nombre de postes qui se reposeraient |
| `capacity` | `transformingWorkshops(state).length × TOOLS_PER_WORKSHOP_BATCH`, plafonné par `short` — les ateliers qui ont vraiment un lot de bois, un worker et une route |
| `urgent` | `short > 0 && eta ≤ TOOL_RESERVE_LEAD_TICKS` (3) |

Fonction **pure** : elle lit l'état, n'écrit rien, ne tire aucun nombre aléatoire. `bill` vaut 0 tant
que la loi est éteinte (drapeau ou âge < 3), donc la politique est **inerte aux âges 1 et 2** —
épinglé par un test.

Pourquoi 3 ticks : la facture est prélevée au **début** du tick multiple de 20, la production
d'ateliers vient après. Une facture à `eta` ticks laisse donc `eta − 1` ticks de production, et le
réveil d'un atelier ne prend effet qu'à la fin du tick courant (l'embauche est la dernière phase) :
à 3 il reste deux ticks utiles, soit, à quatre ateliers, 32 outils — l'ordre de grandeur d'une
facture (moyenne mesurée : 33,7 postes).

### 3.2 La décision : `guard` (élue)

Une seule chose change, dans la bande existante :

- quand `urgent` est vrai, la bande d'eau **ne peut plus endormir** les ateliers ;
- elle en **réveille** juste assez pour le déficit (`ceil(short / 4)` ateliers), dans l'ordre
  canonique, et **jamais au-delà de ce que le bois peut nourrir** (`floor(wood / 2)` lots) : un
  atelier qui ne peut pas transformer une planche paie quand même son outil ;
- dès que la réserve est couverte, la bande d'origine reprend, à l'identique. Aucun état, aucun
  compteur, aucun verrou : la condition est recalculée chaque tick.

Pourquoi c'est sans danger pour les postes vitaux : l'ordre d'embauche du jeu sert fermes puis puits
**avant** les ateliers (`staffPriority`, `src/domain/jobs/jobs.ts`). Réveiller un atelier prend une
main libre, jamais celle d'un puits — c'est la raison pour laquelle la garde ne peut pas dégrader
l'eau, et la mesure le confirme (§7).

### 3.3 L'arbitrage des dépenses secondaires : mesuré, **non élu**

La politique contient aussi la moitié « palier » : `upgradeCheapestResidence(..., protectReserve)`
reporte l'achat du palier 3 tant que `stock − 2 < facture`, et le reprend dès que la réserve couvre
la facture. Elle est implémentée, testée, et **rejetée par la mesure** :

| Variante | Mark moyen | Haut de gamme (`ladder`) |
|---|---|---|
| baseline (`shipped`) | 0,683 | 14,0 |
| `guard` | **0,717** | **17,8** |
| `guardAndRung` | 0,708 | 6,8 |
| `rungOnly` | 0,638 | 3,5 |

Le report du palier, seul, coûte **0,045** de mark et 10,5 lits au dernier palier : il protège une
facture (un tick de production) en renonçant à un lit permanent, et une maison de plus nourrit la
colonie, paie des impôts et fabrique des outils. Ajouté à la garde, il lui reprend 0,009 et divise
par 2,6 le haut de gamme. L'arbitrage justifié est donc : **la réserve se protège en remettant les
ateliers au travail, pas en renonçant au palier**. Le code de la moitié « palier » reste (drapeau
éteint), pour que le résultat soit reproductible au lieu de vivre dans un paragraphe.

### 3.4 Déterminisme

Aucun aléa, aucune horloge, aucun cache : `readToolReserve` est une fonction de l'état, les deux
décisions sont des conditions sur cette lecture, et l'ordre des commandes est celui du code.
Rejoué : la passe `guard` a été relancée intégralement, **183/183 lignes identiques caractère pour
caractère** (voir §6.4). Les 183 clés `posture@carte` des quatre passes sont identiques, et
`campCap` y vaut 1 partout.

## 4. Fichiers modifiés

| Fichier | Changement |
|---|---|
| `tests/selfplay.governor.ts` | `ToolPolicy` (`shipped` \| `guard` \| `guardAndRung` \| `rungOnly`), `ELECTED_TOOL_POLICY = "guard"`, `TOOL_RESERVE_LEAD_TICKS`, `readToolReserve` ; bande des ateliers de `manageMothballs` (garde + réveil borné par le bois) ; `upgradeCheapestResidence(..., protectReserve = false)` ; `playGame(..., toolPolicy = "shipped")` ; docstrings. |
| `tests/learn-governor.test.ts` | `LEARN_TOOL_POLICY` (défaut `shipped`, valeurs validées, erreur sinon) passé à `playGame` ; compteurs par tick de la facture (taille, déficit, postes au repos, postes vitaux au repos, outils avant facture, couverture d'eau aux ticks de facture, outils/planches/nourriture produits, repos moyen) émis dans la ligne `[run]` ; ligne d'en-tête du banc. |
| `tests/governor-tools.test.ts` | **nouveau**, 14 tests (§5). |
| `docs/roadmap/Step120-governor-tool-priority.md` | ce rapport (nouveau). |
| `docs/roadmap/README.md` | « Current step » = Step120, Step119 passe en `Previous`, Step118 en `Earlier`. |

Aucun fichier de `src/`. Aucun réglage, aucun scénario, aucune carte, aucun `SHIPPED_TUNING`
(le type `GovernorTuning` n'a pas bougé : la politique est un argument séparé, précisément pour que
`SHIPPED_TUNING` reste intact).

## 5. Tests ajoutés

`tests/governor-tools.test.ts`, 14 tests, seulement sur des faits concrets :

| # | Test | Ce qu'il épingle |
|---|---|---|
| 1 | lecture à tous les niveaux de stock | `bill` = `getColonyStats().toolBill`, `short` = `toolBillShort` |
| 2 | urgence seulement dans la fenêtre | `eta = 3` urgent, `eta = 4` non |
| 3 | facture éloignée, stock court | `short > 0`, `urgent = false`, rien n'est inventé |
| 4 | capacité réelle des ateliers | 2 ateliers → 8 outils, plafonné par le déficit ; sans bois → 0 |
| 5 | absence d'atelier fonctionnel | `capacity = 0`, `urgent` reste vrai (l'échéance, elle, existe) |
| 6 | lecture pure | `readToolReserve` ne modifie pas l'état |
| 7 | garde de l'atelier | eau < population : `shipped` endort, `guard` garde éveillé |
| 8 | réveil borné par le bois | déficit 4 → un seul atelier réveillé ; sans bois → aucun |
| 9 | reprise de la bande d'origine | réserve pleine → l'atelier se rendort (la garde n'est pas une exemption) |
| 10 | inerte aux âges 1-2 | `bill = 0`, drapeaux d'activité identiques à `shipped` |
| 11 | palier reporté | `stock = facture` → achat refusé avec `protectReserve`, accepté sans (baseline figée) |
| 12 | palier repris | `stock ≥ facture + 2` → achat accepté, outils restants = facture |
| 13 | tous les postes ne peuvent pas être protégés | 10 postes, 1 outil : `capacity < short`, aucun outil créé, et le tick repose exactement `chargeable − 1` postes (le jeu, pas le harnais) |
| 14 | déterminisme | même graine + même politique → état, trace et phases identiques, âge 3 atteint dans la fenêtre |

Pas de dépendance circulaire : le joueur ne lit que des fonctions exportées de `src/` (`toolReserveTarget`,
`ticksUntilToolBill`, `transformingWorkshops`, `planFoodReserve`, les définitions de bâtiments) et
n'agit que par `applyCommand` / `stepTicks`, comme avant l'étape ; aucun fichier de `src/` n'importe
`tests/`, et `readToolReserve` ne mute rien (test 6).

Les 274 tests de Step119 deviennent **288** (14 ajoutés), aucune assertion supprimée ni affaiblie.
Les gardes Step113/114/115/116 jouent toujours le joueur `shipped` (argument par défaut) : leurs
chiffres sont identiques à ceux de Step119 (base 0,862 · mirror 0,913 · far 0,883 pour la posture
élue).

## 6. Protocole expérimental

Reprise exacte du protocole Step118, une seule variable en plus.

### 6.1 Banc

`tests/learn-governor.test.ts`, opt-in :

```text
LEARN_GOVERNOR=1 LEARN_RUNS=1 [LEARN_TOOL_POLICY=...] node node_modules/vitest/vitest.mjs run tests/learn-governor.test.ts
```

- 61 postures : le joueur livré (`baseline`), 36 ordres écrits, 24 ordres calculés.
- 3 cartes `BENCH_MAPS` (`base`, `mirror`, `far`), 16 × 16, graines `selfplay` / `selfplay-mirror` /
  `selfplay-far`, budget livré (100 bois, 3 × 240 pierres).
- 2 400 ticks, `advance: opportunist`, `campCap = 1`, `workshopCap = 4`, sans événements,
  marquage à `MID_TICKS − 1` puis sur `markState` (Step116).
- 4 passes : `shipped` (baseline), `guard` (candidate), `guardAndRung`, `rungOnly` (ablation).
- Mêmes cartes, graines, postures, budget, `campCap`, prix, rendements : **seul** l'argument
  `toolPolicy` change. Aucun paramètre du monde ni de la politique n'est modifié en même temps.

### 6.2 Métriques

Par partie, lues sur l'état d'après tick et sur `TickFlows` — jamais réécrites :

| Métrique | Lecture |
|---|---|
| factures impayées | `Object.keys(restingWorkplaces).length` aux ticks `% 20 === 0` (moyenne par facture, nombre de factures impayées) |
| outils disponibles avant facture | `resources.tools` au tick `% 20 === 19`, moyenne et part des factures où il manque quelque chose |
| postes au repos | même compteur, moyenne par facture, plus le repos moyen sur toute la partie |
| postes essentiels au repos | sous-ensemble `farm` / `well` du même ensemble |
| couverture d'eau aux ticks de facture | `waterServed(stock, waterProductionPerTick, pop) < pop` sur ce même tick |
| production d'outils / planches / nourriture | `flows.toolsProduced`, `flows.planksProduced`, `flows.foodProduced` |
| population, âge | l'état ; `age3Tick` |
| économie | `moneyMean`, `moneyFinal` |
| taille de facture | `toolReserveTarget` avant chaque facture (moyenne) |

Agrégation hors dépôt (`playtest/agent/step120/compare.mjs`, script jetable) : moyennes, médianes,
p10/p50/p90 du mark, comparaisons **appariées** des 183 couples `posture@carte`.

### 6.3 Comparabilité

- 183 lignes `[run]` par passe, 183 clés `posture@carte` **identiques** (comparées triées).
- `toolPolicy` lu dans chaque enregistrement : `shipped`, `guard`, `guardAndRung`, `rungOnly` — et
  `campCap = 1` dans les quatre passes.
- Le banc joue la carte du banc (Step113-117), **pas** `SHIPPED_WORLD_CONFIG` 24 × 24 : c'est le
  protocole Step118, conservé tel quel pour que la comparaison soit possible.

### 6.4 Déterminisme

La passe `guard` a été relancée intégralement : `diff` des 183 lignes `[run]` → **identiques**
(sortie `IDENTICAL 183/183`). Le test 14 l'épingle aussi en unitaire.

## 7. Résultats baseline / candidate

Moyennes sur les 183 parties, médianes entre parenthèses.

### 7.1 Le tableau principal

| Métrique | baseline `shipped` | candidate `guard` | mieux / pire / égal |
|---|---|---|---|
| **Mark** | 0,683 (0,707) | **0,717** (0,734) | **56 / 18 / 109** |
| Mark, cibles strictes (Step109) | 0,618 (0,616) | **0,652** (0,640) | 55 / 22 / 106 |
| Mark p10 / p50 / p90 | 0,515 / 0,707 / 0,852 | 0,524 / 0,734 / 0,859 | — |
| Population finale | 43,02 (48) | **44,28** (48) | **26 / 0 / 157** |
| Lits au dernier palier (`ladder`) | 13,98 (0) | **17,75** (0) | **26 / 0 / 157** |
| Ligne `tools` | 14,44 (0) | **18,88** (22) | 44 / 23 / 116 |
| Ligne `industry` | 1,50 (2) | 1,72 (2) | 31 / 10 / 142 |
| **Outils disponibles avant facture** | 13,93 (0,86) | **18,45 (22,99)** | **85 / 4 / 94** |
| Part des factures avec un déficit | 0,739 | 0,710 | 63 / 6 / 114 |
| **Postes impayés par facture** | 20,55 (17,35) | **17,13** (13,64) | **83 / 7 / 93** |
| Factures impayées (parties) | 74,2 ticks médians 99 | 71,4 médians 99 | 63 / 6 / 114 |
| **Postes essentiels au repos (fermes + puits)** | 20,07 | **16,78** | **83 / 7 / 93** |
| **Ticks d'eau non couverte aux factures** | 29,81 | **20,08** | **39 / 1 / 143** |
| Ticks de soif (`water < 1`) | 35,61 | **26,05** | 30 / 2 / 151 |
| Ticks de couverture d'eau partielle | 36,39 | **27,07** | 39 / 3 / 141 |
| Outils produits | 1 318 (80) | **1 774** (2 040) | 79 / 10 / 94 |
| Bois extrait (brut) | 1 086 (1 229) | **1 227** (1 616) | 63 / 0 / 120 |
| **Planches produites** | 356 (80) | **339** (80) | 28 / 51 / 104 |
| Stock de planches | 333 (52) | 316 (52) | 28 / 57 / 98 |
| Nourriture produite | 100 869 | 104 121 | 83 / 9 / 91 |
| Ateliers staffés (ticks cumulés) | 528 (633) | 643 (896) | 75 / 15 / 93 |
| Ateliers staffés **sans bois** (ticks) | 436 (549) | 553 (752) | 81 / 6 / 96 |
| Argent moyen / final | 18 158 / 45 195 | 19 579 / 48 737 | 87 / 14 / 82 |
| Taille moyenne de la facture | 33,69 | 34,72 | 62 / 28 / 93 |
| Tick de l'âge 3 | 404 | 404 | 0 / 0 / 180 |

Par carte (mark moyen) : `base` 0,675 → **0,716** · `mirror` 0,693 → **0,728** · `far`
0,683 → **0,708**. Les trois cartes vont dans le même sens.

Ticks de facture : 98,7 en moyenne par partie, **identiques** dans les quatre passes (0 / 0 / 183) —
l'horloge D7, l'âge de déclenchement et le nombre de postes facturés ne sont pas déplacés par la
politique (la taille moyenne bouge de 3 % parce que la colonie est plus grande).

### 7.2 Où le gain se produit (postures)

| Posture | `base` | `mirror` | `far` |
|---|---|---|---|
| `ws:shipped get:managed houses:prefer order:shipped` | 0,515 → **0,859** (pop 48 → 60, haut de gamme 0 → 36, outils faits 0 → 3 864, eau non couverte aux factures 100 → 1) | 0,515 → **0,875** | 0,515 → **0,749** |
| `ws:shipped get:managed houses:prefer order:layered` (posture élue Step115) | 0,862 → 0,862 | 0,913 → 0,913 | 0,883 → 0,883 |

Deux lectures, et elles comptent autant l'une que l'autre :

- le gain est **concentré** : il vient des postures qui entraient dans le verrou (outils avant
  facture = 0, aucun outil produit de la partie) et qui en sortent ;
- la posture de référence Step115 **ne bouge pas d'un chiffre** : elle payait déjà ses factures
  (0 à 17 postes impayés) et n'a rien à gagner. La politique ne change pas le joueur qui jouait
  déjà bien — c'est la définition d'un correctif ciblé.

Par politique de palier : `houses:prefer` 0,666 → **0,719** (60 parties), `houses:depth`
0,659 → **0,712** (60), `houses:never` 0,734 → 0,732 (60), `houses:shipped` (le joueur livré, qui
n'achète aucun palier) 0,513 → 0,513 (3).

### 7.3 Ablation

| Variante | Mark | Mark strict | Pop | Haut de gamme | Outils avant facture | Impayés / facture | Eau non couverte aux factures |
|---|---|---|---|---|---|---|---|
| `shipped` (baseline) | 0,683 | 0,618 | 43,02 | 13,98 | 13,93 | 20,55 | 29,81 |
| **`guard`** | **0,717** | **0,652** | **44,28** | **17,75** | **18,45** | **17,13** | **20,08** |
| `guardAndRung` | 0,708 | 0,623 | 41,29 | 6,82 | 17,11 | 16,81 | 28,84 |
| `rungOnly` | 0,638 | 0,562 | 40,18 | 3,48 | 7,85 | 24,70 | 50,08 |

Le gain vient bien de l'anticipation des outils par les ateliers : la moitié `rungOnly` est un
**perdant net** (58 parties pires contre 10 meilleures), et ajoutée à la garde elle lui coûte le
gain de haut de gamme. `guardAndRung` paie légèrement mieux les factures (16,8 contre 17,1 postes
impayés) — c'est cohérent, elle dépense moins — mais elle perd 0,009 de mark, 3 points de
population et 11 lits : protéger la réserve en renonçant à la maison est un mauvais échange.

## 8. Régressions observées

Elles sont réelles et ne sont pas moyennées :

1. **Planches produites : 356 → 339** (28 parties mieux, **51 pires**, 104 égales), stock 333 → 316
   (57 pires). Le bois qui part en outils ne part pas en planches. C'est le coût direct de la
   politique : une colonie qui protège sa réserve fabrique plus d'outils et moins de planches.
2. **Ateliers staffés sans bois : +117 ticks** (436 → 553). La garde réveille des ateliers que le
   bois ne suit pas toujours ; ils paient leur outil et ne transforment rien. Le plafond
   `floor(wood / 2)` limite les dégâts mais ne les annule pas — c'est ce que dit `idleStaffedShopTicks`.
3. **Les deux postures `houses:never` perdent 0,07-0,08** sur `base` et `far` (0,767 → 0,757 sur
   `base`, planches 1 268 → 1 078). Sans palier à acheter, les outils supplémentaires ne servent à
   rien : la réserve est payée en planches perdues. C'est la seule famille de postures qui recule,
   et c'est logique : elle ne consomme pas d'outils.
4. **Taille moyenne de la facture +1,0 poste** (33,7 → 34,7) : la garde garde des ateliers éveillés,
   donc facturés. La colonie est aussi plus grande (population +1,3), ce qui explique une partie de
   l'écart.
5. Aucune régression sur les postes vitaux, l'eau, la nourriture, la population ou la progression
   d'âge : ces cinq lignes vont toutes dans le bon sens, avec au plus 3 parties en recul sur l'eau.

## 9. Limites et incertitudes

- **Un seul banc** : 61 postures × 3 cartes 16 × 16 de 2 400 ticks, `campCap = 1`, sans événements.
  Rien ici ne dit ce que la politique vaut sur la carte livrée 24 × 24, en partie longue, ou avec
  des événements.
- **La politique est un joueur, pas une règle** : `ELECTED_TOOL_POLICY` n'est lu par aucun fichier
  de `src/`, et `playGame` garde `shipped` par défaut. Le jeu livré n'a pas changé ; le gouverneur
  du banc ne changera donc pas de lui-même.
- **Le verrou n'est cassé que si le bois arrive.** À bois nul, la garde ne réveille rien (test 8) :
  une colonie sans bûcheron ni stock de bois reste dans le piège, et la politique ne le prétend pas.
  C'est une limite de la politique mesurée, pas un bug.
- **`campCap = 2` / 3 n'a pas été re-mesuré.** Step118 recommandait de le refaire *après* C ; ce pas
  livre C côté joueur, mais la re-mesure de B reste à faire (Step121).
- **Pourquoi 3 ticks** : le choix est argumenté par l'arithmétique (2 ticks utiles × 4 ateliers ×
  4 outils) et non balayé. Un balayage de la fenêtre (2, 3, 4, 6) dirait si 3 est un bord ou un
  plateau ; il n'a pas été fait.
- **Couverture d'eau** : lue par `waterServed(stock, production, pop)`, la lecture du panneau
  (tick suivant), pas le `waterServed` interne du tick. C'est l'approximation documentée de Step118,
  conservée pour la comparabilité.
- **Postes essentiels** : mesurés comme « ferme ou puits dans `restingWorkplaces` », ce qui est la
  définition du jeu ; les ateliers ne sont pas « essentiels » dans cette lecture, alors qu'ils le
  sont pour la réserve — les deux chiffres sont donnés séparément pour cette raison.

## 10. Recommandation pour Step121

1. **Adopter `guard` comme posture nommée du banc** (déjà fait : `ELECTED_TOOL_POLICY`), et ne pas
   en faire le défaut de `playGame` : les pins et les tables de Steps 085-119 sont échelonnés sur
   `shipped`. Une adoption en défaut serait une décision de produit, pas de harnais.
2. **Re-mesurer `campCap` (pas B) avec `guard`** : c'est la recommandation littérale de Step118, et
   le verrou qu'elle décrivait est maintenant cassé. Les compteurs sont prêts (`LEARN_CAMP_CAP` +
   `LEARN_TOOL_POLICY`) : une passe à 1 / 2 / 3, mêmes 183 parties.
3. **Balayer la fenêtre de garde** (2, 3, 4, 6 ticks) et le plafond bois, si le pas 2 montre que la
   garde est ce qui porte le gain à `campCap ≥ 2`. Une seule variable à la fois.
4. **Ne pas ré-introduire la moitié « palier »** sans une mesure qui la sauve : elle a perdu seule
   (−0,045) et coûte au gagnant. Le code reste, le drapeau reste éteint.
5. **Traiter les planches comme une métrique de premier plan** dans le prochain protocole : c'est la
   seule ligne qui recule, et c'est le carburant du palier — un gain de mark qui coûte des planches
   mérite d'être suivi dans le temps, pas seulement constaté.

## 11. Validations exécutées

| Commande | Résultat |
|---|---|
| `./node_modules/.bin/tsc --noEmit` | OK |
| `./node_modules/.bin/eslint .` | 0 constat |
| `node node_modules/vitest/vitest.mjs run` | **288 passés / 6 ignorés**, 45 fichiers (40 passés, 5 ignorés), 12,5 s |
| `node tools/agent/check-scenarios.mjs` | **9/9**, 8,4 s (fins 614 / 574 / 812 inchangées) |
| `node tools/testing/audit-vacuity.mjs` | 53 fichiers / **310 déclarations** / 0 constat |
| `node tools/testing/probe-mutations.mjs --fast` | **5/5 attrapées**, 0 survivante (62,8 s) |
| `node node_modules/vite/bin/vite.js build` | OK, `index` **97,92 kB** (gzip 31,57) |
| Banc, 4 passes × 183 parties | `shipped` / `guard` / `guardAndRung` / `rungOnly`, 63 s chacune ; clés identiques ; `guard` rejoué → **183/183 identiques** |
| Navigateur | **non exécuté** : aucun fichier de `src/` ni de l'interface n'est touché par cette étape |

Les 274 tests de Step119 deviennent 288 : 14 ajoutés, aucune assertion supprimée ni affaiblie.

## 12. État Git

- Branche `main`, HEAD `e59dbb5` — **aucun commit, aucun push**.
- Préexistants (Steps116-119, audit, plan, `tools/dev/`), préservés tels quels : `docs/STATE.md`,
  `docs/roadmap/README.md`, `eslint.config.js`, `src/app/boot.ts`, `src/app/ui/statsPanel.ts`,
  `src/application/queries/alerts/tools.ts`, `src/application/queries/stats.ts`,
  `tests/learn-governor.test.ts`, `tests/residence-levels.test.ts`, `tests/selfplay.*`,
  `tests/wear.test.ts`, `tools/agent/README.md`, `tools/agent/play.ts`, `src/content/world.ts`, docs
  non suivis.
- Apportés par cette étape : `docs/roadmap/Step120-governor-tool-priority.md` (nouveau),
  `tests/governor-tools.test.ts` (nouveau), et des modifications **ciblées** dans
  `tests/selfplay.governor.ts` et `tests/learn-governor.test.ts` (fichiers déjà modifiés avant
  l'étape : rien n'a été reformaté ni réinitialisé).
- Les journaux de mesure et le script d'agrégation sont dans `playtest/agent/step120/` (non suivis,
  comme les captures de Step119).
- `docs/STATE.md` **non modifié** : la vérification globale exigée par la consigne n'est pas faite
  (pas de mise à jour du document de référence dans cette étape).
