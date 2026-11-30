# Step121 — Re-mesurer `campCap` avec la politique `guard`

Statut : mesuré, reproductible, validations vertes. **Aucune règle de simulation, aucun rendement,
aucun prix, aucun seuil, aucun coût, aucune constante de jeu n'a bougé** : le changement vit dans
`tests/` (le joueur scripté et son banc) et se déclenche par deux variables d'environnement.
Date : 28 novembre 2026.
Voir : `Step118-camp-cap-measurement.md` (la mesure sans guard), `Step120-governor-tool-priority.md`
(la politique `guard`, dont cette étape est la recommandation n°2), `Step115-reference-order.md`
(la posture élue), `PLAN-corrections-2026-11-27.md` (pas B et pas C).

---

## 1. Objectif

Step118 avait mesuré `campCap = 1 / 2 / 3` avec un joueur qui **ne lisait jamais** la facture
d'outils, et conclu « garder 1 » — en écrivant explicitement que la conclusion ne tenait pas avant
le pas C. Step120 a livré le pas C côté joueur (`guard`) et recommandait de re-mesurer B.

Cette étape repose la même question, avec le joueur qui anticipe la facture :

> La politique `guard` rend-elle les camps supplémentaires économiquement intéressants, ou
> `campCap = 1` reste-t-il le meilleur compromis ?

Aucune réponse n'est présupposée. Une seule variable du protocole change entre les trois passes
(`campCap`) ; l'ablation par la politique (`shipped` contre `guard`) est mesurée à chaque valeur.

## 2. Protocole

### 2.1 Ce qui a été relu avant de toucher quoi que ce soit

| Élément | Constat |
|---|---|
| `docs/roadmap/Step118-camp-cap-measurement.md` | 549 parties, `campCap` seul paramètre (`LEARN_CAMP_CAP`), mêmes 183 clés `posture@carte` |
| `docs/roadmap/Step120-governor-tool-priority.md` | politique `guard` élue à `campCap = 1`, défaut `shipped` intact, `ELECTED_TOOL_POLICY = "guard"` |
| `tests/learn-governor.test.ts` | `CAMP_CAP` (1-3, défaut 1) et `TOOL_POLICY` (`shipped` par défaut) sont **passés à `playGame`** ; 61 postures × 3 cartes = 183 parties ; 2 400 ticks ; marquage à `MID_TICKS − 1` puis sur `markState` |
| `tests/selfplay.governor.ts` | `playGame(..., campCap, workshopCap, policy, flows, residencePolicy, tuning, toolPolicy)` ; `campCap` ne pilote que `countType(state, "lumberCamp") < campCap` ; `manageMothballs(state, tuning, toolPolicy)` |
| `ELECTED_TOOL_POLICY` | constante nommée `"guard"`, **lue par aucun fichier de `src/`** — le harnais la nomme, le banc la passe explicitement |
| `LEARN_CAMP_CAP` | entier validé (1, 2, 3, erreur sinon), défaut 1, une seule ligne modifiée en Step118 |
| Graines / cartes / durées | `BENCH_MAPS` : `base`/`selfplay`, `mirror`/`selfplay-mirror`, `far`/`selfplay-far`, 16 × 16, budget livré (100 bois en 2 gisements, 3 × 240 pierres), 2 400 ticks, `advance: opportunist`, sans événements |
| Métriques | `TickFlows` + état d'après tick + `waterServed`/`plankThroughput`/`toolReserveTarget`/`ticksUntilToolBill` (fonctions du jeu), jamais une formule réécrite |

Le mécanisme existant suffisait : **aucun paramètre nouveau**, aucune seconde logique. Deux ajouts
ciblés, tous les deux de la **traçabilité** et non du comportement (voir §3).

### 2.2 Conditions fixes

- 183 parties par configuration (61 postures × 3 cartes), 6 configurations = **1 098 parties**.
  Les 549 parties demandées sont les trois passes `guard` ; les trois passes `shipped` sont le
  témoin apparié, exécuté sur le même binaire pour que la comparaison avec Step118 ne repose pas sur
  un tableau d'il y a quatre étapes.
- Mêmes cartes, graines, postures, budget, `SHIPPED_TUNING`, règles, prix, rendements, conditions
  initiales, conditions de fin et métriques. `workshopCap = 4` partout.
- Une seule variable entre les trois configurations : `campCap`.
- Commande, par passe : `LEARN_GOVERNOR=1 LEARN_RUNS=1 LEARN_CAMP_CAP=<1|2|3>
  LEARN_TOOL_POLICY=<shipped|guard> node node_modules/vitest/vitest.mjs run tests/learn-governor.test.ts`.

### 2.3 Ce qui a changé dans le harnais (et rien d'autre)

1. **`manageMothballs` renvoie un `MothballReport`** (`{ guardUrgent, guardWoken }`) au lieu de
   `void` : `guardUrgent` dit que la condition de garde a tenu ce tick, `guardWoken` compte les
   ateliers réellement réveillés par la commande du jeu. `playGame` cumule les deux et les publie
   dans `PlayResult.guard`. Les appelants existants ignorent la valeur de retour : aucun test, aucun
   garde, aucun chiffre ne bouge (mêmes résultats `selfplay.test.ts`, voir §12).
2. **`LEARN_TOOL_POLICY=shipped` est désormais accepté** : le message d'erreur de Step120 annonçait
   les quatre valeurs mais le parseur refusait `shipped` (il ne retombait sur le défaut que si la
   variable était absente). Corrigé pour que la passe témoin puisse être nommée explicitement.
3. **Deux compteurs au banc** : `foodShortTicks` (`food < population`, une lecture d'état, pas une
   formule du jeu) pour donner un sens mesurable à « pénurie critique », et les deux compteurs de
   garde ci-dessus, émis dans chaque ligne `[run]`.

Rien d'autre. Aucun fichier de `src/`, aucune carte, aucun scénario, aucun `SHIPPED_TUNING`.

## 3. Vérification de l'activation réelle de `guard`

Trois preuves indépendantes, parce que « la variable d'environnement était réglée » n'en est pas une.

**a. Ce que chaque partie a réellement joué.** Chaque ligne `[run]` porte `"toolPolicy"` et
`"campCap"` lus depuis l'appel à `playGame`. Les 183 lignes de chaque passe portent la même valeur :

| Passe | `toolPolicy` (183/183) | `campCap` (183/183) | ateliers réveillés |
|---|---|---|---|
| `shipped-cap1/2/3` | `shipped` | 1 / 2 / 3 | 0 |
| `guard-cap1` | `guard` | 1 | 4 177 |
| `guard-cap2` | `guard` | 2 | 2 141 |
| `guard-cap3` | `guard` | 3 | 3 334 |

**b. La politique est exercée, pas seulement configurée.** Les compteurs sortent de la décision
elle-même :

| Passe | parties avec urgence | ticks d'urgence (cumul) | ateliers réveillés (cumul) |
|---|---:|---:|---:|
| `shipped-cap1` | 0/183 | 0 | 0 |
| `shipped-cap2` | 0/183 | 0 | 0 |
| `shipped-cap3` | 0/183 | 0 | 0 |
| `guard-cap1` | **180/183** | 40 367 | 4 177 |
| `guard-cap2` | **168/183** | 30 428 | 2 141 |
| `guard-cap3` | **168/183** | 43 573 | 3 334 |

Trois parties sur 183 à `cap1` ne rencontrent jamais l'urgence (elles paient leur facture sans
aide) ; les trois passes `shipped` rapportent exactement zéro, ce qui est la contre-preuve : le
compteur ne compte pas autre chose que la garde.

**c. Reproductibilité.** La passe `guard` à `campCap = 2` a été rejouée intégralement : `diff` des
183 lignes `[run]` → **183/183 identiques caractère pour caractère**. Les 183 clés `posture@carte`
sont identiques dans les six passes (comparées triées) : aucun tirage manquant, aucun doublon,
aucune partie abandonnée, aucune assertion en échec (les 183 parties terminent leur budget).

## 4. Résultats des 549 parties (et du témoin)

Moyennes sur 183 parties, médianes entre parenthèses.

### 4.1 Le tableau principal

| Métrique | cap 1 | cap 2 | cap 3 |
|---|---:|---:|---:|
| **Mark** | **0,717** (0,734) | 0,693 (0,710) | 0,669 (0,656) |
| Mark p10 / p50 / p90 | 0,524 / 0,734 / 0,859 | 0,525 / 0,710 / 0,882 | 0,525 / 0,656 / 0,863 |
| Mark min / max | 0,495 / 0,913 | 0,411 / 0,935 | 0,486 / 0,944 |
| Mark, cibles strictes (Step109) | 0,652 (0,640) | 0,619 (0,622) | 0,602 (0,552) |
| Population finale | **44,28** (48) | 42,50 (45) | 42,21 (47) |
| Haut de gamme (`ladder`) | **17,75** (0) | 13,82 (0) | 11,89 (0) |
| Lits (`home`) | 44,28 | 42,59 | 42,21 |
| Ligne `tools` | **18,88** (22) | 16,04 (0) | 10,45 (0) |
| Ligne `industry` | 1,72 (2) | 2,27 (3) | 2,81 (4) |
| Tick de l'âge 3 | 404 (403) | 413 (400) | 445 (411) |
| Parties sans âge 3 | 3/183 | 15/183 | 15/183 |

### 4.2 Outils et factures

| Métrique | cap 1 | cap 2 | cap 3 |
|---|---:|---:|---:|
| Outils disponibles avant facture | **18,45** (22,99) | 15,79 (0,66) | 10,12 (0,50) |
| Part des factures en déficit | 0,710 | **0,540** | 0,788 |
| Taille moyenne de la facture | 34,72 | 32,01 | 33,01 |
| Postes impayés par facture | **17,13** (13,64) | 17,11 (18,13) | 23,05 (22,80) |
| Factures impayées (parties) | 71,37 (99) | **53,89** (90) | 77,86 (99) |
| Postes vitaux au repos par facture | 16,78 (12,61) | **16,60** (18,03) | 21,71 (19,48) |
| Outils produits | **1 774** (2 040) | 1 539 (60) | 974 (52) |
| Postes au repos (moyenne par tick) | **0,718** | 0,715 | 0,956 |
| Ateliers réveillés par la garde | 22,8 | 11,7 | 18,2 |
| Ticks d'urgence de la garde | 221 | 166 | 238 |

### 4.3 Ressources et production

| Métrique | cap 1 | cap 2 | cap 3 |
|---|---:|---:|---:|
| Planches produites | 339 (80) | **561** (102) | 153 (46) |
| Planches sorties du stock | 25,67 (26) | 26,91 (28) | 28,90 (30) |
| Stock final de planches | 316 (52) | **539** (78) | 129 (21) |
| Planches / tick | 0,141 | **0,234** | 0,064 |
| Bois extrait (brut) | 1 227 (1 616) | **1 353** (128) | 644 (99) |
| Bois consommé | 1 226 (1 614) | 1 331 (110) | 639 (96) |
| Stock de bois final | 1,30 (0) | 22,43 (0) | 4,96 (0) |
| Ticks-camp staffé | 1 328 (2 029) | 2 563 (4 041) | **3 798** (5 861) |
| Ticks-atelier staffé | 643 (896) | **782** (69) | 696 (63) |
| Ateliers staffés sans planche | 553 (752) | **387** (14) | 470 (18) |
| Ateliers staffés sans bois | 524 (660) | 698 (21) | 595 (14) |
| Nourriture produite | **104 121** | 99 663 | 98 216 |
| Ticks d'eau non couverte aux factures | 20,08 (0) | **20,02** (1) | 26,83 (1) |
| Ticks de soif (`water < 1`) | **26,05** (0) | 26,79 (7) | 34,59 (5) |
| Ticks de couverture d'eau partielle | **27,07** (0) | 28,18 (17) | 35,21 (14) |
| Ticks de nourriture sous la population | **224** (4) | 260 (4) | 263 (66) |
| Argent moyen / final | **19 579** / 48 737 | 17 851 / 44 458 | 16 623 / 41 489 |

### 4.4 Main-d'œuvre

| Métrique | cap 1 | cap 2 | cap 3 |
|---|---:|---:|---:|
| Postes pourvus (moy.) | **31,13** | 30,75 | 31,00 |
| Postes vitaux (moy.) | **29,76** | 28,82 | 28,63 |
| Postes de queue (moy.) | 1,37 | 1,93 | **2,37** |
| Bras libres (moy.) | **7,74** | 6,63 | 6,13 |
| Population moyenne | **38,87** | 37,38 | 37,13 |

### 4.5 Robustesse (nombre de parties)

| Lecture | cap 1 | cap 2 | cap 3 |
|---|---:|---:|---:|
| Aucune planche produite | 0 | 0 | 0 |
| Aucun camp staffé | 0 | 0 | 0 |
| Aucun atelier staffé | 0 | 0 | 0 |
| Factures impayées > 0 | 176 | **160** | 168 |
| Soif (eau < 1 au moins un tick) | **72** | 98 | 96 |
| Eau partielle au moins un tick | **78** | 120 | 114 |
| Nourriture < population au moins un tick | 112 | **98** | 116 |
| Âge 3 non atteint | 3 | 15 | 15 |

## 5. Comparaison avec Step118

| `campCap` | Step118 (publié, sans guard) | Témoin re-mesuré (sans guard) | Step121 (`guard`) | Δ guard − témoin |
|---|---:|---:|---:|---:|
| 1 | 0,680 (0,71) | 0,683 (0,707) | **0,717** (0,734) | **+0,034** |
| 2 | 0,630 (0,58) | 0,628 (0,583) | 0,693 (0,710) | **+0,065** |
| 3 | 0,620 (0,56) | 0,618 (0,562) | 0,669 (0,656) | **+0,051** |

Le témoin re-mesuré reproduit le tableau de Step118 **à 0,003 près** sur les trois valeurs ; le
petit écart est signalé plutôt que lissé, et la comparaison ci-dessous utilise le témoin re-mesuré
(même binaire, mêmes compteurs) pour que l'ablation ne porte que sur la politique.

| Lecture | Cap 1 (S118 → S121) | Cap 2 (S118 → S121) | Cap 3 (S118 → S121) |
|---|---|---|---|
| Mark moyen | 0,680 → **0,717** | 0,630 → **0,693** | 0,620 → **0,669** |
| Mark médian | 0,71 → **0,734** | 0,58 → **0,710** | 0,56 → **0,656** |
| Planches produites (médiane) | 80 → 80 | 40 → **102** | 42 → **46** |
| Outils disponibles avant facture | 13,9 → 18,4 | 9,4 → 15,8 | 6,6 → 10,1 |
| Postes impayés / facture | 20,6 → 17,1 | 21,2 → 17,1 | 24,9 → 23,1 |
| Ticks d'eau non couverte aux factures | 29,8 → 20,1 | **40,9 → 20,0** | **41,2 → 26,8** |
| Ticks-atelier staffés | 528 → 643 | 494 → 782 | 468 → 696 |
| Bois extrait | 1 086 → 1 227 | 1 001 → 1 353 | 520 → 644 |
| Population finale | 43,0 → 44,3 | 40,3 → 42,5 | 40,3 → 42,2 |
| Haut de gamme | 14,0 → 17,8 | 7,3 → 13,8 | 6,1 → 11,9 |

**Bénéfice marginal des camps supplémentaires**, mesuré dans les deux régimes :

| Comparaison | Sans guard | Avec guard | Effet de la politique |
|---|---:|---:|---|
| cap 2 − cap 1 (Δ moyen) | −0,0556 | **−0,0241** | divise la pénalité par 2,3 |
| cap 3 − cap 1 (Δ moyen) | −0,0660 | **−0,0485** | divise la pénalité par 1,4 |
| cap 3 − cap 2 (Δ moyen) | — | −0,0244 | — |
| cap 2 − cap 1 (Δ médian) | −0,124 | **−0,024** | — |
| Parties où cap 2 bat cap 1 (apparié) | 71/183 | **92/183** | 50 % contre 39 % |
| Parties où cap 3 bat cap 1 (apparié) | 60/183 | 67/183 | 37 % contre 33 % |

Autrement dit : **la garde ne rend pas les camps supplémentaires gagnants, elle en divise le coût.**
Le point d'équilibre n'est plus à 2 contre 1 sur le mark moyen mais sur le haut de gamme (13,8
contre 17,8 : encore perdu), et sur la carte `far` (0,606 contre 0,708 : encore perdu).

## 6. Résultats par carte

| Carte | cap 1 | cap 2 | cap 3 | Sans guard (1/2/3) |
|---|---:|---:|---:|---|
| `base` | 0,716 | **0,736** | 0,698 | 0,675 / 0,655 / 0,633 |
| `mirror` | 0,728 | **0,739** | 0,716 | 0,693 / 0,667 / 0,654 |
| `far` | **0,708** | 0,606 | 0,593 | 0,683 / 0,562 / 0,565 |

Lecture : à `cap 2`, la garde fait **gagner** `base` (+0,021 contre cap 1) et `mirror` (+0,011), et
`far` reste le trou (0,606, +0,044 contre le même cap sans garde mais −0,102 contre cap 1). `far`
est la carte où les gisements sont les plus loin : un deuxième camp y coûte des trajets et des bras
que la garde ne rend pas. À `cap 3`, aucune carte ne dépasse cap 1.

## 7. Résultats par posture

61 postures × 3 cartes. Postures qui décident du classement :

| Posture | cap 1 | cap 2 | cap 3 |
|---|---:|---:|---:|
| `ws:shipped get:managed houses:prefer order:layered` (élue Step115) | **0,886** | 0,820 | 0,833 |
| `ws:shipped get:managed houses:depth order:layered` | **0,880** | 0,820 | 0,833 |
| `ws:shipped get:managed houses:prefer order:industryFirst` | 0,842 | **0,859** | 0,802 |
| `ws:managed get:managed houses:depth order:industryFirst` | 0,834 | **0,852** | 0,809 |
| `ws:managed get:shipped houses:prefer order:shipped` | **0,858** | 0,815 | 0,770 |
| `ws:shipped get:managed houses:prefer order:shipped` | **0,828** | 0,584 | 0,741 |
| `ws:shipped get:managed houses:prefer order:urgency` | **0,857** | 0,746 | 0,755 |
| `baseline` (joueur livré, 24 habitants) | 0,513 | 0,530 | **0,546** |

Par famille de politique de palier (20 postures × 3 cartes chacune, sauf `shipped` = 1) :

| Famille | cap 1 | cap 2 | cap 3 | Sans guard, cap 1 |
|---|---:|---:|---:|---:|
| `houses:prefer` | **0,719** | 0,692 | 0,664 | 0,666 |
| `houses:depth` | **0,712** | 0,694 | 0,673 | 0,659 |
| `houses:never` | 0,732 | 0,702 | 0,676 | 0,734 |
| `houses:shipped` (joueur livré) | 0,513 | 0,530 | **0,546** | 0,513 |

Ce que la structure du classement dit, posture par posture :

- **cap 2 n'améliore que 21 postures sur 61** (contre 14 sans garde) et en dégrade 40. Les gains sont
  concentrés là où le gisement manque : les postures `get:shipped` (bûcheron jamais géré) et les
  ordres `industryFirst` gagnent jusqu'à **+0,140** (`ws:shipped get:shipped houses:prefer
  order:industryFirst` : 0,527 → 0,668).
- Les postures qui perdent le plus sont celles qui jouent déjà bien : `order:urgency` (−0,11) et la
  posture élue `order:layered` (−0,066). La garde protège une facture, elle ne remplace pas un
  joueur qui gère déjà sa chaîne.
- Le joueur livré (24 habitants, aucun atelier, aucune maison achetée) reste **insensible** à la
  politique — mêmes chiffres au digit près dans les deux régimes — et préfère toujours `cap 3`
  (0,513 / 0,530 / 0,546) : il ne consomme pas d'outils, la facture ne le concerne pas.
- Les postures `houses:never` ne gagnent rien à la garde à cap 1 (0,732 contre 0,734 sans) : elles
  n'achètent pas de palier, donc les outils supplémentaires ne servent qu'à payer une facture plus
  grosse. C'est la régression Step120, confirmée à `campCap` 1 et atténuée à 2.

## 8. Interactions entre `guard` et `campCap`

**1. La garde et le camp attaquent le même verrou, mais pas du même côté.** Step118 avait décrit la
boucle : plus de postes → facture plus grosse → facture impayée → puits au repos → eau sous la
population → ateliers endormis → plus d'outils. La garde casse le maillon « ateliers endormis » ; le
camp, lui, ajoute des postes et une facture. Résultat mesuré : la garde rapporte **d'autant plus que
la facture est grosse** (+0,034 à cap 1, +0,065 à cap 2, +0,051 à cap 3) — c'est exactement le
symptôme d'un correctif qui vise la facture, pas le nombre de camps.

**2. L'eau se rétablit presque entièrement à cap 2.** Ticks d'eau non couverte aux factures :
40,9 (cap 2 sans garde) → **20,0** (cap 2 avec garde), soit le niveau de cap 1 (20,1). À cap 3 :
41,2 → 26,8, encore loin. C'est le meilleur argument pour la garde : le verrou décrit par Step118 a
bien été cassé, et il l'a été **sans changer une règle**.

**3. La chaîne du bois n'est plus bloquée en aval à cap 2.** Bois extrait 1 001 → 1 353, bois
consommé 898 → 1 331, planches 444 (médiane 40) → **561 (médiane 102)**, planches/tick 0,19 → 0,23,
ateliers staffés sans planche 231 → 387 ticks. À `campCap = 2` avec garde, la colonie transforme
enfin ce que ses deux camps extraient — c'était l'hypothèse de Step118, la voici mesurée.

**4. Mais le camp prend des bras aux postes vitaux.** Postes vitaux pourvus : 29,76 (cap 1) →
28,82 (cap 2) → 28,63 (cap 3) ; bras libres 7,74 → 6,63 → 6,13 ; postes de queue 1,37 → 1,93 →
2,37 ; population moyenne 38,87 → 37,38 → 37,13. Le camp supplémentaire ne crée pas de main-d'œuvre :
il en déplace, et à cap 2 c'est encore une perte nette de 0,8 poste vital.

**5. Le coût résiduel de cap 2 est le haut de gamme, pas la survie.** À cap 2 avec garde, les
factures sont payées comme à cap 1 (17,11 contre 17,13 postes impayés par facture), l'eau est au
même niveau, les planches sont meilleures, et pourtant le mark perd 0,024 : le haut de gamme tombe de
17,8 à 13,8 et la population de 44,3 à 42,5. Le camp achète de la production de bois au prix d'un lit
et d'un palier — exactement l'arbitrage que le barème actuel ne rémunère pas.

**6. À cap 3, la garde ne suffit plus.** Bois extrait 644 (contre 1 227 à cap 1), planches 153,
outils avant facture 10,1, postes impayés 23,1 par facture, eau non couverte 26,8 ticks : trois
camps demandent plus de bois et plus de bras que la carte n'en offre, et la garde réveille des
ateliers que le bois ne suit pas (698 ticks d'atelier staffé sans bois à cap 2, 595 à cap 3).

**7. Le gain de la garde est robuste, celui du camp ne l'est pas.** Comparaisons appariées :
`guard` contre `shipped` → 56/18/109 à cap 1, **55/6/122** à cap 2, 65/15/103 à cap 3 (peu de
parties pires, beaucoup de neutres). `cap 2` contre `cap 1` → 92 mieux / 90 pires / 1 égal : le camp
supplémentaire est un **échange**, pas un gain.

## 9. Régressions et limites

### 9.1 Régressions observées

1. **`campCap = 2` et `3` restent des reculs de mark** (−0,024 et −0,048 contre cap 1 avec garde),
   avec 40 et 45 postures sur 61 qui perdent.
2. **Le haut de gamme baisse avec le nombre de camps** : 17,75 / 13,82 / 11,89. C'est la ligne la
   plus sensible au compromis et elle ne se redresse pas.
3. **Les postures `houses:never` ne gagnent rien à la garde** : 0,732 contre 0,734 sans garde à
   cap 1 ; la garde paie une facture qui ne leur achète aucun palier.
4. **Ateliers staffés sans bois** : 421 (sans garde, cap 1) → 524 (avec garde, cap 1) → 698 (cap 2) →
   595 (cap 3). La garde réveille des ateliers que le bois ne suit pas toujours ; le plafond
   `floor(wood / 2)` limite les dégâts sans les annuler.
5. **Ticks de nourriture sous la population** : médiane 4 à cap 1 et 2 mais **66 à cap 3**, et la
   moyenne monte (224 → 260 → 263). À cap 3, la colonie est plus souvent courte.
6. **Soif et eau partielle** augmentent avec le nombre de camps (72 → 98 → 96 parties avec soif),
   même si la garde les réduit fortement à cap 2 par rapport au même cap sans garde (114 → 98).
7. **La facture grossit avec la colonie** (33,7 → 34,7 entre sans-garde et garde à cap 1) : la garde
   garde des ateliers éveillés, donc facturés ; la colonie est aussi plus grande.

### 9.2 Limites

- **Un seul banc** : 61 postures × 3 cartes 16 × 16, 2 400 ticks, sans événements. Rien ici ne dit
  ce que `campCap` vaut sur la carte livrée 24 × 24 ni en partie longue.
- **`campCap` n'existe pas dans le jeu** : c'est un plafond du harnais (`countType(state,
  "lumberCamp") < campCap`). La conclusion porte sur le joueur scripté, pas sur une règle.
- **Politique = joueur, pas règle** : `ELECTED_TOOL_POLICY` n'est lu par aucun fichier de `src/` ;
  `playGame` garde `shipped` par défaut ; le jeu livré n'a pas changé.
- **La fenêtre de garde n'est pas balayée** : `TOOL_RESERVE_LEAD_TICKS = 3` reste un choix argumenté
  par l'arithmétique, et le plafond bois aussi. Un balayage dirait si 3 est un bord ou un plateau ;
  il est recommandé en Step122 et **volontairement pas fait ici**.
- **Écart de 0,003 avec Step118** : le témoin re-mesuré ne reproduit pas Step118 au chiffre près
  (0,683 / 0,628 / 0,618 contre 0,680 / 0,630 / 0,620). L'écart est dans le bruit de la mesure
  elle-même — le protocole est identique et les 183 clés sont les mêmes — mais il est publié plutôt
  que corrigé, et la comparaison principale utilise le témoin re-mesuré.
- **« Pénurie critique »** est définie ici par trois lectures d'état : `water < 1` (soif),
  `food < population` (une journée de nourriture pour toutes les bouches) et la couverture d'eau
  `waterServed(stock, production, pop) < pop` (la lecture du panneau). Aucune n'est la consommation
  interne du tick, qui n'est pas exportée.
- **Planches consommées** = delta négatif du stock : la simulation ne publie pas de flux de
  consommation de planches, donc la ligne inclut construction et outils, pas seulement les chantiers.
- **Bois extrait** = `TickFlows.woodProduced`, donc il inclut la repousse (Step018).
- **La garde ne remplace pas le bois** : à bois nul elle ne réveille rien. Une colonie sans bûcheron
  ni stock reste dans le piège, ce que cette mesure ne prétend pas corriger.

## 10. Configuration recommandée et justification

**Garder `campCap = 1` comme valeur écrite du banc, avec `guard` actif.** Ce n'est pas un refus du
progrès mesuré : la garde est un gain net et robuste (+0,034 / +0,065 / +0,051 selon le cap, peu de
régressions), et elle a bien cassé le verrou de Step118. Mais elle ne renverse pas le compromis des
camps :

1. **Sur le mark, cap 1 gagne partout** : 0,717 contre 0,693 et 0,669 en moyenne, 0,734 contre 0,710
   et 0,656 en médiane. Le p10 est identique (0,524 / 0,525 / 0,525), donc ce n'est pas un effet de
   queue : c'est le corps de la distribution qui baisse.
2. **Aucune carte ne préfère cap 3**, et `far` préfère cap 1 de 0,10.
3. **Le haut de gamme, qui est la monnaie du barème, baisse de 22 %** entre cap 1 et cap 2.
4. **Le camp supplémentaire est un échange, pas un gain** : 92 parties mieux contre 90 pires à cap 2 ;
   il achète des planches (+65 %) et du bois (+10 %) avec de la population (−1,8), des lits (−1,7) et
   des postes vitaux (−0,9).
5. **Cap 3 est disqualifié** : bois extrait divisé par 2 par rapport à cap 1, planches 153, outils
   avant facture 10,1, 15 parties sans âge 3. La garde y perd elle-même son efficacité (elle réveille
   des ateliers que le bois ne nourrit pas).

**Ce que la mesure change quand même** : `campCap = 2` n'est plus la catastrophe de Step118 (0,630 →
0,693, médiane 0,583 → 0,710, eau 41 → 20 ticks, planches médianes 40 → 102) et il faut cesser de le
présenter comme « cassé par construction ». Il est **proche** de cap 1 (0,024 d'écart, avec une queue
haute meilleure : p90 0,882 contre 0,859) — assez proche pour qu'un second levier (fenêtre de garde,
plafond bois, prix du palier) puisse le faire passer devant, et c'est exactement ce que Step122 doit
tester avant que quiconque élise un chiffre.

Niveau de confiance :

- **Élevé** sur la mesure : 1 098 parties déterministes, 183 couples appariés par comparaison, six
  passes aux clés identiques, `guard` exercé dans 180 / 168 / 168 parties et rejoué à l'identique.
- **Élevé** sur « la garde divise le coût du camp par 2,3 » : c'est un écart apparié, pas une moyenne
  de tableaux séparés.
- **Moyen** sur « cap 2 ne peut pas gagner » : l'écart est de 0,024 avec un haut de gamme en recul,
  mais la queue haute est meilleure et un seul paramètre de la politique n'a pas été balayé.
- **Faible** sur la généralisation au jeu livré : le harnais n'est pas la partie du propriétaire.

## 11. Recommandation pour Step122

1. **Balayer la fenêtre de garde** (`TOOL_RESERVE_LEAD_TICKS` = 2, 3, 4, 6) **à `campCap` 1 et 2
   seulement**, une variable à la fois, sur les mêmes 183 parties. Hypothèse à tester : à cap 2 la
   garde dispose de plus de bois et d'ateliers, donc une fenêtre plus longue pourrait convertir
   l'échange en gain ; à cap 1, une fenêtre plus longue devrait au contraire coûter des planches.
2. **Suivre les planches comme métrique de premier plan**, pas en annexe : c'est la ligne qui a le
   plus bougé dans cette étape (339 / 561 / 153) et c'est le carburant du palier.
3. **Ne pas tester le plafond bois en même temps que la fenêtre.** `floor(wood / 2)` a un effet
   mesuré (698 ticks d'atelier staffé sans bois à cap 2) : c'est un second facteur, à balayer après.
4. **Ne pas relancer `campCap = 3`** sans un changement qui lui donne du bois : la mesure est nette
   (644 extrait, 153 planches) et un nouveau passage ne ferait que confirmer.
5. **Ne pas toucher aux règles** pour « aider » cap 2 : ce que cette étape montre, c'est que le
   levier restant est dans la politique du joueur (fenêtre, plafond, palier), pas dans les prix.

## 12. Validations exécutées

| Commande | Résultat |
|---|---|
| `./node_modules/.bin/tsc --noEmit` | OK |
| `./node_modules/.bin/eslint .` | 0 constat |
| `node node_modules/vitest/vitest.mjs run` | **289 passés / 6 ignorés**, 45 fichiers (40 passés, 5 ignorés), 15,4 s |
| `node tools/agent/check-scenarios.mjs` | **9/9**, 8,8 s (fins 614 / 574 / 812 inchangées) |
| `node tools/testing/audit-vacuity.mjs` | 53 fichiers / **311 déclarations** / 0 constat |
| `node tools/testing/probe-mutations.mjs --fast` | **5/5 attrapées**, 0 survivante (81,4 s) |
| Build (`vite.js build`) | **non exécuté** : aucun fichier de `src/` touché par l'étape |
| Navigateur | **non exécuté** : aucune interface touchée |
| Banc, 6 passes × 183 parties | `shipped` et `guard` × `campCap` 1/2/3, ~70 s par passe ; 183 clés identiques ; `guard` à cap 2 rejoué → **183/183 identiques** |
| `tests/governor-tools.test.ts` | **15 tests** (14 de Step120 + 1 nouveau sur le compteur d'activation), tous verts |

Les 288 tests de Step120 deviennent **289** : une assertion ajoutée, aucune supprimée ni affaiblie.
Les gardes Steps113-119 jouent toujours `playGame` avec ses défauts (`shipped`, `campCap = 1`) :
leurs chiffres sont inchangés (base 0,862 · mirror 0,913 · far 0,883 pour la posture élue).

## 13. État Git

- Branche `main`, HEAD `e59dbb5` — **aucun commit, aucun push**.
- Préexistants (Steps116-120, audit, plan, `tools/dev/`), préservés tels quels : `docs/STATE.md`,
  `docs/roadmap/README.md`, `eslint.config.js`, `src/app/boot.ts`, `src/app/ui/statsPanel.ts`,
  `src/application/queries/alerts/tools.ts`, `src/application/queries/stats.ts`,
  `tests/residence-levels.test.ts`, `tests/selfplay.objectives.ts`, `tests/selfplay.test.ts`,
  `tests/wear.test.ts`, `tools/agent/README.md`, `tools/agent/play.ts`, `src/content/world.ts`, docs
  non suivis.
- Apportés par cette étape :
  - `docs/roadmap/Step121-camp-cap-with-guard.md` (nouveau) ;
  - `tests/selfplay.governor.ts` : `MothballReport` renvoyé par `manageMothballs`, cumul dans
    `PlayResult.guard` (déjà modifié par Step120 : rien n'a été reformaté) ;
  - `tests/learn-governor.test.ts` : `LEARN_TOOL_POLICY=shipped` accepté, compteurs
    `foodShortTicks` / `guardUrgentTicks` / `guardWoken` dans la ligne `[run]` (déjà modifié) ;
  - `tests/governor-tools.test.ts` : un test de plus (15) ;
  - `docs/roadmap/README.md` : pointeur « Current step » mis à jour.
- Journaux des six passes et script d'agrégation dans `playtest/agent/step121/` (non suivis, ignorés
  par Git comme `playtest/`).
- `docs/STATE.md` **non modifié** : la vérification globale exigée par la consigne n'est pas faite.
