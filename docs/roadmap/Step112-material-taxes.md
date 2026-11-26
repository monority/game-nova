# Step112 — Trois règles décidées par le propriétaire (pierre, impôt, entretien)

Statut : implémenté, mesuré, committé localement (premier pas depuis Step104 qui touche une règle de jeu).
Date : 26 novembre 2026.
Voir : `Step111-governor-ladder-depth.md` (la mesure qui a posé les trois questions),
`Step110-governor-ladder-mark.md` (la ligne du but), `Step106-governor-residence-ladder.md`,
`Step104-residence-levels.md`.

## 1. Les trois phrases du propriétaire

Step111 s'est terminé sur trois chiffres à trancher. La réponse est venue en trois phrases, sans
nombre :

> « les pierres en début de partie doivent être conséquentes. Les impôts rapportent plus en fonction
> de nombres de maison / qualité de l'impôt. L'entretien niveau 3 doit être plus conséquent au niveau
> des matériaux. »

Ce pas applique ces trois directions. Les chiffres sont **proposés par l'agent**, mesurés, et restent
modifiables d'une ligne chacun (§3). Aucune cible, aucun poids, aucune posture du harnais ne bouge.

## 2. Ce qui a changé

| Élément | Fichier | Avant | Après |
|---|---|---|---|
| pierre de la carte livrée | `src/app/boot.ts` | 3 dépôts × 120 = **360** | 3 dépôts × 240 = **720** |
| impôt de qualité | `src/domain/economy/economy.ts` | 1 pièce par habitant seulement | 1 par habitant **+ 1 par niveau au-dessus du premier** (`residenceTaxPerTick`) |
| entretien du dernier palier | `src/domain/building/residence.ts`, `src/domain/simulation/tick.ts` | aucun | toutes les **20 ticks**, `2 pierre + 1 outil` par maison de niveau 3 (`payResidenceUpkeep`) |
| gardes | `tests/economy.test.ts`, `tests/residence-levels.test.ts` | — | 3 tests neufs (impôt par palier, facture matérielle, la boucle du tick la paie bien) |
| banc | `tests/measure-ladder-depth.test.ts` | cartes à 120 par dépôt | cartes à 240 (celles du jeu livré), relevé à 360 / 720 / 900 |

## 3. Les trois chiffres, et pourquoi ceux-là

**Pierre : 240 par dépôt (720 au total).** Step111 a mesuré le seuil : 360 pierre ne payait pas une
seule marche à outils, 600 en payait douze. 720 est ce besoin mesuré plus la marge que la colonie
dépense ailleurs (8 pierre par entrepôt, et désormais l'entretien ci-dessous). Les tas restent finis.

**Impôt : `niveau − 1` pièce par maison et par tick.** Une maison de niveau 1 ne paie pas un sou de
plus qu'avant, donc **aucun pin, aucun chiffre mesuré, aucune ouverture ne bouge** — la modification
ne peut pas casser une calibration existante. C'est aussi la réponse directe au constat de Step111 :
l'échelle était un pur coût, une marche achetait un lit et zéro pièce.

**Entretien : 2 pierre + 1 outil par maison de niveau 3, toutes les 20 ticks.** L'intervalle est
`RESIDENCE_UPKEEP_INTERVAL_TICKS = 20`, la même horloge globale que la facture d'outils des ateliers
(D7) : **zéro état nouveau**, donc aucune sauvegarde à migrer. L'ordre du tick est explicite — la
facture des ateliers est réglée d'abord (avant la production), celle des maisons ensuite : le travail
avant le confort, la même priorité que la crise hydrique. Taille : une maison de niveau 3 coûte
**0,1 pierre + 0,05 outil par tick**, soit pour vingt maisons **2 pierre et 1 outil par tick** —
l'équivalent de la production complète d'une carrière, plus un quart de ce que la file d'ateliers
consomme déjà à elle seule. C'est ce que « plus conséquent » veut dire en unités de jeu.

## 4. Résultat mesuré (720 pierre, la carte du jeu livré)

Banc `MEASURE_DEPTH=1`, 2 400 ticks, 6 postures × 3 cartes :

| Ordre | Mark moyen | Carte `base` | Sommet `base` | Places |
|---|---|---|---|---|
| `depth` `ws:shipped get:managed order:foodFirst` | **0,835** | 0,873 | **57/18** | L1 0 · L2 10 · L3 57 |
| `prefer` — même posture | 0,825 | 0,855 | **60/18** | L1 0 · L2 8 · L3 60 |
| `prefer` / `depth` `ws:shipped get:shipped foodFirst` | 0,596 | 0,585 / 0,467 | 0/18 · 6/18 | L1 4 · L2 36 · L3 6 |
| `prefer` / `depth` `ws:managed get:managed shipped` | 0,439 | 0,439 | 0/18 | L1 0 · L2 48 · L3 0 |

**Le dernier palier n'est plus un mur, c'est un objectif atteignable :** 8 parties sur 18 remplissent
la cible de 18 lits (contre **0 sur 18** au même banc en Step111), et 4 postures sur 6 posent au moins
une maison au sommet.

Le même banc rejoue la question de la pierre avec les règles neuves :

| Pierre | Ordre | Mark | Sommet | Pierre restante | Premier palier 3 |
|---|---|---|---|---|---|
| 360 (l'ancienne carte) | `prefer` | 0,703 | **3/18** | 0 | t418 |
| 360 | `depth` | 0,744 | **9/18** | 0 | t391 |
| **720 (la carte livrée)** | `prefer` | **0,855** | **60/18** | 0 | t418 |
| 720 | `depth` | 0,873 | **57/18** | 0 | t391 |
| 900 | les deux | 0,912 | 72/18 | 0 | t418 / t391 |

Trois lectures :

1. **L'impôt de qualité paie déjà à lui seul.** À l'ancienne carte (360), le sommet passe de 0/18
   (Step111) à 3/18 et 9/18 : les pièces que les maisons rapportent reviennent en puits, donc en eau,
   donc en ateliers, donc en outils. La règle répond à la question qu'elle devait répondre.
2. **La pierre reste la contrainte, et c'est sain.** Sur la carte livrée, la colonie finit à **0
   pierre** dans toutes les parties et la porte « pierre insuffisante » reste la raison dominante du
   groupe logement (2 326 des 2 387 ticks sur `base`). Monter coûte donc toujours quelque chose de
   rare — c'est l'arbitrage largeur/profondeur que l'échelle devait poser.
3. **L'entretien du niveau 3 est bien un puits, et il n'est pas payé en entier.** Vingt maisons de
   niveau 3 demandent 2 pierre/tick en continu : une carrière entière. Le stock tombe à 0 et la
   facture n'est pas toujours servie (`payResidenceUpkeep` renvoie le nombre de maisons non servies,
   ponction plafonnée à 0 comme tout paiement du jeu).

## 5. Ce que l'entretien ne fait pas (choix explicite, pas un oubli)

Une maison de niveau 3 qui ne peut pas payer **ne redescend pas** de palier et ne perd pas son lit :
ce pas facture des matériaux, il n'ajoute pas une règle d'échec. Ajouter une dégradation serait une
seconde décision — elle est nommée en §8, pas appliquée.

## 6. Effet de bord mesuré, à ne pas confondre avec un succès

Sur `base`, la colonie finit avec **102 077 pièces** (`prefer`) et 98 196 (`depth`). Ce n'est pas
l'impôt de qualité qui crée la dérive — il ajoute ~40 pièces/tick à vingt maisons de niveau 3 — mais
le constat déjà consigné en Step072 : au bout du jeu la colonie n'a plus rien à acheter. L'impôt de
qualité **aggrave** donc la pile au lieu de la résorber, et il faudra un puits (une dépense qui monte
avec la ville) si le propriétaire veut que l'argent reste rare. C'est hors du périmètre de ce pas.

## 7. Validation

- `node node_modules/vitest/vitest.mjs run` : **268 passés, 6 ignorés (44 fichiers)** — +3 gardes
  (impôt par palier, facture matérielle, facture réellement payée par le tick).
- `tsc --noEmit` : OK. `eslint .` : OK.
- `node tools/testing/audit-vacuity.mjs` : 52 fichiers / 290 déclarations / **0 constat**.
- Banc : `MEASURE_DEPTH=1 node node_modules/vitest/vitest.mjs run tests/measure-ladder-depth.test.ts`
  (~33 s, 18 + 6 parties).
- Pins Step085/106/107 rejoués dans la même passe et verts : le joueur livré (résidence `never`,
  `SHIPPED_TUNING`) ne voit ni la carte du self-play ni l'impôt de qualité changer sa ligne.
- Arbre propre après commit ; rien n'est poussé.

## 8. Ouvert, pour le propriétaire

1. **Le montant de la pierre** : 720 (ce pas), 600 (le seuil mesuré de Step111, plus serré), ou un
   puits d'entretien plus léger pour que 360 suffise à nouveau.
2. **Le taux de l'impôt de qualité** : 1 pièce par palier au-dessus du premier (ce pas), 1/2/3 en
   valeur absolue par niveau, ou un taux qui monte avec l'âge — mais toute variante qui taxe le
   niveau 1 casse les pins Step085/106/107 et demande une recalibration.
3. **Ce que coûte l'entretien** : 2 pierre + 1 outil / 20 ticks (ce pas), ou plus lourd, et surtout :
   **que se passe-t-il si la maison ne peut pas payer ?** Rien (ce pas), ou redescendre d'un palier,
   ou perdre un lit temporairement.
4. **La cible** : 18 (atteinte et dépassée), 27, 48 — maintenant que la ligne peut être remplie, sa
   cible redevient la seule variable qui change le classement.
