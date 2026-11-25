# Step109 — que valent les cibles ? le banc renote les mêmes parties

**Date :** 2026-11-25 · **Nature :** mesure seule (aucune cible livrée ne bouge, aucune règle, aucun
prix) · **Décision propriétaire :** « ok next ».

## 1. Le trou

Step108 a fini sur un constat gênant : la meilleure posture marque **1,000** sur deux cartes sur
trois. Une note parfaite peut vouloir dire deux choses opposées :

- les cibles sont trop basses, la colonie les dépasse de loin ;
- ou la colonie les atteint juste, et 1,000 est un plafond honnête.

Impossible de trancher sans regarder **de combien** chaque cible est dépassée. Et impossible de
savoir ce que ferait une cible plus dure sans pouvoir renoter une partie déjà jouée — c'est ce que
ce pas ajoute, avant toute décision sur les chiffres.

## 2. Ce qui a été ajouté

### 2.1 Des cibles en paramètre, jamais en défaut

`scoreGame(state, goals?)` accepte désormais un `GoalOverrides` : un dictionnaire
`id → cible`. Absent, chaque objectif garde sa cible déclarée ; vide, la note est identique au
digit près. Les cibles livrées, les poids, les objectifs et l'absence d'argent ne bougent pas.

### 2.2 Deux tableaux de plus dans le banc

Le banc garde maintenant l'état final de chaque partie et le renote **sans rejouer une seule
partie** :

- un **classement « cibles plus dures »** : mêmes 75 parties, cibles
  `feed 8` (au lieu de 5), `drink 3` (2), `people 36` (24), `home 36` (24), `techs 8` (5),
  `tools 12` (8), industrie inchangée à 6 (c'est le plafond du plafond d'ateliers) ;
- la **marge** de la meilleure posture, objectif par objectif, sur chaque carte :
  `valeur / cible`, où 1,00 veut dire « juste atteint ».

Ce jeu de cibles est un **quoi-si** nommé dans le banc, pas une proposition.

## 3. Mesures

### 3.1 La marge réelle de la meilleure posture (Step108)

| Carte | feed | drink | people | home | age | techs | tools | industry |
|---|---|---|---|---|---|---|---|---|
| base | 1,03 | 1,71 | 1,00 | 1,00 | 1,00 | 1,60 | 1,88 | 1,00 |
| mirror | 1,01 | 1,79 | 1,00 | 1,00 | 1,00 | 1,60 | 1,38 | 1,00 |
| far | **0,34** | 1,67 | 1,00 | 1,00 | 1,00 | 1,60 | 0,88 | 0,83 |

### 3.2 Le classement avec des cibles plus dures

Moyenne sur trois cartes :

| Rang | Moyenne | Posture | pire carte | rang en cibles livrées |
|---|---|---|---|---|
| 1 | **0,801** | `ws:s get:m houses:prefer foodFirst` | 0,710 (`far`) | 9 |
| 2 | 0,801 | `ws:m get:m houses:prefer foodFirst` | 0,710 (`far`) | 10 |
| 3 | 0,783 | `ws:s get:m houses:never foodFirst` | 0,710 (`far`) | **1** |
| 4 | 0,765 | `ws:s get:s houses:prefer foodFirst` | 0,602 (`far`) | 16 |
| 5 | 0,765 | `ws:m get:s houses:prefer foodFirst` | 0,602 (`far`) | 17 |
| 6 | 0,752 | `ws:s get:m houses:prefer shipped` | 0,710 (`far`) | 11 |
| 7 | 0,749 | `ws:s get:m houses:prefer industryFirst` | 0,710 (`far`) | 18 |
| 8 | 0,747 | `ws:s get:s houses:never foodFirst` | 0,602 (`far`) | 3 |
| 9 | 0,746 | `ws:m get:m houses:prefer shipped` | 0,710 (`far`) | 19 |
| 10 | 0,745 | `ws:m get:m houses:never shipped` | 0,710 (`far`) | 2 |
| **25 / 25** | **0,552** | **la ligne livrée** | — | 21 |

`foodFirst` occupe les cinq premiers rangs dans les deux jeux de cibles : **l'ordre reste le fait
solide**. Ce qui change, c'est l'échelle des maisons.

## 4. Ce que ça dit

**Les cibles ne sont pas trop basses : elles sont juste atteintes.** Trois objectifs sur huit ont de
la marge (`drink` 1,7 · `techs` 1,6 · `tools` 1,4-1,9) ; cinq sont à **1,00 exactement** (nourriture,
colons, logement, âge, industrie). Le 1,000 de Step108 n'est donc pas un score écrasé : c'est une
partie qui franchit chaque porte au bon moment. Durcir `feed`, `techs` ou `tools` ne changerait
presque rien au classement, puisque ces lignes ont déjà de la marge.

**La seule cible qui déplace le classement est `people` / `home`.** À 24, la note **cesse de payer**
au-delà : une colonie de 24 et une de 39 marquent pareil sur ces deux lignes (poids 0,34 à elles
deux). Résultat : `houses:prefer`, qui produit 37-39 colons mais rate un peu la nourriture, était
pénalisée sur `feed` sans être payée sur `people`. Avec les cibles à 36, elle **passe première**
(0,801 contre 0,783) — et la marche de pierre redevient une bonne idée, ce qui contredit la
conclusion de Step106 pour la deuxième fois (elle était déjà ordre-dépendante en Step108).

**Le plafond de la note est un choix déguisé en mesure.** Tant que `people` vaut 24, « faire grandir
la colonie » — le poids le plus lourd, 0,20 — s'arrête de compter à la moitié de ce que le jeu
permet. C'est exactement le genre de chiffre qui ne se tranche pas depuis un banc.

**La carte `far` est la seule vraiment difficile** : 0,34 de la nourriture et 0,83 de l'industrie y
sont manquées quel que soit l'ordre. Les moyennes des tableaux sont tirées vers le bas par cette
carte, pas par les postures.

**L'écart au joueur livré se creuse** : 0,752 → 0,955 (0,20 d'écart) en cibles livrées, 0,552 → 0,801
(0,25) en cibles dures. Le joueur livré passe du **21ᵉ rang sur 25** au **dernier** : les cibles dures ne
récompensent aucune de ses forces.

## 5. Les questions, pour toi (je ne les tranche pas)

1. **`people` et `home` à 36 plutôt que 24 ?** C'est le seul changement qui déplace le classement, et
   il ferait de la croissance la vraie mesure. Effet de bord : la ligne livrée perd 0,20 de note, et
   les postures à 37-39 colons deviennent les favorites. Le chiffre 36 sort du jeu (il est atteint
   par une posture existante), pas d'une intuition.
2. **Faut-il garder l'industrie à 6 ?** 6 est le maximum que le plafond d'ateliers permet (1 camp +
   1 carrière + 4 ateliers) : la cible est déjà « tout ce qui est possible ». Aucun changement
   proposé.
3. **`drink` 2 → 3 ?** De la marge existe (1,7) mais aucune posture ne se distingue dessus ; sans
   effet mesuré, autant ne pas bouger.
4. **Le joueur livré** reste-t-il la référence ? Elle est dernière des deux classements.

## 6. Vérifications exécutées

- `tsc --noEmit` : propre. `eslint .` : propre.
- `vitest run` : **263 passés, 4 ignorés** (43 fichiers) — le garde de Step108 vérifie maintenant
  aussi qu'une cible passée en paramètre ne déplace **que sa propre ligne** (`people: 48` baisse la
  note, les sept autres lignes restent identiques au champ près).
- `audit-vacuity` : 51 fichiers, 283 déclarations, 0 constat.
- Banc complet relancé : `LEARN_GOVERNOR=1 …` → 75 parties, ~60 s, deux classements et la marge.

## 7. Ce que ce pas ne change pas

- **Aucune cible livrée, aucun poids, aucun objectif, aucune règle, aucun prix, aucune sauvegarde.**
  `scoreGame(state)` sans second argument rend exactement la note de Step107.
- Le banc reste opt-in ; le jeu ne lit rien de tout cela.
- Les 24 postures, les trois cartes et les 2 400 ticks sont ceux de Step107-108 : ce pas ne mesure
  que l'effet des cibles, à parties constantes.

## 8. Note datée (2026-11-25, Step110) — la ligne `people` n'existe plus

Step110 a remplacé la ligne `people` par `ladder` (les lits des maisons au dernier palier, cible 18),
parce que la cible de 24 était le seul chiffre qui déplaçait le classement sans qu'aucune règle du jeu
ne le justifie. Les tableaux de ce rapport restent les mesures de l'époque — cibles livrées et cibles
dures telles qu'elles étaient alors — mais deux choses ont bougé depuis :

- le jeu de cibles dures `STRICTER` porte désormais `ladder: 27` au lieu de `people: 36` ;
- la garde de la surcharge de cible passe par `home: 48`, ligne que la colonie livrée sature, au lieu
de `people: 48` (une ligne à 0 dans l'état mesuré ne pourrait pas bouger d'un chiffre).

Ce que ce pas-ci avait démontré reste vrai et c'est ce que Step110 a utilisé : à 24, la note cesse de
payer la population.
