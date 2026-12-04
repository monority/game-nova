# Step149 — Argent et production : la chaîne du bois, et pourquoi elle ne tourne pas

**Statut : MESURÉ, puis la variante 3/2 a été LIVRÉE (Step150).** Ce document reste
la mesure ; l'application de la loi est dans `docs/roadmap/Step150-farm-yield.md`.
Aucune règle du jeu n'a été modifiée par le présent pas.

Deux questions de l'owner, dans l'ordre : « il faut régler le problème d'argent »
puis, après le premier relevé, **« comment régler la prod ? »** La piste A (ouvrir
la chaîne du bois avant la porte) et P2 (ce qui empêche la production d'exister)
sont mesurées ici.

Ce document sépare **FAIT**, **PROPOSITION** et **HYPOTHÈSE**. Aucune proposition
n'est validée ; toutes celles qui touchent le jeu sont inapplicables sans
arbitrage.

---

## 1. Le point de départ, mesuré

Colonie livrée (`SHIPPED_WORLD_CONFIG`, `src/app/boot.ts`), tick 0 :

| Élément | Valeur |
|---|---|
| Bâtiments | 24 — 1 centre, 10 maisons, 5 fermes, 5 puits, 2 ateliers, 1 parc |
| Colons | 10 |
| Postes de survie occupés | 5 fermes + 5 puits = **10 sur 10 colons** |
| Stocks | 12 planches, 0 bois, 0 pierre |
| Trésor | ≈ 130 $ |

Lois lues dans `src/` (aucune n'a été touchée) :

- **1 colon = 1 poste** (`jobCapacity: 1` sur ferme, puits, camp, atelier) ;
- **2 nourriture par ferme/tick, 2 eau par puits/tick**, 1 de consommation par
  colon et par ressource → **exactement 1 colon pour 2 colons nourris/abreuvés**,
  donc le rapport survie ↔ population est de **1 pour 1** ;
- **2 bois par camp/tick**, **2 bois → 2 planches par atelier/tick** : un camp
  nourrit exactement un atelier ;
- argent (`src/domain/economy/economy.ts`) : 1 $/colon + 2 $/atelier connecté
  (dès pop 8) + **1 $/planche réellement produite** ; 1 $/bâtiment opérationnel
  non exempt (maisons et centre exempts).

Au repos : 10 + 4 − 13 = **+1 $/tick exactement**, 0 planche.

**FAIT** : le lien argent ↔ travail existe déjà dans la loi — le bonus de débit,
+1 $ par planche produite. La question n'est pas de l'inventer, c'est de savoir
pourquoi il vaut zéro.

## 2. Le banc

`tests/measure-money.test.ts`, opt-in, 600 ticks, plateau livré, un échantillon
par tick :

```
MEASURE_MONEY=1 node node_modules/vitest/vitest.mjs run tests/measure-money.test.ts
```

Deux politiques de JOUEUR ajoutées dans `tests/selfplay.governor.ts`, toutes deux
**désactivées par défaut** (le joueur livré reste celui des Steps 085–148) :

- `preGateChain` : autorise le camp de bûcheronnage pendant la banque, devant la
  recherche ;
- `bankingRule: "grow"` : supprime la banque de 400 $ — la liste de croissance
  entière tourne et la recherche se paie quand elle est abordable. C'est le
  joueur « la colonie d'abord », la seule façon de mesurer P2 sans toucher un
  rendement de `src/`.

Débit d'argent = **mode des variations positives du trésor** (les ticks d'achat ne
le polluent pas). Pente d'après-porte = `(trésor(t600) − trésor(porte)) / (600 − porte)`.

## 3. Résultats

| ligne | camp | bois | planches (total) | planches **avant** la porte | +$/tick (mode) | $ t250 | 1re recherche | porte | $ à la porte | $ t600 | +$/tick après | pop min→max | bât. | perdus |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| livrée | t330 | 191 | 190 | **0** | 1 (242) | 381 $ | t270 | t321 | 355 $ | 417 $ | **0,22** | 10→24 | 56 | 0 |
| ateliers seuls | t330 | 245 | 244 | **0** | 1 (238) | 381 $ | t270 | t321 | 355 $ | 941 $ | **2,10** | 10→24 | 56 | 0 |
| extracteurs seuls | t330 | 191 | 190 | **0** | 1 (242) | 381 $ | t270 | t321 | 355 $ | 417 $ | **0,22** | 10→24 | 56 | 0 |
| chaîne éteinte (les deux) | t330 | 245 | 244 | **0** | 1 (238) | 381 $ | t270 | t321 | 355 $ | 941 $ | **2,10** | 10→24 | 56 | 0 |
| chaîne avant porte | **t1** | **0** | 0 | — | 1 (30) | 127 $ | — | **jamais** | — | **127 $** | — | 10→10 | 25 | 0 |
| croissance d'abord | **t5** | **0** | 0 | — | — (0) | 0 $ | — | **jamais** | — | 0 $ | — | 10→10 | 30 | 0 |
| croissance d'abord, ordre livré | — | 0 | 0 | — | 4 (4) | 0 $ | — | **jamais** | — | 0 $ | — | 10→**14** | 36 | 0 |
| croissance d'abord + ateliers | **t5** | 0 | 0 | — | — (0) | 0 $ | — | **jamais** | — | 0 $ | — | 10→10 | 30 | 0 |

`ateliers seuls` = seulement `workshops: "managed"` ; `extracteurs seuls` =
seulement `getters: "managed"` ; `croissance d'abord` = `bankingRule: "grow"` +
hiérarchie de Step115 (`layered`) ; `ordre livré` = banque supprimée mais ordre
des Steps 032–126.

## 4. Les faits

### FAIT 1 — Pendant la session, le lien argent ↔ travail ne paie rien

Dans les deux lignes qui ouvrent une porte, **0 planche n'est produite avant
elle**. Le bonus de débit vaut donc 0 et la session vit à **+1 $/tick** : impôts
10 + commerce de connexion 4 − entretien 13. Les 190 planches de la ligne livrée
arrivent toutes après la porte.

### FAIT 2 — Un camp sans bras ne produit rien, et coûte

Camp posé à **t1** : **0 bois en 600 ticks**, trésor figé à **127 $** (l'entretien
du camp annule exactement le surplus), aucune recherche, aucune porte. Les 10
colons sont déjà tous aux 5 fermes et aux 5 puits.

### FAIT 3 — Après la porte, ce sont les ateliers qui paient, pas les extracteurs

Ablation nette : réveiller les **extracteurs** ne change **rien** (mêmes 190
planches, 417 $, 0,22 $/tick) ; laisser les **ateliers** transformer donne 244
planches, **941 $ au lieu de 417** à t600 et **2,10 $/tick au lieu de 0,22** — dix
fois plus, à porte, stocks et débit d'avant-porte identiques. Le goulot est la
bande d'eau de `manageMothballs` (constat Step085, jamais appliqué au joueur
livré) : les ateliers dorment tant que `water < pop` et ne se réveillent
qu'au-dessus de `water > pop × 2`, un seuil qu'une colonie autosuffisante
n'atteint jamais.

### FAIT 4 — P2 : supprimer la banque empire tout

Le joueur qui construit au lieu de banquer pose **30 bâtiments**, vide le trésor
à **0 $**, ne produit **aucune planche** et n'ouvre **jamais** la porte. Avec
l'ordre livré il monte à **pop 14** et reste à 0 planche, 0 $, sans porte. Rien
n'est perdu : ce n'est pas la famine, c'est l'argent — et l'argent est vide parce
que l'entretien (1 $/bâtiment) dépasse les recettes (impôts + commerce).

### FAIT 5 — Ce qui manque n'est ni un prix, ni un ordre : c'est un bras

Le rapport survie ↔ population est de **1 pour 1** (2 de rendement, 1 de
consommation, 1 poste par bâtiment). Tant qu'il vaut 1:1, **chaque colon
supplémentaire consomme exactement l'ouvrier qu'il apporte** : la colonie ne peut
créer aucun bras d'industrie, quel que soit l'ordre de construction ou la taille
du trésor. Les seuls leviers de bras du catalogue sont des technologies de
rendement : `cropRotation` (nourriture, 50 $, âge 1), `irrigation` (150 $, âge 2),
`winterWheat` (1 200 $, âge 3). **Le seul levier d'eau, `wellShafts`, est hors
catalogue** (`shipped: false`, décision D1 du 2026-11-19). D'où le résultat
mesuré : la chaîne ne démarre qu'après la porte (camp t330, 190 planches), quand
la population a dépassé les 10 colons de l'ouverture.

## 5. Ce que ça dit du problème posé

**FAIT** : changer la monnaie des prix ne réglerait rien. Les maisons sont déjà
payées en planches et en pierre depuis D3 (2026-11-20) ; seuls le puits (25 $), le
parc (25 $), la route (5 $/case) et la recherche restent en argent. Le déficit
n'est pas la monnaie du prix, c'est que **la production n'a pas de main-d'œuvre**.

**FAIT** : l'argent suit déjà le travail de deux façons (+1 $/planche, commerce
de connexion). Il ne le suit pas dans la session parce que rien ne transforme
avant la porte, et il le suit mal après parce que la bande d'eau éteint les
ateliers.

## 6. Propositions — aucune validée

- **P1 — l'atelier devient une décision du joueur. RE-MESURÉE SOUS 3/2, PUIS
  CLOSE (2026-12-04) : il n'y a rien à livrer dans `src/`.** Re-mesurée sur le
  banc livré, la ligne `ateliers seuls` rend 356 planches (278), **2 027 $ au lieu
  de 1 266** à t600 et une pente d'après-porte **2,11 → 3,88 $/tick** — sans
  déplacer **rien** avant la porte : même camp t179, même porte t170, même 357 $
  à la porte, même pop 24, aucun colon perdu. Le gain existe donc encore, mais P1
  **n'est pas une loi du jeu** : `src/` ne contient aucune bande d'eau
  (`transformation.ts` ne lit que `active`, `staffed` et le bois ; le seul
  mothball est la commande du joueur), et la bande `water < pop` / `water > pop
  * 2` vit uniquement dans le joueur de banc (`manageMothballs`). La changer
  change l'instrument de mesure, pas le jeu — et cet instrument la refuse déjà,
  mesuré : sous 3/2 la posture `managed` marque **0,699 contre 0,756** (guard
  Step107), l'échange survit sur la citerne (0,83 contre 4,42 ticks), pas sur le
  barème. Ce que le chiffre mesure est une **décision du joueur humain** : ne pas
  mettre ses ateliers en repos quand il a les bras, et finir la session avec
  **60 % de trésor en plus**. Proposition retirée, rien de livré.
- **P2a — rendement de survie 2 → 3.** **LIVRÉE (Step150, variante 3/2 : ferme à 3, puits à 2).** Mesurée (§7) : la chaîne existe avant la
  porte (40 planches), camp staffé t179, 1 266 $ à t600 ; prix : la porte tombe de
  t321 à t170. Variante ferme + puits : porte t107, 3 609 $ ; le puits n'ajoute que
  du débit d'argent.
- **P2b — expédier `wellShafts`** (D1). Effet partiel : à pop 10, 4 puits + 5
  fermes = 9 postes → **1 bras** (le camp), donc du bois mais aucune planche. Ne
  suffit pas seul ; c'est le complément de P2a si le rendement des fermes ne bouge
  pas.
- **P2c — deux postes par ferme/puits** (`jobCapacity: 2`). Même effet que P2a sur
  les bras, mais double aussi la production → à confronter au gaspillage et aux
  capacités de stockage.
- **P3 — piste B** : vendre le bois et les planches. Non mesurée. Le bois est
  déjà produit (191–245 unités sur 600 ticks) et ne vaut aujourd'hui **rien** :
  c'est le seul stock que la loi ne monétise pas. **Reportée par l'owner
  (2026-12-04)** : le marché n'a de sens qu'une fois les âges économiques
  atteints (civilisation développée), donc il ne concerne pas l'ouverture et
  n'est plus à l'ordre du jour de l'âge 1.

Ce qui **n'est pas** proposé : changer la monnaie des prix (déjà fait, sans effet
mesuré), ni toucher aux impôts, ni ajouter une ressource.

## 7. P2a — mesuré (loi modifiée, puis révertée)

Le même banc a été relancé avec `FOOD_PER_FARM_PER_TICK` et/ou
`WATER_PER_WELL_PER_TICK` passés de 2 à 3 dans
`src/domain/production/production.ts`, puis **le fichier a été remis à l'identique**
(`git diff src/` ne montre plus rien sur ce fichier, suite complète relancée verte).
Aucune ligne de `src/` n'est livrée par ce pas.

| loi | porte (joueur livré) | camp | planches t600 | $ à t600 | +$/tick après | porte (camp t1) | planches **avant** la porte | $ t600 (camp t1) |
|---|---|---|---|---|---|---|---|---|
| **2 / 2** (livrée) | t321 | t330 | 190 | 417 $ | 0,22 | **jamais** | **0** | 127 $ |
| **3 / 2** (ferme seule) | **t170** | t179 | 278 | 1 266 $ | 2,11 | t305 | **40** | 1 273 $ |
| **3 / 3** (ferme et puits) | **t107** | t112 | 334 | 3 609 $ | 6,60 | t137 | **40** | 3 975 $ |

**FAIT 6 — P2a fonctionne, et c'est le seul levier qui ouvre la chaîne avant la porte.**
Dès que la nourriture seule passe à 3/tick, un camp posé à t1 produit des planches
**avant** la porte (40), chose qu'aucune politique de joueur n'obtenait sous la loi
actuelle. Tout le reste suit : camp staffé t179 au lieu de t330, 278 planches au lieu
de 190, 1 266 $ au lieu de 417 à t600.

**FAIT 7 — P2a raccourcit la session, fortement.** La porte du joueur livré tombe de
t321 à **t170** (ferme seule) ou **t107** (les deux). C'est le prix réel de la mesure :
la session validée à 321 ticks pour l'âge 2 devient une session de 170 ou 107 ticks.
À noter que le contrat de session (`docs/game/12-SESSION-CONTRACT.md`) décrit une
session de 50–120 ticks : la loi actuelle le dépasse, la variante 3/3 y rentre.

**FAIT 8 — le puits n'ajoute presque rien à la porte.** Entre 3/2 et 3/3, la porte
passe de t170 à t107 mais les planches avant-porte sont identiques (40) : le gain du
puits est du **débit d'argent** (3 975 $ contre 1 273 $ à t600), pas de l'ouverture de
la chaîne. Si l'objectif est seulement « la prod existe avant la porte », la variante
**3/2 suffit** et coûte deux fois moins de session.

Aucune perte de colon dans aucune des trois lois.

## 8. Limites du banc

- Ce qui est mesuré est un **joueur**, pas le jeu : `preGateChain` et
  `bankingRule` sont des politiques du banc, rien dans `src/` ne les lit.
- La pente d'après-porte inclut la croissance de la colonie autant que la bande
  d'ateliers ; l'ablation (`ateliers seuls` / `extracteurs seuls`) isole
  l'interrupteur, pas chaque tick.
- Le plateau est le 24×24 livré ; les camps restent soumis à la limite connue de
  Step106 (route adjacente), ce qui sous-estime le bois produit.
- Les lignes qui échouent avant la porte s'arrêtent faute d'argent, pas de
  nourriture : **aucun colon n'est perdu dans aucune ligne**.
- P2a/P2b/P2c sont des **propositions chiffrées par la loi, pas par un banc** :
  elles demandent une modification de `src/` arbitrée avant d'être mesurables.

## 9. Validation

- `MEASURE_MONEY=1 node node_modules/vitest/vitest.mjs run tests/measure-money.test.ts` → 2 tests verts, table ci-dessus.
- `node node_modules/typescript/bin/tsc --noEmit` → propre.
- `node node_modules/eslint/bin/eslint.js tests/measure-money.test.ts tests/selfplay.governor.ts` → propre.
- `node node_modules/vitest/vitest.mjs run` → **46 fichiers passés / 7 ignorés, 344 tests passés / 10 ignorés** (les 2 ignorés en plus sont ce banc opt-in).
- Banc relancé sous `3/2` puis `3/3`, puis `src/domain/production/production.ts` remis à l'identique : `git diff src/` ne le montre plus, `tsc` propre, suite complète relancée verte.
- `src/` : **aucune ligne modifiée** par ce pas.
