# Step118 — Mesurer `campCap` sur la chaîne du bois (pas B du plan de correction)

Statut : mesuré, reproductible, validations vertes. **Aucune règle de simulation, aucun rendement,
aucun prix, aucun seuil, aucun coût d'entretien, aucune valeur de `SHIPPED_TUNING` ne bouge.** Seul
le banc des 183 parties est paramétré, et un compteur de trace y est ajouté (opt-in).
Date : 27 novembre 2026.
Voir : `PLAN-corrections-2026-11-27.md` (pas B), `Step116-honest-mark.md` (le barème corrigé, dont
les chiffres sont reproduits ici au chiffre près), `Step117-bench-shipped-world.md` (la carte
livrée), `Step115-reference-order.md` (la posture élue).

---

## 1. Contexte et objectif

Le plan de correction fait de `campCap` le pas B : le joueur des tests écrit `campCap = 1`, donc un
camp (+2 bois) et le centre (+1) alimentent quatre ateliers qui demandent 8 bois par tick. Le plan
en conclut que « la chaîne est coupée par construction » et demande de mesurer 1 (témoin), 2 et 3.

Cette étape ne tranche rien : elle mesure. Une seule variable change entre les trois passes —
`campCap` —, tout le reste (cartes, coordonnées, gisements, graine, ouverture, bâtiments initiaux,
règles, prix, budget de 2 400 ticks, postures, protocole de marquage) est strictement identique.

## 2. État Git initial

- Branche `main`, HEAD `e59dbb5` (« docs(step115): record why the reference order keeps survival in
  front »).
- Step116 non commité (`tests/learn-governor.test.ts`, `tests/selfplay.governor.ts`,
  `tests/selfplay.objectives.ts`, `tests/selfplay.test.ts`), Step117 non commité
  (`src/content/world.ts`, `src/app/boot.ts`, `tools/agent/play.ts`, `tools/agent/README.md`,
  `eslint.config.js`, `docs/roadmap/README.md`, `docs/roadmap/Step117-bench-shipped-world.md`),
  plus `docs/STATE.md`, l'audit, le plan et `tools/dev/` déjà modifiés avant l'étape.
- Rien n'a été réinitialisé, supprimé ni commité.

## 3. Banc et carte réellement utilisés

Le banc des 183 parties est `tests/learn-governor.test.ts`, lancé en opt-in :

```
LEARN_GOVERNOR=1 node node_modules/vitest/vitest.mjs run tests/learn-governor.test.ts
```

- 61 postures : le joueur livré (`baseline`), 36 ordres écrits (2 × 2 × 3 × 3) et 24 ordres calculés
  (`urgency`, `layered`) — c'est la même énumération que Step115.
- 3 cartes `BENCH_MAPS` de `tests/selfplay.governor.ts` (`base`, `mirror`, `far`), 16 × 16, graines
  `selfplay` / `selfplay-mirror` / `selfplay-far`, **budget livré** depuis Step113 : 100 bois
  (60 + 40) et 3 × 240 pierres.
- 2 400 ticks, âge avancé dès que la porte s'ouvre (`opportunist`), pas d'événements, marquage à
  `MID_TICKS - 1` puis sur `markState` (Step116).

**Comparabilité** — les trois passes produisent les mêmes 183 clés `posture@carte` (comparées
triées, identiques), et le champ `campCap` lu dans chaque enregistrement vaut 1, 2 puis 3. Aucun
autre paramètre n'est passé par l'environnement. Le banc joue donc bien la carte du banc (celle de
Step113-117), **pas** `SHIPPED_WORLD_CONFIG` 24 × 24 du jeu livré : c'est le protocole des 183
parties, et il est conservé tel quel pour que la comparaison soit possible.

## 4. Méthodologie expérimentale

1. Une passe = 183 parties, 112 s mesurées.
2. `campCap` est lu depuis `LEARN_CAMP_CAP` (défaut `1`, seules les valeurs 1, 2 et 3 sont
   acceptées ; toute autre valeur fait échouer le banc).
3. Avec `LEARN_RUNS=1`, chaque partie imprime une ligne JSON de compteurs bruts, lue **après**
   chaque tick : stocks et bâtiments sur l'état, quantités sur `TickFlows` (`woodProduced`,
   `woodConsumed`, `planksProduced`), et deux lectures empruntées aux fonctions du jeu —
   `plankThroughput(state)` (ateliers qui transforment vraiment) et
   `waterServed(stock, waterProductionPerTick(state), population)` (la couverture du tick suivant,
   celle du panneau). Aucune formule de rendement n'est réécrite dans le banc.
4. Déterminisme : la passe `campCap = 2` a été relancée intégralement et les 183 lignes sont
   identiques caractère pour caractère ; une passe **sans** variable d'environnement est identique à
   la passe `campCap = 1`.
5. Agrégation hors dépôt (`node`, script jetable) : moyennes, médianes, comparaisons appariées des
   183 couples `posture@carte`.

## 5. Configuration exacte des trois variantes

| Paramètre | cap 1 | cap 2 | cap 3 |
|---|---|---|---|
| `campCap` | 1 | 2 | 3 |
| `workshopCap` | 4 | 4 | 4 |
| Cartes / graines | `BENCH_MAPS` (3) | identiques | identiques |
| Budget | 2 400 ticks | identique | identique |
| Postures | 61 | 61 | 61 |
| Ouverture, loi, prix, `SHIPPED_TUNING` | inchangés | inchangés | inchangés |

Le seul point de code touché est la valeur passée à `playGame` (`tests/learn-governor.test.ts`).

## 6. Résultats bruts

Moyennes sur les 183 parties, médianes entre parenthèses.

| Métrique | cap 1 | cap 2 | cap 3 |
|---|---|---|---|
| Mark moyen | 0,680 (0,71) | 0,630 (0,58) | 0,620 (0,56) |
| Mark cibles strictes (Step109) | 0,62 (0,62) | 0,56 (0,53) | 0,55 (0,51) |
| Population finale | 43,02 (48) | 40,25 (44) | 40,25 (46) |
| Hauts de gamme (`ladder`) | 13,98 (0) | 7,33 (0) | 6,11 (0) |
| Ligne `tools` | 14,44 (0) | 9,56 (0) | 6,97 (0) |
| Ligne `industry` | 1,50 (2) | 2,00 (3) | 2,63 (4) |
| Camps présents | 1 (1) | 2 (2) | 3 (3) |
| Ticks-camp staffé | 1 305 (1 968) | 2 445 (3 922) | 3 747 (5 850) |
| Bois extrait (brut) | 1 086 (1 229) | 1 001 (128) | 520 (99) |
| Bois restant au sol | 86 (99) | 63 (60) | 62 (60) |
| Stock de bois final | 70,9 (1) | 103,6 (0) | 52,7 (1) |
| Bois consommé | 1 015 (1 224) | 898 (40) | 468 (58) |
| Planches produites | 356 (80) | 444 (40) | 154 (42) |
| Stock de planches | 333 (52) | 423 (22) | 131 (21) |
| Planches/tick | 0,15 (0,03) | 0,19 (0,02) | 0,06 (0,02) |
| Ticks-atelier staffé | 528 (633) | 494 (20) | 468 (30) |
| Ticks-atelier staffé sans planche | 436 (549) | 231 (9) | 321 (9) |
| Postes pourvus (moy.) | 30,32 | 29,19 | 29,70 |
| Postes vitaux (moy.) | 29,01 | 27,46 | 27,46 |
| Postes industrie (moy.) | 1,31 | 1,73 | 2,24 |
| Bras libres (moy.) | 7,54 | 6,36 | 5,84 |
| Argent final | 45 195 | 37 962 | 36 095 |
| Argent moyen | 18 158 | 15 228 | 14 444 |
| Ticks de baisse d'argent | 185 (30) | 148 (32) | 183 (35) |
| Ticks sans eau en stock | 35,6 (0) | 46,6 (8) | 49,1 (8) |
| Ticks couverture eau < 100 % | 36,4 (0) | 48,6 (26) | 49,1 (23) |
| Tick de l'âge 2 | 322 (322) | 322 (322) | 322 (322) |
| Tick de l'âge 3 | 403,8 (403) | 412,7 (400) | 445,0 (411) |

Parts et comparaisons appariées :

| Lecture | cap 1 | cap 2 | cap 3 |
|---|---|---|---|
| Parties où le bois limite la transformation | 183/183 | 183/183 | 183/183 |
| Parties sans aucune planche | 0/183 | 0/183 | 0/183 |
| Parties à ≥ 2 camps | 0/183 | 183/183 | 183/183 |
| Parties à ≥ 3 camps | 0/183 | 0/183 | 183/183 |
| Parties atteignant l'âge 3 | 180/183 | 168/183 | 168/183 |
| Mark : mieux / pire que cap 1 (apparié) | — | 71 / 101 | 60 / 114 |
| Planches : mieux / pire | — | 81 / 102 | 48 / 135 |
| Bois extrait : mieux / pire | — | 97 / 86 | 27 / 154 |
| Population : mieux / pire | — | 23 / 72 | 20 / 75 |
| Ligne `tools` : mieux / pire | — | 38 / 47 | 15 / 70 |

Par carte (Mark moyen) : `base` 0,675 / 0,655 / 0,633 · `mirror` 0,693 / 0,667 / 0,654 ·
`far` 0,683 / 0,562 / 0,565.

La posture qui gagne à `campCap = 1` (`ws:shipped get:managed houses:prefer order:layered`), carte
par carte — toutes les autres postures sont dans le même ordre de grandeur :

| Carte | cap 1 | cap 2 | cap 3 |
|---|---|---|---|
| `base` | **0,862** (bois 2 020, planches 80, `tools` 40, ateliers staffés 1 109 ticks, eau<100 % 0, pop 67) | 0,525 (bois 723, planches 26, `tools` 0, ateliers 13, eau 101 ticks, pop 48) | 0,535 (bois 382, planches 28, `tools` 0, ateliers 15, eau 100 ticks, pop 48) |
| `mirror` | 0,913 (3 434 / 868 / 52 / 1 722 / 0 / 63) | 0,861 (3 436 / 804 / 52 / 1 719 / 0 / 63) | 0,873 (1 740 / 64 / 40 / 2 520 / 0 / 61) |
| `far` | 0,883 (1 729 / 80 / 40 / 902 / 0 / 63) | 0,716 (40 / 16 / 0 / 20 / 84 / 44) | 0,762 (40 / 20 / 0 / 21 / 0 / 51) |

Le joueur livré (`baseline`, 24 habitants, aucune maison achetée) fait l'inverse : il **gagne** un
peu à `campCap` 2 et 3 — `base` 0,524 → 0,542 → 0,552, `mirror` 0,508 → 0,524 → 0,552, `far`
0,508 → 0,524 → 0,532.

## 7. Tableau comparatif

| Question | cap 1 | cap 2 | cap 3 |
|---|---|---|---|
| La chaîne produit-elle plus de planches ? | référence | non : médiane 80 → 40 | non : médiane 80 → 42 |
| Les ateliers tournent-ils plus souvent ? | référence | non : médiane 633 → 20 ticks | non : 633 → 30 ticks |
| Le bois est-il mieux extrait ? | référence | non (médiane 1 229 → 128) | non (1 229 → 99) |
| Les camps sont-ils staffés ? | oui, 1 305 ticks | oui, 2 445 ticks | oui, 3 747 ticks |
| La colonie progresse-t-elle ? | 180/183 à l'âge 3 | 168/183 | 168/183 |
| Population finale | 43,0 | 40,3 | 40,3 |
| Eau couverte | 0 tick médian sous 100 % | 26 ticks médians | 23 ticks médians |
| Économie | argent moyen 18 158 | 15 228 | 14 444 |
| Mark moyen / médian | 0,680 / 0,71 | 0,630 / 0,58 | 0,620 / 0,56 |

## 8. Analyse des compromis

**Ce que `campCap = 2` améliore réellement.** Le nombre de ticks-camp staffé double (1 305 →
2 445), la ligne `industry` monte (1,50 → 2,00), les postes d'industrie passent de 1,31 à 1,73, et
le joueur livré — qui ne construit ni atelier ni maison — y gagne 0,018 de mark. Le bois extrait est
« mieux » dans 97 parties sur 183.

**Ce qu'il dégrade.** La médiane du mark tombe de 0,71 à 0,58, la population finale de 48 à 44, la
ligne `tools` de 14,4 à 9,6, les planches de 80 à 40, et les ticks-atelier staffés de 633 à 20. Les
183 parties appariées perdent 101 fois contre 71 gains, et la population ne progresse que dans 23
parties contre 72 reculs. `campCap = 3` est plus net encore : 114 pertes, `tools` 15 victoires pour
70 défaites.

**La chaîne complète bois → planches → industrie.** Extraire plus ne sert à rien si la
transformation s'arrête : à `campCap = 2` la médiane du bois extrait s'effondre à 128 unités alors
que le stock de bois final monte à 104 — le bois s'accumule parce que les ateliers ne le
consomment plus (bois consommé médian : 1 224 → 40). La chaîne ne se bloque pas faute de matière,
elle se bloque en aval.

**Le mécanisme mesuré.** Sur `base`, la posture élue :

- `cap 1` : 1 camp, 13 postes au repos aux ticks de facture, `tools` oscille 0 ↔ 24, eau stable à
  160, planches 52, aucun tick sous 100 % de couverture d'eau.
- `cap 2` : 2 camps, **39 postes au repos** à chaque tick de facture, `tools` reste à **0**, l'eau
  oscille 0 ↔ 20 pour 48 habitants, et les **quatre ateliers finissent au repos volontaire**
  (`active: false`), donc planches 1 et plus aucune fabrication d'outils.

L'enchaînement le plus cohérent avec ces traces — **hypothèse, pas expérience d'ablation** :

1. le camp supplémentaire ajoute un poste staffé, or la réserve d'outils que le jeu facture
   (`toolReserveTarget`) vaut un outil par poste staffé : la facture D7 grandit ;
2. le joueur scripté ne constitue jamais cette réserve (c'est exactement le pas C du plan), donc la
   facture n'est plus payée : 39 postes se reposent un tick sur vingt ;
3. ces 39 postes comprennent des puits, donc la production d'eau est sautée un tick sur vingt
   pendant que la colonie boit : le stock d'eau glisse vers 0 ;
4. sous `eau < population`, la bande de repos du harnais (`tests/selfplay.governor.ts`, §« workshops »)
   met les ateliers au repos volontaire et ne les réveille qu'au-dessus de `2 × population` — seuil
   que la colonie n'atteint plus ;
5. sans atelier, ni planches ni outils : le verrou se referme.

À `cap 1`, la même règle existe mais la facture reste payable (`tools` revient à 24, 13 postes
seulement), donc la bande de repos ne s'arme jamais.

**Coût en main-d'œuvre.** Les bras libres baissent (7,5 → 6,4 → 5,8) et les postes vitaux passent de
29,0 à 27,5 : le camp supplémentaire ne crée pas de main-d'œuvre, il en déplace.

**Effets secondaires sur la progression.** L'âge 2 reste atteint au même tick (322), l'âge 3 glisse
de 404 à 445 ticks en moyenne, et 12 parties de plus n'atteignent pas l'âge 3 (180 → 168).

**Corrélations à ne pas lire comme des causes.** Le bois extrait et le mark vont dans le même sens à
`cap 2` mais pas à `cap 3` ; le stock d'argent baisse sans que les ticks de déficit baissent, parce
que la colonie est plus petite et plus pauvre, pas parce qu'elle dépense plus.

## 9. Limites et métriques indisponibles

- **Une seule variable, un seul banc** : 61 postures, 3 cartes 16 × 16 de 2 400 ticks, sans
  événements. Rien ici ne dit ce que `campCap` vaut sur la carte livrée 24 × 24 ni en partie longue.
- **`campCap` ne pilote que la construction** : il plafonne `countType(state, "lumberCamp")` dans
  le harnais (`tests/selfplay.governor.ts`). Le jeu livré n'a pas ce paramètre.
- **Bois extrait = brut** : lu sur `TickFlows.woodProduced`, donc il inclut la repousse
  (Step018) ; `extrait > initial − restant` est normal.
- **Planches consommées = delta de stock** : la simulation ne publie pas de flux de consommation de
  planches ; le chiffre inclut donc toute sortie de stock (construction, outils), pas seulement les
  chantiers.
- **Argent** : `TickFlows` ne sépare pas recettes et entretien ; « ticks de baisse d'argent » compte
  les ticks où le stock baisse, sans dire laquelle des deux lignes l'a fait.
- **Couverture d'eau** : `waterServed(stock, production, population)` est la lecture du panneau
  (tick suivant), pas le `waterServed` interne du tick, qui n'est pas exporté. C'est une
  approximation documentée, jamais présentée comme la consommation réelle.
- **« Bois limitant »** : mesuré par `plankThroughput(state) < ateliers staffés`, ce qui donne
  183/183 dans les trois variantes (premier tick médian 328) — la métrique ne discrimine pas, parce
  qu'elle s'arme dès que la chaîne démarre. Elle n'est donc pas utilisée pour classer.
- **Camps** : les bâtiments ne sont jamais détruits par ce harnais, donc « construits » = « présents ».
- **Pas de mesure de « temps avant rupture »** au-delà du premier tick de faim de bois (médiane 328
  dans les trois variantes).

## 10. Recommandation argumentée

**Garder `campCap = 1` comme valeur écrite du banc pour l'instant, et ne pas l'élire comme
correctif.** Sur le protocole des 183 parties, 2 et 3 ne tiennent pas la promesse du plan : les
planches, les outils et la population baissent, le mark médian perd 0,13 à 0,15, et la seule chose
qui monte est le nombre de camps — c'est-à-dire la variable elle-même.

Le point important n'est pas « 1 est le bon chiffre » mais : **le blocage mesuré n'est pas le nombre
de camps, c'est la facture d'outils et la bande de repos du harnais**. `campCap = 1` reste la
référence parce que c'est la valeur sur laquelle les 183 parties et les pins existants sont
échelonnés, pas parce qu'elle serait optimale.

Conséquence pour le plan : le pas B ne peut pas être conclu avant le pas C. Une fois la réserve
d'outils lue par le joueur, la facture cesse d'être un piège et `campCap` 2/3 doit être **re-mesuré**
sur les mêmes 183 parties — les compteurs de ce pas sont prêts pour cela (`LEARN_CAMP_CAP`).

Niveau de confiance :

- **Élevé** sur la mesure : 549 parties déterministes, 183 couples appariés, trois cartes
  concordantes, témoin reproduisant Step116 au chiffre près.
- **Moyen** sur le mécanisme : la trace sur `base` est directe (39 postes au repos, ateliers en
  `active: false`, `tools` à 0), mais l'enchaînement n'a pas été isolé par ablation (par exemple
  `wearEnabled: false` ou `campCap = 2` avec la bande de repos désarmée).
- **Faible** sur la généralisation au jeu livré : le harnais n'est pas la partie du propriétaire.

## 11. Validations exécutées

- `./node_modules/.bin/tsc --noEmit` : OK.
- `./node_modules/.bin/eslint .` : 0 constat.
- `node node_modules/vitest/vitest.mjs run` : **271 passés / 6 ignorés**, 44 fichiers (39 passés,
  5 ignorés), 15,47 s.
- `node tools/agent/check-scenarios.mjs` : **9/9** scénarios, 9,3 s.
- `node tools/testing/audit-vacuity.mjs` : 52 fichiers, 293 déclarations, **0 constat**.
- `node tools/testing/probe-mutations.mjs --fast` : **5 attrapées / 0 survivante**, 79,2 s.
- Banc : 3 passes (`cap 1`, `cap 2`, `cap 3`) de 183 parties, 112 s chacune ; `cap 2` rejoué →
  lignes identiques ; passe sans variable d'environnement → identique à `cap 1`.
- Build non lancé : aucun fichier de `src/` n'a été touché.

## 12. Fichiers modifiés

| Fichier | Changement |
|---|---|
| `tests/learn-governor.test.ts` | `campCap` lu depuis `LEARN_CAMP_CAP` (défaut 1, 1-3 acceptés) et passé à `playGame` ; sous `LEARN_RUNS=1`, un compteur par tick imprime une ligne JSON par `posture@carte` (bois, planches, outils, camps, main-d'œuvre, argent, eau, âges). Aucune assertion nouvelle, aucun barème touché. |
| `docs/roadmap/Step118-camp-cap-measurement.md` | ce rapport (nouveau) |
| `docs/roadmap/README.md` | pointeur « Current step » (Step117 devient « Previous ») |

Aucun fichier de `src/`, aucun scénario, aucun réglage, aucune carte.

## 13. État Git final

HEAD reste `e59dbb5`. Aucun commit, aucun push.

Apportés par cette étape :

| Fichier | État |
|---|---|
| `docs/roadmap/Step118-camp-cap-measurement.md` | nouveau (non suivi) |
| `tests/learn-governor.test.ts` | modifié (déjà modifié par Step116 avant l'étape) |
| `docs/roadmap/README.md` | modifié (déjà modifié par Step117 avant l'étape) |

Le reste de l'arbre de travail est inchangé par rapport au §2.
