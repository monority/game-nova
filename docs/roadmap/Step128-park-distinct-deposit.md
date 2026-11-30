# Step128 — Le parc doit couvrir un gisement distinct

**Statut :** expérience de politique, **KEEP du placement**, **DEFER de l'ordre parc/camp**, **aucune règle de simulation touchée**.
**Date :** 2026-11-30.
**Banc :** 5 passes × 183 parties = **915 parties** déterministes, fenêtre 3, `guard`, borne `stock`, camps `spread`.
**Portée :** `tests/selfplay.governor.ts` (politique du joueur), harnais seulement. `src/` intact.

---

## 1. Objectif

Step127 a montré que payer le parc avant le second camp **retire** un parc au gisement de `(3,3)` sur
`far`, parce que le parc hissé garde l'ordre `first` et va donc au gisement du premier camp. La borne
n'était donc pas le **rang** du parc mais son **ciblage** : deux parcs peuvent couvrir le même
gisement alors qu'un autre reste sans régénération.

La question de cette étape est unique : **si le parc choisit un gisement qu'aucun parc ne borde déjà,
le défaut disparaît-il, et à quel prix sur la production et l'économie ?** L'expérience est
factorielle : l'ordre parc/camp et le placement du parc sont deux politiques séparées, et il faut
savoir laquelle porte l'effet.

## 2. État initial — ce que le code fait réellement

Trois faits, relus dans le code avant toute modification :

1. **Les deux essais de parc utilisent `tryBuildNearDeposit(..., "first")`** — le groupe `park` et le
   hissage de Step127. `first` = ordre canonique des clés de gisement, puis première cellule libre
   autour (droite, gauche, bas, haut), sans aucune préférence.
2. **`depositRegrows` ne dit pas la même chose que « couvert par un parc »** : il exige un parc
   **actif** (`isActive`), parce que `updateEnvironment` saute les parcs au repos. Un gisement bordé
   par un parc endormi est **couvert** (un second parc n'y changerait rien) mais **ne repousse pas**.
   Les deux notions sont donc vérifiées séparément, et deux fonctions distinctes les portent
   (`parkCovers` / `depositRegrows`).
3. **La couverture se mesure sur l'état final, pas sur la trace** : le parc du jour 0 n'est pas dans
   `BuildEvent`, donc compter les parcs sur la trace sous-estimerait la couverture. Le banc lit
   `endState` (2 400 ticks), où tous les bâtiments figurent.

## 3. Hypothèse

**Si le parc visite d'abord un gisement desservi par un camp, non couvert par un parc et de capacité
positive, alors deux parcs ne se partagent plus un gisement, le gisement frais de `far` garde son
parc, et la production de bois ne baisse pas.** L'hypothèse ne dit rien de l'ordre parc/camp : c'est
précisément pourquoi les deux sont mesurés séparément.

## 4. Modifications

Toutes dans `tests/selfplay.governor.ts` (plus le banc), toutes sélectionnables, aucune dans `src/`.

**a) `ParkPlacement = "first" | "distinct"`**, indépendant de `ParkPriority` et de `DepositPolicy`.

**b) `parkBuildOrder(state, deposits, placement)`** — quatre étages, ordre canonique à l'intérieur de
chaque étage, chaque clé une seule fois :

1. desservi par un camp, non couvert par un parc, capacité > 0 (la condition de la loi
   `regrowAdjacent`) ;
2. desservi par un camp, non couvert par un parc ;
3. non couvert par un parc ;
4. l'ordre canonique complet — **le repli**, qui est exactement `first`.

Le repli est structurel : un parc qui ne trouve rien de mieux se pose là où `first` le posait, donc la
politique ne peut pas empêcher une construction que l'ancienne faisait.

**c) `tryBuildPark(state, placement, reserve)`** et extraction du corps commun dans
`placeNearDeposit` : la fonction de placement était déjà partagée par les camps, la carrière et le
parc ; elle l'est maintenant aussi par le parc à politique variable, avec **le même** contrôle de
budget et **la même** boucle. `tryBuildNearDeposit` garde sa signature et son comportement.

**d) Paramètre `parkPlacement` + écho `PlayResult.parkPlacement`**, et
`ELECTED_PARK_PLACEMENT = "distinct"` comme défaut — exactement la forme de Step125 pour
`ELECTED_DEPOSIT_POLICY`. `parkPriority` reste `shipped` par défaut : l'ordre reste expérimental.

**e) Banc** : `LEARN_PARK_PLACEMENT`, `finishRun` publie en plus, par partie, `parkPlacement`,
`parksFinal`, `depositsWood`, `depositsCoveredByPark`, `depositsServedNoPark`, `parksSharingPile`
(lus sur `endState`). Rien de tout cela n'entre dans une décision : c'est de la mesure.

**f) Un garde existant est épinglé** : `tests/selfplay.test.ts` (Step115) compare deux **ordres**
(`urgency` contre `layered`) et ses nombres ont été enregistrés avec le joueur des Steps032–127. Il
passe désormais `parkPlacement: "first"` explicitement, pour continuer à comparer deux ordres sous le
même joueur ; la nouvelle politique élue est mesurée ici, pas dans cette garde.

## 5. Protocole

Protocole Step121–127 figé : `guard`, fenêtre **3** ticks, `woodWakeCap = stock`, `campCap = 2`,
`depositPolicy = spread`, 61 postures, cartes `base`/`mirror`/`far`, mêmes graines, mêmes ressources,
**2 400 ticks**, aucun événement.

| Configuration | Ordre parc | Placement parc | Parties |
|---|---|---|---:|
| **A — Référence** | `shipped` | `first` | 183 |
| **B — Placement seul** | `shipped` | **`distinct`** | 183 |
| **C — Ordre seul** | `park-before-camp` | `first` | 183 |
| **D — Candidate combinée** | `park-before-camp` | **`distinct`** | 183 |
| Rejeu de D | `park-before-camp` | `distinct` | 183 |

**915 parties.** Commandes : `playtest/agent/step128/run.sh` puis
`node playtest/agent/step128/compare.mjs` (tableaux bruts : `playtest/agent/step128/tables.md`).

Contrôles de protocole : 183 lignes `[run]` par passe, clés `posture|carte` identiques, valeurs relues
sur `PlayResult` (campCap, fenêtre, borne, politique des camps, ordre parc, placement), rejeu de D
**183/183 identique** (JSON complet, trace comprise), et **A redonne 183/183 identique** au journal
Step127 `cap2-spread` (champs de mesure Step128 exclus) — donc l'ajout ne déplace aucune référence.

## 6. Résultats globaux

| Configuration | far | base | mirror | toutes | médiane | Mark strict |
|---|---:|---:|---:|---:|---:|---:|
| A · `shipped` + `first` | 0,7327 | 0,7244 | 0,7189 | **0,7253** | 0,7508 | 0,6552 |
| B · `shipped` + `distinct` | 0,7327 | 0,7302 | 0,7406 | **0,7345** | 0,7629 | 0,6623 |
| C · `park-before-camp` + `first` | 0,7335 | 0,7201 | 0,7502 | **0,7346** | 0,7800 | 0,6685 |
| D · `park-before-camp` + `distinct` | 0,7587 | 0,7242 | 0,7574 | **0,7468** | 0,7800 | 0,6813 |

Comparaisons appariées contre A (183 parties) :

| Contre A | mieux | pires | égales | écart moyen | postures bougeant de ≥ 0,05 |
|---|---:|---:|---:|---:|---:|
| B · placement seul | **51** | **19** | **113** | +0,0092 | 13 |
| C · ordre seul | 80 | 84 | 19 | +0,0093 | 62 |
| D · combinée | 90 | 81 | 12 | +0,0214 | 59 |

Par carte : B ne perd **aucune** partie sur `far` (0/0/61) et gagne sur `base` (25/11/25, +0,006) et
`mirror` (26/8/27, +0,022). C est mitigé partout (far 19/34/8, base 31/25/5, mirror 30/25/6). D gagne
sur `far` (+0,026) et `mirror` (+0,039) mais reste **plat sur `base`** (−0,0002, 27 mieux / 32 pires).

## 7. Ce que font les parcs — le mécanisme

| Carte | Mesure (fin) | A | B | C | D |
|---|---|---:|---:|---:|---:|
| far | gisements couverts par un parc | 2 | 2 | **1** | 2 |
| far | parcs partageant un gisement | 0 | 0 | **2** | **0** |
| far | gisements servis sans parc | 0 | 0 | **1** | **0** |
| base | gisements couverts par un parc | **1** | **2** | **1** | **2** |
| base | parcs partageant un gisement | **2** | **0** | **2** | **0** |
| base | gisements servis sans parc | **1** | **0** | **1** | **0** |
| mirror | gisements couverts par un parc | **1** | **2** | **1** | **2** |
| mirror | parcs partageant un gisement | **2** | **0** | **2** | **0** |
| mirror | gisements servis sans parc | **1** | **0** | **1** | **0** |

Cellules des deux premiers parcs (mode, 61/61) :

- **far** — A et B : `12,5→12,4` puis `2,3→3,3`. C : `12,5→12,4` puis `12,3→12,4` (**les deux sur
  le même gisement**, celui-là même que Step127 avait daté). D : `12,5→12,4` puis `4,3→3,3`.
- **base** — A et C : `10,4→11,4` puis `11,5→11,4` (partage). B : `10,4→11,4` puis `4,5→5,5`.
  D : `10,4→11,4` puis `6,5→5,5`.
- **mirror** — A et C : `9,5→10,5` puis `10,6→10,5` (partage). B : `9,5→10,5` puis `4,5→4,4`.
  D : `9,5→10,5` puis `5,4→4,4`.

Trois conséquences, mesurées et non déduites :

1. **Le défaut existe dès le joueur livré, sur `base` et `mirror`** : 61/61 parties y posent deux
   parcs sur le **même** gisement et laissent l'autre gisement desservi sans parc. Step127 ne
   l'observait pas dans ses tableaux de cellules (`spread` gardait 2 gisements sur `far` seulement).
   `far`, lui, était déjà correct : le second parc y allait naturellement au gisement frais.
2. **`distinct` corrige exactement ce défaut**, sur les trois cartes, sans déplacer la première
   cellule du parc : 0 parc partagé, 2 gisements couverts, 0 gisement desservi sans parc.
3. **C fabrique le défaut partout** (1 gisement couvert, 2 parcs dessus, 1 gisement desservi sans
   parc, 61/61 sur les trois cartes) : le hissage seul, sans ciblage, est un appauvrissement.

## 8. Bois et économie

| Passe | bois extrait | planches | outils | pop | argent | impayés | ateliers staffés sans bois |
|---|---:|---:|---:|---:|---:|---:|---:|
| A | 1 740 | 634 | 2 166 | 43,8 | 47 383 | 13,10 | 4,2 |
| B | **2 093** | **890** | 2 360 | 43,9 | 47 571 | **11,59** | 0,4 |
| C | 1 563 | 507 | 2 109 | 42,3 | 44 683 | 13,56 | 11,5 |
| D | **2 147** | **913** | 2 466 | 43,7 | 48 579 | **11,59** | 0,6 |

Le gisement frais de `far` (`3,3`), qui était le point de mesure de Step127 :

| Configuration | prélevé | repoussé | restant | 1re coupe | dernière coupe |
|---|---:|---:|---:|---:|---:|
| A | 110 | 69,0 | 19,2 | 331 | 1 727 |
| B | 110 | 69,0 | 19,2 | 331 | 1 727 |
| C | **57,5** | **0,00** | **2,49** | 333 | **366** |
| D | 105 | 65,2 | 20,1 | 333 | 1 728 |

Le parc de C prend la cellule du second camp : le gisement frais est **coupé puis abandonné**
(repousse 0, dernière coupe 366). `distinct` lui rend un parc et il repousse de nouveau.

Par carte, la production de bois : `far` A 2 146 / B 2 146 / D 2 156 ; `base` A **1 649** / B **2 153**
/ D **2 123** ; `mirror` A **1 423** / B **1 981** / D **2 161**. Les planches suivent : `base` 563 →
922 (B) / 902 (D), `mirror` 414 → 824 / 914, `far` 925 / 925 / 924.

Les 19 parties perdues par B le sont **sans perte de production** : dans ces parties, le bois moyen
est **+427** et les planches **+430** par rapport à A ; les pertes viennent du calendrier
(pollution / admission) et se concentrent sur les postures `order:urgency` de `base` (11) et `mirror`
(8), jamais sur `far`, avec un pire cas à −0,075.

## 9. Pourquoi D n'est pas élue

D affiche le meilleur Mark moyen (0,7468) et la meilleure production, mais elle combine **deux**
variables et hérite du défaut de C : elle déplace le **second camp dans 61/61 parties** et sur les
trois cartes (le parc hissé occupe la cellule que le camp prenait), elle ne gagne **rien** sur `base`
(−0,0002), et elle perd 81 parties sur 183 (59 postures bougent de ≥ 0,05). C, mesurée seule, coûte
**10 % de bois et 20 % de planches** : élire D reviendrait à adopter cette composante sur la foi d'un
Mark moyen, ce que Step127 avait explicitement refusé et que le protocole de cette étape interdit.

## 10. Décision

**KEEP — `ELECTED_PARK_PLACEMENT = "distinct"`.** La politique de placement est élective au sens de
Step125, pour quatre raisons mesurées :

1. **Elle corrige le défaut nommé** : 2 gisements couverts, 0 parcs partagés, 0 gisement desservi sans
   parc, sur les trois cartes (contre 1 / 2 / 1 sur `base` et `mirror` en A).
2. **La production monte partout et ne baisse nulle part** : bois 1 740 → **2 093** (+20 %), planches
   634 → **890** (+40 %), `base` +30 % de bois, `mirror` +39 %, `far` identique.
3. **L'effet est robuste** : 51 mieux / 19 pires / 113 égales, écart moyen +0,0092, médiane +0,012,
   **aucune** perte sur `far`, 13 postures seulement bougent de ≥ 0,05, et les 19 régressions ne
   perdent pas de production (bois +427 en moyenne dans ces parties).
4. **L'économie ne paie rien** : argent 47 383 → 47 571, impayés 13,10 → **11,59** par facture,
   population 43,8 → 43,9, ateliers staffés sans bois 4,2 → **0,4** ticks.

**DEFER — l'ordre parc/camp reste `shipped` par défaut.** C et D restent sélectionnables et
documentés, mais C est un appauvrissement mesuré et D mélange un gain de placement avec une
modification d'ordre non robuste. `parkPriority` garde donc `shipped` ; Step127 reste non élu.

Aucune règle du jeu n'est touchée : `src/` intact, `SHIPPED_TUNING`, coûts, rendements, staffing,
repousse, cartes livrées et `campCap` inchangés. Aucun commit, push, reset ni checkout.

## 11. Limites des mesures

- Le Mark est lu à **1 200 ticks** (convention Steps116–127) et la couverture à **2 400 ticks** ; une
  partie qui pose un parc après 1 200 ticks est comptée dans la couverture mais pas dans le Mark.
- La couverture est un **instantané de fin**, pas une intégrale : un parc reposé puis déplacé n'existe
  pas ici — aucun parc n'est démoli par le joueur, donc l'instantané suffit pour ce banc.
- `parksSharingPile` compte les parcs qui bordent un gisement déjà bordé par un autre : un parc bordé
  par un gisement et un autre parc **non adjacent** au même gisement n'est pas compté.
- Les 61 postures sont celles des Steps114–127 ; `base` et `mirror` ont **deux** gisements de bois,
  `far` aussi : aucune carte à trois gisements n'est mesurée.
- La substitution d'une politique de joueur ne dit rien du jeu livré : `src/` ne lit jamais
  `parkPlacement`, ni avant ni après.

## 12. Validations

| Commande | Résultat |
|---|---|
| `./node_modules/.bin/tsc --noEmit` | propre, 0 erreur |
| `./node_modules/.bin/eslint .` | 0 erreur, 0 avertissement |
| `node node_modules/vitest/vitest.mjs run` | **331 passés / 6 ignorés** (49 fichiers, 44 passés / 5 ignorés) |
| `tests/park-distinct.test.ts` | **9/9** |
| `tests/park-before-camp.test.ts` | **6/6** (placement `first` désormais explicite) |
| `node tools/agent/check-scenarios.mjs` | **9/9** scénarios (8,5 s) |
| `node tools/testing/audit-vacuity.mjs` | 57 fichiers, **353 déclarations**, **0 constat** |
| `node tools/testing/probe-mutations.mjs --fast` | **5/5** attrapées, **0 survivant** (80,5 s) |
| Banc `run.sh` | **915 parties**, 5 journaux de 183 lignes |
| Rejeu de D | **183/183 identique** (JSON complet, trace comprise) |
| A vs journal Step127 `cap2-spread` | **183/183 identique** |

Pas de validation navigateur ni GPU : aucun fichier de `src/`, aucun rendu.

## 13. Fichiers modifiés

| Fichier | Nature |
|---|---|
| `tests/selfplay.governor.ts` | `ParkPlacement`, `ELECTED_PARK_PLACEMENT` (`distinct`), `parkCovers`, `parkBuildOrder`, `tryBuildPark`, `placeNearDeposit` extrait, paramètre + écho `parkPlacement` |
| `tests/learn-governor.test.ts` | `LEARN_PARK_PLACEMENT`, couverture des gisements relue sur `endState` dans chaque ligne `[run]` |
| `tests/park-distinct.test.ts` | **nouveau**, 9 tests |
| `tests/park-before-camp.test.ts` | placement `first` explicite (l'ordre seul reste son objet) |
| `tests/selfplay.test.ts` | garde Step115 épinglée sur `parkPlacement: "first"`, son joueur de référence |
| `docs/roadmap/Step128-park-distinct-deposit.md` | **nouveau**, ce rapport |
| `docs/roadmap/README.md` | pointeurs décalés |
| `playtest/agent/step128/` | `run.sh`, `compare.mjs`, `tables.md`, 5 journaux de 183 lignes — **hors dépôt suivi** (`playtest/` ignoré) |

Steps116–127 restent intacts et non commités.

---

## Proposition de Step129 — le parc sans voler la cellule du camp

**Borne démontrée ici :** `distinct` supprime le partage de gisement, mais quand le parc est hissé
(`parkPriority = park-before-camp`), il occupe la cellule que le second camp prenait : D déplace le
2e camp dans **61/61** parties.

**Étape proposée, une seule variable :** réserver la cellule du prochain camp — le parc, sur le même
gisement, choisit sa case libre **en évitant** celle qu'un `lumberCamp` prendrait s'il était posé au
tick suivant (même fonction de placement, même ordre). Rejouer les quatre configurations A/B/C/D et
un rejeu ; question mesurable : le 2e camp reste-t-il sur sa cellule `shipped` (0/61 déplacé) et D
retrouve-t-elle les 81 parties perdues ?
