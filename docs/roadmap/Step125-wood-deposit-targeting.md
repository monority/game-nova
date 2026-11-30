# Step125 — Un camp par gisement : corriger le placement du joueur scripté

**Statut :** correction mesurée, **KEEP**, **aucune règle de simulation touchée**.
**Date :** 2026-11-28.
**Banc :** 4 passes × 183 parties = **732 parties** déterministes (dont un rejeu complet), fenêtre 3, `guard`, borne `stock`.
**Portée :** `tests/selfplay.governor.ts` (politique du joueur), harnais seulement. `src/` intact.

---

## 1. Comportement initial

Step124 avait laissé la cause racine nommée mais pas corrigée : `tryBuildNearDeposit`,
dans `tests/selfplay.governor.ts`, parcourait `Object.keys(deposits).sort()` — un tri **de
chaînes** — et prenait la première cellule libre autour du premier gisement de la liste,
sans jamais regarder si un camp desservait déjà ce gisement.

Sur `far`, la liste est `["12,4", "3,3"]` : `"12,4"` (40 unités) passe avant `"3,3"`
(60 unités). Conséquences mesurées en Step124, rejouées ici comme **contrôle** (§5) :

- les deux camps s'installent autour du gisement de 40 (`(13,4)` puis `(12,5)`), 61/61 parties ;
- le gisement de 60 ne reçoit **jamais** de camp et reste à 60/60 pendant 2 400 ticks ;
- `(12,5)` est la seule cellule libre autour du 40 (`(11,4)` bloquée, `(12,3)` carrière) :
  en `campCap = 1` elle porte le **parc** qui régénère le gisement, en `campCap = 2` le
  second camp la prend et la coupe s'arrête définitivement à t≈351 (40 unités extraites,
  31,8 planches, Mark 0,606) ;
- `campCap = 1` (parc en `(12,5)`) extrait 911 unités et marque 0,708.

Trois défauts distincts, tous dans le **joueur**, aucun dans une loi de la colonie :

1. un second camp partage une source **au lieu d'en ouvrir une** ;
2. il chasse le bâtiment qui **régénère** cette source ;
3. l'ordre de visite est un tri de chaînes, donc un hasard de nommage de cellules.

## 2. Changement minimal réalisé

Aucune règle du jeu, aucun coût, aucun rendement, aucun staffing, aucune repousse,
aucune carte livrée. Trois ajouts, tous dans le harnais :

**a) La lecture de la desserte** (`depositServedBy`) : un gisement est *desservi* quand un
bâtiment **du même métier** est orthogonalement adjacent — la seule position depuis
laquelle `extractAdjacent` prélève. Un gisement épuisé reste desservi (son entrée ne quitte
jamais le monde).

**b) L'ordre de visite** (`depositBuildOrder`), une fonction pure :

| Politique | Ordre |
|---|---|
| `first` | l'ordre canonique `Object.keys(deposits).sort()` — **exactement** le comportement Steps032–124 |
| `spread` | les gisements **non desservis** dans cet ordre canonique, puis les gisements desservis dans le même ordre |

Chaque gisement apparaît **une seule fois**, l'ordre est stable, il n'y a ni distance, ni
score, ni aléa. Le fallback est structurel : si la préférence ne peut pas construire (aucune
cellule admissible, budget insuffisant), la seconde moitié de la liste redonne exactement le
parcours d'avant.

**c) Le branchement** : `tryBuildNearDeposit` a été **hissé au niveau module** (même corps,
même ordre de cellules, même pose de route) uniquement pour être testable, et prend la
politique en paramètre. `playGame` expose `depositPolicy` (écho dans `PlayResult`), le banc
le lit dans `LEARN_DEPOSIT_POLICY` et le publie dans chaque ligne `[run]`.

Points volontairement **non** changés :

- le **parc** garde `first` (appel explicite). Il n'extrait rien : c'est l'outil de repousse,
  et Step124 a montré que le déplacer est un second effet. Le préférer sur un gisement non
  desservi aurait été une autre expérience, pas cette correction ;
- `campCap`, les coûts, `toolReserveLeadTicks`, `woodWakeCap`, `SHIPPED_TUNING`, la politique
  de repos, la carte livrée : inchangés ;
- le tri canonique reste la base des deux politiques (aucun tri nouveau, aucun `localeCompare`).

Le défaut du joueur scripté devient la politique **élue** par cette mesure :
`ELECTED_DEPOSIT_POLICY = "spread"` (nommée, comme `ELECTED_TOOL_POLICY` de Step120).
`first` reste sélectionnable pour rejouer les Steps032–124.

## 3. Tests ajoutés

`tests/deposit-targeting.test.ts`, **6 tests**, tous sur un plateau contrôlé (`blockedCells`
vidé, dépôts `(12,4) = 40` et `(3,3) = 60`, la géométrie de `far`) :

| Test | Ce qu'il pin |
|---|---|
| préférence | camp en `(13,4)` (dessert `(12,4)`) ⇒ `spread` ordonne `["3,3","12,4"]` et construit en `(4,3)` ; `first` ordonne l'inverse |
| fallback « tous desservis » | deux gisements desservis ⇒ `spread` redonne l'ordre canonique et reprend la cellule suivante de `(12,4)`, `(11,4)` |
| fallback « aucune cellule admissible » | les 4 voisines de `(3,3)` bloquées ⇒ le camp part en `(13,4)`, pas sur le gisement inaccessible |
| déterminisme | deux appels identiques, chaque gisement une seule fois, et **l'ordre d'insertion** du record de dépôts ne fuit pas dans le résultat |
| aucune cellule invalide | les 8 cellules utiles bloquées ⇒ `false`, aucun bâtiment, **aucune route payée** |
| non-régression | `first` redonne `Object.keys(deposits).sort()` et l'ancienne cellule ; un seul gisement ⇒ `spread` ≡ `first` |

## 4. Protocole expérimental

| Configuration | `campCap` | Placement | Journal |
|---|---:|---|---|
| Référence | 1 | `first` (politique des Steps032–124) | `cap1-first` |
| Contrôle | 2 | `first` | `cap2-first` |
| **Candidate** | 2 | **`spread`** | `cap2-spread` |
| Rejeu | 2 | `spread` | `cap2-spread-replay` |

Paramètres figés, identiques à Step124 : politique d'outils `guard`, fenêtre d'anticipation
**3** ticks, `woodWakeCap = stock`, 61 postures × 3 cartes (`base`, `mirror`, `far`),
mêmes graines, mêmes ressources (100 bois, 720 pierre), 2 400 ticks, aucun événement.
Une seule variable change entre contrôle et candidate : `depositPolicy`.

Contrôles de protocole (§10) : 183 lignes `[run]` par passe, clés `posture|carte` identiques,
valeurs reçues relues sur `PlayResult`, rejeu **183/183 identique** (JSON complet), et les
deux passes `first` redonnent **183/183 identiques** aux journaux Step124 — donc le
hissage du code et l'instrumentation n'ont rien changé au joueur de référence.

## 5. Résultats complets

### 5.1 Approvisionnement par carte (moyenne (médiane) sur 61 postures)

| Mesure | `far` contrôle | `far` candidate | `base` contrôle | `base` candidate | `mirror` contrôle | `mirror` candidate |
|---|---:|---:|---:|---:|---:|---:|
| Bois extrait (brut) | 40 (40) | **2 146** (2 670) | 2 070 (2 631) | 1 649 (2 104) | 1 949 (2 592) | 1 423 (1 999) |
| Bois restant au sol (fin) | 60 (60) | **32,7** (2) | 73,7 (62) | 33,1 (40) | 58,5 (42) | 47,1 (58) |
| Gisements desservis | 1,00 | **2,00** | 1,00 | **2,00** | 1,00 | **2,00** |
| Gisements jamais desservis | 1,00 | **0,00** | 1,00 | **0,00** | 1,00 | **0,00** |
| Camps sur un gisement partagé | 2,00 | **0,00** | 2,00 | **0,00** | 2,00 | **0,00** |
| Premier tick de coupe | 329 | 329 | 329 | 329 | 329 | 329 |
| Dernier tick de coupe | 352 | **1 727** | 1 698 | 1 699 | 1 726 | 1 730 |
| Premier épuisement | 352 | **396** | 363 | 374 | 387 | 361 |
| Repousse cumulée sur les gisements | 0,00 | **144** | 123 | 319 | 128 | 288 |
| Ticks de gisement avec du bois **sans camp** | 2 726 | **653** | 2 726 | **653** | 2 726 | **653** |
| Ticks avec camp mais aucune coupe | 13,1 | 1 369 | 694 | 861 | 678 | 870 |

Lecture : sur les trois cartes, **les deux gisements sont desservis dans 61/61 parties** et
**aucun gisement n'est partagé**. Les ticks « du bois sans aucun camp » tombent de 2 726 à
653 (il ne reste que la fenêtre avant la construction et les gisements vidés).

### 5.2 `far`, gisement par gisement (moyenne / médiane)

| Cellule | Capacité | Prélevé | Repoussé | Restant | Dernier passage à 0 (médiane) | Dernière coupe (médiane) | Camps adjacents |
|---|---:|---:|---:|---:|---:|---:|---:|
| `12,4` contrôle | 40 | 40,0 | 0,0 | 0,0 | 351 | 351 | 2,00 |
| `12,4` candidate | 40 | 102 (122) | **75,4** (83) | 13,6 (1) | **2 382** | **2 382** | **1,00** |
| `3,3` contrôle | 60 | 0,0 | 0,0 | 60,0 | — | — | 0,00 |
| `3,3` candidate | 60 | **110** (136) | **69,0** (76) | 19,2 (1) | 2 382 | 2 382 | **1,00** |

Le gisement de 60 entre enfin dans la colonie ; celui de 40 n'est plus vidé en 24 ticks mais
tenu jusqu'au bout de l'horizon par la repousse. Avec un parc adjacent, un gisement **repasse
par 0** plusieurs fois : la colonne compte le **dernier** passage (`exhaustTick`), alors que le
premier épuisement de la partie (`firstExhaustTick`, §5.1) tombe à la médiane 380 — c'est le
60 vidé par son camp avant que la repousse ne le réalimente.

### 5.3 Économie et progression, `far` (contrôle → candidate)

| Mesure | Contrôle | Candidate |
|---|---:|---:|
| Mark (min–max) | 0,606 (0,411–0,740) | **0,733 (0,465–0,892)**, médiane 0,776 |
| Mark strict (Step109) | 0,53 | 0,66 |
| Bois extrait / consommé | 40 / 37,5 | **2 146 / 2 145** |
| Planches produites | 31,8 | **925** |
| Planches en stock (fin) | 10,9 | **901** |
| Outils produits | 11,3 | **2 441** |
| Ticks d'atelier staffé sans bois | 0,00 | 0,30 |
| Ateliers staffés / nourris (ticks cumulés) | 18,7 / 18,7 | **1 073 / 1 073** |
| Factures impayées (par facture) | 28,3 | **12,1** |
| Argent final | 37 697 | **48 313** |
| Population finale | 39,8 | **44,2** |
| Lits (fin) | 39,9 | 44,2 |
| Ticks avant l'âge 3 (médiane) | 657 | **435** |

`base` : Mark 0,74 → 0,72, bois 2 070 → 1 649, planches 859 → 563, population 43,7 → 43,1,
argent 48 367 → 46 878, âge 3 inchangé (441 → 438).
`mirror` : Mark 0,74 → 0,72, bois 1 949 → 1 423, planches 793 → 414, population 44,0 → 44,1,
argent 47 309 → 46 958, âge 3 inchangé (629 → 635).

### 5.4 Le second camp redevient-il un gain ?

| Carte | cap 1 `first` | cap 2 `first` | cap 2 `spread` |
|---|---:|---:|---:|
| `far` | 0,708 | 0,606 | **0,733** |
| `base` | 0,716 | 0,74 | **0,724** |
| `mirror` | **0,728** | 0,74 | 0,719 |
| Toutes cartes (moyenne / médiane) | 0,72 / 0,73 | 0,69 / 0,71 | **0,73 / 0,75** |

Sur `far`, le second camp cesse d'être un coût : il **bat** la référence à un camp
(0,733 contre 0,708) avec 2 146 unités extraites au lieu de 911, 925 planches au lieu de 195
et 44,2 habitants au lieu de 44,6 (l'écart de population est nul à 0,4 près, mais la
progression — Mark, outils, âge 3 — est devant). Sur `base` il passe aussi devant (0,724
contre 0,716) ; sur `mirror` il reste 0,009 derrière (0,719 contre 0,728).

### 5.5 Trace individuelle appariée — `far`, `campCap = 2`, posture `baseline`

Même graine, même carte, seule la politique change (sonde temporaire, supprimée après
mesure) :

| Tick | `first` | `spread` |
|---:|---|---|
| 300 | identique : argent 361, planches 12, aucun camp, dépôts 40 / 60 | identique |
| 330 | camp en `(13,4)` | camp en `(13,4)` |
| 340 | camp 2 en `(12,5)` ; parcs `(10,15) (2,3) (4,3)` ; dépôts 34 / 60 | camp 2 en **`(4,3)`** ; parcs `(10,15) (12,5) (2,3)` ; dépôts 39 / 58 |
| 360 | dépôt 40 = **0**, 60 = 60, bois 22 qui dort | dépôts 28 / 37, bois 42, planches 20 |
| 400 | argent 42, planches 4, 0 entrepôt, 4 ateliers endormis | argent 193, planches 94, 2 entrepôts, 4 ateliers, dépôts 21 / 1 |
| 2 400 | argent 0, planches 4, dépôts 0 / **60** | argent 4 131, planches 2 448, dépôts 0 / 0 (tenus par la repousse) |

## 6. Comparaisons appariées

| Carte | mieux | pires | égales | écart moyen de Mark |
|---|---:|---:|---:|---:|
| `far` | **47** | 14 | 0 | **+0,13** |
| `base` | 13 | 31 | 17 | −0,01 |
| `mirror` | 12 | 28 | 21 | −0,02 |
| Toutes cartes | 72 | 73 | 38 | **+0,03** |

Le gain est **concentré** : 47 postures sur 61 gagnent sur `far`, les deux autres cartes
perdent un peu sur beaucoup de postures (écarts de l'ordre de 0,01 à 0,03) et gagnent
nettement sur quelques-unes. Les plus gros mouvements sur `far` :

| Posture | contrôle | candidate | écart |
|---|---:|---:|---:|
| `ws:shipped get:managed houses:prefer order:shipped` | 0,440 | **0,871** | +0,432 |
| `ws:managed get:managed houses:depth order:foodFirst` | 0,525 | **0,883** | +0,357 |
| `ws:shipped get:managed houses:prefer order:urgency` | 0,525 | **0,882** | +0,357 |
| `ws:shipped get:shipped houses:prefer order:layered` | 0,686 | 0,496 | **−0,190** |

Les trois postures qui perdent ont `get:shipped` : le camp envoyé sur le gisement lointain
n'est ni réveillé ni maintenu par la politique de récolte, et il manque alors au gisement
proche. C'est un coût réel, pas un artefact : il est compté dans les 14 « pires ».

## 7. Effet sur la repousse (`far`)

Le lien est direct et mesuré, pas inféré :

- contrôle : repousse cumulée sur les gisements **0,0** (le parc va en `(4,3)`, à côté du
  gisement de 60 **plein** — un parc ne régénère pas un gisement plein, et le 40 n'a plus de
  voisine libre) ; `12,4` est vidé au tick médian **351** et le reste ;
- candidate : repousse cumulée **144** en moyenne, dont **75,4 sur `12,4`** (médiane 83) et
  **69,0 sur `3,3`** ; `12,4` n'est épuisé qu'au tick médian **2 382**, soit la fin de la
  partie, et son dernier prélèvement est au même tick ;
- le parc est de retour en **`(12,5)`** dès t≈340 dans la trace appariée, exactement la
  cellule que le second camp occupait.

Bois **extrait** et bois **net disponible** se distinguent donc : le brut (`woodExtracted`,
2 146) inclut la repousse et le +1/tick du centre-ville ; les prélèvements observés par
cellule (102 + 110) sont la coupe des camps, et la repousse (75 + 69) est comptée à part,
jamais comme une extraction négative.

## 8. Régressions observées

1. **`base` et `mirror` perdent 0,01 à 0,02 de Mark contre le contrôle.** La cause est
   lisible cellule par cellule : à `first`, les deux camps partageaient un gisement **que le
   parc régénère** (`base` `(11,4)` : 149 prélevés, 123 repoussés, 0 camp ailleurs ; `mirror`
   `(10,5)` : 169 / 128) ; à `spread`, un camp part sur le gisement neuf, qui n'a pas de parc
   et s'épuise (`base` `(5,5)` : 58,7 prélevés, **0** repoussé, épuisé vers 349 ; `mirror`
   `(4,4)` : 39,7 / 0). Le gisement régénéré, lui, est mieux suivi (repousse 319 / 288 au lieu
   de 123 / 128) mais avec **un** camp au lieu de deux. Sur ces deux cartes, partager une
   source *régénérée* valait plus qu'ouvrir une source *neuve sans parc*.
2. **14 postures perdent sur `far`** (jusqu'à −0,190), toutes avec `get:shipped` (§6).
3. Aucune autre régression : effort de construction, routes, staffing, impayés d'outils,
   population et âge ne bougent que par la chaîne du bois ; aucune carte ne perd son
   gisement desservi (2,00 partout).

Ces coûts sont **mesurés et publiés**, pas absorbés : la candidate reste devant sur `far` et
`base` face à la référence à un camp, et le total progresse de 0,69 à 0,73.

## 9. Limites de mesure

- **Les deux effets ne sont pas séparés.** L'intervention combine « le second camp dessert un
  autre gisement » et « le parc retrouve `(12,5)` ». Les données montrent les deux (110
  prélevés sur le 60, 75 repoussés sur le 40) mais **ne disent pas** quelle part du gain vient
  de l'un ou de l'autre. Une variante expérimentale de `far` (plus de cellules adjacentes)
  serait nécessaire pour les départager ; elle n'a pas été lancée, la cause (le placement) et
  les deux mécanismes étant établis sans elle.
- **Le prélevé par cellule est une baisse observée** ; la repousse est comptée à part, et le
  bois « extrait » du bilan est le flux de production (brut, centre-ville compris). Les deux
  ne s'additionnent pas.
- **La position du parc n'est pas tracée tick par tick** dans les journaux (seul le prélevé
  et la repousse par cellule le sont) : §7 s'appuie sur la repousse mesurée et sur la trace
  appariée d'une sonde temporaire (une posture), pas sur 61 postures.
- **Une seule carte a une géométrie contraignante** : `far` est le cas où la cellule du parc
  et celle du camp sont la même. `base`/`mirror` ont de la place autour de leur gisement ; le
  comportement y est donc presque entièrement le partage (2 camps → 1 camp + 1 gisement neuf).
- **183 parties, 61 postures, un banc** : les écarts de 0,01 sur `base`/`mirror` sont dans la
  granularité de la posture ; ils sont cohérents (31/28 postures pires contre 13/12 mieux)
  mais restent des moyennes sur un espace fini de postures écrites.
- **Le `depositPolicy` par défaut du joueur change** (`spread`). Les gardes existantes
  (`selfplay.test.ts`) restent vertes avec leurs seuils ; leurs chiffres publiés changent,
  ce qui est attendu d'une correction de joueur et non d'un changement de règle.

## 10. Validations

| Validation | Résultat |
|---|---|
| `tsc --noEmit` | propre |
| `eslint .` | 0 |
| `vitest run` | **307 passés / 6 ignorés** (47 fichiers, 42 passés / 5 ignorés, 35,2 s) |
| `tests/deposit-targeting.test.ts` | **6/6** |
| `tools/agent/check-scenarios.mjs` | **9/9**, 29,5 s |
| `tools/testing/audit-vacuity.mjs` | 55 fichiers / **329 déclarations** / 0 constat |
| `tools/testing/probe-mutations.mjs --fast` | **5/5** attrapées, 0 survivant, 173,0 s |
| Rejeu déterministe des 183 parties | **183/183 identique** (JSON complet) |
| Build de production | non lancé (aucun fichier de `src/`) |

Contrôles de protocole :

- 183 lignes `[run]` par passe, clés `posture|carte` identiques entre les quatre passes ;
- valeurs reçues : `campCap` 1/2, fenêtre 3, borne `stock`, `toolPolicy` `guard`,
  `depositPolicy` `first`/`spread` — relues sur `PlayResult`, pas sur la variable d'environnement ;
- `cap2-first` et `cap1-first` comparés aux journaux Step124 (champs Step125 exclus) :
  **183/183 identiques** dans les deux passes — le hissage du code n'a rien changé ;
- aucun fichier de `src/` touché, `SHIPPED_TUNING` inchangé.

## 11. État Git et fichiers modifiés

**Fichiers de cette étape :**

| Fichier | Nature |
|---|---|
| `tests/selfplay.governor.ts` | `DepositPolicy`, `depositServedBy`, `depositBuildOrder`, `tryBuildNearDeposit` hissé + paramètre, `ELECTED_DEPOSIT_POLICY`, écho dans `PlayResult` |
| `tests/learn-governor.test.ts` | `LEARN_DEPOSIT_POLICY`, passage à `playGame`, `depositPolicy` dans chaque ligne `[run]` |
| `tests/selfplay.woodchain.ts` | `taken` / `regrown` / `firstCutTick` / `lastCutTick` par gisement (harnais) |
| `tests/deposit-targeting.test.ts` | **nouveau**, 6 tests |
| `docs/roadmap/Step125-wood-deposit-targeting.md` | **nouveau**, ce rapport |
| `docs/roadmap/README.md` | pointeurs Current / Previous / Earlier / Older |
| `playtest/agent/step125/` | `run.sh`, `compare.mjs`, `tables.md`, 4 journaux de 183 lignes — **hors dépôt suivi** (`playtest/` ignoré) |

**Aucun fichier de `src/`, aucune carte livrée, aucun tuning.** Les modifications non
commitées des Steps116–124 sont intactes. **Aucun commit, push, reset ni checkout.**

---

## Décision : KEEP

La correction est conservée comme **politique par défaut du joueur scripté**
(`ELECTED_DEPOSIT_POLICY = "spread"`), parce que :

1. elle fait exactement ce que Step124 avait identifié : **un camp par gisement** (2,00
   gisements desservis, 0,00 gisement partagé, 61/61 parties sur les trois cartes) ;
2. elle **rétablit le second camp comme gain** : 0,733 contre 0,708 à un camp sur `far`,
   0,724 contre 0,716 sur `base`, 0,719 contre 0,728 sur `mirror` (écart 0,009), et
   0,69 → 0,73 toutes cartes ;
3. elle ne touche **aucune règle** : c'est une règle de joueur, isolée dans le harnais,
   réversible par `depositPolicy = "first"` ;
4. ses coûts sont mesurés, nommés et bornés (`base` −0,01, `mirror` −0,02, 14 postures
   `get:shipped` sur `far`), pas dissimulés.

Elle ne serait pas conservée si elle n'avait produit qu'un déplacement de bois : elle
améliore aussi la **progression** sur `far` (planches 32 → 925, outils 11 → 2 441, âge 3
657 → 435 ticks, argent 37 697 → 48 313) et laisse les deux autres cartes au niveau de la
référence à un camp.

## Proposition de Step126

**La borne restante est démontrée et nommée : le partage d'un gisement que le parc
régénère.** Sur `base`/`mirror`, deux camps sur un gisement régénéré produisaient plus de
bois (2 070 / 1 949) que le couple « un camp sur le gisement régénéré + un camp sur un
gisement neuf sans parc » (1 649 / 1 423), et `mirror` reste 0,009 sous la référence à un
camp.

**Step126 — partager seulement ce qui repousse.** Faire lire au joueur la repousse
existante (un parc adjacent à un gisement déjà desservi) : dans ce cas, garder le second camp
sur ce gisement au lieu de l'envoyer sur une source neuve, et ne préférer un gisement non
desservi que si le gisement servi n'est pas régénéré. Mêmes 183 parties appariées, mêmes
trois cartes, une seule variable. Question mesurable : le gain de `far` survit-il (le 40 y
est régénéré *après* le départ du camp), et `base`/`mirror` reviennent-ils au niveau du
partage sans perdre le gisement neuf ?

Si ce n'est pas le cas, la question suivante n'est plus le placement mais l'**activation des
ateliers** (l'âge 3 passe de 657 à 435 ticks sur `far` : le bois arrive, la borne se déplace
vers l'aval).

**Principe directeur, tenu :** un second camp apporte désormais une **nouvelle** source
d'approvisionnement au lieu de partager une source existante et de détruire sa capacité de
régénération.
