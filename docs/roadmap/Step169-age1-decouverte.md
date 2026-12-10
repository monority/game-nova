# Step169 — L'âge 1 est une découverte, pas une difficulté

Statut : **LIVRÉ le 2026-12-10 (plan du 2026-12-09).** Aucune ligne de
ce document n'est une intention : chaque chiffre est mesuré sur le plateau vide
(`opening: "village"`), avec `tools/testing/ai-age1.mjs` et `ai-bilan.mjs`.

## 1. Les décisions du propriétaire (2026-12-09)

1. « Au début on a rien » : le kit de départ ne donne **aucun matériau**.
2. « Le camp de bûcherons ne coûte pas de bois, pour éviter de bloquer » : le
   camp est **gratuit**, seule construction à prix nul du catalogue.
3. « Un espace de stockage cohérent avec l'âge de pierre » : la réserve de base
   est **une saison**, pas un silo.
4. « Les habitants n'ont pas besoin d'être nourris directement ni avec l'eau » :
   les besoins ne tuent pas. La satisfaction **descend lentement** quand un
   besoin n'est pas servi, et ce sont les **départs lents** qui punissent.
5. « Le but de l'âge 1 est une découverte, pas une difficulté. »

## 2. Ce que le code faisait (mesuré avant ce lot)

| Loi | Valeur | Effet mesuré |
|---|---|---|
| Kit de départ | 60 bois, 1 200 nourriture, 800 eau | 7 types abordables au tick 1, 60/60 ticks avec ≥ 2 choix |
| Camp de bûcherons | 2 bois | une colonie à 0 bois attend le filet du Centre |
| Réserve de base | 2 400 nourritures / 1 600 eau | 100 ticks pour 24 bouches, trois hivers d'avance |
| Famine | `STARVATION_LOSS_PER_TICK = 1` | **un colon meurt par tick sans nourriture** : 0/0/0 = mort en 5 s |
| Crise hydrique | 10 ticks de pression max → un départ | deuxième couperet, plus rapide que la jauge |
| Satisfaction | ratio instantané (`min(pop, fed, served, lits)`) | saute 0 ↔ 100 d'un tick à l'autre |
| Départ de mécontentement | 240 ticks sous 50 % | lent, mais court-circuité par les deux couperets |
| Porte de l'âge 1 | 20 habitants + 70 % tenus 30 ticks | ouverte au t35, satisfaction à 100 % dès t6 |

Conclusion mesurée : la jauge city-builder **existe déjà**, mais elle est
court-circuitée par deux règles de mort immédiate. C'est ce qui rend un départ
0/0/0 impossible, pas le modèle.

## 3. Le nouveau modèle — un seul juge

```
besoins servis ce tick  →  cible de satisfaction (0–100)
        ↓
la jauge GLISSE vers la cible : −2/tick en baisse, +1/tick en hausse
        ↓
sous 50 % pendant 90 ticks consécutifs → UN colon s'en va, compteur remis à zéro
```

- **Aucune mort immédiate.** La famine instantanée disparaît. Une colonie sans
  nourriture ne perd personne : sa jauge baisse, et le joueur lit le compte à
  rebours du départ.
- **Aucun couperet hydrique.** La pression d'eau reste un indicateur (jauge,
  alertes, facture d'urgence) mais ne retire plus de colon.
- **La consommation reste.** Les colons mangent et boivent quand il y a de quoi
  (`consumeFood` / `consumeWater` inchangés) : c'est ce qui vide le grenier,
  fait vivre l'hiver et donne un sens à la production. Ce qui change, c'est ce
  qui arrive quand il n'y a rien.
- **L'admission lit la satisfaction**, plus la récolte : on ne fait pas venir
  des gens dans un village malheureux (`satisfaction ≥ 50 %` + un lit libre +
  air respirable).

## 4. Les constantes, et pourquoi celles-là

| Constante | Valeur | Raison |
|---|---|---|
| `START_KIT` | 5 colons, **0 / 0 / 0** | la décision du propriétaire ; le camp gratuit est le seul point de départ possible |
| `lumberCamp.woodCost` | **0** | couper est le premier geste, il ne peut jamais être refusé |
| `BASE_FOOD_CAPACITY` | **600** | une saison (30 ticks) à la population de la porte (20 bouches) |
| `BASE_WATER_CAPACITY` | **600** | même lecture que la nourriture, pour que les deux se comparent |
| `SATISFACTION_DECAY_PER_TICK` | **2** | 100 → 50 en 25 ticks : la baisse se voit avant la première minute |
| `SATISFACTION_RECOVERY_PER_TICK` | **1** | la négligence coûte deux fois plus vite que le soin ne répare |
| `DISCONTENT_THRESHOLD` | **50** | inchangé (bande `precaire`) |
| `DISCONTENT_DEPARTURE_TICKS` | **90** | 240 était calibré pour une jauge qui sautait ; une jauge qui glisse se lit en 90 ticks (1 min 30) |
| `ADMISSION` | satisfaction ≥ 50 + lit libre + air | remplace « récolte ≥ population + 1 » (Step166) |

## 5. La carte des modules

| Module | Rôle | Change |
|---|---|---|
| `domain/population/needs.ts` | **nouveau** : la loi des besoins, pure — seuils, besoins de l'âge, nombre de colons servis, cible | créé |
| `domain/population/satisfaction.ts` | la jauge qui glisse, les paliers, le départ lent | réécrit |
| `domain/population/population.ts` | admission seulement (plus de famine, plus de couperet hydrique) | réduit |
| `domain/water/water.ts` | pression et facture d'urgence ; plus de départ | réduit |
| `domain/simulation/tick.ts` | appelle les besoins puis la jauge puis l'admission | ordre inchangé, signatures simplifiées |
| `application/queries/alerts/water.ts` | la pression ne promet plus un départ | copie |
| `application/queries/stats/*` | `waterDepartureTicksAway` disparaît | type + lecteur |
| `content/openings.ts` | kit 0/0/0 | contenu |
| `content/buildings.ts` | camp gratuit | contenu |
| `domain/storage/storage.ts` | réserve d'une saison | contenu |

Aucune migration de sauvegarde : `waterCrisisTicks` reste dans le document (il
n'est plus avancé, la validation de chargement le borne toujours), et toutes les
autres valeurs sont dérivées.

## 6. Ce qui est touché (mesuré avant réparation)

23 tests rouges dans 9 fichiers après les trois changements de contenu
(`food-reserve` 5, `selfplay` 5, `session-contract` 3, `village-start` 3,
`storage` 2, `park-before-camp` 2, `conservation`, `cockpit-forecast`,
`satisfaction` 1 chacun). Le changement de modèle ajoute les fichiers qui
affirment la famine et la crise hydrique (`population`, `water-crisis`,
`deactivation`, `famine-recovery`, `water-*`, selfplays, e2e).

Règle de réparation : **par cause, jamais par nombre**. Une assertion qui
affirme une loi morte est réécrite sur la loi vivante ; une assertion qui
affirme encore la même loi est conservée telle quelle.

## 7. Les portes de mesure (avant de garder le lot)

1. **0/0/0 tient** : le village démarre à 0 % de satisfaction et **ne perd
   personne** avant le premier départ annoncé (90 ticks sous 50 %).
2. **La découverte a lieu** : le premier départ tombe après que le joueur a eu
   le temps de poser camp + hutte + puits (mesuré au tick, pas à l'impression).
3. **La jauge glisse** : elle descend de 2/tick et remonte de 1/tick, jamais
   d'un saut de 0 à 100.
4. **L'hiver se voit** : avec une réserve d'une saison, le grenier monte en été
   et baisse en hiver, sans famine (aucun tick à 0 nourriture).
5. **Aucun blocage** : une colonie à 0 bois coupe de nouveau (camp gratuit +
   Centre 1/tick).

## 8. Vérification

`tsc --noEmit` · `eslint .` · `test:audit` · `npx vitest run` ·
`test:scenarios` · `test:benches` · `build` · e2e complet · `ai-age1` et
`ai-bilan` re-mesurés. Chaque écart est écrit ici avec sa mesure, jamais
« corrigé » en silence.

---

# 9. Livré le 2026-12-09 — mesures et corrections en route

## 9.1 Ce qui a bougé dans `src/`

| Fichier | Loi |
|---|---|
| `domain/population/needs.ts` (nouveau) | La loi pure des besoins : parts servies, seuils, besoins par âge. Deux lecteurs (`satisfaction.ts`, `population.ts`), une seule formule. |
| `domain/population/satisfaction.ts` | Jauge glissante : −2/tick, +1/tick, départ à 90 ticks sous 50 %. Plus de famine ni de couperet hydrique. |
| `domain/population/population.ts` | Admission = jauge ≥ 50 + lit libre + air respirable. |
| `domain/water/water.ts` | `WATER_CRISIS_MAX_TICKS = 10`, `advanceWaterCrisis` : la soif fait baisser la jauge, elle ne retire personne. |
| `domain/simulation/tick.ts` | `updatePopulation` + `advanceWaterCrisis`, dans cet ordre. |
| `content/buildings.ts` | `lumberCamp.woodCost = 0` — la seule construction gratuite. |
| `content/openings.ts` | `START_KIT` = 5 colons, 0/0/0. |
| `domain/storage/storage.ts` | Plafonds de base 600 nourriture / 600 eau (une saison à la population de la porte). |
| `domain/simulation/opening.ts` | **La clairière** : le Centre sème 60 bois sur son premier voisin libre. |
| `domain/simulation/state.ts` | La jauge part **pleine** (100) et descend ; elle ne se recale plus sur le ratio du tick 0. |

## 9.2 Trois corrections nées de la mesure (et non du plan)

1. **Le camp gratuit ne suffisait pas.** Mesuré : avec 0 bois le gouverneur
   posait bien le camp au t1, mais le bois restait à 0 jusqu'au tick 200 — le
   camp n'était pas staffé et le Centre ne ramassait rien, faute de gisement
   adjacent. C'était exactement le blocage que le propriétaire voulait éviter.
   Correctif de contenu : **le Centre s'installe dans une clairière** (60 bois
   sur un voisin libre, `placeColonyCenter`). Le plancher devient vrai : le
   Centre ramasse 1/tick dès le tick 1, et le camp peut être posé à côté de lui
   (les huit voisins du Centre sont le premier réseau d'accès, sans route).

2. **La jauge ne devait pas partir à zéro.** Ouvrir à 0 % (règle Step167
   §1.1.1) passait la première minute en `precaire` et repoussait le premier
   colon au tick 59 alors que la maison arrive au tick 10. Elle part à 100 et
   glisse : premier colon au tick 11.

3. **Le minimum des parts était un saut, pas une pente.** Mesuré à l'âge 3,
   grenier et citerne pleins : dix parcs pour 97 bouches, donc la part de
   confort à zéro, donc une cible à 0 %, donc **un colon qui part tous les
   90 ticks, indéfiniment**. La cible est devenue la **moyenne** des parts
   (trois besoins à l'âge 1, quatre à l'âge 2, cinq à l'âge 3) : un besoin non
   servi coûte sa part, jamais toute la barre.

## 9.3 Mesures de l'âge 1 (banc `tools/testing/ai-age1.mjs`)

| Mesure | Valeur |
|---|---|
| Premier bâtiment | t1 (camp de bûcherons, gratuit) |
| Bois au tick 1 | 1 (clairière ramassée par le Centre) |
| Camp staffé | t5 |
| Première nourriture | t6 |
| Premier colon admis | t11 |
| Porte de l'âge 1 | **t41** (29 habitants, 32 lits, food 164, eau 71) |
| Ticks avec au moins deux types abordables | 39 / 41 |
| Bois au t1 → t41 | 1 → 66 |

Bilan `ai-bilan` sur le plateau village : porte âge 1 à t41, porte âge 2 à
t71, âge 3 à t300 avec 267 bouches et **aucune perte de population**.

## 9.4 Vérification (2026-12-09)

`npx tsc --noEmit` 0 · `npx eslint .` 0 · `npx vitest run` **423 passés /
8 sautés** · `pnpm run test:scenarios` **9/9** · `pnpm run test:benches`
**5 bancs verts** · `pnpm run build` OK · e2e complet **21/21**.

Les pins re-mesurés plutôt que relâchés : `session-contract`,
`satisfaction` (9), `population`, `famine-recovery` (planchers mesurés 81/75/76),
`water-crisis` (copie + compteur), `economy` (2), `deactivation`,
`removal`, `worldState`, `park-before-camp` (second camp t2, budget 579),
`selfplay` (6 : Step084 340 bouches, Step107 0.630 vs 0.620, Step108 0.636 vs
0.620, Step114 la lecture perd les trois plateaux, Step115 la hiérarchie les
gagne, Step085 bands re-datées) et les e2e `onboarding` (camp gratuit avant la
maison, route du puits), `village`, `smoke`, `progression`, `accessibility`,
`interaction`.

## 9.5 Tenue longue de l'âge 1 (2026-12-10)

Le banc s'arrêtait à la porte (t41) : 41 s ne disent rien de l'économie de
départ. `--hold-age1` interdit désormais le passage à l'âge 2
(`advanceCeiling: 1` dans `playGame`, défaut `undefined`, donc aucun appelant
existant ne bouge) et le banc enregistre toute la fenêtre, échantillonnée une
ligne sur dix.

`node tools/testing/ai-age1.mjs --ticks 2000 --hold-age1` (33 min à 1×) :

| Mesure | Valeur |
|---|---|
| Bouches | 5 → **52 au t66**, puis plus rien pendant 1 934 ticks |
| Satisfaction | min **82 %** (t9), 0 tick sous 50 %, 1 974 ticks à 100 % |
| Nourriture | jamais 0 après le démarrage (5 ticks à 0 au départ) ; plafond 600 jamais atteint |
| Eau | min **11** après le démarrage ; plafond 600 jamais atteint |
| Bois | 1 → **3 013** |
| Postes staffés | 0 → 19, en oscillation 11/19 au plafond de bois |
| Croissance gelée (bouches = lits) | 1 959 ticks |

Lecture : l'âge 1 **tient** — aucune famine, aucune crise d'eau, la jauge ne
descend jamais sous 82 %. Mais il tient en **stagnation** : la colonie s'arrête
de grandir au t66, le bois s'empile sans un seul emploi (aucun puits de bois
avant l'âge 2), et les camps se mettent en veille par bandes dès que la pile est
haute (postes 19 ↔ 11). Ce sont trois constats de contenu d'âge 1, pas des
bogues : rien à corriger avant d'avoir décidé si l'âge 1 doit avoir une fin
d'économie.

Réserve de banc : le plafond `--housing 24` n'est pas tenu par toutes les
groupes de croissance (13 maisons, 52 lits mesurés) ; la mesure porte donc sur
52 bouches, pas sur 24. C'est un défaut du harnais, pas du jeu.

## 9.6 Ce qui reste ouvert (mesuré, non corrigé)

- **Ateliers endormis à l'âge 3 (340 bouches)** : les quatre ateliers existent et
  sont tous au repos au plafond — le défaut de Step085 revenu sur cette ligne.
  Le pin de `selfplay` dit la vérité (0 actif sur 4) ; ce n'est pas l'état
  souhaité, et c'est une question d'économie de l'âge 3, hors du lot âge 1.
- **Le puits sans route ne produit rien** : la leçon est juste (le panneau dit
  « sans ouvrier »), mais le tutoriel e2e doit désormais poser un chemin pour
  que son puits fonctionne — c'est écrit dans `e2e/onboarding.spec.ts`.
