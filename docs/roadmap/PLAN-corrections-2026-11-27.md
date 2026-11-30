# Plan de correction — les incohérences du gouvernor (27 novembre 2026)

Statut : **proposition, rien n'est exécuté.** Aucune ligne de `src/`, de `tests/` ni de
`docs/STATE.md` n'a bougé pour écrire ce plan. Chaque pas ci-dessous est un pas à part entière,
avec sa mesure, sa garde et — quand il touche une règle — une décision qui t'appartient.

Voir : `Step115-reference-order.md` (l'ordre élu), `Step114-smart-governor.md` (l'ordre calculé),
`Step113-teach-the-governor.md` (le budget livré et le joueur élu), `Step112-material-taxes.md`
(l'entretien du dernier palier, et la question laissée ouverte), `Step107-governor-objectives.md`
(le barème), `Step111-governor-ladder-depth.md` (la pierre et la portée du palier).

---

## 1. Ce que l'observation du 27/11 a établi

Carte `base`, 2 400 ticks, posture `LAYERED_TUNING` (`ws:shipped get:managed houses:prefer
order:layered`), meilleure posture du classement. Réserve saine : **0 mort, 0 départ, 0 poste sans
ouvrier**, 24 maisons (5 au palier 2, 19 au palier 3), 8 techs, marque **0,826** (miroir 0,916,
lointaine 0,858).

| # | Constat mesuré | Où ça vit | Ce que ça coûte |
|---|---|---|---|
| 1 | **1 864 / 1 864 factures d'entretien de palier 3 impayées**, sans aucune conséquence | **règle de jeu** — `payResidenceUpkeep` renvoie le nombre d'impayés, la valeur est ignorée dans `tick.ts:127` | le seul prix du dernier palier ne mord pas : la hauteur est gratuite dès qu'on a payé une fois |
| 2 | **Colonie figée à t487** : 1 913 ticks sans un bâtiment neuf, 97 673 pièces inutiles | règle + joueur — rien à acheter, rien à faire de l'argent | 80 % de la partie ne produit plus rien à observer |
| 3 | **Main-d'œuvre mangée par la survie** : 35 puits + 15 fermes + camp + carrière, **1 atelier staffé sur 4** | **arithmétique du jeu** — ferme 2 nourriture/1 main, puits 2 eau/1 main (jobCapacity 1) | sans tech, 1 colon = 1 main pour survivre : **zéro main pour l'industrie** |
| 4 | **Planches figées à 52, bois 1, outils 0** : la chaîne ne tourne pas | joueur (`campCap = 1`, 4 ateliers) + fabrication d'outils | l'étage qui paie tout le reste est à l'arrêt, donc la facture 1 ne peut pas être payée |
| 5 | **Facture d'outils 53 postes / 20 ticks jamais payée** → ~40 postes se reposent un tick à chaque échéance, couverture d'eau 0 % sur ces ticks | joueur (aucune réserve d'outils) + règle (D7) | la survie elle-même saute un tick sur cinq |
| 6 | **`industry 6/6`** alors que 3 ateliers tournent à vide | **barème** — `OBJECTIVES.industry` compte `b.active`, pas les postes staffés | la note dit que l'industrie tourne quand elle est éteinte |
| 7 | **Surconstruction non notée** : 35 puits (34 suffisent), 18 fermes (76 produits pour 67 besoins), 3 parcs sans personnel, 67 lits pour une cible de 18 | joueur (marges écrites) + barème (aucune ligne « ce qui est en trop ») | l'argent et les mains partent dans le décor, et rien ne le dit |
| 8 | **Le barème se lit sur un tick de facture** : 2 400 % 20 = 0, donc `tools` et le repos des postes sont lus **juste après** la facture | **banc** — l'instant de lecture | `tools 0/8` peut être un artefact, pas une faillite |

Les constats 6, 7 et 8 sont les plus gênants **pour la suite** : tant que l'instrument ment, on ne
peut pas mesurer les correctifs 1 à 5. C'est pourquoi l'instrument passe en premier.

---

## 2. Le principe de découpage

1. **L'instrument avant le remède.** On corrige le barème et l'instant de lecture avant de toucher
   au joueur ou aux règles : sinon on mesure un correctif avec une note fausse.
2. **Un pas = une incohérence.** Un pas, un commit, un rapport `docs/roadmap/StepNNN-*.md`, une
   ligne `docs/STATE.md`, un pointeur `docs/roadmap/README.md`.
3. **Le harnais d'abord, les règles ensuite.** Les pas A à D ne touchent que `tests/` : aucun
   risque pour le jeu livré, `SHIPPED_TUNING` figé, pins Step085/106/107/113/114 conservés.
4. **Aucune règle sans décision.** Les pas E et F te sont soumis avec des options et l'effet
   attendu ; je mesure, tu tranches.
5. **Chaque pas est mesuré** sur les trois cartes de `BENCH_MAPS`, mêmes postures, même banc
   (183 parties ≈ 165 s), et sous les cibles strictes de Step109 quand le classement bouge.
6. **Aucun pas ne mélange deux causes.** Si une mesure ne bouge pas, le pas s'arrête et le rapport
   dit pourquoi — on ne compense pas avec un second réglage.

---

## 3. Les pas, dans l'ordre

### Pas A — le barème dit la vérité (banc, aucune règle)

**Constat** 6 et 8. Deux défauts, une seule portée : la note.

- `industry` compte les bâtiments **actifs** (camp, carrière, atelier) ; il doit compter ce qui
  **tourne**. Proposition : `b.active && b.staffed`, c'est-à-dire la même lecture que
  `toolReserveTarget` dans `src/domain/building/tools.ts` — aucune constante nouvelle, une loi
  existante relue.
- Le barème lit l'état final **sur un tick de facture**. Proposition : lire l'état à `tick - 1`
  (juste avant que la facture ne tombe), ou échantillonner hors ticks multiples de 20. C'est un
  changement d'une ligne dans le banc, pas dans `scoreGame`.

**Validation** — re-marquer les 183 parties et publier l'écart par posture. Attendu : `industry`
tombe de 6/6 à 1/6 sur la posture gagnante, `tools` remonte de 0 à 1-4 selon les postures, et le
classement peut bouger. Le rapport dira **lequel des deux** défauts déplace quoi, séparément.

**Décision pour toi** — staffé, ou « staffé et pas en repos pour outils » ? (le repos D7 est
transitoire ; compter le poste staffé est plus stable, compter le poste productif est plus honnête).
Je recommande **staffé**, avec la ligne `tools` pour dire le repos.

**Coût** : une passe de banc, aucune règle, aucun risque pour le jeu livré.

---

### Pas B — la chaîne a de quoi tourner (joueur)

**Constat** 4. `campCap = 1` est une limite écrite du joueur : 1 camp (+2 bois) + le centre (+1)
alimentent 4 ateliers qui en demandent 8. La chaîne est donc coupée par construction, et les
planches se figent — ce n'est pas la colonie qui est pauvre, c'est le joueur qui n'a jamais le
droit d'ouvrir une deuxième scierie.

**Ce qui change** : `campCap` cesse d'être un chiffre écrit et se lit sur le besoin de la chaîne
(ateliers × 2 bois par tick, divisé par le rendement du camp), avec un plafond nommé. Posture
opt-in, jamais un défaut.

**Validation** — sur `base`, mesurer `campCap` 1 (témoin), 2 et 3, et publier : planches, bois,
outils, ateliers staffés, ticks sans couverture d'eau. Puis les 183 parties avec la meilleure valeur.
**Attendu** : planches qui montent, outils qui existent, facture D7 payée, couverture d'eau qui
cesse de tomber à 0 % un tick sur cinq.

**Décision pour toi** — aucune : c'est le joueur des tests. Mais le chiffre retenu sera écrit dans
le rapport comme une **posture mesurée**, pas comme la vérité du jeu.

**Coût** : 3 passes mono-carte + 1 passe de banc.

---

### Pas C — le gouvernor paie sa facture d'outils (joueur)

**Constat** 5. Le jeu publie déjà la réserve à tenir (`toolReserveTarget` = 1 outil par poste
staffé). Le joueur ne la lit pas : il construit ses ateliers, puis ne commande jamais la
fabrication qui remplit la réserve, donc la facture tombe sur un stock vide et la moitié des postes
se repose.

**Ce qui change** : le joueur lit `toolReserveTarget(state)` et, quand le stock est en dessous,
traite la fabrication d'outils comme une priorité du **cœur fixe** (comme les ateliers et les
entrepôts), pas comme un groupe de croissance.

**Validation** — même grille que B : `unpaid` de la facture D7 (postes en repos), couverture d'eau
par tick, outils en fin de partie. **Attendu** : `unpaid` → 0, la couverture d'eau ne s'effondre
plus aux ticks de facture.

**Décision pour toi** — aucune (harnais). Si la mesure montre qu'il faudrait **changer la taille de
la facture** (intervalle 20, 1 outil/poste, 4 outils par lot), ce n'est plus ce pas : c'est une
question d'équilibrage, et elle te revient (voir §4, ligne D7).

**Coût** : 1 passe mono-carte + 1 passe de banc.

---

### Pas D — les marges de construction (joueur)

**Constat** 7. Trois marges écrites qui ne se relisent pas :

- le puits : `ceil(pop / rendement) + 1` — le `+1` devient un puits entier à chaque pallier
  (35 pour 67 colons, 34 suffisent) ;
- les parcs : construits jusqu'à 3 sur `pollution > 25`, sans regarder s'il reste une main pour les
  tenir (3 parcs sans personnel) ;
- les fermes : le plan de réserve en demande 18, la production est de 76 pour 67 besoins.

**Ce qui change** : le `+1` ne se pose que si la citerne est sous **deux ticks** (la doctrine du
jeu, pas un chiffre neuf) ; un parc ne compte que s'il est staffé ou si la pollution est au-dessus
du plafond d'admission ; la surproduction de fermes est laissée au plan (elle est voulue) mais
**notée** par le barème (voir ci-dessous).

**Validation** — mains libérées, or dépensé, `feed`/`drink`, et le nombre de bâtiments en fin de
partie. **Attendu** : au moins 2 à 3 mains rendues à l'industrie sans perdre un tick de réserve.

**Décision pour toi** — le barème doit-il **pénaliser le surplus** (fermes au-delà du besoin, lits
au-delà de la cible, parcs sans personnel) ? Aujourd'hui `scoreGame` ne paie rien pour l'excès mais
ne le coûte rien non plus : une colonie qui gaspille marque autant qu'une colonie économe. J'y vois
une neuvième incohérence ; je ne l'ajoute pas sans ton accord, parce que ça change ce que « bien
jouer » veut dire.

**Coût** : 1 passe mono-carte + 1 passe de banc.

---

### Pas E — l'entretien impayé a une conséquence (règle — décision)

**Constat** 1, le trou laissé ouvert par Step112. Aujourd'hui 1 864 factures sur 1 864 sont
impayées et la colonie ne s'en aperçoit pas : le prix du dernier palier est décoratif.

Je te soumets quatre postures, toutes sans état nouveau (le contrôle se fait au tick de facture,
comme la facture elle-même) :

| Option | Ce qui arrive à une maison qui ne paie pas | Effet attendu | Remarque |
|---|---|---|---|
| **E0 — rien** (aujourd'hui) | la facture est due, jamais sanctionnée | la hauteur reste gratuite ; 19 maisons de palier 3 pour 0 pierre | à garder seulement si tu veux que la hauteur soit un droit acquis |
| **E1 — le dernier étage ferme** | la maison redescend au palier 2 (perd un lit, paie moins d'impôt) jusqu'à ce qu'elle puisse payer | la hauteur devient un **entretien**, pas un achat ; la colonie doit choisir entre grandir et tenir | le plus lisible ; aucune migration (recalculé au tick de facture) |
| **E2 — la maison s'éteint** | la maison devient inactive (0 lit, 0 impôt, 0 entretien) tant que la facture n'est pas payée | même effet, réversible sans perdre le palier | plus doux que E1, mais illisible (« pourquoi ma maison ne compte plus ? ») |
| **E3 — la colonie perd des habitants** | un départ par maison impayée, comme une soif non étanchée | la facture mord sur la population, pas sur le bâti | le plus violent ; à ne considérer que si tu veux que la hauteur tue |

**Ce que je recommande** : **E1**, mesuré contre E0. C'est la lecture de Kingdoms Reborn (le niveau
se tient, il ne s'achète pas) et la seule qui rende la pierre et les outils structurellement rares
en fin de partie — exactement ce que Step112 cherchait. Mais E0 est un choix défendable : dans ce
cas, la facture devrait disparaître du jeu plutôt que rester impayée sans effet.

**Validation** — mêmes cartes, 2 400 ticks, deux bancs comparés : palier 3 atteint, pierre en fin
de partie, factures impayées, marque. Puis la garde Step112 mise à jour avec la valeur constatée
(elle affirme aujourd'hui un entretien qui ne mord pas).

**Coût** : 1 pas de règle, 3 tests à écrire (payé / impayé / re-payé), 2 passes de banc.

---

### Pas F — le prix du dernier palier (règle — décision, **après** E)

**Constat** 1 (le chiffre) : 19 maisons × (2 pierre + 1 outil) / 20 ticks = **38 pierre + 19 outils
par 20 ticks**, soit la production entière de la carrière pour la seule hauteur, en plus de la
facture D7 des 53 postes. Tant que E n'a pas été mesuré, ce prix ne veut rien dire : on ne sait pas
s'il est trop cher ou s'il n'est simplement jamais payé.

Options, à ne mesurer qu'après E :

| Option | Ce que ça change | À vérifier |
|---|---|---|
| **F0** 2 pierre + 1 outil / 20 ticks | rien (statu quo) | paliers tenus en fin de partie avec E1 |
| **F1** 1 pierre + 1 outil / 20 ticks | la pierre redevient disponible pour la croissance | le palier reste-t-il possible sans étrangler les fermes ? |
| **F2** 2 pierre / 20 ticks (sans outil) | la hauteur ne concurrence plus l'atelier | les outils redeviennent-ils un bien sans usage ? |
| **F3** intervalle 30 ticks | facture plus rare, plus grosse | l'irrégularité est-elle lisible par le joueur ? |

**Décision pour toi**, après lecture du rapport de E.

**Coût** : 1 pas de règle + 2 passes de banc.

---

### Pas G — la trésorerie sans emploi (design — hors périmètre immédiat)

**Constat** 2. 97 673 pièces en fin de partie, colonie figée à t487. Ce n'est pas une incohérence
d'implémentation : c'est la question du puits monétaire et de la fin de partie, déjà connue
(Step072, Step112). Je ne la mets **pas** dans ce plan : elle demande une intention de design
(quoi acheter avec l'argent ?), pas une correction. Elle est listée ici pour que la colonie figée ne
passe pas pour un bug des pas A-F.

---

## 4. Les décisions qui t'appartiennent

| # | Question | Options | Ma recommandation | Quand |
|---|---|---|---|---|
| 1 | Que compte `industry` ? | staffé / staffé et productif | staffé, avec la ligne `tools` pour le repos | pas A |
| 2 | Le barème doit-il coûter le gaspillage ? | oui (nouvelle ligne ou pénalité) / non | oui, une ligne « surplus » légère ; c'est la seule façon de rendre le constat 7 visible | pas D |
| 3 | Une maison qui ne paie pas son entretien | E0 rien / E1 perd un étage / E2 s'éteint / E3 fait partir un colon | E1 | pas E |
| 4 | Le prix du dernier palier | F0 2+1 / F1 1+1 / F2 2 pierre / F3 30 ticks | à voir après E | pas F |
| 5 | L'industrie sans technologie est-elle voulue ? | (a) oui, la tech est le seul slack / (b) une boucle de survie doit rendre des mains | mesurer (a) d'abord : c'est la loi actuelle et elle est cohérente | pas D, en note |

La question 5 est celle que je ne veux **pas** trancher à ta place : avec les constantes actuelles,
1 colon = 1 main pour se nourrir et boire (`FOOD_PER_FARM_PER_TICK = 2`, `WATER_PER_WELL_PER_TICK = 2`,
`jobCapacity = 1`), donc **une colonie sans technologie a exactement zéro main pour son industrie**.
Ce n'est pas un bug, c'est une loi du jeu, et elle explique à elle seule les constats 3 et 4. Si tu
veux que l'industrie existe tôt, il faut desserrer une des deux boucles — et c'est un rééquilibrage,
pas une correction.

---

## 5. Ce que ce plan ne touche pas

- `SHIPPED_TUNING` reste figé ; aucune posture nouvelle n'est un défaut.
- Les pins Step085, 106, 107, 113, 114 restent, et leurs chiffres ne bougent pas sans un pas dédié.
- F14 (registre cumulé des pertes), F16, la fin de partie : hors périmètre.
- `save.ts` n'est pas découpé ; aucun pas n'ajoute d'état sauvegardé (les options E1/E2 se recalculent
  au tick de facture, comme la facture).
- Aucun `as`, aucune règle touchée sans décision écrite dans le rapport du pas.
- Aucune nouvelle politique de harnais n'est activée par défaut.

---

## 6. Ordre, coût, critère de sortie

| Pas | Portée | Coût | Prérequis |
|---|---|---|---|
| A — barème honnête | `tests/selfplay.objectives.ts` + banc | 1 passe de banc (~165 s) | — |
| B — la chaîne tourne | `tests/selfplay.governor.ts` | 3 mono-cartes + 1 banc | A (pour lire le gain) |
| C — réserve d'outils | `tests/selfplay.governor.ts` | 1 mono-carte + 1 banc | B (la chaîne doit produire) |
| D — marges | `tests/selfplay.governor.ts` (+ barème si décision 2) | 1 mono-carte + 1 banc | B, C |
| E — entretien qui mord | `src/domain/simulation/tick.ts`, `residence.ts`, tests | 3 tests + 2 bancs | **décision 3** |
| F — prix du palier | `src/content/buildings.ts`, `residence.ts`, tests | 2 bancs | E mesuré |
| G — trésorerie | — | — | hors plan |

**Critère de sortie du plan** : sur `base` à 2 400 ticks, une colonie qui (1) paie sa facture
d'outils sans perdre de tick d'eau, (2) fait tourner plus d'un atelier sur quatre, (3) tient son
dernier palier avec l'entretien payé ou assume la chute d'étage, et (4) est notée par un barème dont
chaque ligne se vérifie à la main. À ce moment seulement, la trésorerie de 97 673 pièces devient une
question de design et non un symptôme.

**Réponse attendue de toi** : les décisions 1 à 4. Sans elles, je peux exécuter A à D (harnais
seulement) et m'arrêter devant E.
