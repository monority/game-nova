# Step162 — Audit de fond du code (2026-12-07)

**Statut : AUDIT EN LECTURE SEULE — aucune ligne de `src/` modifiée.**
HEAD audité : `40312fd` (arbre propre). Périmètre : tout `src/` (97 fichiers,
12 830 lignes), ses tests, ses bancs et la documentation qui prétend le
décrire. Question posée : le code existant est-il professionnel, rangé,
modulaire — et où ne l'est-il pas ?

## 1. Méthode

Tout ce qui suit est mesuré, pas apprécié :

```bash
find src -name '*.ts' -exec wc -l {} +           # tailles
./node_modules/.bin/tsc --noEmit --noUnusedLocals --noUnusedParameters
grep -rnE "TODO|FIXME|XXX|HACK|@ts-ignore|: any\b|as any" src/
node tools/testing/audit-vacuity.mjs
node tools/testing/probe-mutations.mjs --fast     # 5 mutations, 181,7 s
./node_modules/.bin/vitest run                    # 363 passés / 11 ignorés
```

Plus trois sondes jetables (supprimées après usage) : longueur et complexité
des fonctions via l'API TypeScript (627 fonctions), fenêtres de 6 lignes
dupliquées entre fichiers, et recoupement des classes CSS avec le code.

## 2. Verdict par couche

| Couche | Volume | Note /10 | Ce qui la tient | Ce qui la tire |
| --- | --- | --- | --- | --- |
| Règles (`src/domain`) | 33 f. · 5 074 l. | **9** | un concept par module, fonctions pures, aucun import ascendant (test), 0 `any`, 0 TODO, 0 local mort | `composeD2Colony` (104 l., 28 branches) est du contenu dans les règles ; 2 docs orphelins |
| Requêtes + persistance | 19 f. · 2 423 l. | **8** | alertes = un fichier par règle, ordre déclaré une fois (le modèle du dépôt) ; migrations une fonction par pas | `getColonyStats` 114 l. en un bloc ; `readBuildings` 84 l. / 23 branches |
| Application / UI | 26 f. · 3 224 l. | **5** | 7 des 12 fonctions les plus complexes y sont, et **117 phrases joueur** vivent encore hors de `ui/copy/` ; aucun test unitaire des panneaux (e2e seulement) | voir §4 |
| Renderer | 12 f. · 1 259 l. | **7** | builders purs, `scene/signature` et `groups` testés, aucune fuite Three.js dans le domaine | `createRenderer` 204 l. (caméra + lumières + matériaux + scène) |
| Structure / doc | — | **6** | ratchets réellement exécutés (exports 0, app ≤ 300 l., couches) | `CODE-STRUCTURE.md` est faux sur 10 valeurs ; 5 JSDoc mal placés |
| Tests / outillage | 63 f. | **7** | 363 tests verts, `audit-vacuity` 0, 5/5 mutations attrapées | campagne complète ~45–55 min, aucun verrou anti-double-run, UI couverte seulement en e2e |

**Réponse courte :** le début du dépôt (les commits P1–P6 du 2026-10-09 :
`world`, `state`, `resource`, `building`, `production`, `economy`) est
toujours le code le plus solide du projet. La dette n'est pas dans les
fondations, elle est dans la **couche d'interface ajoutée après** et dans la
**documentation de structure**, qui a cessé de suivre le code.

## 3. Code mort : quasi rien, et c'est mesuré

| Instrument | Résultat |
| --- | --- |
| Exports sans consommateur (ratchet `EXPORT_BASELINE = 0`) | **0** |
| Locaux / paramètres inutilisés (`tsc --noUnusedLocals --noUnusedParameters`) | **0** |
| Marqueurs `TODO/FIXME/XXX/HACK` | **0** |
| `any`, `as any`, `@ts-ignore`, `@ts-expect-error` | **0** |
| `catch` vide | **0** |
| Classes CSS jamais posées | **0** (44 classes, 43 utilisées dans `src`, `html` = sélecteur de balise) |

Deux choses *mortes au sens de faux* subsistent, et ce sont des défauts de
rangement, pas des fonctionnalités :

1. **5 blocs JSDoc orphelins**, séparés de la fonction qu'ils décrivent et
   collés devant une autre : `domain/production/production.ts:103` (doc du
   `foodProductionForTick` devant `farmAndCenterHarvest`),
   `domain/storage/spoilage.ts:26`, `domain/simulation/tick.ts:109`
   (la liste des phases du tick devant `totalWoodRemaining`),
   `renderer/overlay.ts:66`, `domain/building/residence.ts:54`
   (doc de `canUpgradeResidence` devant les constantes d'entretien).
   Deux cas limites : `application/queries/stats.ts:225` (deux docs empilés
   pour la même fonction) et `domain/jobs/jobs.ts:32` (doc de module collée à
   `isEligibleWorkplace`).
2. **Une constante recopiée** : `consumeWater` (`domain/production/production.ts`)
   boit `Math.min(stock, population)`, donc suppose « 1 par colon » en dur,
   alors que `waterServed` (`domain/water/water.ts`) divise par
   `WATER_PER_SERVED_COLONIST_PER_TICK`. Aujourd'hui la constante vaut 1, donc
   les deux lois coïncident ; le jour où elle change, le tick et le panneau
   divergent en silence. C'est le seul « bug latent » que l'audit a trouvé.

## 4. Code « trop simple » et modularité

### 4.1 Les monolithes (mesurés)

30 fonctions font ≥ 60 lignes (627 au total). Les 12 plus ramifiées :

| Branches | Lignes | Fonction |
| --- | --- | --- |
| 37 | 222 | `app/ui/playerPanel.ts` `createPlayerPanel` |
| 34 | 198 | `app/callbacks.ts` `createCallbacks` |
| 33 | 126 | `app/ui/shared/cockpitRows.ts` `writeCockpitStats` |
| 32 | 112 | `app/ui/playerPanel.ts` `render` |
| 30 | 154 | `app/input.ts` `attachInput` |
| 29 | 135 | `app/ui/inspectionPanel.ts` `createInspectionPanel` |
| 28 | 104 | `domain/simulation/state.ts` `composeD2Colony` |
| 27 | 130 | `app/ui/shared/palette.ts` `createPalette` |
| 23 | 84 | `application/persistence/save-sections.ts` `readBuildings` |
| 22 | 61 | `domain/world/foraging.ts` `planForagingGrounds` |
| 21 | 71 | `domain/building/placement.ts` `validatePlacement` |
| 17 | 204 | `renderer/renderer.ts` `createRenderer` |

Conclusion nette : **la complexité est concentrée dans `app/`**, pas dans les
règles. Un panneau de 258 lignes dont une fonction de 222 lignes n'est pas une
unité modulaire : c'est une page écrite d'un trait, impossible à tester
autrement qu'en e2e.

### 4.2 Trois répétitions qui coûtent

1. `const ui = view(); if (!ui) return;` apparaît **13 fois** dans
   `app/callbacks.ts` — une seule fonction `withUi(fn)` supprimerait les 13.
2. `document.createElement` est appelé **43 fois** dans `app/`, dont **8**
   dans `ui/kit.ts` : le kit existe, mais les panneaux le contournent pour
   construire leurs lignes à la main. Deux conventions cohabitent.
3. La duplication *entre fichiers* est faible (4 fenêtres de 6 lignes, toutes
   triviales) : le code se copie peu, il s'allonge surtout sur place.

### 4.3 Les vraies simplifications de modèle (assumées, à ne pas « corriger »)

- **Routes** = adjacence orthogonale + distance BFS pour la logistique ; pas de
  débit, pas d'entretien. ADR-003, mesuré.
- **Événements** = 3 types, 40 ticks fixes, une seule intensité.
- **Pollution** = émission/absorption linéaires.
- **Population** = admission +1/tick, famine −1/tick : agrégat ADR-004.

Ce sont des choix documentés, pas des oublis : les « simplifier » sans
décision propriétaire reviendrait à changer le jeu. Le seul point de modèle
qui *appartient* à la structure, lui, est l'ouverture D2 codée en dur dans
`state.ts` (104 lignes de composition, closures imbriquées) : ce sont des
**données de contenu** (combien de maisons, où, autour de quoi) qui devraient
vivre dans `content/`, laissant dans le domaine l'algorithme de placement.

## 5. Code cassé

Aucun comportement faux trouvé, et c'est un résultat mesuré, pas une
impression :

- suite **363 passés / 11 ignorés**, `tsc` 0, `eslint .` 0 ;
- `audit-vacuity` **0 constat** (65 fichiers, 392 déclarations) : aucun test ne
  passe par construction ;
- **5/5 mutations attrapées, 0 survivante** (`--fast`, 181,7 s, exécution seule,
  arbre propre après coup) ;
- aucun `catch` muet, aucun `any`, une seule assertion non-nulle.

Les deux risques *structurels* (pas des bugs) : la constante recopiée du §3.2,
et le fait que la logique d'affichage (seuils, libellés, ordre des lignes) ne
soit vérifiée que par Playwright — donc invisible au test unitaire.

## 6. Documentation de structure : le vrai écart

`docs/CODE-STRUCTURE.md` s'annonce comme « enforced, not just described ». Le
test, lui, tient ; le document, non. Dix valeurs mesurées ce jour :

| Valeur écrite | Réel |
| --- | --- |
| `domain` 4 485 l. / 31 f. | **5 074 l. / 33 f.** |
| `application` 2 187 l. / 18 f. | **2 423 l. / 19 f.** |
| `app` 2 676 l. / 15 f. | **3 224 l. / 26 f.** |
| `renderer` 1 231 l. / 12 f. | **1 259 l. / 12 f.** |
| `content` 560 l. / 6 f. | **850 l. / 7 f.** |
| `boot.ts` 380 l. | **99 l.** |
| `ui.ts` 220 l. | **228 l.** |
| `input.ts` 285 l. | **184 l.** |
| `nova.css` 420 l. | **481 l.** |
| `SAVE_VERSION = 24` | **26** |

La cause est structurelle : le document encode des **volumes** que chaque lot
fait bouger, alors que le test encode des **règles** (direction des imports,
budget de 300 lignes, ratchets). Un chiffre de volume dans une page de
référence périmera toujours. Recommandation : garder l'arbre et les règles
dans le document, et laisser les volumes au test (ou les dater explicitement
comme un relevé, jamais comme un contrat).

Autre écart du même ordre : le ratchet de copie est à **117 phrases** hors de
`ui/copy/`, alors que la cible écrite est « `ui/copy/` seule maison des
phrases joueur ». Le ratchet empêche la hausse, il ne finit pas le chantier.

## 7. Plan de correction priorisé

### P0 — rien
Aucun code cassé, aucune règle fausse, aucun export mort. Il n'y a pas
d'urgence vitale.

### P1 — hygiène, zéro changement de comportement (≈ 1 lot)
| # | Action | Preuve d'arrivée |
| --- | --- | --- |
| F1 | Replacer les 5 JSDoc orphelins sur leur fonction | `grep` + relecture ; aucun diff de code |
| F2 | `consumeWater` lit `WATER_PER_SERVED_COLONIST_PER_TICK` | test existence : constantes identiques, suite verte |
| F3 | `withUi(fn)` dans `callbacks.ts` (13 gardes → 1) | 198 → ~175 l., tests inchangés |
| F4 | Sortir les phrases du `playerPanel` vers `ui/copy/` | ratchet 117 → ~90 |

### P2 — modularité de la couche UI (le vrai chantier)
| # | Action | Preuve d'arrivée |
| --- | --- | --- |
| F5 | `createPlayerPanel` (222 l.) → 4 builders (`header`, `survival`, `materials`, `money`) + `renderStats`/`renderForecast` | aucune fonction > 60 l. dans le fichier ; e2e verte |
| F6 | `createCallbacks` (198 l.) → handlers nommés par domaine (`save`, `scenario`, `build`, `research`), assemblés par un objet | 1 fichier par famille, `createCallbacks` < 40 l. |
| F7 | `createRenderer` (204 l.) → `createCamera`, `createMaterials`, `createScene` | idem |
| F8 | `composeD2Colony` → `content/openings.ts` (spec déclarative) + `domain/building/placement.ts` (`spiralSpot`) | ouverture identique au tick près : la porte t37 doit rester t37 |
| F9 | `getColonyStats` (114 l.) → 3 sections pures réutilisant les mêmes fonctions de domaine | même objet de sortie, `stats` tests inchangés |
| F10 | View-model pur par panneau (`rows.ts` : libellés, seuils, ordre) + rendu DOM mince | tests unitaires des seuils, sans DOM |

F8 est le seul à toucher une trajectoire de jeu : il se mesure sur la porte
(`tests/session-contract.test.ts`, t37 / 17 colons / 38 bâtiments) avant et
après, et se refuse si elle bouge.

### P3 — outillage et documentation
| # | Action | Preuve d'arrivée |
| --- | --- | --- |
| F11 | Réécrire les 10 valeurs de `CODE-STRUCTURE.md` (ou les supprimer au profit du test) | doc = code, vérifié à la main |
| F12 | Verrou anti-double-run dans `probe-mutations.mjs` (fichier `*.lock`, préflight) | deux lancements : le second refuse |
| F13 | Documenter le budget réel de la campagne (~45–55 min à 363 tests, pas 10) | en-tête de l'outil + `VALIDATION.md` |

## 8. Ce que cet audit ne prétend pas

- **Un seul échantillon de mutations** (5/5). La campagne complète (71
  mutations) coûte désormais ~45–55 min ; elle a été lancée puis arrêtée, et
  n'a pas été relancée en entier. Aucune couverture de lignes n'est mesurée :
  les 2 modules sans observateur nommé (`save-format`, `save-guards`) sont
  atteints indirectement.
- **Pas de profiling** : les chiffres de performance cités dans les rapports
  antérieurs n'ont pas été rejoués.
- **Aucune appréciation produit** : les lois agrégées du §4.3 sont jugées
  cohérentes avec leurs ADR, pas « bonnes pour le jeu ».
- **Aucun fichier de `src/` touché** : ce pas produit un diagnostic et un
  ordre de travail, il ne réécrit rien.
