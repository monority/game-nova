# Step103 — ce que coûte une colonie à l'échelle

**Date :** 2026-11-24 · **Nature :** mesure, aucun réglage, aucun changement de loi ·
**Décision propriétaire :** « plan amélioration code / nettoyage / performance » (24/11), appliqué à
l'étape A du plan : mesurer avant d'optimiser.

## 1. La question

La seule garde de performance existante, `e2e/performance.spec.ts`, mesure le rendu à l'échelle D2
(≈ 628 géométries, jour 0). Elle ne disait rien d'une colonie plus grosse, et rien du coût du tick,
du rafraîchissement des panneaux, de la sauvegarde ou du chargement. Sans chiffre, toute
« optimisation » aurait été un pari : le plan a donc commencé par un banc, pas par du code.

## 2. Le banc

`tests/measure-scale.test.ts`, **opt-in** (`MEASURE_SCALE=1`), sur le modèle de
`measure-throughput.test.ts` : sans la variable, le fichier ne tourne pas et `check` reste vert.

Deux états, pour ne pas confondre « ce que le jeu produit » et « une charge » :

- **governor** : le self-play livré, avec les plafonds de construction haussés (60 logements,
  4 camps, 10 ateliers, 4 000 ticks). Ce sont des choix de politique, aucune loi n'est réécrite.
  Résultat : **10 habitants, 33 bâtiments** — le gouverneur ne construit pas de grande colonie,
  même quand on lui en laisse les moyens. Ce n'est pas un plafond du jeu, c'est son comportement.
- **authored** : une colonie posée par les **vraies commandes** (`placeRoads`, `placeBuilding`) —
  50 résidences, 27 fermes, 27 puits, 4 camps, 3 ateliers, 1 entrepôt sur la carte livrée 16×16,
  une rue tous les trois rangs (le staffing exige une route adjacente : sans trame, la colonie
  mourrait de faim et les chiffres décriraient un cas dégénéré). Stocks et population sont posés
  comme une fixture, puis la colonie est laissée 150 ticks pour trouver son équilibre :
  **60 habitants, 136 bâtiments**, stables pendant tout l'échantillonnage.

Méthode : 20 ticks de chauffe, puis 300 ticks pour le tick, 200 boucles tick + refresh, 200
sauvegardes, 50 chargements. Le refresh est mesuré en couple avec le tick, puis le tick déjà chiffré
en est retiré — la boucle du jeu appelle bien les deux. Chaque mesure de tick tourne sur un
`structuredClone`, donc l'état mesuré ne dépend pas de l'état déjà chauffé.

## 3. Résultats

Coût CPU par appel (médiane de plusieurs passes, même machine) :

| Colonie | tick | refresh UI | sauvegarde | chargement |
|---|---|---|---|---|
| governor — pop 10, 33 bâtiments | 0,051 ms | 0,161 ms | 0,018 ms | 0,133 ms |
| authored — pop 60, 136 bâtiments | **0,156 ms** | **0,538 ms** | **0,045 ms** | **0,226 ms** |

Taille de sauvegarde : 5 727 octets (governor) → **19 283 octets** (authored) ; chargement complet
(JSON.parse + validation stricte) sous le quart de milliseconde.

Navigateur (Chromium, 1440×900, build de production, même sauvegarde authorée chargée par le
bouton Load) :

| Mesure | D2 jour 0 | authored pop 60 |
|---|---|---|
| `avgUpdateMs` (rendu par tick, 8×) | 2,65 ms | **6,70 ms** |
| géométries en scène | 609 | 554 |
| mutations DOM/tick sur `#stats` | ≈ 6,7 | ≈ 11,9 |
| démarrage (navigation → `__nova`) | 497 ms | 1 347 ms (dont 785 ms de navigation) |
| erreurs console | 0 | 0 |

## 4. Lecture : rien à optimiser, et c'est mesuré

Budget réel d'un tick à 8× : **62,5 ms** (16 ticks/s). À l'échelle authorée, simulation + panneaux
coûtent **0,69 ms**, le rendu **6,70 ms**, soit ≈ **7,4 ms par tick, 12 % du budget**. Il n'y a donc
aucun problème de performance à corriger aujourd'hui : la seule tranche qui grossit avec la colonie
est le rendu, et il reste à un sixième du budget avec presque deux fois la population du gouverneur.

Conséquence assumée : **l'étape B du plan est close sans code**. Reconstruire le rendu par diff de
groupes, ou charger `three` (470,93 kB) en différé, auraient été des paris non mesurés. Le démarrage
observé (1 347 ms sur cette machine lente, dont 785 ms de navigation) ne justifie pas de différer le
rendu : la toile est nécessaire au premier écran, et le coût est du parse, pas du réseau.

Ce que le banc laisse pour plus tard, sans le trancher : le nombre de mutations DOM par tick double
avec la population (≈ 11,9 contre ≈ 6,7). La garde E2E actuelle (moins de 900 sur 3 s) reste verte,
mais elle est écrite pour D2. Le jour où une grande colonie sera courante, c'est cette ligne qu'il
faudra remesurer d'abord — pas le tick.

## 5. Nettoyage réel trouvé en route

La mutation ajoutée par Step102 s'appelait `F16`, qui est déjà l'identifiant d'un problème ouvert du
registre (« la capacité est un achat sans arbitrage »). Deux choses différentes sous le même nom,
c'est exactement le genre de dette qui fait perdre une heure six mois plus tard : elle est renommée
**`F10`** (la famille F s'arrêtait à F9) dans `tools/testing/probe-mutations.mjs`, dans
`docs/roadmap/Step102-granary-cap-forecast.md` et dans ce fichier d'état.

Rien d'autre n'a été touché : 0 `TODO`, 0 export mort, 0 `any` réel et 249 tests verts mesurés avant
le plan — il n'y avait pas de nettoyage de fond à faire, et en inventer un aurait été du bruit.

## 6. Vérifications exécutées

| Commande / mesure | Résultat |
|---|---|
| `MEASURE_SCALE=1 vitest run tests/measure-scale.test.ts` | passe, chiffres ci-dessus, colonie authorée stable (± 0 habitant sur 300 ticks) |
| `vitest run` | **249 passés, 2 ignorés** (39 fichiers — le nouveau banc est le second fichier ignoré) |
| `tsc --noEmit` | propre |
| `eslint .` | propre |
| `node tools/testing/audit-vacuity.mjs` | 47 fichiers, 267 déclarations, **0 constat** |
| `probe-mutations --only C4,F10` | **2 caught**, 0 problème (14,3 s) |
| `vite build` | 92,90 kB (30,05 gzip) + three 470,93 kB, 1,41 s |
| navigateur, save authorée chargée | pop 60, 136 bâtiments, 0 erreur console |

## 7. Ce que ce pas ne change pas

Aucune constante, aucun coût, aucun plafond, aucune loi de simulation. F4/F6/F16 du registre — le
plafond de stockage et sa conversion en ticks — restent des décisions du propriétaire.
