# Step115 — Ordonner les chantiers comme les deux jeux de référence (The Crust, Kingdoms Reborn)

Statut : implémenté, mesuré, tests verts. **Aucune règle de jeu, aucun prix, aucune cible, aucun
poids de barème ne bouge.** Seuls le joueur scripté des tests, une posture nommée, le banc et une
garde neuve changent.
Date : 26 novembre 2026.
Voir : `Step114-smart-governor.md` (l'ordre calculé), `Step113-teach-the-governor.md` (le budget
livré et le joueur élu), `Step108-governor-build-order.md` (les trois ordres écrits),
`Step107-governor-objectives.md` (le barème).

## 1. La demande

> « fais logique et cohérent par rapport à The Crust + Kingdom Reborn »

Step114 savait calculer un ordre, mais il classait les cinq manques **par taille** : un lit manquant
et un tick d'eau manquant pesaient exactement pareil, et un grenier à 40 % de sa cible pouvait
attendre derrière des lits à 90 %. Les deux jeux cités disent l'inverse : **ce n'est pas la taille du
manque qui décide, c'est ce qu'il coûte.**

## 2. Ce que les deux jeux disent, et ce que ça donne ici

> **Correction du propriétaire (26 novembre, après la première version de ce rapport) :**
> « l'oxygène est secondaire dans The Crust. L'important est surtout la gestion des matériaux et
> du multi-layer, la transformation de ressource pour en avoir une autre, comme Kingdoms Reborn. »
>
> La première lecture de ce pas (« la vie d'abord ») prenait l'oxygène pour un pilote. Ce n'est pas
> le cas : c'est une petite boucle qu'on fait tourner. Ce que ces jeux demandent, c'est de tenir la
> chaîne de matière **et** ses étages (on creuse plus profond, on transforme pour produire autre
> chose), et de ne faire passer la survie devant que quand elle bloque. C'est corrigé ci-dessous,
> et mesuré au §3 bis.

| Ce que dit le jeu | L'équivalent dans Nova | Rang |
|---|---|---|
| **The Crust** : l'oxygène et les rations sont une petite boucle permanente, pas un projet ; on ne les laisse jamais tomber, mais ce n'est pas là qu'on met ses décisions | la colonie meurt d'un grenier vide ou d'une citerne sèche, rien d'autre ne la tue : ce sont les deux seules boucles à ne jamais abandonner | `farm`, `well` — rang 0 |
| **The Crust** : la matière et les étages avant tout, on transforme une ressource pour en obtenir une autre ; **Kingdoms Reborn** : le bois, la scierie et le stockage avant les maisons qu'ils paient | la chaîne bois → planches → outils paie tout le reste. Elle est dans le **cœur fixe** du joueur (ateliers construits et réveillés avant tout groupe de croissance), pas dans l'ordre : `industry` n'achète que le camp et la carrière, c'est-à-dire l'étage qui *alimente* la chaîne | `industry` — rang 1 |
| **Kingdoms Reborn** : la maison protège du froid, ses niveaux viennent quand on a de quoi. **The Crust** : le lit est un contrôle de survie, mais il vient après l'oxygène et la nourriture | un lit manquant limite la croissance, il n'affame personne | `housing` — rang 2 |
| **Kingdoms Reborn** : l'appeal, les luxes et les décorations en dernier. **The Crust** : le confort augmente le rendement, il ne sauve personne — et l'oxygène, qui est le confort de survie du jeu, ne pilote rien | la pollution est un plafond de croissance (qualité de l'air), pas une cause de mort : c'est l'« oxygène » de Nova, donc secondaire | `park` — rang 3 |

Et la moitié « répare d'abord ce qui bloque » de The Crust : deux planchers du jeu lui-même (pas des
seuils inventés) passent **devant toute la hiérarchie** — `farm` sous les deux ticks de triage
(`FOOD_TRIAGE_TICKS`, là où le tick repose les cueilleurs), `well` sous un tick d'eau, c'est-à-dire
la citerne vide.

Ce qui ne change pas : **les cinq manques sont la même lecture qu'à Step114**, dans les mêmes unités,
calculés par une seule fonction partagée (`readGroups`) pour que les deux joueurs ne puissent pas
diverger ; l'ordre reste une **permutation** des cinq groupes ; et `src/` ne lit jamais ce joueur.

L'hiver de Kingdoms Reborn est déjà dans la lecture : la cible de réserve (5 ticks) et le nombre de
fermes du plan. `forecastLeanSeason` le confirme — avec les constantes actuelles (3 %/tick, 15 ticks
de saison maigre), le grenier n'est découvert qu'en dessous de **0,58 tick** de consommation
(`pop × (1 − 0,97¹⁵) / 0,97¹⁵`), donc toujours sous le plancher de triage (2 ticks). Un drapeau
« hiver » ne pouvait rien changer : le premier banc de ce pas le portait, le second non, **les 61
postures ont marqué exactement pareil**. Il n'a donc pas été gardé.

## 3. Le classement mesuré (61 postures × 3 cartes = 183 parties, 165 s)

`LEARN_GOVERNOR=1 node node_modules/vitest/vitest.mjs run tests/learn-governor.test.ts` :

| Rang | Mark moyen (pire carte) | Posture |
|---|---|---|
| **1** | **0,867** (0,826 sur `base`) | `ws:shipped get:managed houses:prefer order:`**`layered`** |
| 2 | 0,860 (0,807) | idem avec `houses:depth` |
| 3 | 0,833 (0,826) | `houses:prefer order:urgency` — le gagnant de Step114 |
| 5 | 0,814 (0,798) | `houses:depth order:urgency` |
| 7 | 0,804 (0,792) | `houses:prefer order:foodFirst` — le gagnant de Step113 |
| 61 | 0,379 — dernier | le joueur livré |

Les cibles strictes de Step109 disent la même chose : **0,818** (rang 1) pour la hiérarchie, 0,815
(rang 2) pour `houses:depth`, 0,785 (rang 3) pour `urgency`, 0,761 (rang 7) pour l'ordre écrit, et
0,379 pour le joueur livré, **dernier de 61**.

Par carte, ordre plat (Step114) → hiérarchie (Step115), mêmes interrupteurs, même `houses:prefer` :

| Carte | `urgency` | `layered` |
|---|---|---|
| `base` | 0,826 | 0,826 |
| `mirror` | 0,841 | **0,916** |
| `far` | 0,832 | **0,858** |

Le gain vient donc encore des deux cartes où l'ordre plat se trompe, pas de la carte d'origine.

La meilleure posture finit pop 67, **57 lits au dernier palier** (cible 18), âge 3, 8 techs, eau
2,2 ticks, industrie 6/6 — et rate toujours les deux mêmes choses qu'à Step113 : `feed` 1,8/5 et
`tools` 0/8 (artefact d'échantillonnage D7).

**Ce que le pas ne dit pas** : la hiérarchie n'est pas meilleure partout. Avec `ws:managed`,
`houses:prefer order:layered` tombe à 0,762 (`far` 0,620) alors que `urgency` y tient 0,833. L'ordre
amplifie l'effet de l'interrupteur d'atelier : il lui faut `ws:shipped`, que `ADAPTIVE_TUNING` porte
déjà. Les deux ordres calculés partagent donc leur meilleure posture, pas leur pire.

## 3 bis. La correction « l'oxygène est secondaire », mesurée

La doctrine corrigée se lit de deux façons dans cet ordre, et les deux ont été jouées sur les trois
mêmes cartes (183 parties, `ws:shipped get:managed houses:prefer`) :

| Lecture | `base` | `mirror` | `far` | Moyenne |
|---|---|---|---|---|
| A — ce pas (survie rang 0, `industry` 1, `housing` 2, `park` 3) | 0,826 | **0,916** | **0,858** | **0,867** |
| B — « la chaîne d'abord » (`industry` 0, `farm`/`well` 1, `housing` 2, `park` 3) | 0,826 | 0,855 | 0,851 | 0,844 |
| C — les trois chaînes dans un seul étage (`industry`/`farm`/`well` 0, `housing` 1, `park` 2) | 0,826 | 0,855 | 0,851 | 0,844 |

B et C marquent **exactement la même chose, carte par carte**, et A gagne 0,023. La raison n'est pas
un arbitrage de goût, c'est la structure du joueur : le groupe `industry` n'achète que le camp de
bûcherons et la carrière — deux bâtiments, plafonnés, qui *alimentent* la chaîne — tandis que la
transformation elle-même (ateliers : bois → planches → outils) est dans le **cœur fixe**, au-dessus
de tout groupe de croissance, depuis Step085. Mettre `industry` en tête ne fait donc pas passer la
transformation devant : ça avance le camp de quelques ticks et retarde les fermes sur les deux
cartes qui ont de la place.

Ce qui est donc retenu de la correction du propriétaire, c'est là où elle mord vraiment :

1. **la transformation est déjà devant** — les ateliers se construisent et se réveillent avant tout
   groupe de croissance (`playGame`, `manageMothballs`), et leur nombre est plafonné à 4 ;
2. **l'« oxygène » de Nova est dernier** — `park` (qualité de l'air) ferme la marche, ce que la
   correction demande explicitement ;
3. **la survie passe devant, mais seulement comme boucle** — `farm`/`well` restent en rang 0 parce
   que ce sont les deux seules boucles qui tuent, et leurs planchers (famine, citerne vide) passent
   devant la hiérarchie entière ; c'est le « répare d'abord ce qui bloque » des deux jeux.

Si le propriétaire veut malgré tout garder la lecture B comme posture nommée (`chainFirst`) plutôt
que comme mesure rejetée, c'est un changement de type plus un banc à 36 postures (271 parties, ~245 s)
— donc une ligne à ajouter, pas une évidence à prendre.

## 4. Ce que la garde tient

`orders its build the way the references do (Step115 guard)`, sur les trois cartes du banc
(`BENCH_MAPS`) : `base 0,826→0,826 (pop 67, 57 lits) · mirror 0,841→0,916 (pop 63, 45 lits) ·
far 0,832→0,858 (pop 63, 45 lits)`. Elle exige « au moins aussi bon sur `base`, strictement meilleur
sur les deux variantes », plus les deux propriétés qui font une hiérarchie et pas une coïncidence :
`industry` toujours devant `housing`, `park` toujours dernier, et un groupe au rouge devant tout le
reste (grenier vide → ferme, citerne vide → puits).

Elle ne touche pas `SHIPPED_TUNING`, ne re-enregistre aucun pin : la garde de Step114 continue de
décrire `urgency` avec ses chiffres d'origine.

## 5. Validation

- `node node_modules/vitest/vitest.mjs run` : **271 passés, 6 ignorés** (44 fichiers), 29,4 s — +1
  garde (Step115).
- `./node_modules/.bin/tsc --noEmit` : OK. `./node_modules/.bin/eslint .` : OK.
- `node tools/testing/audit-vacuity.mjs` : 52 fichiers, 293 déclarations, **0 constat**.
- Banc : 183 parties, 165 s, **lancé deux fois** (avec puis sans le drapeau d'hiver) — moyennes
  identiques au caractère près, classement ci-dessus.

## 6. Ouvert, pour le propriétaire

1. **Élire `layered` comme référence du banc** (`ADAPTIVE_TUNING` pointe encore sur `urgency`, pour
   que la garde de Step114 garde son sens). Même remarque qu'aux pas 113 et 114 : c'est une ligne,
   mais elle re-enregistre les pins qui décrivent le joueur livré (Step085, le 0,804 de Step113).
2. **L'écart dans un même étage** : la hiérarchie dit *quel* manque passe devant, pas *combien* il
   pèse. Une ferme à 40 % de sa cible cède encore devant un puits à 90 %. Des poids par groupe
   seraient un réglage de plus — donc une décision, pas une évidence mesurée.
3. **Les deux manques connus** restent hors harnais : `feed` 5 ticks (grenier ou doctrine
   saisonnière) et `tools` lu sur un stock qui oscille avec la facture D7.
