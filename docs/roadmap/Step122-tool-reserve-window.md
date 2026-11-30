# Step122 — Optimiser la fenêtre d'anticipation des outils

**Statut :** mesuré, aucune règle économique touchée, **fenêtre 3 conservée** (`campCap = 1` reste la référence).
**Date :** 2026-11-28.
**Banc :** 8 configurations × 183 parties = **1 464 parties** déterministes, plus un témoin « défaut » et un rejeu complet.

---

## 1. Objectif et hypothèses

Step120 a élu la politique `guard` : quand la réserve d'outils est courte et que la facture tombe dans
**3 ticks**, la bande d'eau ne peut plus endormir les ateliers et le gouverneur en réveille juste assez
pour le déficit. Step121 a mesuré ce que cette garde change au compromis des camps : elle gagne partout,
mais `campCap = 2` reste derrière `campCap = 1` (−0,024 de mark moyen).

La question de cette étape : **une fenêtre plus longue permet-elle à `campCap = 2` de convertir sa
capacité supplémentaire en production utile, sans dégrader la stabilité économique ?**

Hypothèses testées, aucune tenue pour vraie :

| # | Hypothèse | Prédiction si elle tient |
|---|---|---|
| H1 | 3 ticks est trop court : les ateliers n'ont pas le temps de produire avant la facture | fenêtres 4/6 → plus d'outils avant facture, moins d'impayés |
| H2 | une fenêtre plus longue réveille plus tôt, donc coûte de l'eau et de la nourriture | eau non couverte et nourriture sous la population montent |
| H3 | cap 2 a besoin d'une fenêtre plus longue que cap 1 (deux camps = plus de postes facturés) | l'écart cap 2 / cap 1 se réduit avec la fenêtre |
| H4 | la fenêtre déplace la production de planches sans changer la progression | planches en hausse, haut de gamme et population plats |

Rappel de méthode : le Mark n'est pas un objectif à maximiser. Une fenêtre n'est intéressante que si elle
transforme des ressources disponibles en **progression durable** (population, haut de gamme, âge), pas en
activité d'atelier.

## 2. État initial

| Élément | Valeur avant l'étape |
|---|---|
| Politique | `guard` (défaut du banc : `shipped`) |
| Fenêtre | `TOOL_RESERVE_LEAD_TICKS = 3`, constante du harnais (`tests/selfplay.governor.ts`) |
| `readToolReserve(state)` | lit `toolReserveTarget`, `ticksUntilToolBill`, le stock ; `urgent = short > 0 && eta ≤ 3` |
| `manageMothballs` | réveille les ateliers jusqu'à `ceil(short / 4)`, jamais au-delà de `floor(wood / 2)` |
| `playGame` | `toolPolicy` = dernier argument ; aucune fenêtre paramétrée |
| `campCap` | paramètre du banc (`LEARN_CAMP_CAP`), plafond du **harnais** seulement |
| `src/` | aucune occurrence de `campCap` ni de la fenêtre de garde |

Rappel Step121 (mesures reprises telles quelles comme point de comparaison) : mark 0,717 / 0,693 / 0,669
pour cap 1 / 2 / 3, planches 339 / 561 / 153, population 44,28 / 42,50 / 42,21, eau non couverte aux
factures 20,1 / 20,0 / 26,8.

## 3. Mécanisme d'injection de la fenêtre

Une seule couture, pas de seconde implémentation :

1. `readToolReserve(state, leadTicks = TOOL_RESERVE_LEAD_TICKS)` — la fenêtre est un **paramètre de la
   lecture**. Le calcul de la facture, du déficit et de la capacité ne bouge pas d'une ligne.
2. `manageMothballs(state, tuning, toolPolicy, toolReserveLeadTicks = TOOL_RESERVE_LEAD_TICKS)` — la
   transmet, et rien d'autre : la condition de garde, le plafond bois et l'ordre canonique sont intacts.
3. `playGame(..., toolPolicy = "shipped", toolReserveLeadTicks = TOOL_RESERVE_LEAD_TICKS)` — la transmet à
   `manageMothballs` et la **renvoie** dans `PlayResult.toolReserveLeadTicks`.
4. `tests/learn-governor.test.ts` lit `LEARN_TOOL_RESERVE_LEAD` : absente → 3 ; seules 2, 3, 4 et 6 sont
   acceptées, toute autre valeur lève une erreur explicite (`must be 2, 3, 4 or 6`). La valeur passée à
   `playGame` est celle publiée dans chaque ligne `[run]` (`toolReserveLeadTicks`), relue sur le résultat —
   donc ce qui est publié est ce que la garde a reçu, pas ce que l'environnement annonçait.

Preuve que le défaut n'a pas bougé : la passe `cap2-default` (variable absente) est **identique ligne pour
ligne** à `cap2-lead3` (183/183). Rejouer `cap1-lead3` redonne par ailleurs exactement les moyennes
publiées en Step121 (0,717 / 339 planches / 18,4 outils avant facture / 17,1 impayés / 20,1 eau non
couverte / 44,28 habitants / 17,8 haut de gamme), ce qui vaut témoin de non-régression du harnais.

Aucun fichier de `src/` modifié. `SHIPPED_TUNING`, la facture, les prix, les rendements, les sauvegardes,
le monde livré et le plafond bois sont intacts. Deux tests ajoutés (`tests/governor-tools.test.ts`) :
la fenêtre est un paramètre de la lecture et son défaut est 3 ; `playGame` renvoie la fenêtre qu'il a
reçue, et une fenêtre large ne peut pas rendre la garde moins souvent urgente.

## 4. Protocole exact

| Paramètre | Valeur |
|---|---|
| Politique | `guard` |
| `campCap` | 1 et 2 (cap 3 non relancé, disqualifié en Step121) |
| Fenêtres | 2, 3, 4, 6 ticks |
| Parties par configuration | 183 (61 postures × 3 cartes `BENCH_MAPS`) |
| Durée | 2 400 ticks |
| Cartes | `base`, `mirror`, `far` |
| Postures, graines, budget, ressources initiales | identiques à Step121, inchangés |
| `workshopCap` | 4 |
| Marque | `scoreGame(markState)` — dernier tick **avant** une facture (Step116) |

Configuration : `LEARN_GOVERNOR=1 LEARN_RUNS=1 LEARN_TOOL_POLICY=guard LEARN_CAMP_CAP=1|2
LEARN_TOOL_RESERVE_LEAD=2|3|4|6`. Script `playtest/agent/step122/run.sh` (hors dépôt suivi), agrégation
`playtest/agent/step122/compare.mjs`.

Contrôles de protocole, tous vérifiés par l'agrégateur : **183 lignes `[run]`** par passe, clés
`posture|carte` **identiques** dans les 8 passes, `campCap` et `toolPolicy` conformes, fenêtre réellement
publiée conforme, aucune partie abandonnée.

## 5. Résultats des 1 464 parties

### 5.1 Activation de la garde (prouvée, pas configurée)

| Passe | Parties avec tick d'urgence | Ticks d'urgence | Ateliers réveillés |
|---|---:|---:|---:|
| cap 1, fenêtre 2 | 180/183 | 27 429 | 12 026 |
| cap 1, fenêtre 3 | 180/183 | 40 367 | 4 177 |
| cap 1, fenêtre 4 | 180/183 | 52 506 | 4 353 |
| cap 1, fenêtre 6 | 180/183 | 79 202 | 5 911 |
| cap 2, fenêtre 2 | 168/183 | 24 254 | 18 009 |
| cap 2, fenêtre 3 | 168/183 | 30 428 | 2 141 |
| cap 2, fenêtre 4 | 168/183 | 41 104 | 2 294 |
| cap 2, fenêtre 6 | 168/183 | 63 370 | 2 392 |

Les ticks d'urgence augmentent avec la fenêtre comme attendu (plus de ticks « facture proche »), et les
réveils restent bornés par le bois. Détail contre-intuitif mais cohérent : la fenêtre 2 réveille **beaucoup
plus** d'ateliers au total (12 026 à cap 1). Avec une garde tardive, les ateliers sont rendormis par la
bande d'eau entre deux factures, donc chaque urgence en retrouve plusieurs au repos ; avec 3 ticks et plus,
la garde les maintient éveillés et les urgences suivantes n'ont presque plus rien à réveiller. Ce n'est pas
un signe d'efficacité : c'est le même travail refait.

### 5.2 `campCap = 1` — 183 parties, moyenne (médiane)

| Métrique | Fenêtre 2 | Fenêtre 3 | Fenêtre 4 | Fenêtre 6 |
|---|---:|---:|---:|---:|
| **Mark** | 0,689 (0,727) | 0,717 (0,734) | **0,719** (0,727) | 0,716 (0,732) |
| Planches produites | 350 (80) | 339 (80) | 352 (80) | 344 (80) |
| Planches / tick | 0,146 | 0,141 | 0,147 | 0,143 |
| Stock final de planches | 327 (52) | 316 (52) | 329 (52) | 321 (52) |
| Planches sorties du stock | 25,3 (26) | 25,7 (26) | 25,8 (26) | 25,8 (26) |
| Outils avant facture | 13,98 (0,86) | 18,45 (22,99) | **19,35** (23,89) | 18,99 (23,81) |
| Part des factures en déficit | 0,742 | 0,710 | **0,669** | 0,679 |
| Factures impayées | 74,6 | 71,4 | **67,3** | 68,3 |
| Postes impayés / facture | 21,2 (17,4) | 17,1 (13,6) | **16,5** (13,6) | 16,8 (13,6) |
| Postes vitaux au repos | 20,2 | 16,8 | **16,2** | 16,5 |
| Eau non couverte aux factures | 30,0 | 20,1 | **18,7** | 20,0 |
| Ticks de soif | 35,7 | 26,0 | **25,1** | 26,2 |
| Ticks d'eau partielle | 36,6 | 27,1 | **25,5** | 26,8 |
| Nourriture < population | 242 | 224 | **219** | 221 |
| Population finale | 43,02 | 44,28 | 44,34 | **44,45** |
| Haut de gamme | 13,98 | 17,75 | 17,95 | **18,26** |
| Tick d'âge 3 | 404 | 404 | 404 | 404 |
| Outils produits | 1 313 (80) | 1 774 (2 040) | 1 840 (2 048) | 1 805 (2 032) |
| Bois extrait | 1 104 | 1 227 | 1 273 | 1 247 |
| Bois consommé | 1 007 | 1 226 | 1 272 | 1 246 |
| Ticks camp staffé | 1 292 | 1 328 | 1 346 | 1 347 |
| Ticks atelier staffé | 633 | 643 | 665 | 653 |
| Ateliers staffés sans bois | 479 (418) | 524 (660) | 545 (663) | 534 (686) |
| Ateliers staffés sans planche | 471 | 553 | 576 | 564 |
| Postes vitaux pourvus | 29,0 | 29,8 | 29,8 | 29,9 |
| Bras libres | 7,5 | 7,7 | 7,7 | 7,8 |

### 5.3 `campCap = 2` — 183 parties, moyenne (médiane)

| Métrique | Fenêtre 2 | Fenêtre 3 | Fenêtre 4 | Fenêtre 6 |
|---|---:|---:|---:|---:|
| **Mark** | 0,636 (0,607) | **0,693** (0,710) | 0,686 (0,676) | 0,685 (0,672) |
| Planches produites | 464 (40) | 561 (102) | 569 (102) | **573** (102) |
| Planches / tick | 0,193 | 0,234 | 0,237 | **0,239** |
| Stock final de planches | 443 (22) | 539 (78) | 547 (78) | **551** (78) |
| Planches sorties du stock | 26,3 (28) | 26,9 (28) | 26,9 (28) | **27,0** (28) |
| Outils avant facture | 9,53 (0,06) | 15,79 (0,66) | 16,20 (0,78) | **16,39** (0,83) |
| Part des factures en déficit | 0,664 | 0,540 | 0,519 | **0,508** |
| Factures impayées | 66,2 | 53,9 | 51,9 | **50,8** |
| Postes impayés / facture | 22,1 (27,1) | 17,1 (18,1) | 16,6 (18,1) | **16,5** (18,1) |
| Postes vitaux au repos | 20,4 | 16,6 | 16,1 | **16,1** |
| Eau non couverte aux factures | 40,8 | **20,0** | 25,7 | 21,7 |
| Ticks de soif | 46,6 | **26,8** | 32,8 | 28,6 |
| Ticks d'eau partielle | 48,5 | **28,2** | 33,8 | 29,8 |
| Nourriture < population | 248 (7) | 260 (4) | 327 (2) | 272 (0) |
| Population finale | 40,25 | **42,50** | 42,42 | 42,38 |
| Haut de gamme | 7,33 | **13,82** | 13,59 | 13,54 |
| Tick d'âge 3 | 413 | 413 | 413 | 413 |
| Outils produits | 911 | 1 539 | 1 574 | **1 584** |
| Bois extrait | 1 052 | 1 353 | 1 379 | 1 388 |
| Bois consommé | 920 | 1 331 | 1 356 | 1 365 |
| Ticks camp staffé | 2 461 | 2 563 | 2 584 | 2 586 |
| Ticks atelier staffé | 691 | 782 | 763 | 783 |
| Ateliers staffés sans bois | 536 (404) | 698 (21) | 680 (21) | 706 (21) |
| Ateliers staffés sans planche | 281 | 387 | 396 | 400 |
| Postes vitaux pourvus | 27,4 | 28,8 | 28,7 | 28,7 |
| Bras libres | 6,3 | 6,6 | 6,7 | 6,6 |

Distributions du Mark (moyenne / médiane / p10 / p90 / min–max) :

| Passe | Moyenne | Médiane | p10 | p90 | min – max |
|---|---:|---:|---:|---:|---:|
| cap 1, fenêtre 2 | 0,689 | 0,727 | 0,524 | 0,852 | 0,495 – 0,913 |
| cap 1, fenêtre 3 | 0,717 | 0,734 | 0,524 | 0,859 | 0,495 – 0,913 |
| cap 1, fenêtre 4 | 0,719 | 0,727 | 0,524 | 0,865 | 0,495 – 0,928 |
| cap 1, fenêtre 6 | 0,716 | 0,732 | 0,524 | 0,865 | 0,495 – 0,918 |
| cap 2, fenêtre 2 | 0,636 | 0,607 | 0,525 | 0,780 | 0,411 – 0,912 |
| cap 2, fenêtre 3 | 0,693 | 0,710 | 0,525 | 0,882 | 0,411 – 0,935 |
| cap 2, fenêtre 4 | 0,686 | 0,676 | 0,525 | 0,882 | 0,411 – 0,955 |
| cap 2, fenêtre 6 | 0,685 | 0,672 | 0,525 | 0,881 | 0,411 – 0,925 |

## 6. Comparaison des fenêtres

### 6.1 `campCap = 1`

| Fenêtre | Mark | Planches | Outils avant facture | Postes impayés | Eau non couverte | Nourriture < pop |
|---|---:|---:|---:|---:|---:|---:|
| 2 | 0,689 | 350 | 14,0 | 21,2 | 30,0 | 242 |
| 3 | **0,717** | 339 | 18,4 | 17,1 | 20,1 | 224 |
| 4 | **0,719** | 352 | 19,3 | 16,5 | 18,7 | 219 |
| 6 | 0,716 | 344 | 19,0 | 16,8 | 20,0 | 221 |

Apparié, partie par partie :

| Comparaison | Mieux | Pire | Égal | Δ mark |
|---|---:|---:|---:|---:|
| 3 vs 2 | 54 | 24 | 105 | +0,0286 |
| 4 vs 2 | 51 | 33 | 99 | +0,0303 |
| 4 vs 3 | 37 | 33 | 113 | +0,0016 |
| 6 vs 3 | 31 | 39 | 113 | −0,0011 |
| 6 vs 4 | 16 | 44 | 123 | −0,0028 |

Lecture : **2 ticks est le seul choix clairement mauvais** (24 parties gagnées contre 54 perdues face à 3).
Entre 3, 4 et 6, l'écart moyen est de 2 à 3 millièmes, avec 113 à 123 parties **identiques** sur 183 :
la fenêtre ne change plus rien dans près de deux parties sur trois, et les quelques parties qui bougent se
compensent. 4 ticks mène de 0,002 sur 3, ce qui est dans le bruit d'une distribution dont le p10 vaut 0,524
et le max 0,928.

### 6.2 `campCap = 2`

| Fenêtre | Mark | Planches | Outils avant facture | Postes impayés | Eau non couverte | Nourriture < pop |
|---|---:|---:|---:|---:|---:|---:|
| 2 | 0,636 | 464 | 9,5 | 22,1 | 40,8 | 248 |
| 3 | **0,693** | 561 | 15,8 | 17,1 | **20,0** | 260 |
| 4 | 0,686 | 569 | 16,2 | 16,6 | 25,7 | 327 |
| 6 | 0,685 | **573** | 16,4 | 16,5 | 21,7 | 272 |

| Comparaison | Mieux | Pire | Égal | Δ mark |
|---|---:|---:|---:|---:|
| 3 vs 2 | 55 | 9 | 119 | +0,0568 |
| 4 vs 2 | 54 | 12 | 117 | +0,0497 |
| 4 vs 3 | 27 | 29 | 127 | −0,0071 |
| 6 vs 3 | 22 | 38 | 123 | −0,0079 |
| 6 vs 4 | 24 | 28 | 131 | −0,0008 |

Lecture : à cap 2 comme à cap 1, **2 ticks est disqualifié** (9 parties gagnées seulement face à 3). Au-delà
de 3, la fenêtre **améliore la facture** (impayés 53,9 → 51,9 → 50,8 ; outils avant facture 15,8 → 16,4) et
**augmente les planches** (561 → 573), mais **baisse le Mark** (0,693 → 0,686 → 0,685) et dégrade l'eau
(20,0 → 25,7 → 21,7 ticks non couverts) : exactement le cas H2. L'activité supplémentaire n'est pas de la
progression.

## 7. Comparaison cap 1 / cap 2 à fenêtre égale

| Fenêtre | Mieux (cap 2) | Pire | Égal | Δ mark | Δ planches | Δ population | Δ haut de gamme |
|---|---:|---:|---:|---:|---:|---:|---:|
| 2 | 71 | 97 | 15 | −0,0523 | +114 | −2,77 | −6,66 |
| 3 | 92 | 90 | 1 | −0,0241 | +223 | −1,78 | −3,93 |
| 4 | 92 | 91 | 0 | −0,0328 | +217 | −1,93 | −4,36 |
| 6 | 92 | 91 | 0 | −0,0309 | +230 | −2,07 | −4,72 |

L'hypothèse H3 est **rejetée** : allonger la fenêtre ne réduit pas l'écart cap 2 / cap 1, il se creuse
(−0,024 à 3 ticks, −0,033 à 4, −0,031 à 6). Le deuxième camp achète toujours ~220 planches avec ~2 habitants
et ~4 unités de haut de gamme, et ce prix ne dépend pas de la fenêtre. La fenêtre 3 reste le meilleur point
pour les deux valeurs de `campCap`.

## 8. Résultats par carte et par posture

### 8.1 Par carte (Mark moyen, planches médianes entre parenthèses)

`campCap = 1`

| Carte | Fenêtre 2 | Fenêtre 3 | Fenêtre 4 | Fenêtre 6 |
|---|---:|---:|---:|---:|
| base | 0,681 (80) | 0,716 (80) | **0,718** (80) | 0,714 (80) |
| mirror | 0,699 (82) | **0,728** (82) | 0,726 (82) | 0,721 (82) |
| far | 0,686 (68) | 0,708 (68) | **0,714** (68) | 0,713 (68) |

`campCap = 2`

| Carte | Fenêtre 2 | Fenêtre 3 | Fenêtre 4 | Fenêtre 6 |
|---|---:|---:|---:|---:|
| base | 0,664 (166) | 0,736 (702) | **0,744** (722) | 0,730 (702) |
| mirror | 0,676 (112) | 0,739 (736) | 0,734 (784) | **0,740** (768) |
| far | 0,570 (40) | **0,606** (40) | 0,581 (40) | 0,590 (40) |

Le point que la moyenne cap 2 cachait : à cap 2, la fenêtre 4 **gagne** sur `base` (+0,008) et **perd**
sur `far` (−0,025) et `mirror` (−0,005). C'est la carte `far` qui paie la garde plus longue : le bois y est
plus loin, les ateliers réveillés plus tôt tournent à vide et consomment la main-d'œuvre dont les puits ont
besoin. À cap 1, les trois cartes vont dans le même sens (4 ≥ 3 ≥ 6 > 2), donc le choix de 3 n'y est pas
contrarié.

### 8.2 Par posture

Les 61 postures sont mesurées carte par carte ; la moyenne ci-dessous est la moyenne des trois cartes.

`campCap = 1`, fenêtre 6 contre fenêtre 3 : **13 postures mieux, 19 pires, 29 identiques**, et
**21 postures** passent plus de ticks avec des ateliers staffés sans bois.

- gagnent le plus : `ws:managed get:managed houses:prefer order:industryFirst` +0,033,
  `ws:managed get:managed houses:depth order:industryFirst` +0,033,
  `ws:shipped get:shipped houses:never order:urgency` +0,031 ;
- perdent le plus : `ws:shipped get:managed houses:never order:shipped` −0,039,
  `ws:shipped get:managed houses:never order:industryFirst` −0,039,
  `ws:managed get:shipped houses:never order:layered` −0,033.

`campCap = 2`, fenêtre 6 contre fenêtre 3 : **9 postures mieux, 21 pires, 31 identiques**, et
**24 postures** avec plus d'ateliers staffés sans bois.

- gagnent le plus : `ws:shipped get:shipped houses:never order:layered` +0,030,
  `ws:shipped get:managed houses:prefer order:layered` +0,021 ;
- perdent le plus : `ws:shipped get:shipped houses:prefer order:foodFirst` −0,060,
  `ws:managed get:managed houses:prefer order:industryFirst` −0,044,
  `ws:shipped get:shipped houses:prefer order:industryFirst` −0,040.

Les postures qui bénéficient d'une fenêtre plus longue sont celles qui **n'atteignent pas** la facture par
elles-mêmes (`houses:never`, ordre `industryFirst` ou `urgency`) : la garde compense leur retard. Les
postures déjà efficaces (`order:foodFirst`, `houses:prefer`) n'ont rien à gagner et paient l'activité
supplémentaire en eau et en nourriture. Autrement dit, la fenêtre redistribue les postures, elle ne les
améliore pas collectivement.

## 9. Régressions et limites

**Régressions observées**

1. **Fenêtre 2 :** mark −0,028 (cap 1) et −0,057 (cap 2), eau non couverte aux factures ×1,5 à ×2
   (30,0 et 40,8 ticks), et **oui**, plus d'ateliers réveillés au total malgré une fenêtre plus courte,
   parce que les ateliers sont rendormis entre deux factures.
2. **Fenêtre 4 à cap 2 :** eau non couverte 20,0 → 25,7 ticks et **nourriture sous la population
   260 → 327 ticks** (+26 %) alors que le Mark baisse : la pire combinaison mesurée pour un gain de
   planches de 8 unités en moyenne.
3. **Fenêtre 6 :** 21 (cap 1) et 24 (cap 2) postures passent plus de ticks avec des ateliers staffés sans
   bois ; la moyenne d'ateliers staffés sans bois monte de 524 à 534 (cap 1) et 698 à 706 (cap 2).
4. **`far` à cap 2 :** −0,025 de mark entre les fenêtres 4 et 3, masqué par +0,008 sur `base`.

**Limites**

- Les planches « sorties du stock » sont la somme des **baisses nettes** du stock de planches : c'est un
  **plancher** de la consommation, pas une mesure exacte (une dépense compensée dans le même tick par une
  production ne se voit pas). Même définition que Step121, à dessein.
- La métrique « ateliers staffés sans planches » (`idleStaffedShopTicks`) compte les ticks où un atelier
  staffé n'a produit aucune planche, quelle qu'en soit la cause (bois, route, ordre de phase) : elle ne
  sépare pas la faim de bois de la faim de main-d'œuvre.
- Les 183 parties ne couvrent que 61 postures et 3 cartes du banc ; ce n'est pas une preuve sur le jeu
  livré, seulement sur le gouverneur mesuré.
- Aucune mesure de facture **reçue** (reçu visible) : le harnais lit la facture d'après l'état, comme en
  Step120/121.
- Le plafond bois `floor(wood / 2)` n'a pas été balayé (facteur séparé, voir §11).

## 10. Fenêtre recommandée

**Garder 3 ticks pour les deux valeurs de `campCap`, et garder `campCap = 1` comme référence.**

Pourquoi, dans l'ordre du brief :

1. **Outils suffisants :** 3 ticks donne 18,4 outils avant facture à cap 1 (contre 14,0 à 2 ticks) et
   15,8 à cap 2 (contre 9,5). 4 et 6 n'ajoutent que +0,9 et +0,5 à cap 1.
2. **Factures impayées :** 71,4 (3) contre 74,6 (2), 67,3 (4), 68,3 (6) à cap 1 ; à cap 2, 53,9 (3)
   contre 66,2 (2) et 51,9 / 50,8 (4 / 6) — c'est le seul point où 4 et 6 font mieux, et il ne se
   transforme pas en mark.
3. **Planches :** elles augmentent légèrement avec la fenêtre (352 et 344 à cap 1, 569 et 573 à cap 2
   contre 339 et 561 à 3 ticks), mais **sans progression** : haut de gamme 17,75 → 17,95 → 18,26 à cap 1,
   13,82 → 13,59 → 13,54 à cap 2 ; population +0,06 à cap 1, −0,12 à cap 2. C'est de l'activité, pas de la
   progression — le principe directeur du brief.
4. **Eau et nourriture :** la fenêtre 4 dégrade l'eau à cap 2 (25,7 ticks) et la nourriture
   (+67 ticks sous la population) ; la fenêtre 6 coûte 21 à 24 postures en ateliers staffés sans bois.
5. **Population et haut de gamme :** meilleurs à 3 ticks pour cap 2 ; à cap 1, 4 et 6 gagnent 0,06 à
   0,17 habitant et 0,2 à 0,5 unité de haut de gamme — indissociable du bruit (37 mieux / 33 pires / 113
   égaux).
6. **Robustesse sur les trois cartes :** seule la fenêtre 3 est en tête (ou à égalité) sur `base`,
   `mirror` et `far` pour les deux `campCap`. La fenêtre 4 est la meilleure à cap 1 sur `base` et `far`
   mais recule sur `mirror`, et perd `far` à cap 2.

Résultats contradictoires, donc : **3 ticks**, la configuration la plus prudente et celle déjà élue par
Step120. Le gain de 4 ticks à cap 1 (+0,0016 de moyenne appariée) est plus petit que le nombre de parties qui
changent de camp (70 sur 183), il s'accompagne d'une **médiane plus basse** (0,727 contre 0,734) et il achète
ce demi-millier avec une régression sur `far` à cap 2. On ne l'élit pas.

## 11. Recommandation pour Step123

Le résultat central est que **la fenêtre n'est plus le levier** : entre 3, 4 et 6, 113 à 131 parties sur 183
sont identiques, et la fenêtre ne réduit pas l'écart cap 2 / cap 1. Deux chantiers restent, à traiter
séparément :

1. **Le plafond bois `floor(wood / 2)`** (facteur expérimental distinct, non touché ici). C'est la seule
   contrainte qui empêche la garde de réveiller plus d'ateliers à cap 2 : 698 à 706 ticks d'ateliers
   staffés sans bois, 24 postures concernées. À mesurer à `campCap = 2`, fenêtre **3** figée, 183 parties,
   en variant **uniquement** le plafond (par exemple `wood / 2`, `wood / 3`, plafond indexé sur la facture).
   Question : ce bois bloqué est-il la raison pour laquelle cap 2 ne transforme pas ses planches en
   progression ?
2. **La carte `far` à cap 2** (0,606 contre 0,736 sur `base`) : la distance au bois coûte plus que la
   garde ne rapporte. Une étape de diagnostic (pas de règle) peut mesurer où le bois s'arrête sur `far`
   avant de proposer quoi que ce soit.

À ne pas faire : relancer `campCap = 3` (disqualifié en Step121), ni toucher `toolReserveTarget`, la
périodicité des factures ou `SHIPPED_TUNING`.

---

## Validations exécutées

| Commande | Résultat |
|---|---|
| `./node_modules/.bin/tsc --noEmit` | OK, aucune erreur |
| `./node_modules/.bin/eslint .` | 0 constat |
| `node node_modules/vitest/vitest.mjs run` | **291 passés / 6 ignorés** (45 fichiers, 40 passés / 5 ignorés, 13,1 s) |
| `node tools/agent/check-scenarios.mjs` | **9/9** scénarios, 8,2 s (fins 614 / 574 / 812) |
| `node tools/testing/audit-vacuity.mjs` | 53 fichiers / **313 déclarations** / 0 constat |
| `node tools/testing/probe-mutations.mjs --fast` | **5/5** attrapées, 0 problème, 73,3 s |
| Build | non lancé : aucun fichier de `src/` touché |

Contrôles de protocole : 183 parties dans chacune des 8 passes (1 464 au total), clés `posture|carte`
identiques, fenêtre publiée conforme dans chaque ligne `[run]`, aucune partie abandonnée, `cap2-lead4`
rejoué **183/183 identiques**, `cap2-default` (variable absente) **identique** à `cap2-lead3`.

## Git

- Branche `main`, HEAD `e59dbb5` (`docs(step115): record why the reference order keeps survival in front`).
- Aucun commit, aucun push, aucun reset, aucun `checkout` destructif.
- Fichiers modifiés par cette étape : `tests/selfplay.governor.ts`, `tests/learn-governor.test.ts`,
  `tests/governor-tools.test.ts` (tous déjà modifiés par les Steps116–121, préservés), plus
  `docs/roadmap/Step122-tool-reserve-window.md` (nouveau) et `docs/roadmap/README.md`.
- Non suivis par Git (dossier `playtest/` ignoré) : `playtest/agent/step122/run.sh`, `compare.mjs`,
  `journals/*.log`, `tables.md`, et `playtest/docs-server.mjs`.
- `docs/STATE.md` non modifié par cette étape. Les journaux Step121 n'ont pas été touchés.
