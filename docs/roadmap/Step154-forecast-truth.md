# Step154 — La prévision dit la vérité (2026-12-05)

**Statut : LIVRÉS — lots 1, 2, 3 (mesuré et REFUSÉ), 5, 7 et le banc. Lots 4, 6 et 8 non commencés.**

Ce pas répond à l'audit du 2026-12-05 : la conservation d'hiver était appliquée à
5 % par le tick et annoncée à 3 % par toutes les prévisions ; et le bouton
« Advance to Age 4 » ouvrait un âge sans contenu.

## 1. Une seule loi de taux (lot 1)

`foodSpoilageRate(tick)` est désormais la seule source du taux, et
`leanSeasonSpoilageRate()` la seule source du taux d'hiver. Les lisent :

- le tick (`applyFoodSpoilage`, `foodTicksRemaining`, `foodTicksToCap`,
  `projectFoodTick`) ;
- la doctrine de réserve (`planFoodReserve`, `forecastFoodReserve`,
  `foodSustainablePopulation`) ;
- l'horizon de saison maigre (`forecastLeanSeason`) ;
- l'alerte de spoilage (`foodSpoilageAlert`, qui reçoit maintenant l'état).

La doctrine de réserve garde **volontairement** le taux de base pour dimensionner
les fermes. Mesuré : la dimensionner sur le taux d'hiver faisait bouger la cible
d'une ferme toutes les quinze ticks, le gouverneur déplaçait des mains des puits
vers les champs, et une ligne qui atteignait pop 20 plafonnait à **18** avec un
grenier plus plein. Un plan est une doctrine annuelle ; l'hiver est chiffré par
`forecastLeanSeason`, qui lit son propre taux.

## 2. L'hiver n'a pas été adouci, il a été rendu visible

La surcharge a été essayée à **1 point** (hiver 4 %) en application de la règle
« l'hiver ne doit pas être trop punitif ». Mesure : la même ligne self-play
plafonne à **pop 18** au lieu de 20, parce qu'un hiver plus doux laisse la
colonie grandir au-delà de ses puits et que la crise hydrique reprend les deux
habitants que le grenier avait épargnés. Le chiffre est revenu à 2 points (hiver
5 %), et le commentaire de `conservation.ts` garde la mesure.

Le coût n'a donc pas bougé : il était déjà appliqué, il était simplement caché.
Le joueur voit maintenant 5 % en hiver, l'alerte le dit, et l'horizon de saison
annonce le manque (cas mesuré pop 10 / stock 50 : **33** unités, plus 23).

## 3. Dernier âge (lot 5)

- `maxAge()` est dérivé de `AGE_MILESTONES` (3 aujourd'hui).
- `applyAdvanceAge` refuse avec `maxAgeReached` ; `canAdvanceAge` est faux au
  dernier âge ; le panneau affiche « Final age » au lieu d'un bouton.
- Au chargement, un âge supérieur au maximum est **ramené** au maximum : une
  build qui offrait le bouton a pu sauvegarder à l'âge 4, et cet âge n'a rien à
  perdre. Pas de bump de `SAVE_VERSION`.

## 4. Copie et commentaires corrigés (partie du lot 7)

- `details.ts` : puits **+3 eau/tick** (le rendement est 3 depuis Step153 pas 9).
- `palette.ts` : le libellé de route suit l'âge (« Road (free) » avant l'âge 3).
- `environment.ts` : l'émission n'est **pas** conditionnée au staffing (Step083).
- `tick.ts` : regrowth ralenti en hiver, **2 bois → 2 planches**.
- `production.ts` : ferme 3/tick, puits base 3.
- `buildings.ts` : l'échelle des maisons est chiffrée sur les prix réels.
- `save-sections.ts` / `save-migrations.ts` : usure à partir de l'âge 3, version
  courante v25.

## 5. Mesures

| vérification | résultat |
| --- | --- |
| `tsc --noEmit` | 0 |
| `eslint .` | 0 |
| `vitest run` | **355 passés / 11 ignorés** (47 fichiers, 8 ignorés) |
| `audit-vacuity` | 0 finding (384 déclarations) |
| `check-scenarios` | **5/9**, inchangé (les journeys décrivent encore l'ancienne économie) |

## 6. Lot 2 — la porte de l'âge de pierre (2026-12-05)

La porte demandait huit habitants, huit bâtiments, trente nourritures et trois
technologies : trois conditions déjà vraies à l'ouverture et une course au bois.
Elle demande maintenant **14 habitants, 24 bâtiments, 100 nourritures et deux
technologies**, et `tradeRoutes` passe à l'âge 2 (prix 150 $, le prix des trois
autres levers de cet âge) : son effet est de l'argent (+1 commerce par atelier
connecté), et l'argent n'existe pas avant l'âge 2 — mesuré, la garder à l'âge 1
en faisait le prix le plus cher de l'âge pour un effet nul.

**Pourquoi 100 et non 120.** À 14 bouches, cinq fermes (le compte que la porte
demande) tiennent `(21 × 0,95 − 14) / 0,05 = 119` à l'équilibre d'HIVER : un
seuil de 120 se referme à la première saison maigre. Mesuré sur le plateau `far`
avec sept fermes : le grenier plafonne à **113** et la porte ne s'ouvre jamais
en 400 ticks. À 100, la même ligne ouvre à **t91**.

Mesures de la porte :

| plateau | porte ouverte | état |
| --- | --- | --- |
| carte livrée (`SHIPPED_WORLD_CONFIG`, 120+120 bois) | **t37** | 14 colons, 34 bâtiments, 2 techs, 100 nourritures |
| banc self-play (`SELFPLAY_CONFIG`, 120+120) | **t38** | pop 14, 5 fermes, 2 techs |
| banc `far` | **t91** | pop 24, 7 fermes, 2 techs |

## 7. Le banc apprend l'âge (aucune règle du jeu)

La porte ne pouvait pas être atteinte par le joueur du banc pour une raison
mesurée, et le banc a été réparé — pas la porte :

- `stoneAgeReserve` réservait **dix bois pour la troisième technologie**, une
  constante des Steps 023–153. Il lit maintenant le jalon de techs de l'âge :
  après deux découvertes, la réserve redevient le prix d'une maison.
- `farmsForAgeFoodGoal` (nouveau, `tests/selfplay.stoneage.ts`) dimensionne les
  fermes sur le **stock que l'âge demande**, pas seulement sur la doctrine
  annuelle : à 14 bouches, quatre fermes tiennent 83 et cinq remplissent le
grenier. La bande de repos des fermes lit la MÊME cible — sans ça, elle
  reposait la cinquième ferme une tick après sa construction (mesuré : quatre
  fermes actives, vingt nourritures, grenier figé à 75).
- Les cartes `mirror` et `far` jouent enfin le **plateau livré** (120 + 120
  bois) : elles étaient restées aux 60 + 40 de 2026-10, et la porte plus longue
  y rasait la forêt avant l'âge 2 (zéro planche de t100 à t400).

## 8. Lot 3 — planches de l'âge 2 : mesuré et REFUSÉ

Retirer le puits et la hutte du balayage des planches a été réappliqué sur
l'économie actuelle, puis annulé sur mesure : la ligne de croissance vit à
**0–1 bois** (les ateliers le mangent) pendant que les planches s'accumulent
(873 au tick 1500). Un puits payé en bois devient donc inabordable là où un
puits payé en planches ne l'était pas, et **huit gardes self-play tombent**. La
règle est écrite dans `buildings.ts` avec sa mesure ; le balayage reste entier
jusqu'à une passe sur la chaîne du bois.

## 9. Gardes re-mesurées (jamais relâchées)

| garde | mesure |
| --- | --- |
| Step107 (chaîne éveillée) | managed **0.648** (outils 19, eau 1.08) contre shipped **0.694** (outils 29, eau 3.21) |
| Step108 (colonie d'abord) | shipped **0.694** contre foodFirst **0.629** |
| Step113 (joueur enseigné) | **0.590** contre **0.582** pour le livré, âge 3 contre 2 |
| Step114 (lecture par tick) | mirror **0.649 → 0.841**, far **0.698 → 0.783**, base **0.590 → 0.241** (moyenne 0.719 → 0.622) |
| Step115 (hiérarchie) | base **0.241 → 0.590**, mirror **0.707 → 0.682**, far **0.783 → 0.682** (moyenne 0.577 → 0.651) |
| Step085 (bandes) | réveil **1414** (dernier t1500), repos des puits **3** (dernier t147), pollution **178** (dernier t1492) |
| Step087 (techs de fin) | **8** technologies achetées, `tradeRoutes` comprise |
| Step127/128 (parcs) | deux camps t1/t4, un parc t45 en `(12,5)` ; la fenêtre du hissage reste fermée |
| contrat de session | porte **t37** dans la première saison, 14 colons, 2 techs, 100 nourritures |

## 10. Lot 6 — les trois parcours livrés (2026-12-05)

Les journeys décrivaient encore l'économie d'argent de 2026-11 : ils
recherchaient `tradeRoutes` à l'âge 1 (refusée depuis le lot 2) et mouraient de
faim à t420. Ils sont réécrits sur l'économie de pierre, et non ajustés :

| fichier | ce qu'il joue | mesure |
| --- | --- | --- |
| `balanced.jsonl` | camp de bûcherons d'abord (l'ouverture livre 12 bois et n'en coupe aucun), deux huttes au repos pour libérer la main du camp, Crop Rotation + Masonry payées en bois, cinq fermes, quatre maisons | porte **t37**, âge 1, 14 colons, 32 bâtiments, **109** nourritures, 2 techs, HEALTHY |
| `age2.jsonl` | + carrière près du gisement (7,18), atelier (6 bois + 2 pierre), second camp sur (18,6), premier camp au repos avant que son gisement ne lise « vide », maison de planches, trois techs à 150 $ | **t103**, âge 2, pop 15/15, 115 planches, 5 techs, HEALTHY |
| `age3.jsonl` | + cinq maisons et deux puits en planches, sixième ferme, camp et atelier au repos (le bois du plateau est épuisé), passage à l'âge 3 | **t153**, âge 3, pop 20/20, 44 bâtiments, HEALTHY |

`node tools/agent/check-scenarios.mjs` lit **9/9** (7,5 s). `idle-hold` portait
« une colonie oisive gagne encore de l'argent (> 100) » : c'est faux par
construction depuis `MONEY_START_AGE = 2`, et l'assertion mesure maintenant
**0 $** — la promesse inverse, celle de l'âge de pierre. Ce n'est pas une
assertion relâchée, c'est un fait du jeu qui a changé de signe.

`e2e/progression.spec.ts` est re-pinqué sur la nouvelle porte (14 colons, 24
bâtiments opérationnels, 100 nourritures, 2 techs) et sur `tradeRoutes` en âge 2,
avec les cinq maisons que le scénario doit construire ; il **n'a pas été
exécuté** ici (pas de Chromium dans ce conteneur) — la recette
`LD_LIBRARY_PATH` de `STATE.md` reste la seule façon mesurée de le lancer.

## 11. Ce qui n'est pas fait, et pourquoi

- **Lot 4 (entretien)** : règle écrite (insatisfaction puis départ), non
  implémentée — le niveau 3 des maisons exige l'âge 3, que le propriétaire a
  renvoyé à la passe « fin ».
- **`STATE.md`** : resynchronisé par une ligne datée (2026-12-05) qui porte la
  porte, les journées et l'e2e ; les cellules historiques du tableau n'ont pas
  été réécrites, elles racontent l'état de leur commit.
- **Chaîne du bois à l'âge 2** : **traité par le lot 7 (§12)** — deux parcs
  referment la boucle et les parcours couvrent la fenêtre où la ligne mourait.

## 12. Lot 7 — la boucle du bois et le compte à rebours (2026-12-06)

Le lot 3 avait refusé d'exempter le puits et la hutte du balayage des planches,
et laissé la question ouverte : « the sweep stays whole until the wood chain is
the subject of a pass ». Ce lot est cette passe, et il ne touche à aucune règle
du jeu.

**Ce qui était mesuré.** En prolongeant `age2.jsonl` au-delà de son propre arrêt,
la colonie se fige à **t=133** : 1 bois en stock, un camp staffé dont le gisement
est vide (CRITICAL), et **12 unités enterrées à (4,4)** — le camp qui les
atteignait avait été mis au repos à t=57, comme le parcours l'enseignait.

**Ce que la règle contenait déjà, sans être joué.** Un parc repousse **1/tick**
dans un gisement adjacent, un camp coupe **2/tick**. Le point fixe est donc
**deux parcs par camp**, et il est exact :

| ligne | mesure |
| --- | --- |
| 1 parc | gisement figé à son dernier log ; chaîne à **1 planche/tick** (test déjà épinglé) |
| 2 parcs | gisement figé à **10** ; bois **2/tick** entrant, **2 planches/tick** sortantes, argent **+18/tick**, HEALTHY sur **180 ticks** |
| pas de parc | gisement vidé, camp affamé, CRITICAL |

**Le défaut de prévision, trouvé en chemin.** `ticksToEmpty` marchait le
gisement et traitait tout point fixe comme « durable ». Quand un camp s'assèche
à côté d'un bois qu'il n'atteint pas, le total cesse de bouger : le compte à
rebours valait **null** et l'alerte rouge arrivait sans préavis (mesuré : rien à
t=108, CRITICAL à t=118). Le champ devient `cuttingStopsInTicks` et la marche
s'arrête au tick où la **coupe** s'arrête, bois restant fût-il hors de portée :
`Wood: -2/tick · 36 in the ground · 12 ticks of cutting left` à t=103, sept
ticks avant l'alerte. Nouveau garde-fou : deux gisements, le camp sur celui de
4 unités → **2 ticks**, jamais « durable ».

**Les parcours.** `age2.jsonl` place deux parcs en (4,5)/(4,3), laisse le
premier camp travailler, repose le second sur ses derniers logs et court
**trente ticks au-delà de l'ancien gel** : t=143, âge 2, pop 15/15, 38
bâtiments, 187 planches, 134 nourritures, 1 512 $. `age3.jsonl` repart de là :
porte à **t=183** (75 nourritures = l'équilibre d'hiver exact de six fermes pour
vingt bouches), âge 3 à **t=193** (pop 20/20, 92 nourritures, 251 planches,
2 454 $). `check-scenarios` **9/9**, suite **356 passés / 11 ignorés**, `tsc` 0,
`eslint .` 0. L'e2e reste non exécuté ici (pas de Chromium).

**Ce que le lot ne fait pas.** Il ne rend pas le bois infini : le débit de la
boucle est le nombre de parcs (1 planche/tick chacun), pas un stock. Il ne
touche pas au balayage des planches (lot 3) ni au prix des bâtiments — la
chaîne se referme avec les prix déjà livrés. Et il laisse la question de fond
ouverte : l'âge 2 peut grandir sans fin, l'âge 3 n'a toujours pas de fin.
