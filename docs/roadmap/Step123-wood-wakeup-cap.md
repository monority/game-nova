# Step123 — Diagnostiquer et optimiser le plafond de réveil des ateliers

**Statut :** mesuré, aucune règle économique touchée, **plafond `floor(wood / 2)` conservé** (KEEP).
**Date :** 2026-11-28.
**Banc :** 3 bras × 183 parties + témoin `campCap = 1` + rejeu = **915 parties** déterministes, fenêtre 3 figée.

---

## 1. Fonctionnement réel du plafond avant Step123

Le plafond n'est pas une règle du jeu : c'est une ligne du harnais, dans la branche `guard` de
`manageMothballs` (`tests/selfplay.governor.ts`). Le chemin exact, de la facture au poste payé :

| # | Étape | Où | Formule |
|---|---|---|---|
| 1 | Taille de la facture | `toolReserveTarget` (`src/domain/building/tools.ts`) | postes actifs, staffés, qui portent un outil |
| 2 | Échéance | `ticksUntilToolBill` | 1 le tick avant la charge, `WEAR_INTERVAL_TICKS` juste après |
| 3 | Déficit | `readToolReserve` | `short = max(0, bill − floor(stock))` |
| 4 | Ateliers demandés | `manageMothballs` | `gapShops = min(ateliers, ceil(short / TOOLS_PER_WORKSHOP_BATCH))` = `ceil(short / 4)`, plafonné par les ateliers existants |
| 5 | Plafond bois | `manageMothballs` | `woodCapShops = floor(wood / 2)` (`WOOD_PER_PLANK_BATCH = 2`) |
| 6 | Ateliers réveillés | `manageMothballs` | `needed = min(gapShops, woodCapShops)`, réveil dans l'ordre canonique jusqu'à `awake ≥ needed` |
| 7 | Qui produit vraiment | `producePlanks` → `transformingWorkshops` | `floor(wood / 2)` ateliers, actifs, staffés, non au repos pour outils, ordre canonique |
| 8 | Qui est staffé | `assignJobs`, loi `conditional-wood` (`src/domain/jobs/jobs.ts`) | budget `wood + coupe projetée des camps staffés`, un atelier sans lot de 2 est refusé (`no-input`) |
| 9 | Bois consommé | `producePlanks` | 2 par atelier transformant |
| 10 | Outils / planches | `producePlanks` | la réserve d'outils d'abord (4 outils par lot, à hauteur du manque), le reste en planches (2) |
| 11 | Facture payée | `maintainWorkplaces` | un outil par poste actif staffé, dans l'ordre canonique ; les autres se reposent ce tick |

Deux faits d'inspection, qui décident de la lecture des résultats :

1. **`floor(wood / 2)` est la physique de la transformation, redite une phase plus tôt.** L'étape 6 et
   l'étape 7 sont le même entier quand rien ne change entre les deux. La borne du réveil ne peut donc pas
   promettre plus que ce que `producePlanks` sait nourrir au même instant — mais elle le lit **avant** la
   coupe du camp et **avant** l'affectation, alors que la loi d'affectation, elle, ajoute la coupe projetée.
   C'est le seul écart réel, et c'est ce que le bras `projected` mesure.
2. **`idleStaffedShopTicks` n'est pas une mesure d'inactivité.** Elle compte les ticks où au moins un
   atelier est staffé et où **aucune planche** n'est produite — or un lot peut partir en **outils** (étape
   10). Cette métrique mélange donc « pas de bois » et « bois converti en outils ». Elle est conservée
   pour la continuité avec Step118–122, mais aucune conclusion de ce rapport ne s'appuie dessus seule :
   la mesure causale est `woodStarvedShopTicks = staffés − plankThroughput`, et le nouveau compteur du
   plafond.

## 2. Preuve que le plafond est contraignant — et qu'il n'est pas la cause

Sur les 183 parties `campCap = 2`, fenêtre 3 (`cap2-stock`) :

| Mesure | Valeur |
|---|---|
| Parties où la garde s'active | 168 / 183 |
| Ticks urgents (facture à ≤ 3 ticks et réserve courte) | 30 428 |
| Ticks où le plafond bois est la borne (`woodCapShops < gapShops`) | **28 651** (94,2 %) |
| Parties où il est contraignant au moins une fois | **142 / 183** |
| Réveils empêchés par le plafond, cumulés | **110 962** (≈ 3,9 ateliers par tick contraignant) |
| Réveils réellement effectués | 2 141 |

Le plafond mord donc presque toujours : quand la réserve est courte, le bois en stock est presque toujours
plus court encore. Il n'est pour autant **pas la cause racine** des ateliers improductifs : sur les mêmes
183 parties appariées, le retirer entièrement (`gap`) ne change le Mark que de **+0,0008** et laisse
population, haut de gamme, âge et lits **identiques au centième**. La contrainte réelle est en amont
(bois), et en aval la physique de `producePlanks`, que le réveil ne peut pas contourner.

## 3. Instrumentation ajoutée et définition de chaque métrique

Harnais uniquement (`tests/selfplay.governor.ts`, `tests/learn-governor.test.ts`) ; aucune télémétrie dans
`src/`. `MothballReport` porte cinq champs, agrégés par `playGame` dans `PlayResult.guard` :

| Champ | Définition | Unité |
|---|---|---|
| `guardGapShops` | `min(ateliers, ceil(short / 4))` — ce que la garde demanderait sans plafond | ateliers |
| `guardWoodCapShops` | `floor(wood / 2)` de la borne lue (`projected` : `floor((wood + coupe projetée) / 2)` ; `gap` : `= gapShops`) | ateliers |
| `guardNeeded` | `min(gapShops, woodCapShops)` — ce que la garde réveille au plus | ateliers |
| `guardCapBinding` / `capBindingTicks` | vrai / compté quand `woodCapShops < gapShops` | ticks |
| `guardPrevented` / `prevented` | `gapShops − needed` — ateliers que le plafond interdit | ateliers |
| `minWoodCapShops`, `maxGapShops` | plus petit plafond vu sur un tick contraignant, plus grand déficit demandé | ateliers |

Plus `PlayResult.woodWakeCap`, la borne **réellement reçue** par la garde, publiée dans chaque ligne
`[run]` : la preuve que la passe mesure la valeur qu'elle prétend, pas la variable d'environnement.

La question « combien d'ateliers supplémentaires auraient pu produire ? » se lit ainsi : **`prevented` dit
combien de réveils le plafond refuse ; `toolsProduced` et `planksProduced` disent combien le jeu en a
réellement tiré.** C'est l'écart entre les deux colonnes qui tranche, pas `prevented` seul.

## 4. Protocole expérimental exact

| Paramètre | Valeur |
|---|---|
| Politique | `guard` |
| Fenêtre | 3 ticks (figée, `LEARN_TOOL_RESERVE_LEAD=3`) |
| `campCap` principal | 2 |
| Témoin | `campCap = 1`, borne `stock` |
| Parties par configuration | 183 (61 postures × 3 cartes `BENCH_MAPS`) |
| Durée | 2 400 ticks |
| Cartes | `base`, `mirror`, `far` |
| Graines / ressources initiales / événements | identiques à Steps120–122 / aucun |
| `workshopCap` | 4 |
| Bras | `stock` (référence), `projected`, `gap` |
| Rejeu | `cap2-projected` complet, comparé ligne à ligne |

Injection : `LEARN_WOOD_WAKE_CAP` ∈ {`stock`, `projected`, `gap`}, absente → `stock` ; toute autre valeur
lève `LEARN_WOOD_WAKE_CAP must be stock, projected or gap`. Défaut du code : `"stock"`, donc les Steps
120–122 ne bougent pas — vérifié, voir §7.

## 5. Résultats agrégés et appariés

Moyennes (médianes) sur 183 parties :

| Métrique | cap2-stock | cap2-projected | cap2-gap | cap1-stock |
|---|---:|---:|---:|---:|
| **Mark** | **0,693** (0,710) | **0,694** (0,710) | **0,694** (0,710) | **0,717** (0,734) |
| Mark p10 / p90 | 0,525 / 0,882 | 0,525 / 0,882 | 0,525 / 0,882 | 0,524 / 0,859 |
| Planches produites | 561 (102) | 569 (102) | 568 (102) | 339 (80) |
| Stock planches final | 539 (78) | 546 (78) | 546 (78) | 316 (52) |
| Outils avant facture | 15,79 (0,66) | 15,91 (0,67) | 15,92 (0,67) | 18,45 (22,99) |
| Part de factures en déficit | 0,540 | 0,536 | 0,535 | 0,710 |
| Factures impayées | 53,9 (90) | 53,5 (90) | 53,5 (90) | 71,4 (99) |
| Postes impayés / facture | 17,11 | 17,03 | 17,01 | 17,13 |
| Postes vitaux au repos | 16,60 | 16,51 | 16,50 | 16,78 |
| Eau non couverte aux factures | 20,02 | 19,89 | 19,87 | 20,08 |
| Ticks eau partielle | 28,18 (17) | 28,05 (16) | 28,04 (16) | 27,07 (0) |
| Nourriture < population | 260 (4) | 260 (4) | 260 (4) | 224 (4) |
| **Population finale** | **42,50** (45) | **42,50** (45) | **42,50** (45) | **44,28** (48) |
| **Haut de gamme** | **13,82** (0) | **13,82** (0) | **13,82** (0) | **17,75** (0) |
| Tick âge 3 | 413 (400) | 413 (400) | 413 (400) | 404 (403) |
| Outils produits | 1 539 (60) | 1 550 (68) | 1 550 (68) | 1 774 (2 040) |
| Bois extrait / consommé | 1 353 / 1 331 | 1 366 / 1 344 | 1 366 / 1 343 | 1 227 / 1 226 |
| Ateliers staffés sans bois | 698 (21) | 704 (21) | 704 (21) | 524 (660) |
| Ticks plafond contraignant | 157 | 152 | **0** | 206 |
| Réveils empêchés | 606 | 596 | **0** | 753 |
| Ateliers réveillés | 11,7 (0) | 12,1 (0) | **80,6** (9) | 22,8 (0) |

Apparié, partie par partie :

| Comparaison | Mieux | Pire | Égal | Δ Mark | Δ planches | Δ outils | Δ pop | Δ haut de gamme |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `projected` vs `stock` | 1 | 1 | **181** | +0,0006 | +7,6 | +11,1 | 0,00 | 0,00 |
| `gap` vs `stock` | 9 | 7 | **167** | +0,0008 | +7,0 | +11,2 | 0,00 | 0,00 |
| `gap` vs `projected` | 10 | 6 | 167 | +0,0002 | −0,6 | +0,1 | 0,00 | 0,00 |

Écarts économiques appariés (moyenne par partie) :

| | `projected` − `stock` | `gap` − `stock` |
|---|---:|---:|
| Planches produites | +7,60 | +7,01 |
| Outils produits | +11,06 | +11,15 |
| Outils avant facture | +0,12 | +0,13 |
| Factures impayées | −0,37 | −0,41 |
| Population / haut de gamme | 0,00 / 0,00 | 0,00 / 0,00 |
| Eau partielle | −0,13 | −0,14 |
| Nourriture < population | 0,00 | +0,10 |
| Bois extrait | +13,13 | +12,84 |
| Ateliers staffés | +6,67 | +6,48 |
| Réveils | +0,43 | **+68,93** |
| Argent moyen / final | −8,5 / −25,9 | **+120,2 / +285,1** |

Lecture : **lever le plafond achète de l'activité, pas de la progression.** Soixante-neuf réveils
supplémentaires par partie (×7) rapportent 7 planches, 11 outils et un Mark à +0,0008, avec une population,
un haut de gamme, un âge et des lits rigoureusement identiques. L'argent gagné (+120/tick moyen) est la
commerce des ateliers éveillés, qui est **indépendante du staffing** dans la loi livrée : c'est un effet de
bord de l'ablation, pas un gain du jeu.

## 6. Résultats par carte et par posture

Mark moyen (planches médianes) :

| Carte | cap2-stock | cap2-projected | cap2-gap | cap1-stock |
|---|---:|---:|---:|---:|
| `base` | 0,736 (702) | 0,737 (710) | 0,738 (710) | 0,716 (80) |
| `mirror` | 0,739 (736) | 0,739 (736) | 0,735 (736) | 0,728 (82) |
| `far` | 0,606 (40) | 0,606 (40) | 0,610 (40) | **0,708** (68) |

Apparié par carte :

| Comparaison | base | mirror | far |
|---|---|---|---|
| `projected` vs `stock` | 1 mieux / 1 pire / 59 égal (Δ +0,0019) | 0 / 0 / 61 (0,0000) | 0 / 0 / 61 (0,0000) |
| `gap` vs `stock` | 3 / 3 / 55 (Δ +0,0023) | 2 / 4 / 55 (Δ −0,0040) | 4 / 0 / 57 (Δ +0,0042) |

La carte `far` ne gagne **rien** du plafond levé (+0,004 de moyenne, quatre parties sur soixante et une) :
son écart avec `campCap = 1` (0,606 contre 0,708) n'est pas un effet du réveil. Sur place, `capCap = 2`
laisse **60 des 100 bois dans le sol** (`far`) et ne staffe que **1,25 camp sur 2** en moyenne, alors que
les ateliers staffés manquent de bois 698 ticks sur la partie : le bois est en terre, pas dans le plafond.

Par posture (61 postures, moyenne des 3 cartes) :

| Comparaison | Mieux | Pire | Égal |
|---|---:|---:|---:|
| `projected` vs `stock` | 1 | 1 | 59 |
| `gap` vs `stock` | 6 | 4 | 51 |

Les quatre postures qui perdent sous `gap` sont les `order:urgency`/`order:layered` de `mirror`
(−0,066) : plus d'ateliers éveillés = plus de lots partis en **outils** au détriment des planches
(+16 planches, −16 outils sur `urgency|mirror` ; +1 332 planches et +2 020 outils sur `layered|base`).
Le plafond ne trie donc pas seulement « réveillé / endormi » : il trie aussi la **destination du lot**.
Les meilleures postures (0,85) et les pires (0,449) sont identiques dans les trois bras.

## 7. Régressions, limites et non-régression

- **Non-régression du défaut, prouvée.** `cap2-stock` est **identique 183/183** à `cap2-lead3` de Step122
  (Mark, population, planches, outils, stock, bois extrait) : l'instrumentation ajoutée ne change aucune
  décision, et le défaut `stock` est bien le comportement Step120–122.
- **Déterminisme, prouvé.** Le rejeu complet de `cap2-projected` est **183/183 identique** (Mark,
  population, planches, outils, borne lue).
- **Clés `posture|carte`** identiques dans les quatre passes, 183 parties chacune, `campCap` 2/2/2/1,
  fenêtre 3 partout, borne publiée conforme (`stock`/`projected`/`gap`).
- **Aucun gain de progression** sous aucune variante : population, haut de gamme, âge 3, lits au centième
  près. Les +7 planches de moyenne viennent de trois à quatre parties à très gros volume (`layered|base`
  +1 332) ; la **médiane est identique** (102) et le p10/p90 du Mark ne bougent pas.
- **Limites des métriques.** `planksSpent` est un plancher de consommation (somme des baisses nettes du
  stock), pas une consommation exacte — hérité de Step121. `projectedCampCut` est une borne haute : deux
  camps sur le même gisement peuvent se surestimer, et la coupe du centre de colonie (inconditionnelle)
  n'y est pas comptée — d'où un bras `projected` volontairement conservateur. Le plafond est lu **avant**
  le tick, donc avant la coupe et avant l'affectation : c'est précisément l'écart que le bras mesure, il
  n'est pas corrigé.
- **Ce que cette étape ne prouve pas.** Elle ne dit pas si `campCap = 2` est un bon choix : elle dit que le
  plafond de réveil n'est pas ce qui l'empêche de converger. Elle ne dit rien non plus des niveaux de
  `campCap` autres que 1 et 2 (`campCap = 3` reste interdit).

## 8. Décision : KEEP

**Garder `floor(wood / 2)`, tel quel.** Trois raisons mesurées :

1. **Il n'est pas la cause.** Le retirer entièrement ne rend que +0,0008 de Mark et zéro habitant, zéro
   niveau, zéro lit, zéro tick d'âge — 181 parties sur 183 sont identiques sous `projected`.
2. **Il est la physique.** `producePlanks` nourrit `floor(wood / 2)` ateliers ; réveiller au-delà ne
   produit rien de plus ce tick, et le seul écart réel (la coupe projetée du camp) vaut +7 planches et
   +11 outils par partie, sous le bruit (1 partie mieux, 1 pire, 181 égales).
3. **Il trie.** Sous `gap`, quatre postures perdent jusqu'à 0,066 parce que les lots partent en outils au
   lieu de planches, et l'argent gagné est la commerce inconditionnelle des ateliers éveillés — de
   l'activité, pas de la progression.

Modifier une règle parce qu'un compteur signale une opportunité serait exactement l'erreur que le brief
interdit : la métrique signalait 110 962 réveils empêchés, et ces 110 962 réveils valent **+0,0008**.

## 9. Recommandation argumentée pour Step124

Le levier n'est pas le réveil, il est le **bois**, et il est déjà localisé :

- à `campCap = 2`, le second camp n'est staffé que **1,25 tick sur 2** en moyenne (`campsStaffed` 2,00 →
  1,23/1,25), et **60 des 100 bois de `far` restent dans le sol** ;
- les ateliers staffés manquent de bois **698 ticks** par partie, dès le tick **330** en médiane, alors que
  le premier tick de planche est bien plus tôt : la chaîne démarre puis se tarit ;
- l'eau et la nourriture sont au même niveau dans les trois bras : ce n'est pas elles qui bloquent.

**Step124 proposé : diagnostiquer la chaîne du bois à `campCap = 2` sur `far`** — où et quand la coupe
s'arrête (gisement épuisé, camp non staffé, part logistique, priorité d'affectation), avec les mêmes 183
parties appariées et la fenêtre 3 figée. Aucun changement de règle avant que ce diagnostic nomme la borne ;
si la borne est la priorité d'affectation ou la part logistique, ce sera une **décision propriétaire**, pas
un ajustement de harnais.

## Validations exécutées

| Commande | Résultat |
|---|---|
| `./node_modules/.bin/tsc --noEmit` | propre |
| `./node_modules/.bin/eslint .` | 0 problème |
| `node node_modules/vitest/vitest.mjs run` | **295 passés / 6 ignorés** (45 fichiers, 40 passés / 5 ignorés), 13,0 s |
| `node tools/agent/check-scenarios.mjs` | **9/9**, 8,0 s |
| `node tools/testing/audit-vacuity.mjs` | 53 fichiers / **317 déclarations** / 0 constat |
| `node tools/testing/probe-mutations.mjs --fast` | **5/5** attrapées, 0 survivant, 69,6 s |
| Build de production | non lancé : aucun fichier de `src/` n'a changé |

Tests ajoutés : `tests/governor-tools.test.ts` +4 (la borne `stock` par défaut et son rapport ; la borne qui
ne peut pas mordre quand le bois couvre le déficit ; `projected` ≡ `stock` quand aucun camp ne peut couper ;
`gap` qui réveille sans créer un seul bois), plus l'écho de `woodWakeCap` dans le test de déterminisme
Step122 → **21 tests** dans ce fichier.

## Git

Aucun commit, aucun push, aucun reset, aucun checkout : Steps116–122 restent non commités, intacts.
Fichiers touchés par cette étape :

| Fichier | Nature |
|---|---|
| `tests/selfplay.governor.ts` | instrumentation du plafond, paramètre `woodWakeCap` (défaut `stock`), écho dans `PlayResult` |
| `tests/learn-governor.test.ts` | `LEARN_WOOD_WAKE_CAP` (3 valeurs admises, erreur explicite), champ `woodWakeCap` dans `[run]` |
| `tests/governor-tools.test.ts` | +4 tests, une assertion de forme élargie (`toMatchObject`) |
| `docs/roadmap/Step123-wood-wakeup-cap.md` | ce rapport |
| `docs/roadmap/README.md` | pointeurs Current / Previous / Earlier / Older |
| `src/` | **aucun fichier touché par cette étape** — les 5 modifications visibles au `git status` sont antérieures (Steps116–119) et laissées telles quelles |

`playtest/agent/step123/` (script, `compare.mjs`, 5 journaux de 183 lignes, `tables.md`) n'est pas suivi :
`playtest/` est ignoré par Git.
