# Step117 — Le banc joue le monde livré (constat A4)

Statut : implémenté, mesuré, tests verts. **Aucune règle de simulation, aucun rendement, aucun
prix, aucun système hydrique ne bouge.** Seule l'ouverture des outils de mesure change.
Date : 27 novembre 2026.
Voir : `../audits/PROJECT-AUDIT-2026-11-27.md` (constat A4), `Step113-teach-the-governor.md`
(le budget livré déjà enseigné au gouvernor), `Step112-material-taxes.md` (les 3 × 240 pierres).

---

## 1. La demande

L'audit global du 27/11/2026 a relevé (A4) que le banc de mesure ne jouait pas le jeu livré :
`tools/agent/play.ts` déclarait un seul gisement de pierre de 50 unités, là où `src/app/boot.ts`
en livrait trois de 240. Toute conclusion d'équilibrage tirée de `check-scenarios` ou de
`tools/agent/run.mjs` portait donc sur une carte qui n'existe pas.

Consigne : aligner les données initiales, sans dupliquer la configuration, sans préserver par
principe les copies qui ont dérivé, mais sans toucher aux scénarios qui ont volontairement besoin
d'une autre carte. Et ne rien committer.

## 2. Cause racine

Deux déclarations indépendantes du même objet. `src/app/boot.ts` tenait un `DEFAULT_CONFIG`
(24×24, bois 60 + 40, pierre 3 × 240) et `tools/agent/play.ts` tenait sa propre copie, présentée
en commentaire comme le miroir du premier — « Mirrors DEFAULT_CONFIG ». Le miroir n'était plus
entretenu : il était resté à la carte d'avant Step112 (une pile de 50). Le banc ne mesurait pas
mal ; il mesurait **autre chose**, sans que rien ne le signale, parce que la copie était une
constante locale et non une dépendance.

## 3. Changement

- **Nouveau `src/content/world.ts`** : `SHIPPED_WOOD_DEPOSITS`, `SHIPPED_STONE_DEPOSITS` et
  `SHIPPED_WORLD_CONFIG` (seed `nova-default`, 24×24). Les commentaires de mesure de Step104 et
  Step112 (pourquoi 720 pierres) déménagent avec les données qu'ils justifient.
- **`src/app/boot.ts`** : le `DEFAULT_CONFIG` local disparaît ; les deux `createInitialState`
  (démarrage et changement de scénario) lisent `SHIPPED_WORLD_CONFIG`.
- **`tools/agent/play.ts`** : idem — `DEFAULT_CONFIG` devient un alias de
  `SHIPPED_WORLD_CONFIG`. `init` continue d'accepter `woodDeposits` / `stoneDeposits` explicites,
  donc un scénario expérimental garde sa carte.
- **Commentaires faux corrigés au passage**, dans les deux fichiers touchés : le harnais
  `wear` était décrit comme « shipped off » alors que la loi est livrée active
  (`wearEnabled: true`) et ne mord qu'à partir de l'âge 3 (`WEAR_START_AGE`). Aucun comportement
  ne change, seule la phrase était fausse.
- **`eslint.config.js`** : globals Node pour `tools/dev/*.mjs` (le serveur de fichiers local
  ajouté le même jour), sinon `pnpm lint` échouait sur un fichier hors du périmètre de l'étape.

Aucune règle, aucun prix, aucun rendement, aucun seuil hydrique. `SHIPPED_TUNING` et les pins des
Steps 085/106/107/113/114/116 restent intacts, et `tests/selfplay.governor.ts` garde sa carte
16×16 : ce banc-là mesure des postures sur une carte *choisie*, ses coordonnées ne peuvent pas
être celles du monde 24×24, et ses notes sont épinglées dessus.

## 4. Validations exécutées

| Commande | Résultat |
|---|---|
| `tsc --noEmit` | OK |
| `eslint .` | 0 constat |
| `vitest run` | **271 passés / 6 ignorés**, 44 fichiers, 15,83 s |
| `node tools/agent/check-scenarios.mjs` | **9/9**, 8,6 s |
| `node tools/testing/audit-vacuity.mjs` | 52 fichiers / 293 déclarations / **0 constat** |
| `probe-mutations --fast` | **5 attrapées / 0 survivante**, 126,5 s |
| `tsc -p tsconfig.build.json` + `vite build` | OK, 4,11 s — app 97,08 kB (31,29 gz) |

**Comparaison des conditions initiales** (pas seulement les totaux) : un script a construit
`createInitialState(SHIPPED_WORLD_CONFIG)` côté jeu et lu le `state` rendu par
`run.mjs --json --quiet` sur `{"cmd":"init"}`, puis comparé les deux objets — monde, graine,
32 cellules bloquées, population, ressources, 24 bâtiments avec position/statut/niveau, gisements
et `worldConfig` : **identiques** (`isDeepStrictEqual` vrai). Bois **100**, pierre **720**,
population **10**, argent 100, planches 12.

**Non-régression des scénarios** : `balanced`, `age2` et `age3` rejoués avec l'ancienne carte
(`stoneDeposits: [{x:7,y:18,amount:50}]`) donnent **exactement** les mêmes fins qu'avec la carte
livrée — `t=660 money 614`, `t=780 money 574`, `t=1141 money 812`. Le correctif ne déplace donc
aucune ligne de jeu ; il supprime une condition qui n'était pas celle du jeu.

Reproductibilité : `check-scenarios` inclut `determinism` (deux `init` identiques, deux
rejeux identiques) et il est vert.

## 5. Divergences restantes

1. **Chiffres d'en-tête des journées `balanced` / `age2` / `age3`** : ils annoncent par exemple
   `money 587` à t=660, la mesure du jour donne `614`. Le rejeu sur l'ancienne carte donnant le
   même 614, l'écart est **antérieur** à cette étape (il vient des pas de simulation depuis
   Step068) : il n'est pas corrigé ici pour ne pas réécrire une mesure dans une étape qui ne l'a
   pas produite. À re-mesurer dans une passe d'ancrage dédiée.
2. **`tests/selfplay.governor.ts`** garde les montants livrés écrits en dur sur une carte 16×16.
   La duplication des nombres subsiste, mais partager la constante ne partagerait pas les
   coordonnées : le gain serait cosmétique et le risque, de faire croire à un banc commun.
3. **`docs/STATE.md` non modifié** : il annonce encore HEAD `4b5052a` et un arbre `CLEAN` alors
   que le dépôt est à `e59dbb5` et que Steps 116/117 sont non commités (constat A14 de l'audit).
   Le corriger demande de vérifier tout ce qu'il annonce — hors périmètre de cette étape, et la
   consigne l'interdisait sans cette vérification.

## 6. État Git final

Rien n'est commité ni poussé, conformément à la demande. HEAD reste `e59dbb5`.

Apportés par cette étape :

| Fichier | État |
|---|---|
| `src/content/world.ts` | nouveau (non suivi) |
| `docs/roadmap/Step117-bench-shipped-world.md` | nouveau (non suivi) |
| `src/app/boot.ts` | modifié |
| `tools/agent/play.ts` | modifié |
| `tools/agent/README.md` | modifié |
| `eslint.config.js` | modifié (globals Node pour `tools/dev/*.mjs`) |
| `docs/roadmap/README.md` | modifié (pointeur « Current step ») |

Déjà non commités avant l'étape, et laissés tels quels : `docs/STATE.md`,
`tests/learn-governor.test.ts`, `tests/selfplay.governor.ts`,
`tests/selfplay.objectives.ts`, `tests/selfplay.test.ts` (Step116),
`docs/audits/PROJECT-AUDIT-2026-11-27.md`,
`docs/roadmap/PLAN-corrections-2026-11-27.md`,
`docs/roadmap/Step116-honest-mark.md`, et `tools/dev/` (serveur de fichiers local).

## 7. Références de documentation mises à jour

- `tools/agent/README.md` : la ligne `init` nomme la source partagée ; la ligne `wear` ne dit plus
  que la loi est livrée éteinte.
- Ce rapport, et le pointeur `docs/roadmap/README.md`.

## 8. Recommandation suivante

Reprendre le plan de correction au **pas B** (`campCap` 1/2/3, 183 parties), maintenant que le
banc joue la bonne carte : c'est la première mesure de chaîne bois que l'on pourra attribuer au
gouvernor et non à un gisement fantôme.
