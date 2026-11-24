# Step105 — la scène ne se reconstruit plus pour rien

**Date :** 2026-11-24 · **Nature :** performance du rendu (aucune règle de jeu touchée) ·
**Décision propriétaire :** « amélioration code / optimisation / nettoyage », après le push de Step104.

## 1. Le problème, mesuré

À chaque tick, `renderer.update` détruisait **toute** la scène (bâtiments, routes, gisements) puis la
reconstruisait. Les maillages étaient donc neufs soixante fois par seconde alors que la colonie ne
bouge presque pas d'un tick à l'autre : une maison change de contenu (stock, chantier, personnel),
pas de forme, et une route ne change qu'on la pose.

Step103 avait mesuré le coût et conclu « rien à optimiser » — c'était vrai **au budget du tick**
(12 % de 62,5 ms), faux dès qu'on regarde ce que le rendu refaisait pour rien : environ 600 géométries
recréées par mise à jour, et un coût qui monte avec la taille de la colonie.

Mesure avant (même sonde, même sauvegarde, 8×, 4 s) :

| Colonie | `avgUpdateMs` avant | géométries |
|---|---|---|
| D2, jour 0 (24 bâtiments, pop 10) | 3,34 ms | 609 |
| Grosse colonie (136 bâtiments, pop 60, tick 233) | **6,70 ms** | 598 (Step103) |

## 2. La décision

Une **signature par groupe** décide si un groupe doit être reconstruit :

- `buildingSignature` — type, cellule, niveau, état (mothball, personnel), et l'overlay actif ;
- `roadSignature` — la liste des routes ;
- `depositSignature` — la liste des gisements.

`renderer.update` garde trois `last*` séparés et ne reconstruit que le groupe dont la signature a
changé. Une maison qui produit ne reconstruit donc plus rien ; poser une route ne reconstruit que les
routes.

Trois exclusions sont **volontaires** et commentées dans `src/renderer/scene/signature.ts`, parce
qu'elles sont la condition pour que le cache soit juste :

- `constructionTicksLeft` — la forme du chantier ne dépend pas de son avancement ;
- les stocks et le tick — rien dans la scène n'en dépend ;
- tout ce qui n'est pas lu par les constructeurs de maillages.

## 3. Mesure après

| Colonie | `avgUpdateMs` avant | `avgUpdateMs` après | gain |
|---|---|---|---|
| D2, jour 0 | 3,34 ms | **0,13–0,14 ms** | ≈ 24× |
| Grosse colonie (136 bâtiments) | 6,70 ms | **0,223 ms** | ≈ 30× |

Grosse colonie, chiffres complets de la sonde : `drawCalls 704 · geometries 554 · triangles 10 060 ·
updateCount 78 · churn 780 · pop 60 · bâtiments 136 · tick 233 · 0 erreur console`.

Le coût ne dépend plus de la taille de la colonie mais du **nombre de changements visibles** — c'est
la propriété qu'on voulait, pas seulement le chiffre.

## 4. Nettoyage fait dans le même pas

- `housingOf(building)` lit lui-même la capacité du catalogue ; l'appelant ne passe plus une valeur
  qui venait du même catalogue (`src/domain/building/residence.ts`, `src/domain/population/population.ts`).
  Une signature, un seul endroit qui sait où lire.

## 5. Vérifications exécutées

- `tsc --noEmit` : propre.
- `eslint .` : propre.
- `vitest run` : **260 passés, 2 ignorés** (41 fichiers), dont les 6 nouveaux tests de signature
  (`tests/scene-signature.test.ts` : stocks et horloge stables, niveau, mothball/personnel, overlay,
  âge, gisement, route, déterminisme).
- `vite build` : 96,60 kB (31,15 kB gzip) + three 470,93 kB (118,76 kB gzip).
- `audit-vacuity` : 49 fichiers, 278 déclarations, 0 constat.
- E2E `performance` (2/2) et `smoke` (1/1) verts ; les gardes existantes (`avgUpdateMs < 10`,
  géométries < 700, churn < 900) n'ont pas eu à bouger.

## 6. Ce que ce pas ne change pas, et ce qu'il laisse ouvert

- **Aucune règle, aucun prix, aucun plafond, aucun format de sauvegarde** n'a bougé.
- Les maillages ne sont plus recréés à chaque tick, donc une éventuelle animation par tick (balancement,
  fumée) demanderait désormais de passer par autre chose que le rebuild : à garder en tête le jour où
  on en voudra une.
- Le gouverneur n'améliore toujours pas les maisons (trou nommé dans Step104) : rien ici ne le couvre.
