# Step159 — Mesurer le lot D (2026-12-07)

**Statut : MESURÉ — banc en lecture seule, aucune règle de jeu modifiée.**
Le lot D est une **décision propriétaire** : donner à l'âge 1 une deuxième voie
réelle, « maison de niveau 2 utile » ou « hiver plus coûteux ». Ce pas ne
tranche pas ; il chiffre les deux leviers sur le plateau livré et avec le joueur
du dépôt. Aucun fichier de `src/` n'est touché.

## 1. Le banc

```bash
node tools/testing/measure-lot-d.mjs          # rapport lisible
node tools/testing/measure-lot-d.mjs --json   # mêmes chiffres, en JSON
```

`tools/testing/measure-lot-d.mjs` charge `measure-lot-d.ts` par le loader SSR
de Vite (le motif de `tools/agent/run.mjs`), donc le banc lit les sources
TypeScript et l'alias `@/` sans build. Il ne réimplémente rien :

- l'état de la porte vient de `playGame` (le joueur de
  `tests/session-contract.test.ts`) et de `canAdvanceAge` ;
- les prix viennent de `buildingMaterialCost` et `residenceLevelDefinition` ;
- la perte d'hiver vient de `spoilFood`, la loi que le tick applique ;
- l'hiver réel vient de `stepTicks` (pipeline complet) ;
- les cellules libres appliquent les refus de `validatePlacement` : terrain
  bloqué, gisement, bâtiment, route.

Quatre passes jouent le même plateau `nova-default` (24×24) :
ordre livré sans échelle, ordre « nourriture d'abord » sans échelle (le
témoin), ordre « nourriture d'abord » avec l'échelle, ordre livré avec
l'échelle. Deux exécutions donnent un JSON identique (`diff` vide).

## 2. La porte de l'âge 1, au tick 37

Joueur de référence (ordre livré, échelle ignorée) :

| Lecture | Valeur |
| --- | --- |
| Tick de la porte | **37** |
| Colons / lits | **17 / 17** |
| Bâtiments | **38** : 18 maisons (toutes niveau 1), 6 puits, 5 fermes, 5 huttes, 1 camp, 1 carrière, 1 parc, le centre |
| Stock | bois **6** · pierre **45** · planches **0** · nourriture **100** · eau **55** |
| Technologies | `cropRotation`, `masonry` |
| Revenu mesuré sur un tick | **2 bois/tick** · **3 pierre/tick** (la carrière gagne +1 avec `masonry`) |

**Terrain.** 474 cellules libres sur 576 (32 bloquées, 10 de gisement,
60 occupées par 38 bâtiments + 22 routes), dont **22 seulement bordent une
route**. Une maison n'a pas besoin de route pour loger : l'espace n'est donc
pas la contrainte de la voie « large ». En revanche, un poste de travail exige
une route : 22 cellules libres peuvent encore en accueillir un.

## 3. Deux prix pour un lit

Au tick 37, +1 lit :

| Voie | Prix | Cellule | Lit | Abordable tout de suite | Coût en ticks de revenu |
| --- | --- | --- | --- | --- | --- |
| Maison neuve | **3 bois** (3 planches dès l'âge 2) | 1 | 1 | **2** (stock 6) | **1,5** tick (2 bois/tick) |
| Maison niveau 2 | **4 pierre** | 0 | +1 | **11** (stock 45) | **1,3** tick (3 pierre/tick) |

18 maisons sont encore au niveau 1 (11 montées payables avec le stock). La pierre n'a
aucun autre consommateur à l'âge 1 ; le bois est la monnaie de la recherche
(10/10) et de tous les autres bâtiments. C'est le fait qui rend l'échelle
intéressante : elle dépense un stock qui dort.

## 4. La même porte, quatre joueurs

| Joueur | Porte | Colons / lits | Bâtiments | Maisons | Nourriture | Bois | Pierre |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ordre livré, sans échelle (référence) | **t37** | 17 / 17 | 38 | 18×1 | 100 | 6 | 45 |
| nourriture d'abord, sans échelle (témoin) | **t33** | 15 / 15 | 36 | 16×1 | 100 | 4 | 33 |
| nourriture d'abord, échelle d'abord | **t37** | **20 / 20** | 35 | 4×1 + 8×2 | 101 | 11 | 13 |
| ordre livré, échelle d'abord | **aucune porte à t120** | 48 / 48 | 65 | 24×2 | 29 | 61 | 144 |

Lecture :

- **Avec un ordre compétent, l'échelle est une vraie seconde voie.** Elle
  ouvre la même porte au même tick 37, avec **20 colons au lieu de 17** (et 15
  pour son propre témoin sans échelle), pour **8 montées = 32 pierre**. Elle
  paie 4 ticks de plus que le témoin (t37 contre t33) parce que cinq bouches
  supplémentaires doivent remplir le grenier avant la porte.
- **Avec l'ordre livré, l'échelle est un piège.** Le joueur monte ses 24
  maisons au niveau 2, atteint 48/48 lits et 65 bâtiments, mais ne garde que
  **29 nourritures** : la porte demande 100 et ne s'ouvre ni à t120 ni à t300.
  Les lits sont allés avant le grenier.
- Ce sont des **postures du harnais**, pas des humains (voir §7). Le fait
  mesuré est que l'échelle peut être utile ; son risque est la discipline du
  joueur, pas une règle qui la condamne.

## 5. L'hiver, trois taux

Fenêtre réelle de l'hiver : ticks **45–59**. À t44, sur la ligne de référence,
le grenier contient **97 nourritures** et la colonie **18 colons**.

**Conservation seule** (grenier figé, sans production ni consommation) :

| Taux | Fin | Perdu | Part du stock |
| --- | --- | --- | --- |
| 3 % (sans surcharge) | 61 | **36** | 37,1 % |
| 4 % (+1 point, l'essai Step154) | 52 | **45** | 46,4 % |
| 5 % (+2 points, livré) | 45 | **52** | 53,6 % |

Chaque point de surcharge coûte **7 à 9 nourritures** sur les 15 ticks, à
stock figé.

**Hiver réel au taux livré :**

| Lecture | Valeur |
| --- | --- |
| Nourriture | 97 → **66** (minimum 66) |
| Population | 18 → **18** (minimum 18, aucun colon perdu) |
| Produit | **315** |
| Mangé | **270** |
| Perdu à la conservation | **76** (78,4 % du stock d'entrée) |

**Même récolte mesurée, autre taux.** En gardant la production du run à 5 %
(c'est une borne haute : un grenier plus plein parquerait davantage de fermes) :

| Taux | Perdu | Nourriture finale |
| --- | --- | --- |
| 3 % | **52** | 90 |
| 4 % | **65** | 77 |
| 5 % (livré) | **76** | 66 |

Chaque point de surcharge coûte alors **environ 12 nourritures** sur l'hiver
réel. Pour finir l'hiver avec le stock du taux de base (61) au taux livré, il
faut entrer avec **131** au lieu de 97, soit **+34 nourritures**.

## 6. Ce que les chiffres disent des deux options

- **Maison niveau 2.** Elle est déjà réelle et déjà utilisable : elle transforme
  une pierre qui dort (45 au stock, aucun autre usage à l'âge 1) en lits et en
  colons, sans cellule, et sans retarder la porte quand le joueur nourrit
  d'abord. Ce qui manque n'est pas son utilité mesurée, c'est une **raison de
  la choisir** : la porte se franchit aussi sans elle, plus tôt (t33) et avec
  moins de colons (15). La rendre « utile » au sens fort demanderait de rendre
  la voie large coûteuse (bois rare, terrain rare) ou de donner à la pierre un
  autre emploi — aucune de ces deux lois n'existe aujourd'hui.
- **Hiver plus coûteux.** Le taux est un levier mesurable : +1 point coûte
  ~12 nourritures sur l'hiver réel, ou +34 nourritures d'entrée pour conserver
  la même réserve de sortie. Au point mesuré, l'hiver actuel (5 %) ne tue
  personne (18 → 18) et laisse 66 nourritures ; il y a donc de la marge avant
  qu'il ne morde. La décision reste celle du propriétaire : « pas trop
  punitif » est une intention, pas un chiffre.

## 7. Limites

- **Un seul plateau et une seule graine** (`nova-default`, 24×24) ; les quatre
  passes sont des politiques du joueur scripté, pas des humains. Aucun playtest.
- **Photo de la porte, corrigée le même jour :** `docs/game/12-SESSION-CONTRACT.md`
  §1 et le commentaire de `tests/session-contract.test.ts` citaient « 14 colons,
  34 bâtiments » à t37. Mesuré ici : t37 donne **17 colons et 38 bâtiments** ;
  une sonde sur le même joueur confirme que 14/34 est l'état de **t30** (14/14
  lits, 34 bâtiments, 93 nourritures) contre t37 (17/17 lits, 38 bâtiments,
  100 nourritures). Les assertions (`>= 14`) tenaient ; seule la photo était
  périmée. Le contrat et l'en-tête du test portent désormais les valeurs
  mesurées.
- **Contrefactuel d'hiver** : la production est tenue à celle mesurée à 5 %.
  Un hiver plus doux laisserait un grenier plus plein, donc parquerait
  davantage de fermes ; le gain par point est donc une **borne haute**.
- **L'hiver « réel » est joué sans gouvernail** : le banc part de l'état de la
  porte (t37) et avance jusqu'à t44 par `stepTicks` seul, sans construction ni
  mise en veille. C'est le grenier que le joueur laisse à t44, pas celui qu'il
  aurait s'il avait continué à décider ; la production d'hiver lue ici décrit
  cet état, pas une trajectoire gouvernée.
- Aucun test unitaire, e2e, scénario ou mutation n'est relancé, sauf le
  contrat de session (`tests/session-contract.test.ts`, 4/4) pour vérifier que
  la porte mesurée est bien celle du test. Le pas ne touche ni `src/`, ni un
  test, ni un scénario. `tsc --noEmit`, `eslint` sur les deux fichiers du banc
  et le déterminisme du banc ont aussi été vérifiés.

## 8. Reproduction

Mesuré le 2026-12-07, HEAD `f125136`, sur le plateau livré. Le banc est
déterministe (deux JSON identiques). Sortie de référence :

```text
lot D — Age-1 gate at t37 (shipped player, nova-default)
  colony 17/17 beds · 38 buildings · ...
  land 474 free cells of 576 (32 blocked, 10 deposit, 60 occupied) · 22 free cells adjacent to a road
  ...
  winter, 15 lean ticks (t45-59, stock 97 at t44)
    no surcharge (3%)                end  61 · lost  36
    +1 point (4%, Step154 trial)     end  52 · lost  45
    +2 points (5%, shipped)          end  45 · lost  52
    real winter: food 97 -> 66 · pop 18 -> 18 · produced 315 · eaten 270 · spoiled 76
```
