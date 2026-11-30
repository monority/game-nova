# Step126 — Partager un gisement seulement lorsqu'il est régénéré

**Question posée.** Step125 a montré deux choses opposées : sur `far`, ouvrir le second gisement fait
passer le Mark de 0,606 à 0,733 ; sur `base` et `mirror`, l'ancien partage d'un gisement — celui que
deux parcs régénèrent — produisait au contraire plus de bois et un meilleur Mark. D'où la question de
cette étape : **quand faut-il partager un gisement régénéré, et quand faut-il préférer une source
neuve ?**

**Périmètre.** La politique du joueur scripté, et rien d'autre. Aucune règle de simulation n'est
touchée : la repousse, les coûts, les rendements, le staffing, `SHIPPED_TUNING`, `campCap`, la fenêtre
d'anticipation et le plafond bois sont inchangés, `src/` n'est pas modifié.

---

## 1. AUDIT — ce qu'est réellement un gisement « régénéré »

Trois lectures sont faciles à confondre. Le code dit précisément ceci.

**Ce que la loi fait.** À la phase 8 du tick (`updateEnvironment`, `src/domain/environment/environment.ts`),
chaque parc **actif** appelle `regrowAdjacent` (`src/domain/world/deposits.ts`) avec
`WOOD_REGROWTH_PER_PARK_PER_TICK = 1` sur les cellules **orthogonalement adjacentes**. La fonction
parcourt ces cellules dans l'ordre canonique des clés et donne l'unité au **premier** gisement qui a
de la place (`remaining < capacity`), puis s'arrête. Conséquences exactes :

| Notion | Réalité dans la simulation |
|---|---|
| Parc adjacent | condition nécessaire, mais pas suffisante |
| Parc **actif** | `isActive` = opérationnel **et** non mis au repos ; un parc inactif est sauté par la phase |
| Capacité de repousse | `capacity − remaining` sur la cellule ; à 0, le parc n'a rien à y remettre |
| Ressource | **bois seulement** : la phase écrit `woodDeposits`, jamais `stoneDeposits` |
| Repousse effective | 1 unité par parc et par tick, sur **un seul** gisement voisin (le premier de l'ordre) |
| Personnel | aucun : un parc n'a pas de poste, donc la repousse ne dépend pas des ouvriers |

**Ce que le joueur peut lire.** Tout : la position et l'état de chaque parc, `remaining` et `capacity`
de chaque gisement, les bâtiments. Le critère de cette étape **n'est donc pas approximé** : il se lit
dans l'état, au moment du placement.

**Ce que le joueur ne peut pas lire.** L'avenir. En particulier : le parc de repousse **n'existe pas
encore** au moment où le second camp est posé — c'est le résultat mesuré ci-dessous, et c'est ce qui
décide du sort de cette politique.

**Ordre des groupes de construction** (`playGame`, `tests/selfplay.governor.ts`) : les ordres écrits
(`shipped`, `foodFirst`, `industryFirst`) mettent tous `park` **en dernier** — et le `parkGroup`
n'est ouvert que si `money > 60` **et** (`pollution > 25` ou `money > 200`), alors que l'`industryGroup`
s'ouvre dès `money > 60`. Dans un ordre écrit, le parc ne peut donc jamais précéder le second camp.

---

## 2. OBSERVATIONS — quand le second camp tombe, et quand le premier parc de repousse arrive

Sonde temporelle (harnais seulement, hors journal ; supprimée après mesure), posture `layered`,
`campCap = 2`, 2 400 ticks, trois cartes, trois politiques :

| Carte / politique | 1er camp | 2e camp | 1er parc qui touche un gisement | sur quel gisement |
|---|---:|---:|---:|---|
| `base` `first` | t326 `(12,4)` | t327 `(10,4)` | t330 `(11,5)` | `(11,4)` |
| `base` `spread` | t326 `(12,4)` | t327 `(6,5)` | t330 `(10,4)` | `(11,4)` |
| `base` `regrowth-aware` | t326 `(12,4)` | t327 `(6,5)` | t330 `(10,4)` | `(11,4)` |
| `mirror` `first` | t326 `(11,5)` | t327 `(9,5)` | t330 `(10,6)` | `(10,5)` |
| `mirror` `spread` | t326 `(11,5)` | t327 `(5,4)` | t330 `(9,5)` | `(10,5)` |
| `far` `first` | t326 `(13,4)` | t327 `(12,5)` | t330 `(4,3)` | `(3,3)` — **pas** le gisement partagé |
| `far` `spread` | t326 `(13,4)` | t327 `(4,3)` | t330 `(12,5)` | `(12,4)` |

Trois faits, identiques sur les trois cartes :

1. **Au tick 327, aucun parc ne touche un gisement de bois.** Le seul parc existant est celui du jour 0
   (`(11,9)`, `(10,14)`, `(10,15)` selon la carte) : il est actif, il absorbe la pollution, et il ne
   borde aucun gisement.
2. **Le premier parc de repousse arrive trois ticks plus tard** (t330), et il est acheté par la branche
   `money > 200` du `parkGroup` — donc après le camp, jamais avant lui.
3. Sur `far` avec `first`, le second camp prend `(12,5)`, la seule cellule libre autour du 40 ; le parc
   est alors repoussé sur l'autre gisement et **le gisement partagé n'est jamais régénéré** — c'est
   exactement le coût que Step124 avait diagnostiqué, vu ici depuis le parc.

**Conséquence directe :** la politique demandée n'a rien à lire à l'instant de la décision. Aucune
raison d'inventer une prédiction (le parc « qui viendra ») : elle a été implémentée au pied de la
lettre, puis mesurée, et la mesure dit qu'elle ne change rien.

---

## 3. IMPLEMENTATION — la politique `regrowth-aware`

Trois ajouts, tous dans le harnais.

**a) Le critère exact** (`depositRegrows`, exporté) : un gisement est régénéré quand un parc **actif**
le borde orthogonalement, que la cellule **tient du bois** (clé présente dans `state.woodDeposits` — la
phase d'environnement n'écrit jamais le calcaire) et que sa capacité est positive. Aucune lecture de
`remaining` : « de la place maintenant » ferait basculer la décision selon l'instant où un camp vient
de couper, alors que ce que la loi fixe est la **position du parc**, pas l'état de la pile.

**b) L'ordre de visite** (`depositBuildOrder`) : `tended` (desservi **et** régénéré, ordre canonique) →
puis exactement l'ordre de `spread` (non desservis, puis desservis restants, ordre canonique). Aucune
distance, aucun score, aucun aléa, chaque gisement une seule fois.

**c) Le repli** : si aucun gisement ne remplit le critère, la liste est **celle de `spread`** — la
politique retombe donc exactement sur le comportement de Step125. Si un gisement régénéré est préféré
mais qu'aucune cellule admissible n'y reste (bâti, bloqué, parc, gisement), la boucle de construction
passe au suivant et trouve le gisement non desservi : le repli est structurel, pas un cas particulier.

**Ce que la politique ne fait pas** : elle ne déplace pas de parc, n'occupe jamais la cellule d'un parc
(`buildable` exclut tout bâtiment), et ne touche ni `first` ni `spread`, dont les tests Step125 restent
inchangés.

---

## 4. Tests ajoutés

`tests/deposit-targeting.test.ts` — 9 nouveaux cas (15 au total dans le fichier, tous verts) :

| Cas | Ce qu'il pin |
|---|---|
| gisement desservi + parc actif adjacent | la préférence partage ce gisement (`(11,4)`, pas `(4,3)`) |
| aucun parc | la liste est **identique** à `spread` (repli) et le camp ouvre le gisement neuf |
| parc adjacent **inactif** (`setBuildingActive`) | ignoré : la loi saute les parcs au repos |
| parc à côté du **calcaire** | ignoré : la carrière suit `spread`, le parc ne régénère rien |
| gisement **plein** | compte quand même : c'est le parc qui en fait une source, pas la place du moment |
| gisement régénéré **sans cellule admissible** | repli sur le gisement non desservi |
| jamais sur la cellule du parc | le camp ne prend pas `(12,5)`, et le parc régénère toujours |
| déterminisme + ordre d'insertion | même liste deux fois, et quel que soit l'ordre du dictionnaire |
| `first` et `spread` inchangés | mêmes listes qu'en Step125 sur le même plateau |

---

## 5. Protocole expérimental

Protocole Step122–125 figé : `guard`, fenêtre **3** ticks, `woodWakeCap = stock`, 61 postures,
cartes `base`/`mirror`/`far`, mêmes graines, mêmes ressources, **2 400 ticks**, aucun événement.

| Configuration | campCap | depositPolicy | Parties |
|---|---:|---|---:|
| Référence historique | 1 | `first` | 183 |
| Contrôle historique | 2 | `first` | 183 |
| Référence actuelle | 2 | `spread` | 183 |
| Candidate | 2 | `regrowth-aware` | 183 |
| Rejeu | 2 | `regrowth-aware` | 183 |

**915 parties** au total. Une seule variable change entre `spread` et la candidate.

Commandes : `playtest/agent/step126/run.sh` puis `node playtest/agent/step126/compare.mjs`
(tableaux bruts : `playtest/agent/step126/tables.md`).

### 5.1 Identité — le résultat central

| Contrôle | Résultat |
|---|---|
| Rejeu de la candidate | **183/183 identique** (JSON complet, chaîne du bois comprise) |
| Candidate contre `spread` | **183/183 identique**, champ `depositPolicy` exclu (c'est la variable) |
| `cap1-first`, `cap2-first`, `cap2-spread` contre leurs journaux Step125 | **183/183 identiques** chacune |
| Camps déplacés par la candidate, par carte | **0/61** sur `far`, `base`, `mirror` |
| Comparaison appariée | **0 mieux / 0 pires / 183 égales**, écart moyen 0,000 |

**La candidate est inerte : elle pose exactement les mêmes bâtiments que `spread`, aux mêmes ticks.**
Ce n'est pas un arrondi — c'est le JSON complet de chaque partie.

Et l'inertie est explicable sans sonde : sur ces trois cartes, une préférence qui se déclenche change
forcément la cellule du second camp (le gisement régénéré a d'autres cellules libres que le gisement
neuf : `(11,4)` contre `(6,5)` sur `base`, `(11,4)`/`(12,3)` contre `(4,3)` sur `far`). Aucune cellule
n'a bougé dans 183 parties : la préférence n'a jamais eu de gisement à préférer.

---

## 6. RESULT — mesures

### 6.1 Mark, par carte et par passe (moyenne sur 61 postures)

| Passe | `far` | `base` | `mirror` | toutes |
|---|---:|---:|---:|---:|
| cap 1 `first` | 0,71 | 0,72 | 0,73 | 0,72 |
| cap 2 `first` | 0,61 | **0,74** | **0,74** | 0,69 |
| cap 2 `spread` | **0,73** | 0,72 | 0,72 | **0,73** |
| cap 2 `regrowth-aware` | **0,73** | 0,72 | 0,72 | **0,73** |

### 6.2 Approvisionnement, `spread` → candidate (moyenne (médiane))

| Mesure | `far` | `base` | `mirror` |
|---|---:|---:|---:|
| Bois sorti du sol (flux de la loi) | 2 146 (2 670) | 1 649 (2 104) | 1 423 (1 999) |
| — dont coupé par les camps | 211 (260) | 386 (281) | 340 (268) |
| Repousse visible dans le registre | 144 (161) | 319 (183) | 288 (168) |
| Retrait net (prélevé − repoussé, registre) | 67,1 (98,0) | 67,0 (60,0) | 52,8 (34,0) |
| Repousse déduite (brut − net) | 2 079 (2 570) | 1 582 (1 837) | 1 371 (1 686) |
| Gisements desservis / partagés | 2,00 / 0,00 | 2,00 / 0,00 | 2,00 / 0,00 |
| Ticks de gisement servi | 2 073 | 1 313 | 1 188 |
| Ticks sans camp avec du bois | 653 | 653 | 653 |
| Ticks de camp sans coupe | 1 369 | 861 | 870 |

Identiques au chiffre près à `spread` (Step125), par construction.

### 6.3 Gisement par gisement (moyenne sur 61 postures)

**`far` — candidate** (identique à `spread`)

| Cellule | Cap. | Restant | Prélevé (net) | Repoussé (net) | Retrait net | 1re / dernière coupe | Passages à 0 |
|---|---:|---:|---:|---:|---:|---:|---:|
| `(12,4)` | 40 | 13,6 | 102 | 75,4 | 26,4 | t329 / t1 726 | 1 666 |
| `(3,3)` | 60 | 19,2 | 110 | 69,0 | 40,8 | t331 / t1 727 | 1 666 |

**`far` — contrôle `first`** : `(12,4)` 40 prélevés, **0 repoussé** (parc jamais adjacent),
épuisé au tick 352, deux camps ; `(3,3)` **intact, 2 400 ticks sans camp**.

**`base` — candidate** : `(11,4)` 327 prélevés / 319 repoussés (retrait net 8,3) ; `(5,5)` 58,7
prélevés / **0** repoussé, épuisé ~t349, servi 28,5 ticks.
**`base` — contrôle `first`** : `(11,4)` 149 / **123**, deux camps, `(5,5)` intact.
**`mirror` — candidate** : `(10,5)` 301 / 288 (retrait 13,1) ; `(4,4)` 39,7 / **0**, épuisé ~t337.
**`mirror` — contrôle `first`** : `(10,5)` 169 / **128**, deux camps ; `(4,4)` intact.

### 6.4 Économie, `spread` → candidate

| Mesure | `far` | `base` | `mirror` |
|---|---:|---:|---:|
| Mark moyen (médiane) | 0,733 (0,776) | 0,724 (0,75) | 0,719 (0,75) |
| Mark min / max | 0,46 / 0,89 | 0,48 / 0,89 | 0,41 / 0,94 |
| Planches produites | 925 | 563 | 414 |
| Outils produits | 2 441 | 2 170 | 1 886 |
| Factures impayées (moyenne) | 12,1 | 13,5 | 13,7 |
| Ateliers staffés (ticks cumulés) | 1 073 | 827 | 687 |
| Argent final | 48 313 | 46 878 | 46 958 |
| Population finale / lits | 44,2 / 44,2 | 43,1 / 43,1 | 44,1 / 44,2 |
| Ticks avant l'âge 3 | 435 | 438 | 635 |

Tous identiques à `spread` : la candidate ne change **aucune** ligne d'économie.

### 6.5 Le second camp : toujours un gain

Référence cap 1 `first` contre la candidate cap 2 : `far` 0,71 → **0,73**, `base` 0,72 → 0,72,
`mirror` 0,73 → 0,72 (l'écart de `mirror` est celui de Step125, pas un effet de cette étape).

---

## 7. Réponses aux questions posées

1. **`regrowth-aware` retrouve-t-il `first` sur `base` et `mirror` ?** Non. Il y est **identique à
   `spread`** (0,72/0,72), donc en dessous de `first` (0,74/0,74). Le partage qu'il devait rétablir
   n'a jamais lieu : au tick 327, aucun parc ne borde un gisement.
2. **Sur `far`, la contrainte de `(12,5)` force-t-elle le repli vers `spread` ?** Le repli a bien lieu,
   mais **pas pour cette raison** : il n'y a de toute façon aucun gisement régénéré à ce moment-là. La
   cellule `(12,5)` est libre au tick 327 et c'est bien elle que le parc prend au tick 330 — c'est
   `first`, et non la candidate, que cette contrainte pénalise.
3. **Le Mark de `far` reste-t-il proche de 0,733 ?** Il **est** 0,733 (médiane 0,776), à l'identique :
   `spread` et la candidate sont la même partie, au JSON près du champ de politique.
4. **Le partage d'un gisement régénéré augmente-t-il la production utile, ou seulement le volume
   brut ?** Le partage lui-même ne peut pas être mesuré par la candidate (elle ne partage jamais) ;
   mais le **contrôle** le mesure, et la réponse est nette : production **utile**, pas seulement du
   volume (voir §8).
5. **Le gain de production améliore-t-il la progression ?** Oui, sur `base` et `mirror`, où le partage
   a lieu : +0,012 et +0,020 de Mark, et des planches en hausse de 52 % et 92 % (§8). La candidate,
   elle, ne produit ni gain ni perte : elle ne partage pas.
6. **Les postures `get:shipped` restent-elles pénalisées ?** Oui, à l'identique de Step125 : les
   **14** postures `far` qui perdent sous `spread` sont toutes `get:shipped`, jusqu'à **−0,190**
   (`ws:shipped get:shipped houses:prefer order:layered`, 0,686 → 0,496). Aucune ne bouge ici.
7. **La candidate est-elle globalement plus robuste que `spread` ?** Non : elle est **la même**. Ni
   meilleure, ni pire — inerte. `spread` reste la politique élue.

---

## 8. Ce que le contrôle `first` démontre (l'arbitrage que la candidate ne pouvait pas lire)

`first` partage un gisement régénéré sur `base` et `mirror`, et voici ce que ce partage vaut :

| Mesure | `base` `first` (partage) | `base` `spread` | `mirror` `first` | `mirror` `spread` |
|---|---:|---:|---:|---:|
| Mark | **0,736** | 0,724 | **0,739** | 0,719 |
| Bois sorti du sol | **2 070** | 1 649 | **1 949** | 1 423 |
| Retrait net du sol | 26,3 | 67,0 | 41,4 | 52,8 |
| Repousse déduite | **2 044** | 1 582 | **1 907** | 1 371 |
| Planches produites | **859** | 563 | **793** | 414 |
| Outils produits | **2 421** | 2 170 | **2 185** | 1 886 |
| Ateliers staffés (ticks) | **1 242** | 827 | **1 043** | 687 |
| Population finale | 43,7 | 43,1 | 44,0 | 44,1 |

Lecture : deux camps sur une pile que deux parcs régénèrent atteignent un **état stationnaire** — ils
coupent ~2/tick, les parcs rendent ~2/tick, la pile ne se vide pas (retrait net 26 sur toute la
partie). Ce n'est donc pas du volume brut : planches, outils et ticks d'atelier nourri montent
ensemble, et le Mark suit. Ouvrir le second gisement, à l'inverse, brûle 40 ou 60 unités une fois pour
toutes et laisse une pile neuve **sans parc**.

C'est aussi la démonstration de ce qui manque à la candidate : **le parc de repousse est postérieur au
camp**. Sur `base`, la pile partagée est régénérée à partir du tick 330 ; le camp est posé au 327.

---

## 9. Limites de mesure

- **Registre par gisement = mouvement net par tick.** `taken` et `regrown` comparent la cellule au tick
  précédent : un tick qui coupe 2 et repousse 1 n'affiche que −1. Les deux colonnes sont donc des
  **minorants**, et leur somme ne reconstitue pas le flux de la loi. L'identité utilisée en §6.2
  (`repousse déduite = flux de la loi − retrait net`) donne la repousse **totale**, mais pas sa
  répartition par gisement. Cet écart est instrumenté depuis Step124 (`flowGap`, 1 627 ticks sur 2 400
  sur `base`) et n'est pas nouveau ; il est nommé ici pour que personne ne lise « prélevé 102 » comme
  « 102 coupes ».
- **Aucune attribution fine de la repousse** quand deux parcs bordent la même pile : la loi donne
  l'unité au premier voisin dans l'ordre canonique, non au plus proche. Sur ces trois cartes, les deux
  parcs d'une pile partagent le même voisinage, donc la question ne se pose pas — elle se poserait sur
  une carte où un parc est coincé entre deux gisements.
- **La sonde de §2 est hors journal** (harnais temporaire, supprimée) et ne couvre que la posture
  `layered`. L'inertie sur les 183 parties, elle, est prouvée par les journaux (aucune cellule de camp
  déplacée), pas par la sonde.
- **Un seul tick d'échantillonnage** : l'instant du placement est reconstruit depuis les journaux
  (`firstCampBuiltTick`, positions), pas daté par un compteur dédié.

---

## 10. VALIDATION

| Commande | Résultat |
|---|---|
| `./node_modules/.bin/tsc --noEmit -p tsconfig.json` | propre, 0 erreur |
| `./node_modules/.bin/eslint .` | 0 erreur, 0 avertissement |
| `node node_modules/vitest/vitest.mjs run` | **316 passés / 6 ignorés** (47 fichiers) |
| `node tools/agent/check-scenarios.mjs` | **9/9** scénarios |
| `node tools/testing/audit-vacuity.mjs` | 55 fichiers, **338 déclarations**, **0 constat** |
| `node tools/testing/probe-mutations.mjs --fast` | **5/5** attrapées, **0 survivant** (65,5 s) |
| Banc `run.sh` | **915 parties**, 5 journaux de 183 lignes |
| Rejeu candidate | **183/183 identique** |
| `cap1-first` / `cap2-first` / `cap2-spread` vs Step125 | **183/183 identiques** chacun |

Garde-fous vérifiés : `git status` ne montre sous `src/` que les quatre fichiers antérieurs aux
Steps116–119 (aucune modification de cette étape) ; `SHIPPED_TUNING`, `ELECTED_DEPOSIT_POLICY`
(toujours `"spread"`), coûts, rendements, staffing, repousse, cartes livrées : inchangés. Aucun commit,
push, reset ni checkout.

---

## 11. Fichiers de cette étape

| Fichier | Nature |
|---|---|
| `tests/selfplay.governor.ts` | `DepositPolicy` + `"regrowth-aware"`, `depositRegrows` (nouveau, exporté), ordre à trois étages, repli sur `spread` |
| `tests/learn-governor.test.ts` | `LEARN_DEPOSIT_POLICY` accepte `regrowth-aware` |
| `tests/deposit-targeting.test.ts` | +9 tests (15 au total) |
| `docs/roadmap/Step126-regrowth-aware-deposit-targeting.md` | **nouveau**, ce rapport |
| `docs/roadmap/README.md` | pointeurs décalés |
| `playtest/agent/step126/` | `run.sh`, `compare.mjs`, `tables.md`, 5 journaux de 183 lignes — non suivis (`playtest/` ignoré) |

---

## Décision : DEFER

`spread` **reste** la politique élue du joueur scripté (`ELECTED_DEPOSIT_POLICY` inchangé). La
politique `regrowth-aware` est **conservée, testée, sélectionnable**, mais elle n'est pas élue, pour
trois raisons mesurées :

1. **Elle ne change rien** : 183/183 parties identiques à `spread`, 0/61 camps déplacés par carte,
   0 mieux / 0 pires / 183 égales. Élire une politique inerte ne serait pas une décision, ce serait une
   ligne de plus.
2. **Ce n'est pas un défaut de la politique, c'est une contrainte de calendrier** : le critère est
   lisible et exact (parc actif, orthogonal, bois), mais au tick 327 — l'instant unique où le joueur
   peut partager — il est **faux partout**, parce que le premier parc de repousse arrive au tick 330.
   Aucune approximation n'a été inventée pour combler les trois ticks manquants.
3. **La prémisse n'est pas réfutée** : le contrôle `first` montre que le partage d'un gisement régénéré
   est réellement plus productif (+26 % de bois, +52 % de planches, +0,012 de Mark sur `base` ;
   +37 %, +92 %, +0,020 sur `mirror`). C'est le **moment** de la décision qui est faux, pas l'arbitrage.

Elle n'est pas REVERT non plus : le code est isolé, couvert par 9 tests, désactivé par défaut, et
supprimer une politique mesurée ferait perdre la preuve que le critère ne peut pas être évalué là où le
joueur décide.

---

## Proposition de Step127 — le parc avant le second camp

**Borne démontrée :** sur les trois cartes, le premier parc de repousse est acheté **trois ticks après**
le second camp (t327 → t330) ; sur `base` et `mirror`, ce parc finit exactement à côté du gisement que
`first` partage, et le partage vaut alors +0,012 à +0,020 de Mark. L'information existe donc — elle
arrive juste après la décision.

**Étape proposée, une seule variable :** dans `playGame`, quand un gisement déjà desservi n'a plus de
cellule libre et qu'un parc est achetable, **payer le parc avant d'ouvrir le second camp** (le groupe
`park` passe devant `industry` dans ce seul cas), puis rejouer les mêmes 183 parties à `campCap = 2`,
`spread` et `regrowth-aware`, plus un rejeu. Question mesurable : le parc posé d'abord rend-il le
partage détectable — et la candidate rattrape-t-elle `first` sur `base`/`mirror` **sans** perdre le
gain de `far` (0,733) ?

Si le parc d'abord ne suffit pas, la borne suivante reste l'**activation des ateliers** (l'âge 3 passe
de 657 à 435 ticks sur `far`), pas un nouveau placement.
