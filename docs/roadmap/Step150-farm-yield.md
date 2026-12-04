# Step150 — La ferme rend 3 (décision du 2026-12-04)

**Statut : LIVRÉ.** Une seule loi du jeu change : `FOOD_PER_FARM_PER_TICK` passe de
2 à 3. Le puits reste à 2. Décision de l'owner après la mesure Step149.

---

## 1. La décision

Trois variantes avaient été mesurées (Step149 §7) :

| variante | porte | planches avant porte | $ à t600 |
|---|---|---|---|
| 2 / 2 (livrée) | t321 | 0 | 417 $ |
| **3 / 2 (retenue)** | **t170** | **40** | **1 266 $** |
| 3 / 3 | t107 | 40 | 3 609 $ |

L'owner a tranché **3/2** : c'est le seul réglage qui ouvre la chaîne du bois **avant**
la porte sans transformer l'argent en tas inutile. Le puits à 3 n'ajoute aucune planche
ni aucun bras — seulement de la monnaie (Step149 §7, FAIT 8) — donc il ne suit pas.

## 2. Ce que la loi change

`src/domain/production/production.ts` :

```
FOOD_PER_FARM_PER_TICK = 3   (était 2)
WATER_PER_WELL_PER_TICK = 2  (inchangé)
```

Aucune autre valeur n'a bougé : ni les prix, ni l'entretien, ni les impôts, ni la
conservation, ni le puits. Le raisonnement mesuré vit en commentaire au-dessus de la
constante.

**Pourquoi c'était nécessaire.** Avec 2 de rendement, 1 de consommation et 1 poste par
bâtiment, le rapport survie ↔ population vaut exactement **1 pour 1** : chaque colon
supplémentaire consomme l'ouvrier qu'il apporte. Aucun ordre de construction, aucune
taille de trésor ne peut donc créer un bras d'industrie. Mesure : la chaîne ne démarrait
qu'à t330, après la porte, et 0 planche n'existait avant elle dans aucune ligne.

## 3. Effet mesuré (banc Step149, 600 ticks, plateau livré)

| ligne | porte | camp | planches t600 | $ à t600 | +$/tick après |
|---|---|---|---|---|---|
| **2/2 (avant)** | t321 | t330 | 190 | 417 $ | 0,22 |
| **3/2 (livré)** | **t170** | **t179** | **278** | **1 266 $** | **2,11** |
| 3/2 + ateliers gérés | t170 | t179 | 356 | 2 027 $ | 3,88 |

**La session** (banc Step148, posture livrée) : premier achat **t136**, porte **t170**,
première construction t172, 12 planches, 357 $ à la porte, âge 2 au tick 600 avec pop 24
et 55 bâtiments. Avant : premier achat t270, porte t321, première construction t323.

**La chaîne avant la porte** (joueur qui pose un camp à t1) : du **bois** et **40
planches avant la porte**, porte à t305, 1 273 $ à t600. Sous 2/2 cette ligne ne
produisait **rien** : 0 bois, trésor figé à 127 $, aucune porte ouverte en 600 ticks.

## 4. Ce que la livraison a cassé — et ce qui a été refait

Sept fichiers portaient des chiffres calculés sous l'ancienne loi. Aucun n'a été
« assoupli » : chacun a été recalculé à la main depuis la loi, puis vérifié par la suite.

| fichier | ce qui a changé |
|---|---|
| `tests/water-crisis.test.ts` | production de nourriture : 5 fermes = 16 (11), 3 fermes = 10 (7), 7 fermes = 22 (15) |
| `tests/famine-recovery.test.ts` | les scénarios de famine redevenaient non-famine : E1 passe à 4 fermes pour pop 14, E3 à pop 16 avec 5 fermes (équilibre exact). La colonne production lit la constante au lieu du `× 2` en dur |
| `tests/food-reserve.test.ts` | la doctrine choisit moins de fermes et le pas par ferme passe de 67 à 100/133 unités : pop 16 + cropRotation 6 fermes/81 → **5/145,7** ; pop 42 23/119,7 → **15/87,3** ; pop 79 42 → **28** (même équilibre 115). Le test « demande du stockage » mesurait avec deux techs, dont le pas (167) ne tient plus entre deux tailles de grenier : il mesure sans tech |
| `tests/cockpit-forecast.test.ts` | équilibre plafonné par le grenier (180) ; scénario « déficit » repassé à 2 fermes pour pop 19 ; l'équilibre attendu est calculé depuis la production lue, plus depuis un 19 en dur |
| `tests/park-before-camp.test.ts` | premier camp t329 → **t178** (les relations parc/camp et le placement tiennent) |
| `tests/selfplay.test.ts` | 5 guards re-mesurés (voir §5) |
| `tests/measure-money.test.ts` | banc opt-in remis sur la loi livrée |

## 5. Le renversement de doctrine (à lire, pas seulement à pinçer)

Le banc du gouverneur mesure des **postures de joueur**. Avec 3 de rendement la
nourriture cesse d'être le goulot, et trois conclusions des Steps 107/108/114/115
changent de signe. Elles sont pinçées telles quelles, avec le chiffre dans le commentaire,
pour que le renversement soit visible au lieu d'être silencieux :

| guard | conclusion d'origine | mesuré sous 3/2 |
|---|---|---|
| Step107 | les ateliers gérés tiennent plus d'outils (30 vs 24) | outils **23 vs 24** (nul), eau **0,83 vs 4,42 ticks** — l'échange survit, pas le gain |
| Step108 | « colonie d'abord » marque plus que l'ordre livré (0,800 vs 0,664) | **0,623 vs 0,756** : l'ordre inverse gagne, et `foodFirst` n'atteint jamais l'industrie (0 contre 2) |
| Step114 | l'ordre adaptatif bat l'ordre écrit (0,857 vs 0,837) | moyenne **0,829 vs 0,818** (tient) ; `base` 0,806→0,834 et `mirror` 0,820→0,842, `far` **0,830→0,809** (s'inverse) |
| Step115 | la hiérarchie bat l'ordre plat (0,886 vs 0,857) | **0,655 vs 0,836** : la hiérarchie perd sur les trois plateaux (mirror et far 0,585) |
| Step085 | réveil des ateliers à t1357, repos du puits à t343, parc dès t446 | **t1437**, repos du puits **t192**, parc **239 ticks** (dernier t1490), 4/4 ateliers éveillés au plafond |

**FAIT** : sous 3/2, l'ordre « survie → industrie → lits » n'est plus le meilleur joueur :
payer des lits avant des fermes marque mieux. Ce n'est pas un bug du gouverneur, c'est la
conséquence directe de la loi — mais c'est un signal de design à reprendre : la doctrine
de construction des Steps 115/116 doit être re-lue, pas seulement re-pinçée.

### La doctrine, arbitrée le 2026-12-04

**DÉCISION DE L'OWNER : loger d'abord, nourrir ensuite.** Les maisons passent avant les
fermes et les puits dans l'ordre de construction.

**Conséquence mesurée : rien ne bouge.** L'ordre livré place **déjà** les lits en tête —
`BUILD_ORDERS.shipped = ["housing", "farm", "well", "industry", "park"]`
(`tests/selfplay.governor.ts`). L'arbitrage confirme le défaut au lieu de le déplacer :
aucune ligne de `src/` ni du gouverneur n'est modifiée, aucun pin n'est rejoué.

**Ce que l'arbitrage rend faux** : `foodFirst` n'est plus « le meilleur joueur mesuré ».
C'est une posture nommée (`BEST_MEASURED_TUNING.ordering`), et les deux gardes qui la
lisent se contredisent depuis la nouvelle loi — le guard Step108 la mesure **perdante**
(0,623 contre 0,756, plateau 16×16 de self-play) et le guard Step113 toujours **gagnante**
(plateau 24×24 livré). Ce n'est pas une erreur de calcul : deux plateaux répondent deux
choses, et celui qui porte les 183 parties est celui qui dit lits d'abord. La constante
garde sa valeur de record ; c'est son adjectif qui est daté.

**Durée (réponse de l'owner, même jour)** : l'âge 1 joué de façon optimisée peut durer
**jusqu'à 10 minutes** — la session livrée (porte t170, ≈ 1 min 25 à vitesse 1×) est donc
dans la marge. `docs/game/12-SESSION-CONTRACT.md` n'est pas retouché : son 50–120 ticks
n'est plus une cible mais un ordre de grandeur dépassé sans conséquence.

## 6. Limites

- Le gouverneur est un **joueur de banc**, pas le jeu : rien dans `src/` ne le lit.
- Les e2e ont été relancés **après** ce pas : 20/20 vertes (§7). Ils ne testent pas la loi
  elle-même, seulement que la session raccourcie ne casse pas l'interface.
- La ligne « chaîne avant porte » paie sa porte plus tard (t305 contre t170) : ouvrir la
  chaîne tôt coûte la banque de recherche, ce qui est le compromis que le joueur doit
  arbitrer, pas une règle du jeu.
- `docs/archive/`, `docs/rebalance/v0.1/decisions/` et `docs/rebalance/v0.1/BALANCE-BASELINE.md`
  gardent les chiffres de leur époque (documents historiques) ; seule
  `docs/GAMEPLAY-TRACEABILITY.md` a été mise à jour, avec l'écart assumé.

## 7. Validation

- `node node_modules/typescript/bin/tsc --noEmit` → propre.
- `node node_modules/eslint/bin/eslint.js` sur les 8 fichiers touchés → propre.
- `node node_modules/vitest/vitest.mjs run` → **46 fichiers passés / 7 ignorés**, suite verte.
- `MEASURE_MONEY=1 … tests/measure-money.test.ts` → 2 tests verts, table §3.
- `MEASURE_SESSION_AI=1 … tests/measure-session-ai.test.ts` → 2 tests verts, session §3.
- `node node_modules/@playwright/test/cli.js test` → **20 passés** en 1,7 min, 9 specs :
  la session plus courte (porte t170) ne casse aucune promenade d'interface.
