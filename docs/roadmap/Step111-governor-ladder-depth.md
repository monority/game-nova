# Step111 — Le dernier palier est-il atteignable ? (la pierre, pas l'ordre)

Statut : mesuré, committé localement (harnais seul — aucun code de jeu, aucun prix, aucune cible).
Date : 26 novembre 2026.
Voir : `Step110-governor-ladder-mark.md` (la ligne du but), `Step106-governor-residence-ladder.md`
(ce que l'échelle coûte), `Step104-residence-levels.md` (les trois paliers et la carte à 360 pierre).

## 1. La question

Step110 a remplacé la note de population par **les lits des maisons au dernier palier** (`ladder`,
cible 18) et mesuré le résultat : **0 sur 25 postures et 3 cartes**. Une ligne que personne ne
remplit ne départage rien — elle retire 0,200 à tout le monde et rend le classement muet sur ce
qu'on vient d'appeler « gagner ».

L'explication avancée alors était dans le harnais : `upgradeCheapestResidence` monte **la maison la
plus basse d'abord**, donc la pierre s'étale et la colonie finit avec 37-39 places toutes de
niveau 2. D'où la question de ce pas, une seule, et la plus petite possible :

> **Le dernier palier est-il atteignable en jouant bien, ou est-il hors de portée quoi que fasse le joueur ?**

## 2. Ce qui a été ajouté

| Élément | Fichier | Rôle |
|---|---|---|
| politique `depth` | `tests/selfplay.governor.ts` | `upgradeCheapestResidence(state, depth)` trie les maisons **de la plus haute à la plus basse** : une maison va au bout avant que la suivante commence |
| banc `measure-ladder-depth` | `tests/measure-ladder-depth.test.ts` | opt-in (`MEASURE_DEPTH=1`), 2 400 ticks, 3 cartes, 18 parties + un second essai sur la pierre |
| garde | `tests/residence-levels.test.ts` | épingle que `depth` choisit la maison la plus haute et l'ordre par défaut la plus basse — sans quoi le banc aurait mesuré deux fois la même politique (c'est exactement ce que son premier passage a dit) |

Aucune règle de jeu n'est touchée : `src/` ne connaît pas `depth`, le gouverneur livré joue toujours
`never`, et aucune cible n'a bougé.

## 3. Premier résultat — un défaut de carte, pas une réponse

Le premier passage donne des colonnes **identiques au bit près** (`prefer` et `depth`), avec
`L1 0 · L2 48 · L3 0` et **pierre 0** au bout de 2 400 ticks, 9 346 pièces dormantes en caisse.

La raison : les cartes du banc héritaient du dépôt unique de **60 pierre** du self-play. Quatorze
marches à 4 pierre et il n'y a plus rien — le même piège que Step106 avait noté. Le banc mesure donc
désormais sur les **360 pierre du jeu livré** (trois dépôts de 120). C'est une correction de carte,
pas de conclusion.

## 4. Résultat mesuré (360 pierre, la carte du jeu livré)

18 parties (3 postures × 2 ordres × 3 cartes) :

| Ordre | Mark moyen | Meilleure carte | Pire carte | Sommet |
|---|---|---|---|---|
| `prefer` `ws:shipped get:managed order:foodFirst` | 0,704 | `far` 0,712 | `mirror` 0,697 | **0/18** |
| `depth` — même posture | 0,704 | idem | idem | **0/18** |
| `prefer` `ws:managed get:managed order:shipped` | 0,515 | `mirror` 0,719 | `base`/`far` 0,412 | 0/18 |
| `depth` — même posture | 0,515 | idem | idem | 0/18 |

**Aucune des 18 parties ne pose une seule maison au dernier palier, et l'ordre n'y change rien.**

Le compteur de porte explique pourquoi. Sur les ticks où le groupe logement se déclenche (toutes les
places prises), la maison la plus haute est bloquée par :

| Posture (carte `base`) | Ticks avec toutes les places prises | Porte |
|---|---|---|
| `ws:shipped get:managed foodFirst` | 2 387 | **pierre insuffisante 2 270** · âge trop bas 116 · achetable 1 |
| `ws:managed get:managed` | 349 | **pierre insuffisante 331** · âge trop bas 17 · achetable 1 |
| `ws:shipped get:shipped foodFirst` | 2 375 | **pierre insuffisante 2 280** · âge trop bas 94 · achetable 1 |

## 5. La bonne question était « combien de pierre ? »

Même posture, même carte, seule la quantité de pierre change :

| Pierre | Ordre | Mark | Sommet | Places | Outils | Pierre restante | Pop | Premier palier 3 |
|---|---|---|---|---|---|---|---|---|
| 360 (livrée) | `prefer` / `depth` | 0,704 | **0/18** | L1 0 · L2 48 · L3 0 | 5 | **0** | 48 | **jamais** |
| 600 | `prefer` / `depth` | **0,923** | **36/18** | L1 0 · L2 24 · L3 36 | 6 | 0 | 60 | t471 |
| 900 | `prefer` / `depth` | 0,927 | 72/18 | L1 0 · L2 0 · L3 72 | 6 | 28 | 72 | t471 |

Trois faits, dans cet ordre :

1. **Le sommet n'est pas hors de portée : il est inabordable à 360 pierre.** À 600, douze maisons y
   montent (36 lits) et la cible de 18 est largement passée ; la note saute de **0,704 à 0,923**.
2. **La colonie ne thésaurise pas la pierre, elle la dépense dès qu'elle atteint 4.** La marche à
   pierre coûte 4 et arrive au premier tick où c'est payable ; le dernier palier coûte 6 + 2 outils et
   n'est jamais pris en une seule fois. 360 pierre = 24 marches à 4 (48 places, tout le quartier au
   niveau 2) et zéro marche à 6.
3. **L'ordre ne compte pas, et on sait pourquoi.** Dès que tout le quartier est au niveau 2, les deux
   tris désignent la même maison : `depth` et `prefer` convergent. Avant ce point, `depth` retombe sur
   une maison de niveau 1 parce que la marche à outils est bloquée (pierre < 6 ou outils < 2). Le
   premier palier 3 tombe donc au même tick (t471) dans les deux ordres dès que la pierre le permet.

## 6. Ce que cela change pour la note

La ligne `ladder` reste juste, mais elle mesure aujourd'hui **la générosité de la carte**, pas la
qualité du joueur : à 360 pierre elle vaut 0 pour tout le monde, à 600 elle vaut 36 pour tout le monde.
Tant que personne ne peut la remplir, elle ne départage rien et coûte 0,200 à chaque posture.

Deux lectures possibles, à trancher par le propriétaire — je n'en applique aucune :

- **La carte est le levier.** Le jeu livré donne déjà 360 (Step104 l'a fait passer de 200 à 360 pour
  cette raison). Le mesuré dit où est le seuil : il faut **~600 pierre** pour que le sommet apparaisse
  dans les 2 400 ticks, soit 60 places de plus qu'aujourd'hui.
- **La règle est le levier.** Un palier supérieur doit rapporter plus qu'il ne coûte (Kingdoms Reborn) :
  impôt par palier 1/2/3, et/ou un entretien du niveau 3. Aujourd'hui l'impôt est plat
  (`taxesPerTick` = 1 pièce par habitant), donc monter ne rapporte rien et la seule raison de monter
  est le manque de terre — que le jeu ne rationne pas.

Ces deux chiffres (impôt par palier, entretien en outils) restent les décisions ouvertes de Step110
§6, avec la cible elle-même (18, 27, autre).

## 7. Validation

- `node node_modules/vitest/vitest.mjs run` : **265 passés, 6 ignorés (44 fichiers)** — +1 garde
  (`depth` choisit la plus haute) et le nouveau banc opt-in (2 tests ignorés sans `MEASURE_DEPTH=1`).
- `tsc --noEmit` : OK. `eslint .` : OK.
- Banc : `MEASURE_DEPTH=1 node node_modules/vitest/vitest.mjs run tests/measure-ladder-depth.test.ts`
  (~30 s, 18 + 6 parties).
- Arbre propre après commit ; rien n'est poussé.

## 8. Ouvert, pour le propriétaire

1. **La pierre de la carte** : rester à 360 (le sommet reste hors d'atteinte du gouverneur), monter
   vers 600 (le sommet apparaît, la note monte à 0,92), ou rationner la terre pour que monter soit un
   choix et non un accident.
2. **L'impôt par palier** (1/2/3 ?) et **l'entretien du niveau 3** (ex. 1 outil tous les 20 ticks ?) —
   les deux règles qui feraient « rapporter plus » à ce qui coûte plus.
3. **La cible** : 18 (six maisons), 27 (neuf), ou autre, une fois que le sommet est atteignable.
