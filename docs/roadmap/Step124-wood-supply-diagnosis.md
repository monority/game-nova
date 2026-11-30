# Step124 — Diagnostiquer la chaîne d'approvisionnement du bois sur `far`

**Statut :** diagnostic terminé, **aucune règle du jeu touchée**, **KEEP**.
**Date :** 2026-11-28.
**Banc :** 3 passes × 183 parties = **549 parties** déterministes (dont un rejeu complet), fenêtre 3 figée, `campCap = 2` principal / `campCap = 1` témoin.

---

## 1. Fonctionnement réel de la chaîne du bois

Le parcours, du gisement à la planche, avec les fonctions qui le portent :

| # | Maillon | Où | Règle réelle |
|---|---|---|---|
| 1 | Gisement | `src/domain/world/deposits.ts`, `src/content/world.ts` | Fini, semé, jamais supprimé : l'épuisement met `remaining: 0` et laisse l'entrée. `far` : `(3,3)` = 60, `(12,4)` = 40. |
| 2 | Camp adjacent | `produceWood`, `extractAdjacent` | Un camp draine UNIQUEMENT les gisements orthogonalement adjacents, dans l'ordre des clés triées (`extractAdjacent`). Rien ne relie un camp à un gisement éloigné. |
| 3 | Camp éligible | `isEligibleWorkplace` (`src/domain/jobs/jobs.ts`) | Opérationnel, `jobCapacity > 0`, adjacent à une route. |
| 4 | Camp staffé | `staffingDecision` / `assignJobs` | Ordre : fermes (0), puits (1), puis UN seau par cellule (y, x, id). L'affectation est la **dernière** phase : le drapeau écrit au tick N sert à la production du tick N+1. |
| 5 | Bois extrait | `produceWood` | `2` par camp staffé, réduit par la logistique (aucun entrepôt = 100 %), borné par le gisement adjacent restant. Le centre-ville ajoute `1/tick` s'il touche un gisement. |
| 6 | Bois disponible | phase 4 | `floor(wood / 2)` ateliers transformés, ordre canonique ; le stock lu est celui d'**après** la coupe. |
| 7 | Atelier éligible | `isEligibleWorkplace` | Mêmes règles que le camp (route incluse) ; `conditional-wood` refuse un atelier sans lot de 2 (raison `no-input`). |
| 8 | Atelier nourri | `transformingWorkshops` | `min(floor(bois / 2), ateliers actifs staffés non au repos)`. |
| 9 | Outils / planches | `producePlanks` | La réserve d'outils d'abord, le reste en planches (2 par lot). |

Deux points de code décident du diagnostic :

- **Le placement des camps est une décision du joueur scripté, pas du jeu.** `playGame` appelle
  `tryBuildNearDeposit`, qui parcourt `Object.keys(state.woodDeposits).sort()` — un tri **de chaînes**,
  donc `"12,4"` avant `"3,3"` sur `far` — et prend la première cellule libre adjacente. Rien dans cette
  fonction ne préfère un gisement qu'aucun camp ne dessert : tant qu'une cellule libre borde le premier
  gisement, le camp suivant s'y installe.
- **La repousse des parcs peut sauver un gisement** (`regrowAdjacent`), mais seulement sur les cellules
  adjacentes à un parc actif, et à hauteur de `capacity`. Un camp qui occupe la seule cellule libre
  autour d'un gisement empêche le parc de s'y placer.

## 2. Instrumentation et définitions des métriques

Harnais uniquement : nouveau module `tests/selfplay.woodchain.ts`, branché dans
`tests/learn-governor.test.ts` (`sampleWoodChain` dans `countTick`, résumé publié dans chaque ligne
`[run]` sous `woodChain`). Aucune télémétrie dans `src/`, aucun état du jeu modifié.

| Compteur | Définition exacte |
|---|---|
| `CampTrace.extracted` | Baisse observée des cellules de gisement adjacentes au camp, **répartie à parts égales** quand deux camps coupent la même cellule. |
| `CampTrace.staffedTicks` / `unstaffedTicks` / `ineligibleTicks` / `inactiveTicks` | Statut lu sur l'état d'après tick, qui décrit l'affectation écrite pour le tick suivant (contrat de timing). |
| `unstaffedNoWorkersTicks` / `unstaffedOtherTicks` | Raison relue sur `staffingDecision(state)` (fonction pure, rejouable) : `no-workers` ou rien. |
| `restingTicks` | Staffé mais au repos pour la facture d'outils (`isRestingForTools`). |
| `noCutTicks` | Staffé, non au repos, n'a rien coupé ce tick ; ventilé en `noDepositTicks` (gisement adjacent vide après le tick) et `shareZeroTicks` (du bois restait). |
| `DepositTrace.openAdjacentCells` | Cases adjacentes libres à la première lecture (hors décor, route, dépôt, bâtiment) : « un camp **pouvait**-il y être construit ? ». |
| `DepositTrace.unservedTicks` | Ticks avec du stock et **aucun camp adjacent** (bois que personne ne sert). |
| `DepositTrace.idleWithCampTicks` / `servedTicks` | Stock présent, un camp adjacent, mais aucun qui coupe / au moins un qui coupe. |
| `starvedTicks` / `starvedUnits` | Ticks où un atelier staffé n'a pas de lot (mesuré avec l'affectation du tick précédent, la phase 4 lisant celle-là) et nombre d'ateliers concernés. |
| `woodIdleNoShopTicks` | `bois ≥ 2` au moment de produire et **aucun atelier staffé** : du bois disponible que rien ne transforme. |
| `starvedUnservedPileTicks` / `starvedEmptyAdjacentTicks` / `starvedCampIdleTicks` / `starvedDemandTicks` | Causes co-occurrentes d'un tick de pénurie (non exclusives, voir §7). |
| `flowGap` / `flowGapTicks` | Écart entre la baisse observée et `flows.woodProduced` : il vaut exactement la repousse tombée sur une cellule coupée le même tick. |

Deux précautions, qui sont aussi les limites de mesure :

1. **Décalage de phase.** Le drapeau `staffed` publié par l'état d'après tick décrit le tick **suivant** ;
   l'extraction d'un tick utilise celui d'avant. L'attribution utilise donc `prevStaffed`, et un test
   unitaire le pin (`tests/wood-chain.test.ts`, 6 tests).
2. **Repousse.** Une hausse de gisement est comptée comme `regrown`, jamais comme une extraction
   négative ; `flowGap` publie le recouvrement. Sur `far` il vaut **0** (aucun parc adjacent au gisement
   servi) ; sur `base`/`mirror` il est non nul, ce qui est le signe que la repousse y travaille.

## 3. Protocole expérimental

| Paramètre | Valeur |
|---|---|
| Politique | `guard` |
| Fenêtre d'anticipation | 3 ticks (`LEARN_TOOL_RESERVE_LEAD=3`) |
| `campCap` principal / témoin | **2** / **1** |
| `woodWakeCap` | `stock` (défaut Step120–123) |
| Cartes | `base`, `mirror`, **`far`** (61 postures chacune) |
| Durée | 2 400 ticks |
| Parties | 183 par passe, mêmes graines, postures, ressources, aucun événement |
| Passes | `cap2-stock`, `cap1-stock`, `cap2-stock-replay` |
| Rejeu | passe principale complète, comparée ligne à ligne |

`far` est la carte principale ; `base` sert de contrôle géographique (même budget, autre disposition) et
`mirror` de second contrôle. Une seule variable change entre les passes : `campCap`.

## 4. Chronologie des pénuries (médianes sur 61 postures)

| Événement | `far` | `base` | `mirror` |
|---|---:|---:|---:|
| Premier camp construit | 327 | 327 | 327 |
| Premier tick de coupe | 329 | 329 | 329 |
| Premier épuisement d'un gisement | **352** | 363 | 387 |
| Dernier tick de coupe | **352** | 1 698 | 1 726 |
| Premier tick d'atelier staffé sans bois | **aucun** (0/61 partie) | 370 (28/61) | 375 (22/61) |
| Premier tick où du bois ≥ 2 dort sans atelier staffé | 328 | 328 | 328 |

Sur `far`, **toute la fenêtre de coupe tient en 24 ticks** : les deux camps apparaissent à t≈327,
coupent de 329 à 352, puis le gisement servi est vide et ne se remplit plus. Sur `base`/`mirror`, la coupe
reprend jusqu'à t≈1 700–2 400 : un parc adjacent au gisement servi le régénère.

Trace individuelle **appariée** (posture `baseline`, même graine, seule différence `campCap`) :

| Tick | cap 1 | cap 2 |
|---:|---|---|
| 300 | identique : argent 361, planches 12, aucun camp | identique |
| 330 | camp en `(13,4)`, gisement `40` | camps en `(13,4)` **et** `(12,5)` |
| 360 | parc en `(12,5)`, carrière en `(12,3)`, coupe en cours | **camp** en `(12,5)`, carrière en `(12,3)` |
| 400 | argent 273, planches 43, 2 entrepôts, 4 ateliers actifs, gisement 13 | argent 42, planches 4, 0 entrepôt, 0 atelier actif, gisement **0** |
| 1 000 | argent 2 618, gisement 40 (repousse), camp au repos | argent 0, gisement 0, 2 camps staffés à vide, parcs `(10,15) (4,3) (2,3)` |
| 2 400 | argent 8 855, planches 43 | argent 0, planches 4, bois 22 qui dort |

Autour du gisement servi `(12,4)` : `(13,4)` = camp 1, `(11,4)` = **décor bloqué**, `(12,3)` = carrière,
`(12,5)` = la **seule** cellule libre. En cap 1 elle accueille le parc qui régénère le gisement ; en cap 2
le second camp la prend, et le parc part à l'autre gisement — d'où l'arrêt définitif de la coupe.

## 5. Résultats par carte, posture et configuration

### 5.1 Les trois cartes, `campCap = 2` (moyenne et médiane sur 61 parties)

| Mesure | `far` | `base` | `mirror` |
|---|---:|---:|---:|
| Mark (min / médiane / max) | 0,608 (0,411–0,740) | 0,770 (0,525–0,912) | 0,741 (0,411–0,935) |
| Bois extrait (brut, repousse comprise) | **40,0** | 2 070 | 1 949 |
| Bois restant au sol | **60,0** | 73,7 | 58,5 |
| Part du bois initial restée au sol | **60,0 %** | 73,7 % | 58,5 % |
| Camps sur un gisement partagé | **2,00** (61/61) | 2,00 (61/61) | 2,00 (61/61) |
| Gisement intact et jamais desservi | **61/61** (les 60) | 61/61 (les 60) | 61/61 (les 40) |
| Ticks staffés sans coupe, par partie | 2 007 | 2 592 | 2 609 |
| dont gisement adjacent vide | **2 007 (100 %)** | 610 | 771 |
| Ticks de camp non staffé, par partie | 29 | 21 | 45 |
| dont seau de bras vide | **29 (100 %)** | 21 | 45 |
| Ticks de camp inactif, par partie | 1 937 | 1 387 | 1 333 |
| Ateliers staffés / nourris (ticks cumulés) | 1 143 / **1 143** | 75 780 / 63 106 | 63 653 / 57 511 |
| Ticks d'ateliers staffés sans bois, cumulés | **0** | 12 666 | 6 130 |
| Ticks où du bois ≥ 2 dort sans atelier staffé | 16 382 | 13 519 | 25 584 |
| Écart d'attribution vs flux | **0** | 117 151 (recouvrement de repousse) | 108 554 |

Lecture : sur `far`, **tous les camps coupent au moins une fois** (0/122 n'ont jamais coupé) et **tous
les ticks d'atelier staffé sont nourris** (1 143/1 143). Le problème de `far` n'est donc ni le staffing ni
la faim de bois des ateliers : c'est que le gisement servi est vidé en 24 ticks, qu'aucun camp ne va sur
l'autre, et qu'ensuite les ateliers sont endormis.

### 5.2 Témoin `campCap = 1` sur `far` (183 parties appariées)

| Mesure | cap 2 | cap 1 | écart |
|---|---:|---:|---:|
| Mark | 0,608 | **0,708** | −0,100 |
| Bois extrait (brut) | 40,0 | **911** | −871 |
| Bois restant au sol | 60,0 | 74,2 | −14,2 |
| Camps sur un gisement partagé | 2,00 | 0,00 | +2,00 |
| Ticks staffés sans coupe | 2 007 | 1 148 | +859 |
| Ticks de camp inactif | 1 937 | 770 | +1 168 |
| Ticks d'ateliers sans bois | 0,0 | 7,3 | −7,3 |
| Bois qui dort sans atelier staffé | 269 | 251 | +17 |
| Planches produites | 31,8 | **194,7** | −163 |
| Population finale | 39,8 | 44,6 | −4,8 |

Le second camp **n'ajoute pas un gisement** : il ajoute un camp sur le même gisement, déplace le parc qui
le régénérait, et coûte l'argent du démarrage (entrepôts et ateliers). C'est la différence structurelle
entre les deux configurations.

### 5.3 Par posture

Les 61 postures ne changent **pas** l'issue du bois sur `far` : 61/61 laissent les 60 intacts, 61/61
servent le même gisement de 40, et l'épuisement médian reste 351–352. Le Mark varie (0,411 à 0,740 selon
la posture), mais la chaîne du bois ne varie pas : elle est décidée par le placement, qui est commun à
toutes les postures.

## 6. Causes démontrées et hypothèses rejetées

**Cause racine démontrée : le placement du joueur scripté.**
`tryBuildNearDeposit` trie les clés de gisement comme des chaînes et n'écarte jamais un gisement déjà
desservi. Sur `far`, `"12,4"` passe avant `"3,3"` : le premier camp va en `(13,4)`, le second en
`(12,5)`, tous deux autour des 40 unités. Les 60 unités de `(3,3)` ne reçoivent **jamais** de camp, dans
**183/183 parties et sur les trois cartes** (chaque carte laisse un gisement intact : 60 sur `base` et
`far`, 40 sur `mirror`).

**Cause aggravante propre à `far` : le second camp chasse le parc.**
La seule cellule libre autour de `(12,4)` est `(12,5)` (`(11,4)` est bloquée par le décor, `(12,3)` porte
la carrière). En cap 1 elle reçoit le parc qui régénère le gisement ; en cap 2 le second camp la prend,
le parc part à `(3,3)`, et le gisement servi meurt définitivement à t≈352.

**Hypothèses départagées :**

| Hypothèse | Verdict | Preuve |
|---|---|---|
| **H1 — priorité d'affectation** | **rejetée comme cause** | 29 ticks non staffés par partie seulement, tous `no-workers` (le seau de bras était vide à son tour, après fermes et puits) ; à côté, **2 007 ticks staffés sans coupe** : le camp a son bras, pas sa matière. |
| **H2 — budget projeté** | **rejetée** | la loi `conditional-wood` n'est jamais la borne : les ateliers sont soit nourris (1 143/1 143 sur `far`), soit non staffés pour cause d'eau/activité. |
| **H3 — contrainte géographique** | **partiellement retenue** | le gisement de 60 est **accessible** (`openAdjacentCells = 4`) mais jamais choisi ; la géométrie de `far` rend en revanche la cellule `(12,5)` indispensable au parc. |
| **H4 — capacité / concurrence** | **retenue comme conséquence** | les deux camps se partagent bien un gisement (61/61), mais la capacité n'est pas la borne : `extractAdjacent` sert les deux camps jusqu'à épuisement. |
| **H5 — ordre des phases** | **rejetée comme cause** | le décalage d'un tick est mesuré (§2) et l'extraction attribuée égale exactement le flux (`flowGap = 0` sur `far`) : aucune perte ne vient de l'ordre. |

## 7. Limites de mesure

- L'extraction par camp est une **baisse observée**, répartie à parts égales sur une cellule partagée ;
  sur `far` les deux camps partagent, donc les 22/12 unités par camp sont une convention, pas une
  comptabilité par camp.
- La repousse peut tomber sur une cellule coupée le même tick : `flowGap` la publie (0 sur `far`, non nul
  sur `base`/`mirror`). Les totaux « bois extrait » sont donc **bruts**, pas nets du gisement.
- `starvedUnservedPileTicks` est une **co-occurrence**, pas une preuve de disponibilité instantanée : un
  gisement sans camp ne peut pas être exploité le tick même. La conclusion porte sur la cause amont
  (placement), pas sur un bois qui aurait pu être consommé sur place.
- `inactiveTicks` mélange chantier (1 tick) et mise au repos (`mothballs`) : c'est le triage alimentaire
  qui repose un camp, pas une règle de la chaîne du bois.
- Les 183 parties couvrent 61 postures ; `baseline` n'en est qu'une. Les traces citées sont appariées
  (même graine, seule la configuration change) et non choisies pour confirmer une thèse.
- Aucune mesure de `src/` n'a été modifiée : l'identité de comportement est vérifiée en §10.

## 8. Décision : KEEP

**Aucune règle du jeu n'est modifiée.** La cause racine est dans la **politique de placement du joueur
scripté** (`tests/selfplay.governor.ts`), pas dans une loi de la colonie : `produceWood`, `assignJobs`,
`conditional-wood`, les coûts, les rendements, les gisements et la repousse font exactement ce que le
contrat dit. Changer une de ces lois pour compenser un placement qui ne visite pas le second gisement
serait corriger le symptôme.

Concrètement : `floor(wood / 2)` reste, `SHIPPED_TUNING` reste, `campCap = 2` reste une posture mesurable,
et le diagnostic ne propose aucun bonus, aucune ressource gratuite, aucun assouplissement.

## 9. Proposition de Step125

**Step125 — un camp par gisement (politique du joueur, pas du jeu).** Faire de `tryBuildNearDeposit` une
règle qui **préfère un gisement qu'aucun camp ne dessert** (ou qui n'a plus de cellule libre), puis
rejouer exactement les 183 parties appariées à `campCap = 2` et `campCap = 1`, fenêtre 3, borne `stock`.
Question mesurable : combien des 60 unités de `far` entrent dans la colonie, et le second camp
redevient-il un gain plutôt qu'un coût ? Une variante contrôlée (placer le second camp sur le gisement
intact à la main) permettrait de séparer l'effet « autre gisement » de l'effet « parc déplacé ».

Aucune règle de la simulation ne doit être touchée avant que cette passe ait nommé la borne restante ;
si le bois arrive mais que les ateliers restent endormis, la question suivante est l'activation des
ateliers (bande d'eau), pas la coupe.

## 10. Validations et état Git

| Validation | Résultat |
|---|---|
| `tsc --noEmit` | propre |
| `eslint .` | 0 |
| `vitest run` | **301 passés / 6 ignorés** (46 fichiers, 41 passés / 5 ignorés, 36,4 s) |
| `tests/wood-chain.test.ts` | **6/6** |
| `tools/agent/check-scenarios.mjs` | **9/9**, 26,6 s |
| `tools/testing/audit-vacuity.mjs` | 54 fichiers / **323 déclarations** / 0 constat |
| `tools/testing/probe-mutations.mjs --fast` | **5/5** attrapées, 0 survivant, 170,5 s |
| Build de production | non lancé (aucun fichier de `src/` modifié) |

Contrôles de protocole :

- 183 lignes `[run]` par passe, clés `posture|carte` **identiques** entre les trois passes ;
- valeurs reçues : `campCap` 2 / 1, fenêtre 3, borne `stock`, politique `guard` dans chaque ligne ;
- rejeu `cap2-stock-replay` : **183/183 identique**, JSON complet (chaîne comprise) ;
- **identité du comportement de référence** : les 183 lignes de `cap2-stock` et de `cap1-stock` comparées
  à leurs homologues Step123, **champ `woodChain` exclu**, donnent **183/183 identiques** dans les deux
  passes — l'instrumentation n'a rien changé à la simulation ;
- aucun fichier de `src/` touché par cette étape.

**État Git :** Steps116–123 restent non commités et intacts ; Step124 ajoute
`docs/roadmap/Step124-wood-supply-diagnosis.md`, `tests/selfplay.woodchain.ts`,
`tests/wood-chain.test.ts`, la ligne `woodChain` dans `tests/learn-governor.test.ts` et le pointeur du
README. `playtest/agent/step124/` (hors dépôt suivi) contient `run.sh`, `compare.mjs`, `tables.md` et les
trois journaux de 183 lignes. **Aucun commit, push, reset ni checkout.**
