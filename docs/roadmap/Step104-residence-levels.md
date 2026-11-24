# Step104 — la maison devient l'échelle du progrès

**Date :** 2026-11-24 · **Nature :** la première colonne vertébrale du jeu ·
**Décision propriétaire :** « la pierre doit être un matériau de construction c'est logique. Il faut
donner une colonne vertébrale oui » (24/11), après la comparaison avec Kingdoms Reborn.

## 1. Le problème, mesuré

Sept stocks, neuf bâtiments, trois âges — et aucune boucle : la **pierre** n'avait qu'un acheteur
(l'entrepôt, 8 unités), les **planches** deux, les **outils** un demi, et l'**argent** s'accumulait.
Le joueur suivait sept chiffres pour prendre trois décisions. Kingdoms Reborn fait l'inverse malgré
quarante bâtiments : chaque ressource a **un seul consommateur**, et ce consommateur est le progrès —
la maison qui monte.

## 2. La décision

La maison devient cet objet unique. Chaque logement a désormais un **niveau**, et chaque niveau
ajoute une place d'habitation, celle contre laquelle la phase de population admet les colons :

| Niveau | Place | Prix | Âge | Ce que ça rend vivant |
|---|---|---|---|---|
| 1 | 1 colon | — | 1 | l'état livré |
| 2 | 2 colons | 2 planches + **4 pierre** | 1 | la carrière, dès la première heure |
| 3 | 3 colons | 4 planches + 6 pierre + **2 outils** | 3 | l'atelier, déjà occupé par l'usure |

Trois choix assumés, chacun réversible dans un seul fichier (`src/content/buildings.ts`) :

- **le niveau 2 est ouvert à l'âge 1.** C'est la phrase du propriétaire : la pierre est un matériau
  de construction, elle ne peut pas attendre un âge pour servir. La carrière coûte 4 planches et rend
  2 pierre/tick : la première marche se paie en deux ticks de carrière, pas en une épargne.
- **le niveau 3 demande les outils**, que l'usure consomme déjà : la maison entre en concurrence avec
  les chantiers, ce qui est le premier arbitrage que les vieilles maisons n'avaient jamais posé.
- **les prix sont dans le contenu, pas dans les lois.** Aucune constante de simulation n'a bougé.

La commande est `upgradeResidence`, à côté de `placeBuilding` : validation d'abord (c'est une maison,
l'échelle a une marche suivante, l'âge l'autorise, les stocks suffisent), puis déduction atomique,
puis le niveau. L'amélioration est **instantanée** : les deux ticks d'attente appartiennent au
chantier, pas à des matériaux déjà livrés.

Surface joueur : le panneau d'inspection d'une maison affiche `level 2 · 2 housing` dans son titre,
puis une ligne qui dit la marche suivante et son prix, avec le bouton **Upgrade**. Le bouton n'existe
que si la commande accepterait — le panneau ne propose jamais un achat que la simulation refuserait.

## 3. Sauvegarde

`building.level` est un champ **optionnel** : son absence veut dire « niveau 1 », c'est-à-dire
exactement ce que toutes les maisons étaient avant ce pas. Donc pas de migration à inventer — la
chaîne reste v13 → v22, plus deux champs optionnels (`wearEnabled` en v23, `level` en v24) dont le
défaut conserve le comportement. `SAVE_VERSION` passe de 23 à 24 et les trois tests qui épinglent la
version du format suivent.

Une maison d'un autre type que `residence` qui prétendrait avoir un niveau est rejetée : c'est une
donnée corrompue, pas une maison à deux vies. Un niveau hors échelle est rejeté pour la même raison.

## 4. Vérifications exécutées

| Commande / mesure | Résultat |
|---|---|
| `vitest run` | **253 passés, 2 ignorés** (40 fichiers ; +4 : `tests/residence-levels.test.ts`) |
| `tsc --noEmit` | propre |
| `eslint .` | propre |
| `audit-vacuity` | 48 fichiers, 271 déclarations, **0 constat** |
| `vite build` | 95,53 kB (30,79 gzip) + three 470,93 kB, 1,54 s |
| E2E `smoke` + `interaction` | **7/7**, 1,3 min (placement, inspect/remove, overlays, clavier, save/load, W1, smoke) |

Tests ajoutés — la loi, à la couture qui la possède :

- `buys the stone step and adds the slot the population phase admits against` — niveau 2, capacité
  +1, et les stocks baissent exactement de 2 planches et 4 pierre ;
- `sells the stone step from the first age, and refuses the tool step before the third` — le refus
  d'âge laisse la maison et les stocks intacts ;
- `refuses the tool step without tools…` — le refus `insufficientTools` ne touche à rien, puis les
  outils sont pris quand l'atelier les a faits ;
- `keeps the level across a save…` — aller-retour à niveau 2, et un document sans champ se charge au
  niveau 1 avec la capacité d'avant.

## 5. Ce que ce pas ne change pas, et ce qu'il laisse ouvert

Aucun self-play n'améliore de maison : le gouverneur ne connaît pas la commande, donc les gardes
existantes décrivent toujours la colonie livrée. C'est une mécanique **de joueur** — et c'est une
limite de mesure à dire, pas à cacher : la prochaine campagne de mesure devra inclure une politique
« améliore quand c'est payable » pour chiffrer ce que l'échelle change à la fin de partie.

Reste une contradiction à trancher par le propriétaire : le palier d'âge 3 demande encore **20
résidences** (`res20`), alors que la colonne vertébrale permet de loger 20 habitants avec moins de
maisons. Le seuil n'a pas été touché — c'est une constante d'équilibrage — mais il faudra choisir
entre « vingt maisons » (empreinte) et « trente places » (capacité).

Le plafond de stockage (F4/F6) et l'entrepôt comme achat de capacité (F16) ne sont pas concernés.
