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
| 2 | 2 colons | **4 pierre** | 1 | la carrière, dès la première heure |
| 3 | 3 colons | 6 pierre + **2 outils** | 3 | l'atelier, déjà occupé par l'usure |

Quatre choix assumés, chacun réversible dans un seul fichier (`src/content/buildings.ts`) :

- **aucune marche ne se paie en planches.** C'est une règle de cohérence, pas un goût : une maison
  neuve coûte 1 planche pour une place, donc une amélioration payée en planches serait **strictement
  pire** que de s'étaler — plus chère pour le même lit. L'échelle serait un piège déguisé en progrès.
  La pierre et les outils viennent de bâtiments que les planches ont déjà payés (carrière 4 planches,
  atelier 2) : la chaîne commence toujours au bois, mais une place s'achète désormais en travail et
  en maçonnerie au lieu d'une parcelle.
- **le niveau 2 est ouvert à l'âge 1.** C'est la phrase du propriétaire : la pierre est un matériau
  de construction, elle ne peut pas attendre un âge pour servir. La carrière rend 2 pierre/tick : la
  première marche se paie en deux ticks de carrière, pas en une épargne.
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

La scène suit : **une maison gagne un étage par niveau** (et une cheminée dès le niveau 2), parce
qu'une maison qui dort trois personnes ne peut pas avoir l'air d'en dormir une. Sans ce signe, la
colonne vertébrale serait invisible sur le plateau et il faudrait ouvrir les panneaux pour voir son
propre progrès.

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
| `progression.test.ts` / palier d'âge 3 | lit `20 housing`, seuil inchangé — les 253 tests couvrent le nouveau chemin |
| `tsc --noEmit` | propre |
| `eslint .` | propre |
| `audit-vacuity` | 48 fichiers, 271 déclarations, **0 constat** |
| `vite build` | 95,53 kB (30,79 gzip) + three 470,93 kB, 1,54 s |
| E2E `smoke` + `interaction` | **7/7**, 1,3 min (placement, inspect/remove, overlays, clavier, save/load, W1, smoke) |

Tests ajoutés — la loi, à la couture qui la possède :

- `buys the stone step and adds the slot the population phase admits against` — niveau 2, capacité
  +1, les planches ne bougent pas et la pierre baisse exactement de 4 ;
- `sells the stone step from the first age, and refuses the tool step before the third` — le refus
  d'âge laisse la maison et les stocks intacts ;
- `refuses the tool step without tools…` — le refus `insufficientTools` ne touche à rien, puis les
  outils sont pris quand l'atelier les a faits ;
- `keeps the level across a save…` — aller-retour à niveau 2, et un document sans champ se charge au
  niveau 1 avec la capacité d'avant.

## 5. Cohérence : le palier d'âge 3

Le palier d'âge 3 demandait **20 résidences** — vingt empreintes, ce qui ne valait « vingt habitants »
que tant qu'une maison en logeait un. Avec l'échelle, une colonie qui améliore aurait moins de
maisons pour les mêmes gens, et la porte aurait puni le chemin que le propriétaire venait de demander.
La ligne est donc devenue **`housing20` — 20 places**, mesurée sur `housingCapacity` : la question est
la même, le seuil est inchangé, et une colonie qui reste au niveau 1 passe exactement au même tick
qu'avant. Le filtre `buildingType` de la dimension `buildings` reste supporté mais plus aucun âge ne
l'utilise, comme la dimension `treasury` depuis Step070.

## 6. La carte peut-elle payer ? (non, elle a été corrigée)

Mesuré après coup, et c'est le genre de chiffre qui aurait tué la mécanique en silence : la carte
livrée ne semait **qu'un gisement de 50 pierre** (`DEFAULT_CONFIG`, `src/app/boot.ts`), et la pierre
ne repousse pas — seule la forêt repousse, par le parc. Cinquante unités, c'est **douze améliorations
puis plus jamais rien**, alors qu'une colonie de 60 habitants logée à trois par maison demande
`20 × (4 + 6) = 200` pierre, plus 8 par entrepôt.

Le propriétaire a tranché : **agrandir les gisements**. La carte sème donc trois gisements de 120
(360 unités) sur des cellules vérifiées libres, hors de la colonie de départ — le semis a été
contrôlé sur la vraie carte, qui compose toujours ses 10 résidences, 24 bâtiments et 10 habitants.
La ressource reste **finie** : c'est une réserve, pas un puits. Faire repousser la pierre est une
décision séparée, non prise ici.

## 7. Ce que ce pas ne change pas, et ce qu'il laisse ouvert

Aucun self-play n'améliore de maison : le gouverneur ne connaît pas la commande, donc les gardes
existantes décrivent toujours la colonie livrée. C'est une mécanique **de joueur** — et c'est une
limite de mesure à dire, pas à cacher : la prochaine campagne de mesure devra inclure une politique
« améliore quand c'est payable » pour chiffrer ce que l'échelle change à la fin de partie.

Le gouverneur, lui, n'améliore toujours rien : les gardes de self-play décrivent la colonie livrée,
et le prix de l'échelle n'est donc vérifié par aucun agent. C'est un trou de mesure nommé, pas un
trou de règle.

Le plafond de stockage (F4/F6) et l'entrepôt comme achat de capacité (F16) ne sont pas concernés :
ils parlent du grenier, pas du logement.
