# Step106 — le gouverneur essaie enfin les maisons

**Date :** 2026-11-24 · **Nature :** mesure et couverture du self-play (aucune règle, aucun prix touché) ·
**Décision propriétaire :** « vasy », après la proposition « le gouverneur ne se sert pas de la colonne
vertébrale ».

## 1. Le trou

Step104 a livré l'échelle des maisons pour le joueur. Le self-play, lui, n'en achetait jamais une :
la ligne de croissance construisait des parcelles jusqu'à son plafond et s'arrêtait là. Deux
conséquences :

- **aucune garde ne couvrait l'échelle** — un bug dans `upgradeResidence`, dans la lecture du niveau
  par `housingCapacity` ou dans la sauvegarde serait passé sans qu'un seul test ne bouge ;
- **on ne savait pas ce que l'échelle vaut** — « la maison est la colonne vertébrale » était une
  intention, pas un chiffre.

## 2. Ce qui a été ajouté

`playGame` accepte une politique de résidence (`ResidenceUpgradePolicy`, `tests/selfplay.governor.ts`) :

| Posture | Ce qu'elle fait |
|---|---|
| `never` *(défaut)* | l'ancien comportement, à l'identique : aucune garde existante ne bouge |
| `prefer` | quand les places manquent, payer une marche avant une parcelle |
| `planksShort` | la parcelle d'abord, la marche seulement si la colonie ne peut pas payer une maison en planches |

La règle de `prefer` monte **le niveau le plus bas d'abord** (la pierre s'étale sur le quartier au
lieu de s'entasser dans une tour) et ne touche qu'aux maisons **opérationnelles** : une maison en
chantier n'a pas de place, l'améliorer achèterait un lit où personne ne peut dormir. Le gouverneur
propose, la loi du jeu décide — la commande valide l'âge et les stocks.

## 3. Mesures

Banc opt-in `tests/measure-residence-ladder.test.ts` (`MEASURE_LADDER=1`), même graine, même carte,
seule la posture change ; la carte porte les 360 pierre de la carte livrée (celle du self-play n'en a
que 60, de quoi quinze marches). 1 500 ticks.

| Ligne | pop | maisons | places | niveaux | pierre | planches | argent | bâtiments | outils | ateliers |
|---|---|---|---|---|---|---|---|---|---|---|
| ouverture · maisons nues | 14 | 14 | 14 | L1 14 | 120 | 1 529 | 6 476 | 37 | 0 | 0/4 |
| ouverture · échelle d'abord | **28** | 14 | 28 | L2 14 | 6 | 59 | 3 605 | 50 | 0 | 0/4 |
| croissance · maisons nues | **84** | 84 | 84 | L1 84 | 88 | 40 | 4 606 | 165 | 0 | 0/4 |
| croissance · échelle d'abord | 72 | 66 | 79 | L1 53 · L2 13 | 13 | 0 | 5 571 | 135 | 0 | 0/4 |
| croissance · échelle en secours | 84 | 84 | 84 | L1 84 | 88 | 40 | 4 606 | 165 | 0 | 0/4 |
| âge 3 · maisons nues | 24 | 24 | 24 | L1 24 | 104 | 1 477 | 6 063 | 56 | 4 | 0/4 |
| âge 3 · échelle d'abord | 48 | 24 | 49 | L2 23 · **L3 1** | 0 | 64 | 4 707 | 70 | 38 | 1/4 |
| 14 maisons · nues (reste en âge 2) | 14 | 14 | 14 | L1 14 | 120 | 2 529 | 11 211 | 37 | 0 | 1/4 |
| 14 maisons · échelle | 28 | 14 | 29 | L2 13 · **L3 1** | 7 | 59 | 3 614 | 50 | 2 | 0/4 |

## 4. Ce que ça dit — et c'est l'inverse de l'intuition

**Quand les maisons sont comptées, l'échelle double la colonie.** 14 maisons, 14 colons sans elle,
**28 avec** — même empreinte, même nombre de bâtiments de logement. C'est exactement la promesse de
Step104, et elle est vraie : 354 des 360 pierre y passent.

**Quand le terrain est libre, l'échelle coûte des colons.** Sur la ligne de croissance, préférer la
marche fait **84 → 72 colons** et brûle presque toute la pierre (88 → 13) pour sauver des planches
que la colonie ne manquait pas (elle finit avec 40 planches dans un cas, 0 dans l'autre). Autrement
dit : **4 pierre pour une place coûte plus cher qu'une planche pour une place**, parce que la pierre
est la ressource rare de la carte et que les planches, elles, s'accumulent.

> **Note datée (2026-11-25, Steps 108-109) — cette conclusion est conditionnelle.** Le coût de
> 12 colons a été mesuré dans l'**ordre de construction livré**, où l'échelle passe avant les fermes,
> et avec une cible de population à 24 qui cesse de payer au-delà. Quand les fermes passent devant
> (`foodFirst`), la même échelle remonte de 0,707 à 0,840-0,884 ; quand la cible `people`/`home`
> passe à 36, elle devient la **meilleure** posture du banc (0,801). Ce qui reste vrai : la pierre
> est rare et une place coûte 4 pierre contre 1 planche. Ce qui ne l'est plus : « l'échelle n'est
> jamais un bon achat ». Voir `Step108-governor-build-order.md` et
> `Step109-governor-stricter-targets.md`.

**L'échelle en secours ne sert jamais.** La variante `planksShort` est identique à la ligne nue au
tick près : la colonie n'est jamais à court de planches au moment où les places manquent. Les
planches ne sont donc pas le verrou ; le prix d'une marche n'est pas un problème de monnaie
d'échange mais de **rareté de la pierre**.

**La marche « outils » s'achète, et elle a coûté 6 pierre + 2 outils.** Les deux premières lignes
s'arrêtent en âge 2, donc le banc ajoute des paires « âge 3 » qui suivent la queue dirigée du garde
de Step035 (rechercher les deux technologies d'âge 2 quand la trésorerie le permet, puis passer
l'âge) et rejouent la règle pendant 600 ticks. Avec l'industrie ouverte, **la première maison de
niveau 3 arrive au tick 1 503** (ligne à 14 maisons) et au tick 1 518 (ligne à 24 maisons), payée
en pierre et en outils sans que rien d'autre ne bouge.

**Pourquoi elle n'y arrivait pas avant : le gouverneur, pas le jeu.** Trois sondes successives l'ont
établi, et deux de mes hypothèses sont tombées en route (c'est pour ça qu'elles sont notées) :

- le bûcheron a bien une route — la piste « placement » était fausse ;
- il était **endormi** : le triage alimentaire (`food < pop × 2`) repose le bûcheron et la carrière,
  et **rien ne les réveille jamais**. Le triage ne fait que reposer ;
- les ateliers, eux, dorment pour une autre raison connue depuis Step085 : la bande d'eau
  (`water < pop`) les éteint, et à production égale à la consommation le stock ne remonte jamais à
  `pop × 2`. Résultat : **0 bois, 0 planche, 0 outil**, pour toute la partie.

Ce sont deux **postures du gouverneur**, pas des règles du jeu. Le banc ne les réécrit donc pas :
la queue de l'âge 3 nomme l'action qu'un joueur ferait — ouvrir l'industrie — et l'applique
**identiquement aux deux lignes**, pour mesurer le prix d'une marche et non la politique de repos.

**Et à empreinte fixe, l'échelle décide de l'âge.** Avec 14 maisons pour toujours, la ligne nue
reste en **âge 2** : la porte demande 20 places et 14 maisons nues n'en font que 14. La même
empreinte, mais améliorée, entre en âge 3 et y achète une maison de niveau 3. C'est le seul cas où
l'échelle change la partie au lieu de la ralentir, et il est net.

La raison est arithmétique et vérifiable dans le contenu : une carrière rend 2 pierre/tick, donc une
marche à 4 pierre coûte deux ticks de carrière ; un atelier rend 2 planches/tick, donc une maison à
1 planche coûte un demi-tick. L'échelle n'est avantageuse que si la parcelle, elle, coûte quelque
chose — aujourd'hui elle ne coûte qu'un demi-tick et une cellule libre, et la carte en a.

## 5. La question, pour toi (je ne la tranche pas)

L'échelle est un **remède au manque de terrain**, et le jeu livré n'a pas de manque de terrain : ni
plafond de maisons, ni prix du sol. Trois directions possibles, aucune n'est prise :

1. **la laisser telle quelle** : elle existe, elle marche, elle est un choix de joueur qui préfère
   économiser une planche et une cellule (cas des colonies serrées) ;
2. **rendre le terrain rare** : plafond de résidences par âge, ou prix du sol, ce qui donnerait à
   l'échelle sa raison d'être — mais c'est une règle nouvelle ;
3. **changer le prix de la marche** (moins de pierre, ou de la pierre *et* autre chose) — c'est ton
   appel, et Step104 a déjà fixé « pas de planches » pour une bonne raison ;
4. **ouvrir l'industrie plus tôt** : la marche 3 n'a besoin d'aucun déblocage — il suffit qu'un
   atelier tourne. Mais aujourd'hui le gouverneur l'éteint pour toujours ; si tu veux que le joueur
   voie l'échelle en jeu, la question devient « pourquoi l'industrie dort-elle ? », et c'est une
   décision de posture, pas de prix.

Tant que ce n'est pas tranché, le gouverneur joue **sans** l'échelle (`never`), comme avant : les
gardes décrivent toujours la colonie livrée.

## 6. Vérifications exécutées

- `tsc --noEmit` : propre. `eslint .` : propre.
- `vitest run` : **261 passés, 3 ignorés** (42 fichiers) — le nouveau garde
  `raises houses when it is short of slots (Step106)` tient : au moins une maison au-dessus du
  niveau 1, plus de colons que de maisons sur la ligne de croissance, sauvegarde relue identique.
- `audit-vacuity` : 50 fichiers, 280 déclarations, 0 constat.
- Le banc est ignoré sans `MEASURE_LADDER=1`, comme `MEASURE_SCALE` et `MEASURE_THROUGHPUT`.

## 7. Ce que ce pas ne change pas, et ce qu'il laisse ouvert

- **Aucun prix, aucune règle, aucun format de sauvegarde, aucun réglage de rendu** n'a bougé.
- La **troisième marche est mesurée et achetée** (paires « âge 3 » ci-dessus) : 6 pierre + 2 outils,
  première maison de niveau 3 au tick 1 503. La *loi* du niveau 3 était déjà couverte par
  `tests/residence-levels.test.ts` ; c'est maintenant l'**économie** qui est suivie de bout en bout.
- **Ce qui reste ouvert n'est plus un prix** : c'est la posture d'industrie du gouverneur (triage
  alimentaire qui endort le bûcheron sans jamais le réveiller, bande d'eau qui éteint les ateliers —
  Step085). Le banc la contourne explicitement au lieu de la réécrire, et les gardes de Step085 n'ont
  pas bougé d'un tick.
- Le banc garde la carte 16×16 : sur la 24×24 livrée, le gouverneur laisse bûcheron et carrière hors
  de l'ordre d'embauche (mesuré), ce qui est un sujet de harnais à part.
- Les planches qui s'accumulent (1 529 dans l'ouverture avec échelle) sont le surplus déjà connu de
  D4, pas un effet de ce pas.
