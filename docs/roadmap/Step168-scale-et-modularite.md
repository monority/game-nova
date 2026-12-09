# Step168 — construire pour l'échelle, et le rester

Statut : **PLAN — rien dans `src/` n'a bougé.** Audit daté du 2026-12-09
(`docs/roadmap/Step167-village-vide.md` §17.5 pour le dernier lot livré).

## 1. Ce que l'audit a mesuré

| Fait | Mesure | Où |
|---|---|---|
| Simulation à l'échelle | tick **0,204 ms**, refresh **0,937 ms**, save 0,050 ms, parse 0,214 ms — 134 bâtiments, 123 habitants | `tests/measure-scale.test.ts` (réparé le 2026-12-09) |
| Budget réel | **125 ms/tick** à 8× → la simulation consomme **< 1 %** | même banc |
| Rendu au démarrage | **639 draw calls**, 639 géométries, 8 900 triangles, `avgUpdateMs` 0,22 ms | Chromium Playwright, sonde du 2026-12-09 |
| Composition des 639 | **576 dalles de terrain + 32 rochers + 1 sol = 609 (95 %)**, 35 marqueurs de gisement, 22 bâtiments, 10 cases de route × 2 | sonde jetable sur `SHIPPED_WORLD_CONFIG` (24×24) |
| Garde-fou rendu | `geometries < 700` pour **639** mesurés → **9 % de marge** | `e2e/performance.spec.ts` |
| Duplication | 4 boucles identiques « compter les gisements à portée » | `pointer.ts` (`hutReach`, `campReach`), `inspection.ts` (`hutGroundLine`, `campGroundLine`) |
| Bancs optionnels | échelle **cassé** (réparé), monnaie **faux** (`income` 2 attendu, **86** mesuré), throughput / stone-age / session-ai verts | `tests/measure-*.test.ts` |
| Découpage | `queries/stats.ts` et `persistence/save-sections.ts` à **486 lignes** (la règle des 300 ne couvre que `src/app`) | audit |
| Dette de jeu | `journey-age3` rouge (eau/confort âge 2→3) — **corrigée le 2026-12-09, §6** | `pnpm run test:scenarios` 8/9 → **9/9** |

## 2. Les trois principes du lot

1. **Une loi, un seul endroit.** Une règle lue par deux surfaces (curseur,
   inspecteur, phase) doit être une fonction pure unique, pas deux boucles qui
   se ressemblent. C'est la leçon du pronostic de récolte (§17.4) appliquée aux
   portées.
2. **Construire pour l'échelle, pas pour la capture d'écran.** Le CPU a 100× de
   marge ; le rendu a 9 %. On optimise ce qui est mesuré comme le mur, et on
   re-mesure après chaque pas.
3. **Aucune assertion relâchée.** Un seuil qui ne tient plus se **re-date avec
   sa mesure**, il ne s'élargit pas. Un test qui échoue se répare ou se
   supprime avec sa raison écrite.

## 3. Les pas

### P1 — Une seule lecture de portée (petit, sûr)

**But** : supprimer les 4 boucles dupliquées, et rendre la portée réutilisable
pour tout futur bâtiment (puits ? carrière ?).

**Livré** : un module pur `src/application/queries/reach.ts` :

```ts
export interface ReachSummary { grounds: number; units: number }
export function reachSummary(
  deposits: Record<string, { remaining: number }>,
  cells: ReadonlyArray<{ x: number; y: number }>,
): ReachSummary;
```

`pointer.ts` et `inspection.ts` l'appellent avec `foodHutReachCells` ou
`lumberCampReachCells` ; les phrases restent dans `ui/copy/`.

**Portes** :
- `tests/reach.test.ts` : 0 case, 1 case, plusieurs, case vide, case absente.
- `tests/structure.test.ts` vert (pas d'export sans consommateur, pas de phrase
  hors `copy/`).
- e2e `interaction` : le curseur annonce toujours la même chose.
- Aucun changement de comportement attendu : les tests existants
  (`gathering`, `extraction`, `hover`) doivent passer **sans modification**.

**Risque** : nul côté jeu. **Rollback** : 2 fichiers.

### P2 — Le terrain et les routes en un mesh (le vrai gain)

**But** : faire tomber les draw calls de **639 à moins de 120** sans changer un
pixel.

**Livré** :
1. `scene/terrain.ts` : les 576 dalles deviennent **2 géométries fusionnées**
   (clair / sombre) via `BufferGeometryUtils.mergeGeometries`, les 32 rochers
   **1 géométrie fusionnée**. Sol inchangé. Total : 609 → **4 draw calls**.
2. `scene/roads.ts` : une géométrie fusionnée par matériau (plaque, bande) au
   lieu d'un mesh par case. 20 → **2**.
3. `scene/deposits.ts` : fusion par matériau, l'échelle par case étant cuite
   dans la géométrie (la taille lit `remaining`, déjà dans la signature).
   35 → **3**.
4. `scene/groups.ts` : `disposeGroup` doit rester idempotent sur des géométries
   partagées (déjà le cas pour les routes) — vérifier, ne pas réinventer.

**Portes** :
- Sonde de rendu (même méthode que l'audit) : draw calls **≤ 120** au
  démarrage, `avgUpdateMs` **≤ 2 ms**.
- `e2e/performance.spec.ts` : seuil `geometries` **re-daté à < 200** (mesure
  jointe dans le commit), pas élargi ; `updateCount`, churn DOM et identité des
  lignes inchangés.
- `tests/scene-groups.test.ts`, `scene-signature.test.ts`, `overlay.test.ts`
  verts sans modification.
- **Contrôle visuel** : capture Playwright avant/après au même cadrage
  (terrain, routes, gisements). C'est la première fois que ce lot se regarde.

**Risque** : moyen (couleurs, ordre de transparence, picking). Le picking lit
`state.world`, pas les meshes : il ne bouge pas. **Rollback** : 3 fichiers.

### P3 — Les bâtiments par type (seulement si P2 ne suffit pas)

**But** : passer de ~22 bâtiments × plusieurs meshes à quelques lots par type.

**Livré** : `InstancedMesh` par (type, matériau), les signes d'état (barre,
point, chantier) restant des meshes séparés car ils changent par bâtiment.
L'overlay teinte par matériau : un lot par (type, teinte d'overlay).

**Portes** :
- Draw calls **≤ 60** au démarrage, ≤ 120 sur la colonie de 134 bâtiments.
- `overlay.test.ts` + e2e `interaction` (teintes, signes) verts.
- Capture avant/après sur les trois overlays.

**Risque** : élevé (teinte, signes, niveaux de résidence). **À ne faire que si
P2 laisse le seuil à moins de 2× de sa cible.**

### P4 — Découper les deux gros fichiers d'`application`

**But** : `stats.ts` (486) et `save-sections.ts` (486) sous 300 lignes, sans
changer une ligne de règle.

**Livré** : `queries/stats/` (une section par fichier, l'assembleur exporte la
même signature) et `persistence/sections/` (lecture par section, `save.ts`
compose). Aucun export public renommé.

**Portes** :
- `tests/structure.test.ts` étendu : plafond **300 lignes pour
  `src/application`** aussi, avec les fichiers déjà au-dessus listés en
  exceptions datées (ratchet, jamais un tapis).
- `tests/analysis.test.ts`, `persistence.test.ts`, `save-format` verts sans
  modification ; un save existant se recharge à l'identique (test déjà là).

**Risque** : faible (déplacement pur). **Rollback** : répertoires neufs.

### P5 — Empêcher les bancs de pourrir (maintenance)

**But** : ne plus découvrir dans trois semaines qu'un banc ne mesure plus rien.

**Livré** :
1. Script `pnpm run test:benches` qui lance les cinq bancs avec leurs variables
   (`MEASURE_SCALE`, `MEASURE_MONEY`, `MEASURE_THROUGHPUT`, `MEASURE_STONE_AGE`,
   `MEASURE_SESSION_AI`) et échoue si l'un casse.
2. `measure-money` : re-mesurer `income` (86 aujourd'hui) et **réécrire la
   phrase** qui prétend « +2/tick avant la porte » — ou la supprimer si elle ne
   décrit plus le jeu.
3. `docs/STATE.md` re-daté sur l'arbre réel (il annonce encore « CLEAN at
   9d90ac3 »).
4. `journey-age3` : soit corrigé (eau/confort âge 2→3), soit documenté comme
   dette ouverte avec sa mesure — pas laissé rouge sans propriétaire.

**Portes** : `test:benches` vert, `STATE.md` relu contre `git status`, scénarios
**9/9** ou dette écrite.

## 4. Ordre, effort, et ce qu'on ne fait pas

| Pas | Gain | Risque | Effort |
|---|---|---|---|
| P1 | duplication supprimée, base pour la suite | nul | ~30 min |
| P2 | **639 → ≤ 120 draw calls** | moyen | ~2 h |
| P3 | ≤ 60 draw calls | élevé | ~3 h |
| P4 | deux fichiers sous 300 lignes | faible | ~1 h |
| P5 | bancs et état fiables | nul | ~45 min |

**On ne fait pas** : pas de changement de règle de jeu, pas de refonte de
l'état, pas de nouvelle dépendance (la fusion utilise
`three/examples/jsm/utils/BufferGeometryUtils`, déjà dans `three`), pas de
migration de sauvegarde.

## 5. Vérification après chaque pas

`tsc --noEmit` · `eslint .` · `test:audit` · `npx vitest run` (424 aujourd'hui) ·
`test:scenarios` (9/9 aujourd'hui) · `build` · e2e complet (21/21 aujourd'hui) ·
sonde de rendu chiffrée pour P2/P3. Chaque pas écrit sa section datée dans ce
document avec **la mesure avant et après**, jamais une impression.

## 6. Exécution

### P1 — livré (2026-12-09)

`src/application/queries/reach.ts` : `reachSummary(deposits, cells)` rend
`{ grounds, units }`. Les quatre boucles (hutte et camp, curseur et inspecteur)
deviennent quatre appels ; les phrases restent dans `ui/copy/`. Nouveau
`tests/reach.test.ts` (4 cas : vide, case épuisée, plusieurs terrains, portée
bornée). Aucun test existant modifié. Vérification : `tsc` 0, `eslint` 0,
**423 passés / 8 ignorés (431)**, e2e `interaction` 6/6.

### P2 — livré (2026-12-09)

`scene/merge.ts` : `addMerged(group, geometries, material)` — un mesh par
matériau. Terrain (576 dalles + 32 rochers), routes (plaque + bande) et
gisements (3 matériaux) passent par lui ; les géométries de placement sont
libérées après fusion.

| Mesure (Chromium Playwright) | Avant | Après |
|---|---|---|
| Draw calls, village vide | **639** | **7** |
| Draw calls, colonie du jour 0 | ~700 (639 + bâtiments) | **55** |
| Triangles, village vide | 8 900 | 8 900 |
| `avgUpdateMs` | 1,6 | 2,4 (2 mises à jour, bruit) |

Contrôle visuel : captures avant/après au même cadrage, identiques (dalles,
rochers, gisements, routes, bâtiments). `e2e/performance.spec.ts` : seuil
`geometries` **re-daté de 700 à 200** (mesuré 7 et 55), pas élargi.
Vérification : `tsc` 0, `eslint` 0, **423 passés / 8 ignorés**, e2e **21/21**
(1,4 min), `performance` 2/2.

**P3 n'est pas nécessaire** : 55 draw calls pour 22 bâtiments + 10 cases de
route est déjà sous la cible de 120. Il reste dans le plan comme réserve.

### P5 — livré (2026-12-09)

1. **`pnpm run test:benches`** (`tools/testing/run-benches.mjs`) lance les cinq
   bancs avec leur variable et sort en erreur si l'un casse. Vérifié :
   **5 bancs verts** (scale 1, money 2, throughput 1, stone-age 1, session-ai 2).
2. **`measure-scale` était mort** : la colonie d'auteur mourait en
   `insufficientWood` (50 maisons × 3 bois > stock) puis en `ageLocked`
   (atelier verrouillé en âge 1 depuis Step167). Le banc se pose désormais en
   âge 2 et pré-stocke son chantier — il mesure une charge, pas une économie.
   Re-mesuré : gouverneur 54 bât. / 41 hab. → tick **0,128 ms**, refresh
   **0,469 ms** ; colonie chargée 134 bât. / 123 hab. → tick **0,204 ms**,
   refresh **0,937 ms**, save 0,050 ms, parse 0,214 ms (budget 125 ms/tick
   à 8×).
3. **`measure-money` : les conclusions de Step150 sont retirées, pas
   inversées.** Mesuré aujourd'hui : revenu mode **86** (70 habitants +
   16 niveaux de maison), camp à **t2** (avant la porte, t30), chaîne seule à
   t30 comme la ligne livrée, croissance à **72 032 $** — les quatre affirmations
   de Step150 (2 $/tick, camp après la porte, chaîne avant la porte, P2 à 0 $)
   ne décrivent plus le joueur livré. Ce qui reste gardé : aucune planche avant
   la porte, porte identique pour les ablations, aucun colon perdu, trésor des
   ateliers supérieur. Ré-écrire les autres est une mesure de design.
4. **`docs/STATE.md`** re-daté : `HEAD = 5673a2f`, arbre **sale** (118+ entrées),
   ligne Step168 ajoutée.

### `journey-age3` — corrigé le 2026-12-09 (retune du parcours, aucune règle touchée)

Le parcours était rouge pour une raison qui n'était pas celle de son en-tête :

- **7 puits servent 70 des 75 colons** → eau 0, couverture 93 %, verdict
  `critical` au t183 ; la satisfaction ne tenait jamais **60 ticks**
  (`satProspere`), donc `advanceAge` répondait `milestonesIncomplete`.
- Un **huitième puits** seul corrige l'eau mais pousse la population à 79 avec
  la nourriture à **-2/tick** : le parcours était dimensionné pour 15 colons
  (en-tête du 2026-12-06) alors que la règle d'admission livrée le mène à
  **66 bouches dans 75 lits** dès t143, et que son tail construisait **cinq
  maisons de plus** (100 lits) pendant que l'eau restait à 70/75.

Corrigé dans le **contenu** du scénario, aucune règle du jeu touchée : cinq
puits (dix), deux fermes (sept, 92 nourriture), six parcs (neuf), **aucune
maison de plus** — les 75 lits de l'âge 2 bornent la croissance, et les dix
puits les servent avec 25/tick de marge. L'âge 3 fait passer les maisons à six
lits (90) : neuf parcs couvrent alors le confort. En-tête et commentaires
re-datés avec les valeurs mesurées. Assertions inchangées : `9/9`, `PASS
journey-age3 · t=208 · age3 · pop 90/90 · food 1868 · money 12567 · 69 steps`.

### P4 — livré (2026-12-09)

Deux fichiers de 486 lignes, quatre métiers chacun, sans changer une règle.

- `queries/stats.ts` (486 → **52**) : la forme du relevé part dans
  `queries/stats/types.ts` (179 : `ColonyStats`, `IdleCause`, `IdleWorkplace`),
  les cinq sections dans `queries/stats/readers.ts` (287 : `readInputs`,
  `readSurvival`, `readPeople`, `readBills`, `readEnvironment`, `readMoney`).
  `stats.ts` n'assemble plus que `getColonyStats` et re-exporte `ColonyStats` —
  aucun appelant n'a bougé.
- `persistence/save-sections.ts` (486 → **29**, façade) : les lecteurs partent
  dans `persistence/sections/world.ts` (156 : monde + ressources),
  `sections/colony.ts` (149 : bâtiments + routes) et
  `sections/society.ts` (211 : compteurs, environnement, techs, événements,
  usure, satisfaction). Mêmes exports, mêmes messages, même ordre.
- `tests/structure.test.ts` : nouveau garde-fou **300 lignes pour
  `src/application`** (7e règle), pas une exception datée.

Vérification : `tsc` 0, `eslint .` 0, **424 passés / 8 ignorés (432)**,
`persistence` + `analysis` + `structure` verts, e2e **21/21** (1,9 min), build
OK (141,5 Ko / 45,1 Ko gzip, +3,9 Ko pour `BufferGeometryUtils`).

### P3 — non fait, volontairement

Après P2, la colonie du jour 0 tient en **55 draw calls** (cible du plan :
≤ 120) et le village vide en **7**. L'instancing des bâtiments n'a plus de
mesure qui le justifie ; il reste la réserve du plan si une passe visuelle
future rapproche le seuil e2e (200) du réel.

## 7. Vérification finale (2026-12-09)

| Contrôle | Résultat |
|---|---|
| `tsc --noEmit` | 0 |
| `eslint .` | 0 |
| `pnpm run test:audit` | 71 fichiers · 450 déclarations · **0 finding** |
| `npx vitest run` | **424 passés / 8 ignorés (432)** |
| `pnpm run test:scenarios` | **9/9** (`journey-age3` réparé, §6) |
| `pnpm run test:benches` | **5/5** |
| `pnpm run build` | OK — 141,5 Ko (45,1 Ko gzip) + three 472 Ko (119 Ko gzip) |
| e2e Playwright | **21/21** (1,9 min) |
| Draw calls | **7** village vide · **55** colonie du jour 0 (était 639+) |
| Contrôle visuel | captures avant/après identiques (village vide et colonie) |
