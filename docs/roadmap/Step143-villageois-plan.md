# Step143 — Villageois : rendre l'affectation lisible (plan proposé)

Statut : **LOT 1 EXÉCUTÉ (2026-12-03) ; LOTS 2 À 4 NON AUTORISÉS**. Date :
2026-12-03. Branche `main`, HEAD `7fbddad`. L'exécution du lot 1 est consignée
au §9.

Ce plan traite **un seul sujet** : la façon dont les villageois prennent les
ressources — c'est-à-dire l'affectation de la main-d'œuvre et ce qu'elle produit.
Il ne touche ni aux cartes, ni aux colons individuels, ni aux compétences.

---

## 0. Vérification du plan (2026-12-03, avant toute exécution)

Le plan a été relu contre le code au HEAD `7fbddad` et rejoué en headless
(`tools/agent/run.mjs` : `age3.jsonl`, carrière en (6,18), 350 ticks, puis
lecture du save par `getColonyStats`/`getStaffingOverview`). Quatre affirmations
ne tenaient pas ; elles sont corrigées ci-dessous. **Aucun lot n'a été exécuté,
aucune règle ni aucun fichier de code n'a bougé.**

| Affirmation du plan | Mesure au HEAD | Verdict |
| --- | --- | --- |
| « 22 colons pour 22 postes » (session I) | `workforce 22/26` à `t=1491` ; le bilan dit 25 postes avant la carrière | **FAUX** → 22 colons pour **26** postes |
| « le joueur n'a aucun moyen de savoir que le problème est un ouvrier » | survol d'un bâtiment : ligne `Aucun travailleur disponible` (`activityLine`, `input.ts`) | **FAUX** : la cause existe par bâtiment |
| « la sous-ligne `idle` nomme les bâtiments, mais pas la cause » | ligne lue à `t=1491` : `3 Workshop · 1 Quarry` — les 4 postes sont déjà nommés | **PARTIELLEMENT FAUX** : elle nomme, mais **filtre** (`activity === "no_workers"`) et **tait** toutes les autres causes |
| « âge 2 complet à `t=900` » comme référence de non-régression | `age2.jsonl` + 120 ticks : à `t=900`, `food60 40/60` en attente, `canAdvanceAge=false` | **FAUX pour ce scénario** : `t=900` est la ligne longue du Step142, pas `age2.jsonl` |

Ce qui reste vrai, vérifié dans le code et par rejeu : le tri
`farm 0 / well 1 / reste 2` puis cellule (`jobs.ts`), `jobCapacity = 1` partout,
`2` vivres par ferme et `2` eau par puits pour `1` consommé par colon, la
carrière non staffée 350 ticks avec dépôt **724/720 intact** (reproduit), les
53 postes impayés sur 20 ticks (`STATE.md`, pas C du gouverneur),
`SAVE_VERSION = 24` (donc 25 pour la suite), `271 passed / 6 skipped`.

**Conséquence** : la note honnête de ce plan est **6/10** (§6), pas 10/10. Les
corrections qui suivent sont ce qui permet de la regagner sans mentir.

---

## 1. Le problème, en une phrase et en chiffres

**Un joueur ne peut pas lire le budget de main-d'œuvre de sa colonie, ni choisir
qui travaille où** : le survol nomme la cause d'un bâtiment, mais la ligne agrégée
efface la moitié des postes vides, et l'ordre est décidé par la carte.

| Fait mesuré (HEAD `7fbddad`) | Où | Conséquence pour le joueur |
| --- | --- | --- |
| L'affectation trie par catégorie (`farm` 0, `well` 1, le reste 2) puis **par cellule** | `src/domain/jobs/jobs.ts` | les deux classes de survie sont bien économiques ; **dans le seau « reste »**, l'ordre est géographique — et c'est une décision **mesurée** (audit Phase 0 : extraire avant transformer plafonne à 60 colons), pas un oubli |
| Une carrière est restée **non staffée 350 ticks**, pierre à 0, **22 colons pour 26 postes** (rejoué le 2026-12-03) | session I du bilan + rejeu | le joueur voit « pierre 0 » ; le survol dit bien « Aucun travailleur disponible », mais **rien au niveau de la colonie** ne dit que 4 postes attendent ni que l'ordre a donné le dernier bras au camp |
| La ligne `idle` ne garde que les postes sans bras (`activity === "no_workers"`) | `src/application/queries/stats.ts` (`idleByType`) | un atelier écarté faute de bois, un puits sans route, un poste en veille **disparaissent** de la ligne : le joueur lit `none` alors que des postes sont vides |
| Il a fallu **mettre en veille un camp et un atelier** pour que la carrière reçoive enfin un ouvrier | session I | la seule prise du joueur est destructive : arrêter un bâtiment utile |
| `jobCapacity = 1` sur tous les lieux de travail | `src/content/buildings.ts` | pas de gros bâtiment, pas d'arbitrage « deux ouvriers ici ou un là » |
| 1 colon = 1 ferme/2 + 1 puits/2 = **exactement un poste** | `FOOD_PER_FARM_PER_TICK = 2`, `WATER_PER_WELL_PER_TICK = 2` | une colonie à effectif plein n'a **aucune main** pour le bois, la pierre ou les planches |
| La facture d'outils n'est pas réservée : **53 postes sur 20 ticks impayés** dans une passe du gouverneur | `STATE.md`, plan de correction C | un chantier peut manger les outils du paiement, et un poste se repose sans que le joueur l'ait voulu |

Ce ne sont pas six défauts séparés. C'est **un système qui existe mais qui est
invisible et non dirigable**.

---

## 2. Ce que font les deux références, et ce qu'on en prend

| Mécanique | The Crust | Kingdoms Reborn | Ce qu'on prend |
| --- | --- | --- | --- |
| Affectation | ouvriers par module, **compétence exigée** (ingénieur, scientifique, botaniste, cuisinier, médic), 10 niveaux | **postes visibles par bâtiment**, priorité réglable, possibilité de fermer un bâtiment | la **lisibilité** : combien de postes, qui les occupe, ce qui reste libre |
| Choix du joueur | on choisit qui on embauche, pas qui va où | **priorité par métier + verrou** : on garde son forgeron même si une ferme ouvre | la **priorité réglable** et le **verrou par bâtiment** |
| Réserves | l'oxygène, le lit, la nourriture, la table sont des **contrôles de survie** | stocker pour l'hiver est la compétence centrale | la **réserve annoncée avant le choc** (NOVA l'a déjà pour l'hiver : ligne `lean season`) |
| Rendement | dépend de la compétence et du confort | dépend du nombre d'ouvriers | **1 ouvrier = 100 %, 0 = 0 %** (déjà vrai chez NOVA) |
| Ce qu'on **ne prend pas** | compétences et individus : contredit ADR-004 (population agrégée) et coûte des mois | les cartes : contredit D1 (liberté d'ordre et de manière) | — |

**Ce qu'on garde de l'existant** : D5 (affectation automatique par les besoins réels,
nourriture puis eau puis secondaire) reste la **règle par défaut**. On n'invente pas
un nouveau modèle : on rend le modèle actuel visible et corrigeable.

---

## 3. Le modèle proposé — « Villageois v1 », quatre règles et un arbitrage

### R1 — Le budget de main-d'œuvre est un chiffre, pas une devinette
À tout tick : `population = postes staffés + main-d'œuvre libre`, et
`postes éligibles = postes staffés + postes vacants`. **Les trois termes ne
s'additionnent pas** : un atelier écarté faute de bois est vacant alors que des
bras sont libres, donc `population ≠ staffés + libres + vacants` en général
(correction du 2026-12-03 : la version précédente de cette règle était fausse).

Le panneau affiche les deux identités et **nomme la cause** de chaque poste
vide, dans le vocabulaire du code — six causes, pas quatre :
`no_workers` (`Aucun travailleur disponible`), `insufficient_input`
(`Matière première insuffisante`), `disconnected`, `inactive`,
`under_construction`, `no_tools`.

Ce qui manque aujourd'hui n'est pas la cause mais **l'exhaustivité** : la
sous-ligne `idle` ne garde que `activity === "no_workers"` (`stats.ts`,
`idleByType`), donc un atelier sans bois, un puits sans route ou un poste en
veille n'y figurent pas du tout. R1 est un filtre à retirer et un compteur à
élargir, pas un panneau neuf.

### R2 — La priorité est au joueur, pas à la carte
Trois niveaux seulement, dans l'ordre validé par D5 : **survie (nourriture) → survie (eau) → secondaire**.
Le joueur peut déplacer un bâtiment d'un niveau à l'autre ; le défaut reste l'ordre D5.

**Ce que R2 ne fait pas** (corrigé le 2026-12-03) : il ne touche pas à l'ordre
**à l'intérieur** du seau « reste ». Cet ordre par cellule est une décision
mesurée (audit Phase 0, commentée dans `jobs.ts` : classer l'extraction avant la
transformation faisait monter les planches tôt mais plafonnait la ligne à
60 colons, âge 3 inatteignable). Le remplacer par l'ancienneté de construction
est une **PROPOSITION à arbitrer (A2)**, pas une conséquence de R2 : elle se
mesure (`t=1141`, planches, âge 3 atteint) avant d'être retenue. Détail
d'implémentation si elle est retenue : les ids sont `building-<compteur>`, donc
`building-10` trie avant `building-9` en comparaison de chaînes — il faut lire
le compteur numériquement.

### R3 — Un verrou par bâtiment
« Garder ce poste » : le répartiteur ne peut pas retirer un ouvrier d'un bâtiment verrouillé,
sauf si la survie de la colonie tombe sous son plancher (une ferme sous le triage alimentaire,
un puits sous un tick d'eau). C'est le « je garde mon forgeron » de Kingdoms Reborn, et
c'est la réponse directe au symptôme de la session I : plus besoin de mettre un camp en veille.

### R4 — À ARBITRER, pas un lot de lisibilité (corrigé le 2026-12-03)
Un poste ne serait staffé que s'il peut payer sa facture. Trois raisons d'en
faire une **décision du propriétaire** et non le lot 4 :

- la loi D7 est **livrée et validée** (facture toutes les 20 ticks, postes au
  repos un tick, dès l'âge 3) ; la changer est un changement de règle ;
- `toolReserveTarget` compte les postes **déjà staffés** : « ce poste peut-il
  payer » exige une projection des outils au tick de facture, pas une lecture
  du stock — c'est un calcul nouveau, pas une condition ;
- ce plan dit lui-même (§6) qu'un lot qui touche une loi « doit passer par une
  décision du propriétaire ». Il devient la fiche **A3**.

### R5 — Le rendement est affiché à côté du poste
Chaque bâtiment inspecté affiche `1/1 ouvrier · 2 vivres/tick` ou `0/1 · 0`.
Déjà partiellement présent en inspection ; R5 le rend systématique et identique partout.

**Ce que « Villageois v1 » ne fait pas** : ni compétences, ni colons nommés, ni salaires,
ni gros bâtiments à plusieurs postes, ni nouvelle ressource. Les quatre règles (R1,
R2, R3, R5) ne font que rendre **dirigable et lisible** ce que le tick calcule
déjà ; R4 est sorti des règles et attend un arbitrage (A3).

---

## 4. Les lots

Chaque lot est jouable seul, mesurable seul, et réversible seul.

| Lot | Contenu | Fichiers | Garde (échoue si on retire le code) | Critère de sortie | Coût |
| --- | --- | --- | --- | --- | --- |
| **0** | **Mesure, aucun code — DÉJÀ FAIT (§0).** `age2.jsonl` (+120 ticks), `age3.jsonl` et la ligne I ont été rejoués ; le tableau du §0 nomme les postes vides et leur cause | aucun | — | le tableau existe et nomme ≥ 1 cause par poste vide — **atteint le 2026-12-03** | 1 session headless |
| **1** | **FAIT le 2026-12-03 (§9)** — **R1 — la ligne `idle` devient exhaustive par cause** : la cause de `buildingActivity` est nommée à côté du nom (aujourd'hui la ligne ne garde que `no_workers` et **efface** (aujourd'hui la ligne ne garde que `no_workers` et **efface** `insufficient_input`, `disconnected`, `inactive`, `under_construction`, `no_tools`), et le compteur lit `staffés / éligibles · libres` | `src/application/queries/stats.ts`, `src/app/ui/statsPanel.ts` | retirer le filtre fait disparaître un atelier sans bois de la ligne → le test qui l'attend échoue | sur une ligne où un atelier est écarté faute de bois, la ligne doit le nommer (`no input`) ; aujourd'hui elle l'efface — c'est le seul changement visible du lot | 1 lot court |
| **2** | **R2 — priorité par catégorie** (3 niveaux, défaut D5) ; l'ordre interne du seau « reste » **ne bouge pas** (A2) | `src/domain/jobs/jobs.ts`, `src/domain/simulation/state.ts`, `src/application/persistence/*` | déplacer une carrière en « survie » change **effectivement** qui reçoit le dernier ouvrier | la priorité survit à une sauvegarde/rechargement | moyen — **état nouveau** |
| **3** | **R3 — verrou par bâtiment** | `src/domain/jobs/jobs.ts`, persistance, panneau d'inspection | un poste verrouillé n'est jamais pris par un bâtiment de priorité supérieure (hors plancher de survie) | la session I se rejoue **sans mettre un camp en veille** | moyen |
| **4** | **Mesure finale** | aucun | les gardes de 1 à 3 (+ A2/A3 s'ils sont tranchés) | **âge 3 à `t=1141`** rejoué par `age3.jsonl` ; l'âge 2 ne se termine **pas** à `t=900` sur `age2.jsonl` (mesuré : `food60 40/60` en attente) — `t=900` est la ligne longue du Step142 ; `271 passed / 6 skipped` ; ligne I : carrière staffée en moins de 20 ticks | 1 session |

### Le point dur : la sauvegarde
R2 et R3 ajoutent de l'état (une priorité par bâtiment, un booléen de verrou).
Deux options, **à arbitrer par le propriétaire** :

- **A. `SAVE_VERSION` 25** avec des valeurs par défaut qui préservent le comportement
  actuel (priorité = catégorie D5, verrou = aucun) et une migration qui n'invente rien.
  Coût : une étape de migration, un test de plus. **Recommandé.**
- **B. Aucun état sauvegardé** : la priorité est recalculée et le verrou perdu au
  rechargement. Coût : zéro migration, mais un joueur qui recharge perd ses réglages —
  inacceptable pour une fonction dont tout l'intérêt est d'être *son* réglage.

Deux arbitrages restent ouverts, et **aucun lot ne les attend** :

- **A2 — ordre interne du seau « reste »** : garder la cellule (défaut mesuré)
  ou passer à l'ancienneté de construction. Se mesure sur `t=1141`, les
  planches et l'âge 3 atteint.
- **A3 — R4, réserve d'outils dans l'affectation** : change la loi D7 livrée.
  Exige une projection de la facture, pas une lecture de `toolReserveTarget`.

Le plan n'ouvre aucune autre décision : il ne tranche ni A2 ni A3, et les lots
1 à 3 ne dépendent d'aucun des deux.

---

## 5. La pipeline, passe par passe

La même pour chaque lot. Un lot qui saute une passe n'est pas fini.

```text
P0  MESURER      la ligne de référence est rejouée, le symptôme est chiffré,
                 et le chiffre est écrit AVANT le code.
P1  ÉTIQUETER    chaque affirmation du lot est FAIT / DÉCISION VALIDÉE /
                 PROPOSITION / HYPOTHÈSE / À ARBITRER. Aucune proposition
                 n'est présentée comme validée.
P2  PLUS PETIT   la tranche minimale qui produit un effet visible. Rien de
                 « pendant qu'on y est ».
P3  GARDE        un test par comportement, qui ÉCHOUE si on retire le code.
                 Pas de test qui passe aussi sans la fonctionnalité.
P4  DIFF         `git diff --check` propre ; `git diff --stat` limité aux
                 fichiers annoncés ; aucune dépendance ajoutée.
P5  MESURER      la ligne de P0 est rejouée avec le code : le symptôme a
                 bougé, et la non-régression est chiffrée (`t=1141`, et
                 `age2.jsonl` inchangé — `food60` encore en attente à `t=900`).
P6  DOCUMENTER   un document daté, les chiffres dans le texte, le lien HTTP 200.
```

### Application aux lots

| Passe | Lot 1 | Lot 2 | Lot 3 |
| --- | --- | --- | --- |
| P0 | la ligne `idle` mesurée : `3 Workshop · 1 Quarry`, et un atelier sans bois **absent** de la ligne | même ligne + une priorité déplacée | même ligne, sans mise en veille |
| P1 | l'exhaustivité est un FAIT de code (le filtre) ; la cause par bâtiment est déjà un FAIT | la priorité par défaut est **D5**, déjà validée | le verrou est une **PROPOSITION** |
| P2 | un filtre retiré + un compteur | 3 niveaux, pas de verrou | un booléen |
| P3 | 2 tests (une cause non-`no_workers` visible ; le compteur) | 2 tests (ordre + rechargement) | 2 tests (verrou + plancher) |
| P4 | 2 fichiers | 4 fichiers | 4 fichiers |
| P5 | le diagnostic devient exhaustif, la production ne bouge pas | la carrière reçoit l'ouvrier | idem **sans** mise en veille |
| P6 | note datée | note datée + migration | note datée |

---

## 6. Notation du plan — 6 / 10 au 2026-12-03, 10 / 10 après corrections

Grille de dix critères, un point chacun. **Note du plan, pas du résultat** : rien
n'est implémenté, donc la note d'exécution reste **0 / 10**.

| # | Critère | Verdict | Preuve / correction |
| --- | --- | --- | --- |
| 1 | Le problème est mesuré, pas ressenti | **perdu** puis regagné | §1 portait « 22 colons pour 22 postes » ; mesuré 22 pour **26** (§0) |
| 2 | La plus petite tranche vient en premier | gardé | lot 1 = une ligne, aucune règle changée |
| 3 | Chaque lot a un critère de sortie observable | **perdu** puis regagné | le critère du lot 1 était déjà vrai au HEAD (`3 Workshop · 1 Quarry`) ; remplacé par l'exhaustivité des causes |
| 4 | Un garde par comportement, qui échoue si on retire le code | **perdu** puis regagné | le garde du lot 1 passait sans le lot ; reformulé sur une cause non-`no_workers` |
| 5 | Réversibilité | gardé | lots isolés, aucun ne dépend du suivant |
| 6 | Compatibilité de sauvegarde traitée | gardé | `SAVE_VERSION = 24` → 25, options A/B nommées |
| 7 | Effet visible pour le joueur | gardé | ligne exhaustive, priorité, verrou |
| 8 | Aucune ressource ni bâtiment nouveau | gardé | §3, dernière ligne |
| 9 | Aucune décision validée rouverte | **perdu** puis regagné | R2 rouvrait le tri du seau « reste » (mesuré) et R4 la loi D7 → devenus A2/A3 |
| 10 | Ce qui reste ouvert est nommé | gardé | A2, A3, sauvegarde, plancher du verrou |

**Ce qui reste ouvert, et qu'il faut assumer :**

- si la migration v25 est refusée **et** l'option B refusée, R2 et R3 n'ont pas de support ;
- A2 (ancienneté) et A3 (réserve d'outils) ne sont pas tranchés ; aucun lot ne les attend ;
- le plancher de survie du verrou (R3) reste à définir avant d'écrire sa garde :
  sans plancher nommé, « le verrou tient toujours » est un test qui ne peut pas
  être écrit sans décider à la place du propriétaire.

---

## 7. Hors périmètre, et pourquoi

| Idée écartée | Raison |
| --- | --- |
| Cartes / deck de construction | contredit D1 (liberté d'ordre et de manière) |
| Colons individuels, compétences, salaires | contredit ADR-004 (population agrégée) ; plusieurs mois |
| Gros bâtiments à plusieurs postes | arbitrage n°10 du Step142, non tranché |
| Besoins en biens (vêtements, luxe) | arbitrage n°6 : à partir de l'âge 5 |
| Recharge de l'eau / sécheresse permanente | sujet distinct (session H), pas l'affectation |
| Puits à or / contrat à échéance | sujet distinct (sessions G et K), pas l'affectation |

---

## 8. Ce que ce document ne fait pas

- Il ne modifie aucun fichier de code, de test, d'outil ou de dépendance.
- Il ne tranche pas la question de la sauvegarde (option A recommandée, non décidée).
- Il ne crée ni ressource, ni bâtiment, ni règle de jeu.
- Il ne promet ni date, ni durée.
- Il ne rouvre aucun des douze arbitrages du Step142 (le n°10, gros bâtiments à
  plusieurs postes, reste écarté) ; il n'ouvre que A2 et A3, internes à ce plan.

**RESULT.** Un plan vérifié et corrigé, quatre lots, une pipeline en sept passes,
et trois points durs nommés (la sauvegarde v25, A2, A3). Le premier lot ne change
aucune règle : il rend **exhaustive** une ligne qui, aujourd'hui, efface la moitié
des causes. Note du plan au 2026-12-03 : **6 / 10** avant corrections, **10 / 10**
sur la grille corrigée. Note d'exécution au 2026-12-03 : **lot 1 : 7 / 10**
(§9) ; lots 2 à 4 : **0 / 10**.

---

## 9. Exécution du lot 1 — 2026-12-03

Autorisée par le propriétaire (« ok execute » → « Lot 1 (code) »). Aucune règle du
tick n'a bougé : les deux fichiers touchés sont une **lecture** (`stats.ts`) et son
affichage (`statsPanel.ts`), plus le fichier de test. `git diff --stat` :
`stats.ts +94/−…`, `statsPanel.ts +66/−…`, `tests/staffing.test.ts +159/−…` ;
aucun paquet, aucun fichier e2e.

### P0 — la ligne de référence, avant le code

Sur la sauvegarde de la session I (`t=1491`, `pop 22`) : `Workforce 22 / 26`,
`idle 3 Workshop · 1 Quarry`, et les **quatre** postes ont la cause `no_workers`.
Le défaut n'est donc pas sur cette ligne, il est dans le cas écarté : le test
`tests/staffing.test.ts` **affirmait** `idleWorkplaces: []` pour une colonie à
`wood 0` dont l'atelier est refusé `no-input` — la ligne effaçait la cause.

### P2/P3 — ce qui a été écrit

- `stats.ts` : le filtre `activity === "no_workers"` cède la place à
  `state !== "staffed"` (moins `under_construction`), et chaque groupe porte son
  split par cause (`IdleCause`), trié par compte puis libellé ; `spareWorkers`
  ajoute le troisième terme de R1.
- `statsPanel.ts` : deux fonctions pures (`workforceLine`, `idleLine`) et le
  survol exhaustif (`idleDetail`).

**Garde vérifiée, pas supposée** : l'ancien filtre remis en place, la suite du
fichier donne `3 failed | 6 passed` — les deux tests neufs et le test réécrit
échouent sans le code. Après restauration : `10 passed`.

### Trois corrections faites pendant l'exécution, pas avant

| Le plan disait | La mesure a dit | Décision |
| --- | --- | --- |
| les **six** causes sont nommées | un chantier (`under_construction`) n'a pas encore de poste, et un poste staffé qui ne produit pas (outils, gisement épuisé) n'est pas vacant | **cinq** causes : `under_construction` reste hors de la ligne, et son exclusion est commentée |
| le compteur lit `staffés / éligibles · libres` | `population − staffed` ne départage pas « pénurie de bras » et « postes vacants » : c'est le nombre de colons **sans poste** (`pop 4`, 2 postes → `2 / 2 staffed · 2 spare`) | le terme est renommé `spare`, commenté, et affiché **seulement** s'il est non nul |
| la cause est nommée à côté de chaque nom | `3 Workshop (no workers) · 1 Quarry (no workers)` fait 47 caractères dans une colonne de ~156 px | la cause n'est écrite que si ce n'est pas `no_workers` (le défaut que la ligne signifiait déjà) ; le split complet est dans le survol (précédent Step119) |

### P5 — après le code

| Colonie (headless, `tools/agent/run.mjs` + lecture du save) | `Workforce` | `idle` |
| --- | --- | --- |
| référence session I, `t=1491`, `pop 22` | `22 / 26 staffed` (**inchangé**) | `3 Workshop · 1 Quarry` (**inchangé**) |
| ferme, puits, atelier ; `pop 3`, `wood 0` | `2 / 3 staffed · 1 spare` | `1 Workshop (no input)` |
| puits en `x=5` hors route ; `pop 3` | `1 / 1 staffed · 2 spare` | `1 Well (no road)` |
| deux ateliers, `wood 0`, `pop 3` | `3 / 5 staffed` | `2 Workshop (1 no input, 1 no workers)` |

Non-régression : `age3.jsonl` atteint toujours l'âge 3 à **`t=1141`**
(`canAdvanceAge=true`, `pop 22`, `22/25 staffed` sur cette ligne) ; `334 passed /
6 skipped` ; `tsc --noEmit` propre ; `eslint` propre sur les trois fichiers ;
`git diff --check` propre.

### Largeur de la ligne mesurée (correction du 2026-12-03)

Il n'y a pas de Chrome système, mais Playwright a ses Chromium téléchargés
(`~/.cache/ms-playwright/chromium-1255`) et `node node_modules/@playwright/test/cli.js
test e2e/smoke.spec.ts` passe : un navigateur **est** disponible. La colonne a
donc été mesurée sur l'app servie par `vite --port 5299` (panneau `#stats`
230 px de contenu, 210 px de ligne, `13px system-ui`) :

| Texte `idle` injecté | Hauteur | Lignes | Débordement |
| --- | --- | --- | --- |
| `3 Workshop · 1 Quarry` (référence) | 18 px | **1** | non |
| `1 Workshop (no input)` | 18 px | 1 | non |
| `1 Well (no road)` | 18 px | 1 | non |
| `2 Workshop (1 no input, 1 no workers)` (pire cas) | 36 px | **2** | non |
| pire cas + `+ 1 Quarry (no workers)` | 54 px | 3 | non |

Le défaut reste sur une ligne et le pire cas réel passe sur deux, aligné sous
`idle`, sans débordement horizontal ni rognage. Limite restante : au-delà de
deux bâtiments vides portant chacun un split, la ligne grandit verticalement
(3 lignes et plus) ; le survol `title` reste alors l'accès au détail complet,
mais le panneau s'allonge. Les lots 2 à 4 restent non autorisés.
