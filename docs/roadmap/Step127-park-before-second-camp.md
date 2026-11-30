# Step127 — Payer le parc avant le second camp

**Statut :** expérience de politique, **DEFER**, **aucune règle de simulation touchée**.
**Date :** 2026-11-30.
**Banc :** 5 passes × 183 parties = **915 parties** déterministes (dont un rejeu complet), fenêtre 3, `guard`, borne `stock`, placement `spread`.
**Portée :** `tests/selfplay.governor.ts` (politique du joueur), harnais seulement. `src/` intact.

---

## 1. Objectif

Step126 a laissé une borne datée, pas rhétorique : sur les trois cartes, le second camp est posé au
tick **327** et le premier parc qui régénère un gisement de bois arrive au tick **330**. Le parc est
acheté par la branche `money > 200` du groupe `park`, qui passe **après** `industry` dans tous les
ordres écrits — donc après le camp, jamais avant lui.

La question de cette étape est unique : **le problème vient-il de l'ordre de priorité entre le parc et
le second camp ?** Autrement dit : payer le parc d'abord, puis réévaluer le camp, améliore-t-il
durablement l'exploitation du bois sans dégrader l'équilibre de la colonie ?

## 2. État initial — ce que le code fait réellement

Trois faits, relus dans le code avant toute modification (les extraits de Step126 ne sont pas
supposés à jour) :

1. **Le camp est décidé dans `industryGroup`** (`playGame`, `tests/selfplay.governor.ts`) :
   `countType("lumberCamp") < campCap && money > 60` → `tryBuildNearDeposit(..., depositPolicy)`.
   La **première** action réussie du tick gagne ; l'ordre des groupes est `buildOrderFor(state,
   tuning.ordering)`, et `park` est dernier dans les trois ordres écrits (`shipped`, `foodFirst`,
   `industryFirst`).
2. **Le parc est décidé dans `parkGroup`** : `!banking && parks < 3 && (pollution > 25 || money > 200)
   && money > 60` → `tryBuildNearDeposit(state, "park", state.woodDeposits, false, 20, "first")`.
   Le placement du parc garde `first` depuis Step125 (il n'extrait rien, il régénère).
3. **Le budget décide de tout** : un parc coûte 25 d'argent, plus la réserve de 20 du joueur ; un
   camp coûte 1 planche et 20 de réserve. Au tick du second camp, l'argent mesuré est **200** (médiane
   193) : la porte `money > 200` du parc est donc franchie **au tick suivant**, pas avant.

Ce que Step126 avait laissé non testé : la porte du parc est une condition *d'argent*, pas seulement
un *ordre*. Déplacer le parc devant le camp ne sert à rien s'il n'est pas encore payable ; et s'il
l'est, l'ordre décide effectivement de ce qui est construit à ce tick-là.

## 3. Hypothèse

**Si le parc pertinent est payé et construit avant le second camp, alors le gisement desservi commence
à repousser plus tôt, le bois disponible par tick augmente, et le second camp — posé ensuite — est
mieux employé.** L'hypothèse ne dit rien du nombre de parcs : la politique réévalue à chaque tick,
comme le demande la règle existante, et peut donc en payer deux.

Ce qu'elle ne doit **pas** faire : déplacer les camps, changer le placement du parc, relâcher la porte
`pollution > 25 || money > 200`, le plafond de trois parcs, la réserve, `campCap` ou un prix.

## 4. Modifications — une politique, une trace

Toutes dans `tests/selfplay.governor.ts`, toutes sélectionnables et éteintes par défaut.

**a) `ParkPriority` = `"shipped" | "park-before-camp"`.** `"shipped"` est le défaut et l'ordre de tous
les Steps032–126 : rien ne change pour un appelant existant.

**b) Le hissage.** Dans `playGame`, deux conditions sont lues une fois par tick, avec les **mêmes
termes** que les groupes qu'elles décrivent :

```ts
const parkGate =
  !banking && countType(state, "park") < 3 && (state.pollution > 25 || money > 200) && money > 60;
const secondCampNext =
  !banking && countType(state, "lumberCamp") === 1 && campCap > 1 && money > 60;
```

`parkGate` remplace la condition inline de `parkGroup` (même expression, un seul endroit). Quand
`parkPriority === "park-before-camp"` **et** `parkGate` **et** `secondCampNext`, l'essai de parc est
inséré **juste devant** le groupe `industry` dans la séquence de la posture :

```ts
...buildOrderFor(state, tuning.ordering).flatMap((name) =>
  name === "industry" && parkPriority === "park-before-camp" && parkGate && secondCampNext
    ? [[true, () => tryBuildNearDeposit(state, "park", state.woodDeposits, false, 20, "first")],
       ...group(name)]
    : group(name),
),
```

Quatre propriétés, toutes structurelles : l'essai de parc est la **même** fonction qu'avant (même
ordre `first`, même réserve) ; si le parc n'est pas payable ou pas posable, la boucle continue et le
camp se construit — le repli n'est pas un cas particulier ; le premier camp n'est jamais concerné
(`countType === 1` exige qu'il soit debout) ; aucun autre groupe ne bouge, ni son ordre, ni ses
conditions.

**c) La trace `BuildEvent`** (lecture seule, `buildTrace?: BuildEvent[]`, hors décision) : à la fin du
tick où il apparaît, chaque camp et chaque parc est enregistré avec son tick, sa cellule, l'argent
**lu au début du tick** (donc avant paiement), les gisements de bois orthogonaux, l'état de repousse de
chacun à cet instant (`depositRegrows` — le critère exact de Step126) et la distance de Manhattan au
plus proche gisement qui a encore du bois. Sans `buildTrace`, le chemin mesuré est exactement celui
d'avant.

## 5. Protocole

Protocole Step121–126 figé, inchangé : `guard`, fenêtre **3** ticks, `woodWakeCap = stock`,
`depositPolicy = spread`, 61 postures, cartes `base`/`mirror`/`far`, mêmes graines, mêmes ressources,
**2 400 ticks**, aucun événement.

| Configuration | `campCap` | Placement | Ordre parc | Parties |
|---|---:|---|---|---:|
| Référence historique | 1 | `first` | `shipped` | 183 |
| Contrôle | 2 | `first` | `shipped` | 183 |
| **Référence** | 2 | `spread` | `shipped` | 183 |
| **Candidate** | 2 | `spread` | **`park-before-camp`** | 183 |
| Rejeu | 2 | `spread` | `park-before-camp` | 183 |

**915 parties.** Une seule variable entre référence et candidate : `parkPriority`.
Commandes : `playtest/agent/step127/run.sh` puis `node playtest/agent/step127/compare.mjs`
(tableaux bruts : `playtest/agent/step127/tables.md`).

Contrôles de protocole : 183 lignes `[run]` par passe, clés `posture|carte` identiques, valeurs relues
sur `PlayResult` (`campCap`, fenêtre, borne, placement, ordre parc), rejeu **183/183 identique** (JSON
complet, trace comprise), et les trois passes de référence **183/183 identiques** à leurs journaux
Step126 — donc l'ajout de la politique et de la trace ne déplace aucun comportement existant.

## 6. Résultats

### 6.1 La candidate change réellement les décisions

`0/183` parties identiques à `spread` : la politique n'est **pas** inerte, contrairement à Step126.

| Mesure (moyenne (médiane) sur 61 postures, par carte) | `spread` | `park-before-camp` |
|---|---:|---:|
| Tick du 1er camp | 326 (325) | 326 (325) |
| Tick du 2e camp | **327 (326)** | **330 (328)** |
| Tick du 1er parc après le jour 0 | **331 (331)** | **327 (326)** |
| Écart 2e camp − 1er parc | −3,2 (−3) | **+2,6 (+2)** |
| Argent au 2e camp | 200 (193) | **164 (156)** |
| Argent au 1er parc | 203 (203) | 200 (193) |
| Parcs posés avant le 2e camp | 0 (0) | **2 (2)** |

Identique sur les trois cartes : l'ouverture ne dépend pas de la géométrie des gisements.
**183/183 parties** posent exactement **deux** parcs avant le second camp.

**Ce que la candidate ne change pas :**

| Contrôle | Résultat |
|---|---|
| 2e camp déplacé (cellule) | **0/61** sur `far`, `base`, `mirror` |
| 1er camp (tick et cellule) | identique dans 183/183 |
| Cellule du 1er parc | identique à `spread` dans **61/61** par carte |
| Gisements desservis / partagés | 2,00 / 0,00 — inchangé |

### 6.2 Le parc est-il pertinent ? La réponse est dans sa position, et elle diffère selon la carte

Nombre de parcs et cellule, sur 61 postures × 61 parties par carte :

| Carte | `spread` | candidate |
|---|---|---|
| `far` | (12,5)→`12,4` et (2,3)→`3,3` | **(12,5)→`12,4` et (12,3)→`12,4`** |
| `base` | (10,4) et (11,5), **tous deux**→`11,4` | idem, **plus tôt** |
| `mirror` | (9,5) et (10,6), **tous deux**→`10,5` | idem, **plus tôt** |

Le parc hissé est **toujours adjacent à un gisement de bois** (183/183), et il ne régénère pas encore à
son tick de pose (0/183 : il sort du chantier au tick suivant) — la trace lit la loi, pas l'intention.

Mais le placement du parc est resté `first` : sur `far`, la liste canonique est `["12,4","3,3"]`, donc
les **deux** parcs payés d'avance partent sur le **même** gisement, et `(3,3)` **perd son parc**. Sur
`base`/`mirror`, le parc de référence était déjà double sur le gisement régénéré : la candidate ne fait
que le payer plus tôt.

### 6.3 Approvisionnement (moyenne (médiane) sur 61 postures)

| Mesure | `far` `spread` | `far` candidate | `base` `spread` | `base` candidate | `mirror` `spread` | `mirror` candidate |
|---|---:|---:|---:|---:|---:|---:|
| Bois produit (loi, cumul) | **2 146** (2 670) | 1 658 (2 010) | **1 649** (2 104) | 1 582 (1 981) | 1 423 (1 999) | **1 448** (2 010) |
| Prélevé par les camps (registre) | 211 (260) | **362** (272) | 386 (281) | **397** (390) | 340 (268) | **377** (389) |
| Repousse visible (registre) | 144 (161) | **295** (174) | 319 (183) | **331** (326) | 288 (168) | **335** (345) |
| Repousse déduite (brut − net) | **2 079** (2 570) | 1 592 (1 944) | **1 582** (2 044) | 1 516 (1 917) | 1 371 (1 956) | **1 406** (1 963) |
| Bois restant au sol (fin) | 32,7 (2) | 33,2 (40) | 33,1 (40) | 33,8 (40) | 47,1 (58) | **57,6** (60) |
| Ticks camp sans coupe | **1 369** (83) | 1 007 (139) | **861** (87) | 1 005 (99) | **870** (150) | 1 000 (127) |

**Gisement par gisement, `far`** (moyenne sur 61 postures) :

| Cellule | Cap. | `spread` prélevé / repoussé / restant | candidate prélevé / repoussé / restant | dernière coupe |
|---|---:|---|---|---:|
| `12,4` | 40 | 102 / 75,4 / 13,6 | **304 / 295 / 30,9** | candidate 1 725 |
| `3,3` | 60 | 110 / **69,0** / 19,2 | 57,5 / **0** / 2,49 | candidate **366** |

Lecture : la candidate **partage mieux** la pile régénérée (304 prélevés au lieu de 102, repousse 295
au lieu de 75) mais **abandonne** la pile neuve, qui s'épuise vers le tick 366 et n'est plus jamais
régénérée — exactement le coût que Step125 avait supprimé sur `far`.

### 6.4 Économie et colonie (moyenne (médiane))

| Mesure | `far` | `base` | `mirror` |
|---|---:|---:|---:|
| Mark `spread` | 0,7327 (0,776) | 0,7244 (0,747) | 0,7189 (0,751) |
| Mark candidate | 0,7335 (0,780) | 0,7201 (0,780) | **0,7502** (0,770) |
| Mark strict (Step109) | 0,66 → 0,67 | 0,66 → 0,65 | 0,64 → **0,68** |
| Planches produites | **925** (770) | 549 (670) | 563 (164) | 539 (172) | 414 (96) | 434 (92) |
| Outils produits | **2 441** | 2 215 | 2 170 | 2 084 | 1 886 | **2 026** |
| Factures impayées (par facture) | 12,1 | 12,8 | 13,5 | 13,3 | 13,7 | 14,6 |
| Ticks de repos des postes (par tick) | 0,51 | 0,54 | 0,57 | 0,56 | 0,58 | 0,62 |
| Ateliers staffés (ticks cumulés) | **1 073** | 840 | 827 | 795 | 687 | **731** |
| Argent final | **48 313** | 44 834 | **46 878** | 42 986 | 46 958 | 46 228 |
| Population finale | **44,2** | 42,5 | 43,1 | 41,6 | 44,1 | 43,0 |
| Ticks avant l'âge 3 | 435 | **429** | 438 | **430** | 635 | **430** |
| Couverture d'eau aux factures (ticks en défaut) | 14,3 | **10,8** | 8,2 | 12,4 | 15,2 | **7,9** |
| Ticks de soif | 23,3 | **18,5** | 15,3 | **9,0** | 23,8 | **16,2** |
| Ticks de pénurie alimentaire | 265 | **144** | 201 | **97** | 304 | 330 |

Toutes cartes : bois **1 740 → 1 563** (−10 %), planches **634 → 507** (−20 %), population
**43,8 → 42,4**, argent **47 383 → 44 683**, impayés **13,10 → 13,56**.

## 7. Comparaison avec `spread`

| Carte | mieux | pires | égales | écart moyen de Mark |
|---|---:|---:|---:|---:|
| `far` | 19 | 34 | 8 | **+0,0008** |
| `base` | 31 | 25 | 5 | **−0,0043** |
| `mirror` | 30 | 25 | 6 | **+0,0313** |
| Toutes cartes | **80** | **84** | 19 | **+0,0093** |

Mark moyen toutes cartes **0,7253 → 0,7346**, médian **0,751 → 0,780**.

Ce n'est pas un petit déplacement homogène : **62 postures sur 183 bougent de ≥ 0,05**, et dans les
deux sens.

| Posture · carte | `spread` | candidate | écart |
|---|---:|---:|---:|
| `ws:shipped get:managed houses:depth order:shipped` · mirror | 0,440 | **0,892** | **+0,453** |
| `ws:shipped get:managed houses:prefer order:shipped` · mirror | 0,440 | **0,854** | **+0,415** |
| `ws:shipped get:shipped houses:never order:shipped` · mirror | 0,524 | **0,790** | +0,266 |
| `ws:shipped get:shipped houses:prefer order:industryFirst` · mirror | **0,710** | 0,536 | **−0,174** |
| `ws:managed get:shipped houses:depth order:industryFirst` · mirror | **0,710** | 0,536 | −0,174 |

Les quatre plus fortes régressions sont toutes `order:industryFirst` sur `mirror` — c'est-à-dire les
postures qui **déjà** mettaient `industry` en tête : le hissage y déloge le groupe que la posture
voulait premier, et les deux effets se neutralisent. Les quatre plus fortes hausses sont sur `mirror`
avec `order:shipped`, où le parc était jusqu'ici le tout dernier groupe.

## 8. Analyse — les six questions posées

1. **La candidate construit-elle le parc plus tôt ?** Oui, partout : 331 → **327** ticks (médiane
   331 → 326), soit **4 à 5 ticks plus tôt**, et deux parcs au lieu d'un avant le camp.
2. **Le parc est-il pertinent pour la régénération d'un dépôt ?** Oui au sens de la loi (183/183
   adjacent à un gisement de bois), mais **pas toujours pour le bon gisement** : sur `far`, les deux
   parcs payés d'avance partent sur `12,4` (ordre canonique `first`) et `3,3` n'en reçoit plus aucun
   (repousse 69 → **0**).
3. **Le second camp est-il retardé ou déplacé ?** **Retardé de 3 ticks** (327 → 330) ; **jamais
   déplacé** (0/61 sur chaque carte). L'argent au moment de sa pose tombe de 200 à 164.
4. **Le dépôt est-il partagé ou mieux exploité ?** Il est **mieux exploité là où un parc le borde
   déjà** (`far` 102 → 304 prélevés, `base` 327 → 339, `mirror` 301 → 338) et **abandonné là où le
   parc manque** (`far` `3,3` : 110 → 57,5 prélevés, dernière coupe 1 727 → 366). Aucun gisement n'est
   partagé par deux camps (0,00 partout) : la candidate ne rétablit pas le partage, elle déplace le
   parc.
5. **Les changements de production améliorent-ils la colonie ?** Non, pas de façon nette : la
   production **baisse** (bois −10 %, planches −20 %) et les deux parcs payés d'avance coûtent
   **90 d'argent** au moment où le camp en a besoin. Le Mark est stable en moyenne (+0,009), meilleur
   en médiane (+0,029), avec un gain net sur `mirror` (+0,031) et une perte légère sur `base`
   (−0,004).
6. **Les gains compensent-ils les coûts ?** Sur `mirror`, oui (âge 3 à 430 ticks au lieu de 635,
   ateliers staffés 687 → 731). Sur `far`, non : on échange la ressource neuve contre la ressource
   régénérée, et le total de bois chute de 23 %. Toutes cartes, l'écart est **dans le bruit des
   postures** : 80 mieux / 84 pires, et 34 postures perdent sur `far` seul.

**La condition manquante, nommée.** L'hypothèse visait l'**ordre** ; la mesure dit que l'ordre n'est
pas la seule borne. Deux choses manquent, et elles sont lisibles dans les journaux :

- **le parc ne choisit pas son gisement** : il garde `first` (Step125), donc quand deux parcs sont
  payés d'avance, ils vont au même gisement — celui du premier camp. Sur `far`, cela **retire** le parc
  du gisement neuf ;
- **la porte du parc est une condition d'argent** : `money > 200` n'est franchie qu'un tick après le
  camp. La candidate ne la contourne pas (ce serait une seconde variable), elle attend donc que le
  parc soit payable, et paie **deux** parcs avant de reprendre le camp.

Une variante « **un seul** parc avant le camp » répondrait à la question du nombre : elle n'a pas été
lancée ici, pour ne pas ajouter une seconde variable à cette étape.

## 9. Limites

- **Une seule variable, mais un effet composé.** La candidate change à la fois *qui passe en premier*
  et *combien de parcs sont payés avant le camp* (exactement 2, 183/183). Les données séparent les
  deux effets par carte (sur `base`/`mirror` les cellules de parc sont identiques, seul le calendrier
  change ; sur `far` la cellule du second parc change), mais **elles ne chiffrent pas** la part de
  chacun. C'est la raison pour laquelle la décision n'est pas KEEP.
- **Le Mark n'est pas une mesure de production.** Un cas le montre clairement : posture `baseline`
  sur `far`, la candidate fait **0,790** contre **0,726** avec **2 034** bois extraits contre
  **2 639** et **1 002** planches contre **1 614**. Le Mark mesure les objectifs atteints, pas les
  flux ; les deux tableaux doivent se lire ensemble.
- **Registre par gisement = mouvement net par tick** (limite déjà nommée en Steps124–126) :
  `taken`/`regrown` sont des minorants, et la « repousse déduite » est une identité, pas une
  attribution par gisement.
- **La trace est prise en fin de tick.** L'argent enregistré est celui **lu au début du tick**, donc
  avant paiement — c'est le budget disponible au moment de la décision, pas le solde après achat. Le
  tick enregistré est `state.tick − 1` (la boucle a déjà avancé l'horloge).
- **Le premier parc du jour 0** apparaît dans la trace au tick 0 ; tous les tableaux filtrent
  `tick > 5`, et le rapport ne parle que des parcs postérieurs.
- **Une seule posture par carte dans la sonde de mise au point** ; l'inertie ou l'effet sur les 183
  parties, eux, sont prouvés par les journaux complets.
- **183 parties, 61 postures, un banc** : les écarts de ±0,004 sur `base` sont dans la granularité de
  la posture.

## 10. Décision : DEFER

`spread` (et l'ordre `shipped` entre parc et camp) **reste** la politique élue. `park-before-camp`
est **conservée, testée (6 tests) et sélectionnable**, mais elle n'est pas élue, pour trois raisons
mesurées :

1. **L'effet n'est pas robuste** : 80 mieux / 84 pires / 19 égales, écart moyen +0,009, et **62
   postures sur 183 bougent de ≥ 0,05** dans les deux sens. Un gain qui dépend de la posture et de la
   carte n'est pas un gain de politique.
2. **La production baisse** : bois −10 %, planches −20 %, population −1,4, argent −2 700. Le Mark
   moyen tient parce que les objectifs sont déjà largement dépassés, pas parce que la colonie produit
   plus.
3. **Le mécanisme est identifié et il n'est pas celui qu'on croyait** : payer le parc plus tôt sans
   lui dire *quel* gisement il doit entretenir **retire** un parc au gisement neuf sur `far`. La
   politique fait donc exactement ce qu'on lui a demandé (parc avant camp) **et** révèle que la borne
   suivante est le ciblage du parc, pas son rang.

Elle n'est pas REJECT : elle n'endommage pas clairement les résultats (Mark médian +0,029, Mark strict
+0,013, `mirror` +0,031 avec âge 3 à 430 ticks au lieu de 635) et elle documente un effet réel, isolé,
reproductible.

## 11. Validations

| Commande | Résultat |
|---|---|
| `./node_modules/.bin/tsc --noEmit -p tsconfig.json` | propre, 0 erreur |
| `./node_modules/.bin/eslint .` | 0 erreur, 0 avertissement |
| `node node_modules/vitest/vitest.mjs run` | **322 passés / 6 ignorés** (48 fichiers, 43 passés / 5 ignorés) |
| `tests/park-before-camp.test.ts` | **6/6** |
| `node tools/agent/check-scenarios.mjs` | **9/9** scénarios (10,1 s) |
| `node tools/testing/audit-vacuity.mjs` | 56 fichiers, **344 déclarations**, **0 constat** |
| `node tools/testing/probe-mutations.mjs --fast` | **5/5** attrapées, **0 survivant** (83,1 s) |
| Banc `run.sh` | **915 parties**, 5 journaux de 183 lignes |
| Rejeu candidate | **183/183 identique** (JSON complet, trace comprise) |
| `cap1-first` / `cap2-first` / `cap2-spread` vs Step126 | **183/183 identiques** chacun |

Pas de validation navigateur ni GPU : aucun fichier de `src/`, aucune règle, aucun rendu.

Garde-fous vérifiés : `src/` ne montre que les quatre fichiers antérieurs aux Steps116–119 ;
`SHIPPED_TUNING`, `ELECTED_DEPOSIT_POLICY` (`"spread"`), coûts, rendements, staffing, repousse,
`campCap`, cartes livrées : inchangés. Aucun commit, push, reset ni checkout.

## 12. Fichiers modifiés

| Fichier | Nature |
|---|---|
| `tests/selfplay.governor.ts` | `ParkPriority`, `ELECTED_*` inchangé, `parkGate`/`secondCampNext` nommés, hissage devant `industry`, `BuildEvent` + `recordBuilds`, écho `parkPriority` |
| `tests/learn-governor.test.ts` | `LEARN_PARK_PRIORITY`, passage à `playGame`, trace `builds` dans chaque ligne `[run]` |
| `tests/park-before-camp.test.ts` | **nouveau**, 6 tests |
| `docs/roadmap/Step127-park-before-second-camp.md` | **nouveau**, ce rapport |
| `docs/roadmap/README.md` | pointeurs décalés |
| `playtest/agent/step127/` | `run.sh`, `compare.mjs`, `tables.md`, 5 journaux de 183 lignes — **hors dépôt suivi** (`playtest/` ignoré) |

Aucun fichier de `src/`, aucune carte livrée, aucun tuning. Steps116–126 intacts et non commités.

---

## Proposition de Step128 — dire au parc **quel** gisement entretenir

**Borne démontrée par cette étape :** le parc hissé part sur le gisement du premier camp (ordre
`first`), donc sur `far` les deux parcs d'avance vont au **même** gisement et `(3,3)` perd le sien
(repousse 69 → 0, dernier prélèvement 366). Inversement, quand les parcs tombent sur le gisement
régénéré (`base`, `mirror`), la candidate est neutre ou meilleure.

**Étape proposée, une seule variable :** donner au parc sa propre politique de placement — un parc par
gisement, en visitant d'abord un gisement **desservi par un camp et sans parc** (le critère de Step126,
`depositRegrows`, lu cette fois pour *choisir* et non pour partager), puis le reste en ordre canonique.
Mêmes 183 parties, `spread`, `parkPriority = "park-before-camp"` **et** `"shipped"`, plus un rejeu.
Question mesurable : le parc d'avance cesse-t-il de priver `(3,3)`, et le gain de `mirror` (+0,031)
survit-il **sans** la perte de bois de `far` (−23 %) ?
