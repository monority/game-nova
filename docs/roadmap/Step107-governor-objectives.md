# Step107 — le gouverneur a des objectifs, et il apprend

**Date :** 2026-11-25 · **Nature :** mesure et harnais (aucune règle, aucun prix, aucune sauvegarde
touchés) · **Décision propriétaire :** « ok oui apprenons au gouverneur. Créons un système pour faire
apprendre à l'IA comment jouer / quels sont les objectifs ».

## 1. Le trou

Step106 a montré qu'un gouverneur qui joue mal n'était pas visible : il endormait son industrie et
finissait une partie entière sans bois, sans planche, sans outil. Rien dans le code ne disait ce
qu'une **bonne** partie est. Les objectifs existaient, mais sous forme de commentaires au-dessus
d'une liste d'achats : « banc à 400 avant les techs », « urgence nourriture seulement sur déficit
structurel ». Un commentaire ne se mesure pas, donc deux postures ne se comparaient pas, et la
moins bonne des deux pouvait rester en place indéfiniment.

## 2. Ce qui a été ajouté

### 2.1 Des objectifs écrits, et une note

`tests/selfplay.objectives.ts` déclare huit objectifs, chacun avec une cible et un poids. La note
d'une partie est la somme pondérée des progrès, entre 0 et 1, avec le détail ligne par ligne.

| Objectif | Cible | Poids | Pourquoi cette cible |
|---|---|---|---|
| `feed` | 5 ticks de nourriture | 0,18 | la réserve de la doctrine Step068 |
| `drink` | 2 ticks d'eau | 0,10 | la marge qui évite la pression |
| `people` | 24 colons | 0,20 | la croissance de l'âge 2 |
| `home` | 24 places | 0,14 | la porte de l'âge 3 en demande 20 |
| `age` | âge 3 | 0,16 | traverser les âges est le but du jeu |
| `techs` | 5 technologies | 0,10 | la porte de l'âge 2 |
| `tools` | 8 outils | 0,06 | la marche de niveau 3 (Step104) |
| `industry` | 6 bâtiments industriels actifs | 0,06 | sans industrie, pas d'outils |

L'argent est **volontairement absent** : c'est un moyen (le gouverneur épargne pour les techs), pas
un but. Les cibles sont les portes du jeu lui-même quand il y en a une, pour que la note note le
joueur avec la même loi que le jeu.

### 2.2 Des postures que le gouverneur peut essayer

`playGame` accepte un `GovernorTuning` (dernier paramètre, défaut = le joueur livré au caractère
près) :

| Champ | `shipped` (défaut) | variante |
|---|---|---|
| `workshops` | repos sous `water < pop`, réveil seulement au-dessus de `water > pop * 2` | `managed` : réveille aussi quand la chaîne manque de bois, de planches ou d'outils |
| `getters` | repose bûcheron/carrière sous le plancher de triage et **ne les réveille jamais** | `managed` : ne les repose que sur un déficit **structurel** (production < consommation), et les rallume ensuite |
| `advance` | âge 1 → 2 une seule fois | `opportunist` : avance dès que la porte suivante s'ouvre, et s'arrête à l'âge 3 |

Les trois défauts sont inchangés : aucune garde existante ne bouge d'un tick.

### 2.3 Un banc qui essaie, note et classe

`tests/learn-governor.test.ts`, opt-in (`LEARN_GOVERNOR=1`) : 2 × 2 × 2 postures + la ligne livrée
en référence, 2 400 ticks, âge opportuniste, et la politique de résidence (`never` / `prefer`) dans
l'essai. L'espace est fini et petit, donc l'énumération **est** la recherche complète : pas de
hasard, pas de réglage de méta-heuristique, et le même résultat à chaque exécution.

Deuxième passe (voir §8) : chaque posture joue **trois cartes** de même taille mais de graines et de
distances de gisement différentes, et chaque partie est notée **deux fois** (mi-parcours à 1 200
ticks, puis à 2 400) pour qu'un effondrement tardif ne se cache pas derrière le reste.

## 3. Mesures

`LEARN_GOVERNOR=1 node node_modules/vitest/vitest.mjs run tests/learn-governor.test.ts` (~26 s) :

| Rang | Note moyenne | pire carte | Posture | pop | âge | places | outils | industrie |
|---|---|---|---|---|---|---|---|---|
| 1 | **0,929** | 0,864 (`far`) | ateliers `managed`, récolteurs `managed`, maisons `never` | 24 | 3 | 24 | 15 | 6 |
| 2 | 0,897 | 0,864 (`far`) | ateliers `shipped`, récolteurs `managed`, maisons `never` | 24 | 3 | 24 | 3 | 6 |
| 3 | 0,884 | 0,732 (`far`) | ateliers `managed`, récolteurs `shipped`, maisons `never` | 24 | 3 | 24 | 15 | 6 |
| 4 | 0,853 | 0,732 (`far`) | ateliers `shipped`, récolteurs `shipped`, maisons `never` | 24 | 3 | 24 | 3 | 6 |
| 5 | 0,841 | 0,829 (`mirror`) | ateliers `shipped`, récolteurs `managed`, maisons `prefer` | 39 | 3 | 39 | 6 | 6 |
| 6 | 0,831 | 0,814 (`mirror`) | ateliers `managed`, récolteurs `managed`, maisons `prefer` | 39 | 3 | 39 | 4 | 6 |
| 7 | 0,752 | 0,731 (`mirror`) | **ligne livrée** (tous `shipped`, maisons `never`) | 24 | 2 | 24 | 0 | 2 |
| 8 | 0,707 | 0,694 (`mirror`) | ateliers `shipped`, récolteurs `shipped`, maisons `prefer` | 38 | 3 | 39 | 0 | 4 |
| 9 | 0,707 | 0,694 (`mirror`) | ateliers `managed`, récolteurs `shipped`, maisons `prefer` | 38 | 3 | 39 | 0 | 4 |

Détail par carte (`base` / `mirror` / `far`) :

| Posture | base | mirror | far |
|---|---|---|---|
| `ws:m get:m never` | 0,963 | 0,959 | 0,864 |
| `ws:s get:m never` | 0,957 | 0,870 | 0,864 |
| `ws:m get:s never` | 0,963 | 0,959 | 0,732 |
| `ws:s get:s never` | 0,957 | 0,870 | 0,732 |
| `ws:m get:m prefer` | 0,814 | 0,814 | 0,864 |
| `ws:s get:m prefer` | 0,829 | 0,829 | 0,864 |
| ligne livrée | 0,731 | 0,731 | 0,794 |
| `ws:m get:s prefer` | 0,694 | 0,694 | 0,732 |
| `ws:s get:s prefer` | 0,694 | 0,694 | 0,732 |

## 4. Ce que ça dit

**Réveiller l'industrie est le seul gain net : 0,731 → 0,963.** La ligne livrée finit en âge 2 avec
**0 outil** et **2 bâtiments industriels sur 6** ; la variante `managed` finit en âge 3 avec 15
outils et l'industrie complète. Ce que la note perd encore sur la meilleure ligne tient en une
ligne : `drink` 1,3 tick sur 2 (−0,038). C'est exactement le diagnostic de Step106, maintenant
chiffré et reproductible.

**Le réveil des récolteurs ne paie que là où il y a quelque chose à réveiller.** Sur `base` et
`mirror`, `getters: "managed"` ne change **rien** (0,957 = 0,957, 0,870 = 0,870) : le triage ne
repose jamais les récolteurs, donc la règle n'a pas de prise. Sur `far` (bois et pierre aux coins
éloignés), il fait **0,732 → 0,864** avec les deux postures d'atelier. La version à une seule carte
de ce rapport concluait « sans effet » ; c'était vrai de `base`, pas du jeu. Voir §8.

**L'échelle des maisons coûte de la note.** Les trois dernières lignes montrent 38-39 colons — plus
que les 24 de la meilleure — mais une réserve de nourriture tombée à **0 tick** : la pierre partie
dans les marches n'a plus payé les fermes. C'est la conclusion de Step106 (la pierre est la ressource
rare) vue par la note : 0,694-0,864 contre 0,963. Le score ne dit pas que l'échelle est mauvaise ; il
dit que dans **ces** parties, à ce prix, elle n'est pas rentable.

**Deux choses trouvées en chemin, et laissées telles quelles :**

- `advanceAge` n'a pas de plafond : un gouverneur qui avance dès qu'il peut est monté en **âge 4**,
  un âge que le contenu ne décrit pas. Le harnais s'arrête à 3 (`state.age < 3`) ; c'est une
  question de règle, pas de harnais, et elle reste ouverte.
- la sauvegarde ne garde pas `restingWorkplaces`, **par conception** (module outils : recalculé
  chaque tick, le chargeur repart vide, `wear.test.ts` le pin). Aucune partie gouvernée n'avançait
  d'âge un tick où un atelier se reposait faute d'outils — parce qu'il n'y avait pas d'outils. La
  comparaison de sauvegarde du gouverneur vide donc ce seul champ, et rien d'autre : une vraie perte
  échoue toujours.

## 5. La question, pour toi (je ne la tranche pas)

1. **Quels poids ?** Ils sont un jugement sur ce qu'est une bonne partie, pas une règle. Si « faire
   des colons » compte plus que « traverser les âges », l'ordre change et la meilleure posture peut
   changer avec lui. Je les ai posés au plus près des portes du jeu.
2. **Faut-il que le joueur livré réveille son industrie ?** Aujourd'hui non : `shipped` reste le
   défaut, et le harnais garde son ancienne référence. Passer `managed` par défaut est une décision
   de posture de jeu, pas de prix — elle déplacerait des pins de Step085.
3. **Le plafond d'âge.** Faut-il que `advanceAge` refuse d'aller au-delà de l'âge 3 ?

## 6. Vérifications exécutées

- `tsc --noEmit` : propre. `eslint .` : propre.
- `vitest run` : **262 passés, 4 ignorés** (43 fichiers), inchangé par la seconde passe (même
  fichier, même nombre de tests) — le nouveau garde
  `marks a managed industry above the shipped one (Step107)` joue 2 × 2 400 ticks, vérifie que les
  poids font bien 1, que la posture `managed` note plus haut et qu'elle produit plus d'outils.
- `audit-vacuity` : 51 fichiers, 282 déclarations, 0 constat.
- Le banc est ignoré sans `LEARN_GOVERNOR=1`, comme `MEASURE_LADDER` et `MEASURE_SCALE`.

## 7. Ce que ce pas ne change pas

- **Aucun prix, aucune règle, aucun format de sauvegarde, aucun rendu.** Les trois nouveaux réglages
  sont opt-in, et le défaut reproduit le joueur livré au tick près (les gardes Step085 et Step106
  passent inchangées).
- Le gouverneur livré continue de jouer `never` sur l'échelle et `shipped` sur l'industrie.
- Le banc garde des cartes 16×16 ; la carte 24×24 livrée n'est pas mesurée ici.

## 8. Deuxième passe — la note tient-elle hors d'une carte ?

La première version classait neuf postures sur **une** carte. Un banc qui ne voit qu'une graine
apprend la carte, pas le jeu : le gagnant pouvait être un accident de distance au gisement. Trois
changements, tous dans le harnais :

1. **Trois cartes** de 16×16, mêmes 60 bois / 60 pierre, mais graines et coins différents — `base`
   (la carte livrée du self-play), `mirror` (gisements échangés), `far` (bois et pierre dans des
   coins opposés). Le rang est la **moyenne** des trois, et le tableau affiche la **pire** carte :
   une posture qui ne gagne que sur une carte se voit.
2. **Deux notes par partie** — à 1 200 ticks puis à 2 400 — parce que le défaut que ce banc existe
   pour attraper (une industrie endormie) est un effondrement **tardif**, qu'une note finale peut
   manquer si autre chose a payé entre-temps. Le rapport imprime les quatre premières lignes en
   `mi → fin`.
3. **La plus grosse perte de chaque posture** est affichée dans le leaderboard : une ligne qui perd
   dit maintenant quoi.

Ce que ça change :

- **Le gagnant change.** `ws:managed get:managed houses:never` (0,929 de moyenne) au lieu de
  `ws:managed get:shipped`. Sur `base` les deux étaient à égalité à la décimale ; c'est `mirror` et
  `far` qui départagent.
- **La conclusion « récolteurs sans effet » était un artefact d'une seule carte.** Elle est fausse
  sur `far` (+0,132). Le §4 est corrigé.
- **Aucun effondrement tardif** : sur les quatre meilleures postures, la note de mi-parcours est
  déjà à 0,857-0,874 et ne recule nulle part (au pire 0,874 → 0,870 sur `mirror`). Le défaut de
  Step106 ne revient pas.
- Le classement reste net sur la **queue** : les quatre postures `houses:prefer` perdent 0,09 à 0,22
  de moyenne à cause de `feed` (−0,156 à −0,180). L'échelle des maisons n'est pas un piège de
  mesure.

Coût : 9 postures × 3 cartes × 2 400 ticks ≈ 26 s, toujours opt-in. Bornes de cette passe : trois
cartes d'une même famille (16×16, gisements uniques), une seule politique d'âge (`opportunist`), et
l'ordre de construction reste celui du gouverneur — un espace plus large (ordre, priorités, prix)
est une autre question, et elle demande ta décision, pas une recherche.

## 9. Note datée (2026-11-25) — ce que les pas suivants ont fait de ce banc

Trois choses ont bougé **dans le harnais seul**, pas dans le jeu, et elles datent les chiffres
ci-dessus :

- **L'ordre de construction est devenu un axe** (Step108) : la moitié « croissance » de la liste de
  priorités est cinq groupes nommés, déroulés dans l'ordre de `BUILD_ORDERS`. Le banc énumère donc
  maintenant 2×2×2×3 = **24 postures** au lieu de 8, et le gagnant change (`foodFirst`, 0,955).
- **Les cibles sont renotables** (Step109) : `scoreGame(state, goals?)` accepte des cibles de
  remplacement, ce qui permet de renoter les mêmes parties sans en rejouer une.
- **La ligne `houses:prefer` du §8 n'est pas un verdict** : sa pénalité de `feed` dépend de l'ordre
  (`foodFirst` la remonte à 0,840-0,884) et d'une cible `people`/`home` à 24, qui cesse de payer les
  colons au-delà de 24. Avec ces cibles à 36, `houses:prefer foodFirst` est la meilleure posture du
  banc. Le poids de 0,34 porté par `people`+`home` est donc devenu une décision de produit, pas un
  fait mesuré.

Rien de ce §9 ne corrige un chiffre de ce rapport : les mesures de Step107 restent celles du joueur
livré, sur l'espace d'alors.
