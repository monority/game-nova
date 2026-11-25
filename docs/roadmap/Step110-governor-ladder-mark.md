# Step110 — La note compte le dernier palier, pas la population

Statut : implémenté, committé localement (harnais seul — aucun code de jeu).
Date : 25 novembre 2026.
Voir : `Step109-governor-stricter-targets.md` (la note saturable), `Step106-governor-residence-ladder.md`
(ce que l'échelle coûte), `../rebalance/v0.1/decisions/D5-endgame.md` (la destination, ouverte).

## 1. Audit — ce que la note disait

Le harnais juge une partie avec huit lignes (`tests/selfplay.objectives.ts`). Deux d'entre elles
parlaient de la population :

| Ligne | Poids | Cible | Ce qu'elle mesurait |
|---|---|---|---|
| `people` | 0,20 | 24 colons | le nombre de corps |
| `home` | 0,14 | 24 places | le nombre de lits |

Step109 a montré les deux défauts, avec des chiffres :

- **La cible est arbitraire.** À 24, la note cesse de payer : une colonie de 39 colons classée
  neuvième, et le seul chiffre qui déplace le classement est celui-là. Aucune règle du jeu ne dit 24.
- **La ligne rémunère le chemin le moins intéressant.** Un corps coûte 1 planche (une maison neuve) ;
  monter une maison coûte 4 puis 6 pierre + 2 outils. Compter les corps pousse donc à l'étalement, et
  ne dit rien sur la qualité du logement — alors que le code appelle déjà les paliers « la colonne
  vertébrale de la colonie ».

## 2. Observations — ce que le propriétaire a nommé

Le propriétaire a nommé son genre : **Kingdoms Reborn** d'abord, puis Anno, Factorio, The Crust. Dans
ces jeux, la population est un **moyen** ; le but est un palier : des logements montés, des besoins
tenus, une chaîne qui tourne. Un palier supérieur y **demande plus** (biens) et **rapporte plus**
(impôt).

Nova possède déjà l'échelle (trois paliers payés en pierre puis en outils), la péremption, et un impôt
par habitant. Ce qui manque n'est pas la mesure, c'est la règle — et c'est une décision de design, pas
un pas de harnais.

## 3. Décision

**La ligne `people` est remplacée par `ladder` : les lits des maisons au dernier palier.**

- `LADDER_GOAL = 18` — six maisons à trois lits, volontairement **sous** la porte d'âge 3 (20 places) :
  une cible qu'une colonie encore petite peut atteindre.
- `home` (les places, 0,14) reste : se loger est un besoin, monter est un choix. Sprawler aide encore
  la note, mais ne remplit plus la ligne du but.
- Les besoins ne sont **pas** multipliés dans la ligne : `feed` et `drink` les notent. Replier deux
  portes dans un seul chiffre cacherait laquelle a échoué, et le détail par ligne est tout l'intérêt
  de la note.
- Aucun prix, aucune règle, aucun autre poids n'a bougé.

## 4. Implémentation

- `tests/selfplay.objectives.ts` : `bedsAtTopLevel()` lit `RESIDENCE_LEVELS` (`maxResidenceLevel`,
  `residenceLevelDefinition`) — jamais une copie d'un chiffre de contenu.
- `tests/learn-governor.test.ts` : la ligne `top rung` apparaît dans le classement, et le jeu de
  cibles dures (`STRICTER`) passe de `people: 36` à `ladder: 27` (neuf maisons au sommet).
- Gardes : `tests/residence-levels.test.ts` épingle la ligne (niveau 2 → 0, niveau 3 → 3) — sans quoi
  une ligne toujours à zéro serait indiscernable de « personne ne monte » ; `tests/selfplay.test.ts`
  épingle que les deux lignes du banc lisent 0, c'est-à-dire que le résultat ci-dessous est un fait
  mesuré et non une ligne cassée.

## 5. Résultat mesuré — le dernier palier n'est atteint par personne

75 parties (25 postures × 3 cartes, 2 400 ticks) :

- **`top rung` vaut 0 sur les 25 postures et sur les 3 cartes.** La nouvelle ligne ne départage donc
  rien aujourd'hui ; elle retire 0,200 à tout le monde.
- **Pourquoi** : `upgradeCheapestResidence` monte d'abord la maison la plus basse (largeur d'abord).
  Avec une dizaine de maisons, `houses:prefer` finit à **37-39 places** — toutes de **niveau 2** —
  sans un seul niveau 3 ; et quatre postures `prefer` finissent avec **0 outil**, donc la marche à
  outils ne peut même pas être payée.
- **Classement sous la nouvelle note** : 1) 0,755 `ws:shipped get:managed houses:never order:foodFirst`
  (pire carte `far` 0,664) ; 2) 0,729 `ws:managed get:managed houses:never order:shipped` ;
  3) 0,713 `ws:shipped get:shipped houses:never order:foodFirst`. La ligne livrée tombe à **0,552,
  21ᵉ sur 25** ; renotée en cibles dures, elle est **25ᵉ (0,419)**.
- **Conséquence de lecture** : le maximum atteignable vaut 0,800, plafonné par une ligne que personne
  ne gagne. Ce n'est pas un défaut de mesure : c'est la confirmation, par la mesure inverse, de ce que
  Step106 avait chiffré (l'échelle coûte) et de ce que Step109 avait déduit (la cible à 24 arrêtait de
  payer). Monter les maisons n'est aujourd'hui **pas** un but atteignable, donc pas un but.

## 6. Ce que ce pas ne change pas, et ce qu'il laisse ouvert

- **Aucun code de jeu, aucun prix, aucun contenu, aucune cible du jeu.** Le pas entier vit dans
  `tests/`.
- **Ouvert 1 (harnais)** : le joueur scripté monte-t-il une maison **en profondeur** (finir un niveau 3)
  au lieu de largeur ? C'est un petit changement de politique dans le banc, et c'est la seule façon de
  savoir ce que la ligne `ladder` vaut une fois qu'elle est jouable.
- **Ouvert 2 (jeu — décision du propriétaire)** : les trois chiffres proposés, aucun n'est appliqué :
  impôt par palier (1 / 2 / 3), besoin du niveau 3 (un outil d'entretien ?), et la cible elle-même
  (18, 27, autre).
- **Ouvert 3** : sans la règle « un palier supérieur rapporte plus », rien ne justifie de monter, et
  la ligne `ladder` restera une ligne perdue à zéro. C'est un choix de design, pas un réglage.

## 7. Validation

Commandes réellement exécutées :

- `node node_modules/vitest/vitest.mjs run` → **264 passés, 4 ignorés (43 fichiers)** (dont un test
  neuf sur la ligne `ladder`).
- `./node_modules/.bin/tsc --noEmit` → silence.
- `./node_modules/.bin/eslint .` → silence.
- `LEARN_GOVERNOR=1 node node_modules/vitest/vitest.mjs run tests/learn-governor.test.ts` →
  75 parties, ~60 s, classement + bloc de marge reproduits ci-dessus.
