# Step108 — l'ordre de construction devient une posture

**Date :** 2026-11-25 · **Nature :** mesure et harnais (aucune règle, aucun prix, aucune sauvegarde
touchés) · **Décision propriétaire :** « ok go next essayons les ordres ».

## 1. Le trou

Step107 a donné au gouverneur des objectifs et un banc qui classe 24 postures. Mais ces postures ne
touchaient que **trois interrupteurs** : réveil des ateliers, réveil des récolteurs, avance d'âge.
L'**ordre** dans lequel le joueur construit — la décision la plus visible d'une partie pour qui
regarde — restait une liste figée au milieu de `playGame`, impossible à varier et donc impossible à
comparer. Le banc pouvait dire « réveille ton industrie » ; il ne pouvait pas dire « paie tes fermes
avant tes lits ».

## 2. Ce qui a été ajouté

### 2.1 Cinq groupes nommés, trois ordres

La moitié « croissance » de la liste de priorités est découpée en cinq groupes, **entrées et
conditions inchangées** :

| Groupe | Contenu |
|---|---|
| `housing` | les deux règles de l'échelle (Step106) et la maison à construire |
| `farm` | la ferme au niveau de la réserve (`planFoodReserve`) |
| `well` | le puits au rendement nominal (loi D2) |
| `industry` | le bûcheron près du gisement, puis la carrière |
| `park` | jusqu'à trois parcs (Step074) |

`BUILD_ORDERS` donne trois séquences :

| Ordre | Séquence | L'idée du joueur |
|---|---|---|
| `shipped` | housing, farm, well, industry, park | la liste livrée, entrée pour entrée |
| `foodFirst` | farm, well, housing, industry, park | « la colonie d'abord » : le grenier est la contrainte |
| `industryFirst` | industry, housing, farm, well, park | « les moyens d'abord » : le bois et la pierre sont la contrainte |

Le **cœur fixe** au-dessus ne bouge pas : urgence nourriture, ateliers de la phase d'épargne,
recherche, plafond d'ateliers, entrepôts. Ce sont les règles que Step085 a prouvées ; les déplacer
testerait un autre joueur, pas un autre ordre.

### 2.2 Le banc grandit d'un axe

`GovernorTuning` gagne `ordering`, et `tests/learn-governor.test.ts` énumère 2 × 2 × 2 × **3** = 24
postures plus la ligne livrée, sur les **trois cartes** de Step107, avec la note de mi-parcours.
Toujours opt-in (`LEARN_GOVERNOR=1`), ~69 s.

## 3. Mesures

Moyenne sur `base` / `mirror` / `far`, 2 400 ticks (`base` entre parenthèses) :

| Rang | Moyenne | Posture | base | mirror | far | outils | industrie |
|---|---|---|---|---|---|---|---|
| 1 | **0,955** | `ws:s get:m never foodFirst` | **1,000** | **1,000** | 0,864 | 15 | 6/6 |
| 2 | 0,929 | `ws:m get:m never shipped` | 0,963 | 0,959 | 0,864 | 15 | 6/6 |
| 3 | 0,911 | `ws:s get:s never foodFirst` | **1,000** | **1,000** | 0,732 | 15 | 6/6 |
| 4 | 0,909 | `ws:m get:m never industryFirst` | 1,000 | 0,863 | 0,864 | 14 | 6/6 |
| 5 | 0,897 | `ws:s get:m never shipped` | 0,957 | 0,870 | 0,864 | 3 | 6/6 |
| 6 | 0,897 | `ws:s get:m never industryFirst` | 0,985 | 0,841 | 0,864 | 6 | 6/6 |
| 7 | 0,893 | `ws:m get:m never foodFirst` | 0,853 | 0,963 | 0,864 | 1 | 2/6 |
| 8 | 0,884 | `ws:m get:s never shipped` | 0,963 | 0,959 | 0,732 | 15 | 6/6 |
| 9 | 0,884 | `… get:m prefer foodFirst` (deux lignes) | 0,895 | 0,895 | 0,864 | 6 | 6/6 |
| — | **0,752** | **ligne livrée** | 0,731 | 0,731 | 0,794 | 0 | 2/6 |

Effet de l'ordre à interrupteurs égaux (`never`, moyenne) :

| Interrupteurs | shipped | foodFirst | industryFirst |
|---|---|---|---|
| `ws:s get:s` | 0,853 | **0,911** | 0,853 |
| `ws:s get:m` | 0,897 | **0,955** | 0,897 |
| `ws:m get:s` | 0,884 | 0,849 | 0,865 |
| `ws:m get:m` | 0,929 | 0,893 | 0,909 |
| `ws:s get:s prefer` | 0,707 | **0,840** | 0,724 |
| `ws:m get:m prefer` | 0,831 | **0,884** | 0,771 |

## 4. Ce que ça dit

**L'ordre pèse plus que les interrupteurs.** Avec les réglages livrés (`ws:s get:s`), passer en
`foodFirst` fait **0,853 → 0,911** ; les trois réglages de Step107 réunis (`ws:m get:m`) valaient
0,929. Autrement dit : réordonner la liste rapporte presque autant que tout le reste, et coûte zéro
ligne de règle.

**La note a un plafond, et il est atteint.** `ws:s get:s foodFirst` marque **1,000** sur `base` et
`mirror` : réserve de nourriture tenue, eau, 24 colons, 24 places, âge 3, 8 techs, 15 outils,
industrie complète. C'est une information à double tranchant : les objectifs sont atteignables
(bonne nouvelle), mais ils ne distinguent plus rien au-delà (à traiter en §5).

**`industryFirst` gagne tôt et perd tard — le point de contrôle de mi-parcours paie.** `ws:m get:m
never` marque **0,971 à mi-run sur `mirror` et finit à 0,863** ; `ws:s get:m` fait 0,940 → 0,841.
L'industrie construite avant les fermes mange la colonie : c'est exactement l'effondrement tardif
que la note de 1 200 ticks de Step107 a été ajoutée pour voir, et il est là dès le premier ordre
essayé.

**Les axes interagissent : il n'y a pas de « meilleur interrupteur » indépendant de l'ordre.**
`ws:managed` aide en `shipped` (0,884 → 0,929) et **nuire** en `foodFirst` (0,911 → 0,893, et
1,000 → 0,853 sur `base`, avec l'industrie retombée à 2 sur 6). Un classement par interrupteur, comme
celui de Step107, aurait recommandé `managed` — vrai seulement dans l'ordre livré.

**L'échelle des maisons cesse d'être un piège quand les fermes passent devant.** `prefer` restait
bloqué à 0,707-0,831 en `shipped` ; en `foodFirst` il monte à **0,840-0,884** avec 37-39 colons. La
conclusion de Step106 (« la pierre des marches affame la colonie ») était donc elle aussi dépendante
de l'ordre : elle décrivait un joueur qui paie ses lits avant son grenier.

**La carte `far` ne réagit qu'aux récolteurs.** Toutes les postures y valent 0,732 ou 0,864, quel
que soit l'ordre : quand les gisements sont au loin, ce qui manque n'est pas une séquence, c'est un
réveil.

## 5. Les questions, pour toi (je ne les tranche pas)

1. **Faut-il durcir les objectifs ?** 1,000 est atteint sur deux cartes sur trois en `foodFirst` :
   les cibles (`people 24`, `home 24`, `techs 5`) sont maintenant faciles pour un bon ordre. Monter
   une cible change ce que « bien jouer » veut dire — c'est ton jugement, pas une mesure.
   → **Step109 a mesuré la question** : la marge est faible partout (1,00 à 1,03 sur cinq lignes),
   sauf sur `drink`/`techs`/`tools` ; seule une cible `people`/`home` relevée déplace le classement,
   et elle fait alors passer `houses:prefer` devant `houses:never`.
2. **Le joueur livré doit-il passer en `foodFirst` ?** C'est la posture gagnante et elle ne coûte
   aucun prix ; mais elle déplace la référence de Step085 et des pins du self-play. Rien n'a bougé
   aujourd'hui : `ordering: "shipped"` reste le défaut.
3. **Le plafond d'âge** (Step107, toujours ouvert) : `advanceAge` n'a pas de limite.

## 6. Vérifications exécutées

- `tsc --noEmit` : propre. `eslint .` : propre.
- `vitest run` : **263 passés, 4 ignorés** (43 fichiers) — un nouveau garde non opt-in,
  `marks the colony-first build order above the shipped one (Step108)` : mêmes réglages livrés, seul
  l'ordre change, `foodFirst` doit noter plus haut (0,957 → 1,000 sur la carte du self-play), et les
  trois ordres doivent rester des permutations des mêmes cinq groupes.
- `audit-vacuity` : 51 fichiers, 283 déclarations, 0 constat.
- Banc complet : `LEARN_GOVERNOR=1 node node_modules/vitest/vitest.mjs run tests/learn-governor.test.ts`
  → 25 lignes × 3 cartes, ~69 s, ignoré sans la variable.

## 7. Ce que ce pas ne change pas

- **Aucun prix, aucune règle, aucun format de sauvegarde, aucun rendu.** `ordering` est un paramètre
  de harnais, et `SHIPPED_TUNING.ordering === "shipped"` reproduit la liste livrée entrée pour
  entrée (les gardes Step085, Step106 et Step107 passent inchangées).
- Les conditions d'achat de chaque groupe sont celles d'avant ; seul leur enchaînement est
  paramétrable.
- L'ordre **à l'intérieur** d'un groupe n'est pas variable (une maison avant une autre maison, une
  ferme avant une autre ferme) : c'est un espace plus fin, pas encore mesuré.
