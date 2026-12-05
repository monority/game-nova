# Step151 — L'âge de pierre (chantier ouvert, 2026-12-04)

**Statut : WORK IN PROGRESS. Non commité. Suite ROUGE de 21 tests / 354, tous
dans le banc self-play et tous documentés au §6 (§5 = ce qui est réparé).**
Aucun chiffre de ce document n'est une livraison : c'est la mesure d'un modèle
que l'owner a demandé et qu'il reste à finir de payer. §9 = le plan de mesure
(réparer l'instrument, rendre l'âge vivant) ; §10 = le plan de contenu (l'âge de
pierre comme société archaïque, et les inventions qui la font évoluer) ; §11 =
deux décisions de l'owner du 2026-12-04 (les impôts sortent de l'âge 1, le camp
est un choix du joueur) ; §12 = l'audit de la chronologie **réelle** des
inventions, et ce qu'il change dans la chaîne de §10.3 ; §13 = la question du
point de départ (bande nue ou savoirs hérités) et sa réponse de game design ;
§14 = la sortie des fermes de l'ouverture, remplacées par une cueillette sur
gisements finis ; §15 = ce qui a été **écrit et mesuré** (l'âge de pierre livré
sans ferme), et ce qui reste rouge.

---

## 1. La décision de l'owner

Trois phrases, dans l'ordre où elles sont tombées :

1. « Le fait d'avoir une usine n'a pas de sens. L'âge 1 devrait être l'âge de
   pierre, l'âge des australopithèques. »
2. « L'atelier arrivera plus tard. L'âge 1 est un âge primitif. »
3. « **L'argent n'existe pas à l'âge de pierre. Ce n'est pas logique.** »

La troisième transforme le sujet : ce n'est pas un problème de nom ni de porte
d'âge, c'est le modèle économique de l'âge 1 qui est faux. Elle fixe la forme :

- l'âge 1 ne paie **rien** en argent et ne **rapporte** rien en argent ;
- la monnaie naît à l'âge 2, avec l'atelier — c'est-à-dire avec la première
  chose qui transforme du travail en bien échangeable ;
- l'atelier est un bâtiment de l'âge 2, et l'ouverture n'en offre plus.

## 2. Les FAITS qui ont mené là (mesurés, pas supposés)

- **Aucun bâtiment n'était bloqué par l'âge.** `requiredAge` existe, il est
  appliqué au placement et à la palette, mais seule la maison de niveau 3 s'en
  servait. L'atelier était disponible au tick 0.
- **L'ouverture offrait deux ateliers gratuits** (`composeD2Colony` :
  « placement costs are not charged »), donc l'atelier n'était même pas une
  décision du joueur.
- **Les planches étaient la monnaie du logement** (1 planche par maison) et
  l'atelier la seule source de planches. Les 12 planches de départ n'existaient
  que pour casser cette boucle.
- **Les deux ateliers étaient toute la recette du jeu** :

| ouverture | taxes | commerce | entretien | net |
|---|---|---|---|---|
| d'hier (2 ateliers) | 10 $ | +4 $ | −13 $ | **+1 $/tick** |
| sans atelier | 10 $ | 0 $ | −11 $ | **−1 $/tick** |

- Mesuré sur 600 ticks après retrait des ateliers seuls (une ligne dans
  `buildings.ts`, modification annulée depuis) : **chiffres identiques au tick
  près** (porte t170, 1 266 $, pop 24), preuve que la porte d'âge seule ne
  règle rien — l'ouverture contournait la validation.

## 3. Le modèle implémenté (sur le disque, non commité)

| règle | fichier | contenu |
|---|---|---|
| devise bois | `src/content/buildings.ts` | `woodCost` sur chaque bâtiment : maison 3, ferme 3, camp 2, carrière 8, puits 5, parc 4, atelier 6 + 2 pierre ; entrepôt reste 2 planches + 8 pierre (Age 2) |
| atelier | `src/content/buildings.ts` | `requiredAge: 2`, payé en bois et pierre, **jamais en planches** (il est la seule source) |
| ouverture | `src/domain/simulation/state.ts` | 2 ateliers → 0 (22 bâtiments), 12 planches → 0, 12 bois de départ |
| paiement | `placement.ts`, `commands.ts` | `insufficientWood`, débit du bois, palette affiche `3w` |
| routes | `content/buildings.ts`, `placement.ts`, `commands.ts` | `roadMoneyCostPerCell(state)` : **0 en âge 1** (sentiers), 5 $ ensuite |
| monnaie | `src/domain/economy/economy.ts` | `MONEY_START_AGE = 2` : impôts, commerce, entretien et charge de peuplement rendent **0** avant |
| trésor | `src/domain/resource/resource.ts` | `INITIAL_TREASURY = 0` (on ne donne pas une bourse à un âge qui n'en a pas) |
| recherche | `src/content/techs.ts`, `commands.ts` | prix en **bois** pour l'âge 1 : cropRotation 10, masonry 10, tradeRoutes 12 ; l'âge 2+ garde l'argent |
| UI | `progressionPanel.ts`, `controlsPanel.ts` | une technologie d'âge 1 s'affiche « 10 wood », pas « 0 $ » |

Plus la calibration du plateau : `SHIPPED_WOOD_DEPOSITS` passe de 60 + 40 à
**120 + 120** (§4 bis), seule modification de carte du lot.

Typecheck et lint propres sur ce modèle.

## 4. Ce que la mesure donne (600 ticks, plateau livré)

Après calibration du bois (§4 bis) :

| | avant (2 ateliers, argent) | âge de pierre |
|---|---|---|
| bâtiments au départ | 24 | **22** (aucun atelier) |
| première construction | t172 | **t2** |
| première recherche | t136 | **t1** |
| **porte de l'âge 2** | t170 | **t37** |
| population à la porte | 10 | 14 |
| planches avant la porte | 0 | **0** (l'atelier n'existe pas) |
| planches à t600 | 278 | 74 (toutes après la porte) |
| trésor à la porte | 357 $ | **0 $** (l'argent naît à l'âge 2) |
| état à t600 | âge 2 · pop 24 · 1 266 $ | **âge 2 · pop 24 · 1 210 $** |

**FAIT 1 — l'âge de pierre fonctionne, et il est plus précoce.** Le joueur
construit dès t2 et achète sa première technologie au tick 1, avec du bois. La
boucle maison → ferme → puits → camp existe et la population monte de 10 à 14
sans un sou.

**FAIT 2 — avec 100 bois, il n'atteint pas la porte en 600 ticks.** La porte de
l'âge 1 demande **pop 8 + 8 bâtiments + 30 nourritures + 3 technologies**. À 10,
10 et 12 bois par technologie, il faut 32 bois ; la colonie n'en produit que 40
en 600 ticks, et elle en a dépensé 30 en bâtiments. Le bois est devenu le goulot
que la nourriture était avant Step150 — et §4 bis montre que c'est une question
de quantité, réglée à 240.

## 4 bis. La calibration du bois (le vrai réglage)

Le premier essai gardait les 100 bois du plateau livré : la porte n'arrivait
jamais. Le bois n'était ni un problème de posture ni un problème de rendement —
c'était une **quantité**. Mesuré sur la même session (600 ticks, plateau livré) :

| bois sur le plateau | porte (posture livrée) | porte (postures avides) | état à t600 |
|---|---|---|---|
| **100** (d'origine, 60 + 40) | **jamais** | jamais | âge 1, pop 14, 0 $ |
| 160 (80 + 80) | t37 | **t243** (affamées) | âge 3, pop 41 — fragile |
| **240 (120 + 120, retenu)** | **t37** | **t59** | âge 2/3, pop 24/50 |
| 480 (240 + 240) | t37 | t59 | identique — aucun gain |

**FAIT 3 bis — 240 bois est le point juste.** En dessous, la colonie se nourrit
de ses propres réserves et les postures avides arrivent en retard ou meurent ;
au-dessus, on ne mesure plus aucune différence. Une maison coûte 3 bois, une
ferme 3, un camp 2, une carrière 8, un puits 5, un parc 4 et une technologie 10 à
12 : 240 unités financent l'âge de pierre et le premier âge 2, puis le bois
redevient un flux (camps + régénération du parc).

**FAIT 3 — ce n'est pas le camp qui dort, c'est le gisement qui est fini.**
L'hypothèse évidente — `getters: "shipped"` endort le camp sous le plancher de
triage (constat Step107) — a été testée et **écartée** : les trois postures du
banc (`shipped`, `best measured` et `adaptive`, ces deux dernières avec
`getters: "managed"`) rendent **exactement le même bois, 40**. La vraie cause est
en amont : le plateau livré porte **100 bois en deux gisements** (60 + 40,
`SHIPPED_WOOD_DEPOSITS`), et le camp s'est posé sur celui de **40**, qu'il a vidé
(t 40 bois produits = 40 unités). Le bois de l'âge de pierre est donc une
ressource **finie et rare** : 3 par maison, 2 par camp, 8 par carrière, 5 par
puits, 10 à 12 par technologie — la porte en demande plus que le plateau n'en
donne une fois les routes payées.

**FAIT 4 — le vivier renouvelable existe mais ne suffit pas.** Le parc régénère
1 bois/tick sur une case adjacente (Step018), mais aucun parc de l'ouverture
n'est posé près d'un gisement : mesuré, aucun bois n'est revenu en 600 ticks.
Avec 240 bois, la question ne se pose plus à l'ouverture ; elle revient à l'âge 2,
quand la colonie construit à nouveau (218 à 338 bois consommés sur 600 ticks).

## 5. Le re-pin des tests (campagne du 2026-12-04)

Premier comptage : **127 échecs / 345, dans 27 fichiers**. Après re-pin mesuré :
**21 échecs / 354, dans 4 fichiers** (`323` passent, `10` ignorés). Typecheck et
lint propres.

### 5.1 Ce qui est réparé (10 fichiers de test, 1 fichier de `src/`)

Chaque échec a été tranché par la cause, pas par le nombre :

| Fichier | Cause | Réparation |
|---|---|---|
| `persistence` | la fixture construisait un atelier à l'âge 1 | fixture `stockedState` (âge 2) |
| `structure` | `controlsPanel.ts` à 352 lignes pour un plafond à 349 | fichier resserré à 349 (plafond **non** relevé) |
| `transformation` (2) | la carrière coûtait 4 planches ; l'atelier ne recevait plus de stock zéro | test re-écrit sur la loi bois (8 bois, ni planche ni pierre ni argent) |
| `wear` | la fixture n'avait ni camp (le bois manquait) ni eau | stocks dimensionnés pour les 20 ticks de la facture |
| `economy` | le bonus de planches "smait" les trois lignes mesurées | bois mis à zéro pour le tick mesuré |
| `deactivation` | une sauvegarde v13 restaurée à l'âge 1 comparée à une colonie de l'âge 2 | fixture posée à l'âge 1 (ce que la migration restaure) |
| `analysis` | l'ouverture n'a plus d'atelier : le parc n'absorbait plus rien | les deux émetteurs sont construits par le test |
| `scene-signature` | la fixture est déjà à l'âge 2 | la signature est comparée âge 1 → âge 2 |
| `governor-tools` (4) | 14 bâtiments payés en argent, payés en bois | 40 → 60 bois dans la fixture |
| `session-contract` (2) | le bois est la devise, et l'ouverture ne coupe rien | voir §5.2 |

### 5.2 Le contrat de session a changé de contenu (FAIT mesuré)

`tests/session-contract.test.ts` et `docs/game/12-SESSION-CONTRACT.md` sont
re-mesurés sur la même partie, plateau livré :

| ligne | avant (argent) | après (âge de pierre) |
|---|---|---|
| chaîne du bois | non requise | **requise** : 1 camp + 1 route + 1 ferme en veille |
| recherche | 150 $, tick 50 | **32 bois**, tick 14 |
| recherche seule | ouvre la porte | achète **1** technologie puis se bloque à jamais |
| colons à la porte | 10 | 10 (aucune perte) |

La phrase « aucun bâtiment n'est requis » ("no building is required") est morte
avec Step151 : sans camp, l'ouverture n'a **aucun** bois à dépenser et la porte
reste fermée. C'est une décision produit, pas une virgule — elle est écrite dans
les deux fichiers ci-dessus, pas contournée.

## 6. Ce qui reste rouge : le banc self-play (21 échecs, 4 fichiers)

`selfplay` 13, `park-before-camp` 4, `park-distinct` 3, `governor-tools` 1.
Une seule cause racine, mesurée, et ce n'est **pas** une assertion périmée :

**FAIT 5 — le joueur scripté meurt de soif de bois sur les cartes du banc.**
Carte `SELFPLAY_CONFIG` : **un gisement de 60** (`{ x: 5, y: 5 }`) et un autre de
40 sur les cartes `far`/`mirror`. Le joueur pose un camp (`campCap = 1` par
défaut), sur le petit gisement, le vide en ~20 ticks et **ne déménage jamais** :
mesuré sur `SHIPPED_BENCH_CONFIG`, 600 ticks, `campCap = 1` —

| tick | âge | pop | bois | technos | gisements |
|---|---|---|---|---|---|
| 1 | 1 | 10 | 2 | 1 | 60 / 40 |
| 101 | 1 | 14 | 5 | 1 | **60 / 0** |
| 600 | 1 | 14 | 5 | 1 | 60 / 0 |

Le gisement de 60 reste **intact** à côté d'un camp figé sur celui de 40. La
colonie plafonne donc à pop 18–19 au lieu de 86, n'atteint plus l'âge 3, et les
guards qui épinglent cette ligne (`pop 20`, `pop 86`, `âge 3 prospère`, `park
avant le second camp à t178`, `plafond de réveil bois`) décrivent un monde où le
bois était un matériau et l'argent la devise.

Deux précisions qui ferment les fausses pistes :

- **la politique `park-before-camp` ne fait plus rien** : le camp coûte 2 bois et
  arrive à t4, le parc à t11 — l'ordre s'inverse naturellement, les deux traces
  sont identiques au champ près. Les Steps 127/128 sont **inertes**, pas cassés ;
- **agrandir les gisements ne suffit pas** : essayé à 120 + 120, la colonie
  atteint l'âge 2 (t50, pop 24, 48 bâtiments) mais **l'âge 3 reste hors de
  portée** (nourriture 41 pour un seuil à 60) : ce n'est plus la carte, c'est la
  calibration du joueur (camps, parcs, ordre de construction) face à une devise
  qui est aussi un matériau de construction.

Re-pinner ces 21 tests tels quels figerait une colonie qui **n'atteint plus
l'âge 3** et présenterait l'inertie des Steps 127/128 comme un résultat. Ce lot
ne le fait pas : il documente la mesure.

## 7. Le plan pour le banc (lot suivant, non commencé)

1. **Rendre le joueur scripté compétent à l'âge de pierre** — c'est la ligne du
   contrat de session appliquée au banc : ouvrir un camp sur un gisement vivant,
   le déménager quand la pile est vide, garder un bras libre avant de dépenser le
   bois en maisons. Aucune loi de `src/` à changer : le joueur livré est un
   fichier de test (`tests/selfplay.governor.ts`).
2. **Re-mesurer, puis re-pinner** les 13 références `selfplay` sur la nouvelle
   ligne (elles doivent redevenir des affirmations vraies : pop 20, âge 3,
   garde-manger) — et décider du sort des Steps 127/128 : les retirer, ou les
   re-mesurer sur une carte où le second camp est encore une dépense lourde.
3. **Trancher la calibration** (§8) : prix des technologies, rendement des
   camps, quantité de bois — c'est de l'équilibrage, pas du test.

## 8. Ce qui reste à arbitrer par l'owner

- **Le bois du plateau : 120 + 120 est retenu par la mesure, pas par goût.** Le
  point juste est entre 160 (fragile) et 240 (robuste) ; c'est une ligne de
  contenu, donc réversible en un mot si vous préférez une carte plus dure.
- **La porte de l'âge 2 tombe à t37** (contre t170 avant). C'est trois fois plus
  court : soit c'est la bonne vitesse pour un âge primitif (on en sort vite),
  soit la porte de l'âge 1 demande déjà trop peu (pop 8, 8 bâtiments, 30
  nourritures, 3 technologies). À trancher sur le contrat de session.
- **Le prix des technologies** : 10/10/12 bois est provisoire ; il a été choisi
  pour être « une poignée de ticks d'un camp », pas mesuré.
- **La porte de l'âge 1** : elle demande 3 technologies payées en bois. Si le
  bois reste rare, il faudra soit baisser ce seuil, soit augmenter le rendement
  des camps — deux décisions de design, aucune non mesurée.

## 9. Améliorer l'âge de pierre — le plan (2026-12-04)

Rien n'est commencé. Ce qui suit est une **mesure** de l'âge tel qu'il est, puis
des **PROPOSITIONS**, distinctes des décisions déjà validées du §1.

### 9.1 Ce que la mesure dit de l'âge lui-même (FAITS)

Mesuré avec l'outil agent (`node tools/agent/run.mjs`, carte livrée 24×24, aucun
clic), et sur le joueur scripté du banc :

1. **Les trois quarts de l'âge sont déjà vrais avant le premier tick.** Jour 0 :
   pop 10/10, 22 bâtiments dont **11 en service**, nourriture 60/180, bois 12,
   pierre 0, 0 techno, 0 $. Les jalons de l'âge 1 demandent pop 8, 8 bâtiments
   en service, 30 nourritures, 3 technologies : **trois sont satisfaits à t0**.
   Le seul jalon vivant est la recherche.
2. **L'âge dure 0,62 an.** La porte tombe à t37, et un an vaut 60 ticks
   (`SEASON_LENGTH_TICKS = 15` × 4). À la vitesse 1× (2 ticks/s) cela fait
   **18 secondes**. L'âge primitif est plus court qu'une saison.
3. **Un des trois achats obligatoires ne fait rien dans l'âge qui l'exige.**
   `tradeRoutes` coûte 12 bois — le plus cher — et n'ajoute que
   `workshopCommerce`, or `commercePerTick` rend **0** tant que `moneyExists`
   est faux (`economy.ts`). L'âge de pierre paie donc 12 bois pour un effet qui
   commence à l'âge 2. C'est un droit de passage, pas un levier.
4. **La pierre n'est demandée par rien.** 0 carrière sur 1 500 ticks du joueur
   scripté. Le seul consommateur de pierre de l'âge 1 est la maison de niveau 2
   (4 pierre, une place de plus) : optionnel, donc jamais acheté.
5. **Le joueur scripté s'étend au lieu de progresser, et le banc joue une carte
   qui n'existe plus.** `SELFPLAY_CONFIG` (60 bois) et `SHIPPED_BENCH_CONFIG`
   (60 + 40 = 100) datent de 2026-10 ; le jeu livre 120 + 120. Rejoué sur le
   budget réel, 1 500 ticks donnent : **âge 1**, pop 28, 51 bâtiments, **1
   techno**, 0 carrière, 2 bois, gisement (5,5) **intact à 120** et (11,4) à 2 —
   le camp est resté sur la pile vidée. Le manque n'est donc pas le bois : c'est
   un joueur qui construit au lieu de chercher, et une carte qui n'est pas celle
   du jeu.

### 9.2 Le diagnostic en une phrase (FAIT)

L'âge de pierre n'est pas un âge, c'est un **péage** : trois jalons sur quatre
sont acquis d'avance, et les 32 bois de recherche sont le prix du passage — dont
un tiers pour une technologie qui ne s'allume qu'après.

### 9.3 Les propositions (PROPOSITIONS — aucune n'est validée)

Dans l'ordre de dépendance. Chacune dit ce qu'elle touche et ce qu'elle doit
produire comme mesure.

**P0 — Rendre le banc vrai (aucune ligne de `src/`).**
Carte du banc au budget livré (120 + 120) ; `SELFPLAY_CONFIG` reste daté comme
seed historique, pas comme défaut. Joueur : camp sur la plus grosse pile,
déménagement (retrait + reconstruction) quand la pile meurt, et réserve de bois
avant d'étendre les maisons.
*Mesure attendue* : la ligne du banc rejoint le contrat de session (âge 2 vers
t40, âge 3 atteignable, pop > 20). Les 21 pins ne sont re-mesurés **qu'après**.
*Falsifiable* : si le joueur atteint l'âge 2 mais pas l'âge 3 avec 240 bois, le
§4 bis est à relire — le goulot sera la nourriture ou le travail, pas le bois.
Essayé : le seul changement de budget (sans toucher au joueur) laisse **20
échecs** sur les 4 fichiers — un test passe, un autre casse (`Step086`). La
carte n'explique donc pas les 21 à elle seule.

**P0 EXÉCUTÉ (2026-12-04) — banc seul, aucune ligne de `src/`.** Ajouté à
`tests/selfplay.governor.ts` : `relocateEmptyCamp` (retirer un camp dont les
quatre voisins sont vides, le reposer à côté de la **plus grosse pile vivante**,
en bois, sur une route) et `liveWoodDepositOrder` (les piles vivantes, la plus
grosse d'abord — aucune politique de gisement ne lisait `remaining`). Le
paramètre `relocateCamp` de `playGame` est **faux par défaut**, donc aucun pin
ne bouge. Le banc : `tests/measure-stone-age.test.ts`, opt-in
(`MEASURE_STONE_AGE=1`), 1 500 et 3 000 ticks, sur `SHIPPED_WORLD_CONFIG`.

| ligne | âge | pop | bâtiments | technos | camps | bois | $ |
| --- | --- | --- | --- | --- | --- | --- | --- |
| banc 2026-10 (60 + 40), joueur livré | 1 | 19 | 39 | 1 | 6,5 | 0 | 0 |
| carte livrée, joueur livré | 2 (t150) | 24 | 50 | 3 | 19,6 | 226 | 0 |
| carte livrée, camp qui déménage | 2 (**t70**) | 24 | 50 | 3 | 3,4 | 344 | 0 |
| + 3 camps | 2 (t20) | 16 | 36 | 3 | 3 | 172 | 0 |
| + 3 camps, 3 000 ticks | 2 | 16 | 36 | 3 | 3 | 172 | 11 |
| joueur compétent (`BEST_MEASURED`) | 2 (t27) | 18 | 41 | 3 | 3 | 1 129 | 0 |

Ce que ça dit, et c'est un fait nouveau :

1. **La carte vaut 80 ticks de porte** : t150 → t70 à joueur identique, âge 2
   dans les deux cas. Elle n'était donc pas la cause des 21 échecs, seulement un
   retard.
2. **Le déménagement paie** : la ligne 3 a déjà entamé la seconde pile
   (120 → intact pour le joueur livré, camp resté sur la pile morte).
3. **Le nouveau goulot est l'argent, mesuré** : toutes les lignes de la carte
   livrée atteignent l'âge 2 puis **gèlent** — 0 $, 0 atelier, 0 planche,
   3 technos, et du bois qui s'empile (344 à 1 129) pendant 1 500 à 3 000 ticks.
   L'âge 3 n'est pas perdu faute de bois ni de nourriture : l'atelier, seule
   machine à argent, est derrière un plancher de **50 $** du joueur scripté
   (`affordable(50)`) alors que le trésor oscille entre 0 et 14 $ — l'entretien
   de 36 à 50 bâtiments mange les taxes de 16 à 24 colons. Le plancher est une
   règle de **banc** ; le produit, lui, dit que l'atelier n'a pas de prix en
   argent (6 bois + 2 pierre). Les deux se tranchent en **P0 bis**.
4. **Plus de camps = moins de colonie** : trois camps vident les deux piles
   (60 ticks chacun) et le bois part en camps au lieu de bâtir (pop 16, 36
   bâtiments, 0 carrière) contre pop 24, 50 bâtiments à un camp.

Suite inchangée après ce lot : **21 échecs / 323 passés / 11 sautés** sur 355
(les quatre mêmes fichiers), `tsc` et `eslint` propres. Aucun pin n'a été
re-mesuré ni déplacé : c'est P5, et P3/P4 ne sont pas tranchés.

**P1 — Les jalons de l'âge doivent être vivants à t0.**
Remplacer `bld8` (déjà vrai : 11) par un jalon qui n'est pas acquis — `stone12`
(12 pierre en réserve) ou `housing12` — et ramener `tech3` à `tech2` (20 bois)
pour que l'âge ne soit pas qu'une addition de bois.
*Touche* : `src/content/progression.ts`, et les tests de porte qui l'épinglent.
Aucune loi.
*Mesure attendue* : l'âge 1 demande une carrière et un choix de logement ;
durée **90–150 ticks** (1,5–2,5 ans) au lieu de 37.
*Falsifiable* : si la durée ne bouge pas, c'est que le jalon pierre est acheté
en passant — le seuil est trop bas, pas le jalon faux.

**P2 — Aucune technologie obligatoire ne doit être inerte.**
Soit `tradeRoutes` devient un levier d'âge 1 (transport : l'effet
`logisticsRadius` existe déjà), soit il passe `age: 2` et l'âge 1 en garde deux.
*Touche* : `src/content/techs.ts` (+ mapping d'effet si transport), un test.
*Mesure* : la techno change un chiffre **dans l'âge où elle est achetée**
(rendement, rayon, ou production).

**P3 — Donner un consommateur de pierre à l'âge (choix de design).**
Aujourd'hui la pierre n'entre dans aucune condition. Proposition : faire de la
maison de niveau 2 (4 pierre, +1 place) la voie de croissance de l'âge de
pierre, ce qui rend la carrière nécessaire et fait d'elle le second bâtiment que
l'âge enseigne après le camp.
*Alternative moins chère* : ne rien ajouter et accepter que la pierre soit un
matériau d'âge 2 — P1 choisit alors `housing12`, pas `stone12`.

**P4 — Recalibrer la sortie, seulement après P0–P3.**
Porte de l'âge 2 : t37 aujourd'hui, cible 100–150 si P1 tient. Bois du plateau :
240 a été choisi pour faire passer le péage actuel ; si le péage change, 240 est
à re-mesurer (160 peut redevenir le point juste). Prix des technos 10/10/12 :
re-mesurés contre le rendement réel d'un camp (2/tick).

**P5 — Documenter et re-pinner** sur la ligne obtenue, jamais avant.

### 9.4 Ce que je ne propose pas

- **de nouveaux bâtiments** : six sont plaçables à l'âge 1 (maison, ferme, puits,
  camp, carrière, parc) plus l'atelier verrouillé à l'âge 2 ; un four ou une
  hutte serait du contenu sans système derrière ;
- **un nouveau système** (chaleur, feu, outils) : rien ne le mesure aujourd'hui,
  et l'owner a demandé un âge primitif, pas un second jeu ;
- **relever les seuils de population ou de bâtiments pour rallonger l'âge** :
  cela n'ajoute aucune décision, seulement de l'attente — et ce serait retomber
  dans le défaut que ce document mesure.

### 9.5 Ce qui reste à trancher par l'owner

1. **Durée visée** : l'âge de pierre doit-il durer ~2 ans (120 ticks), ou rester
   un passage court ? Cela fixe P1 et P4.
2. **La pierre** : matériau d'âge de pierre (P1 = `stone12`, P3 oui) ou matériau
   d'âge 2 (P1 = `housing12`, P3 non) ?
3. **`tradeRoutes`** : levier d'âge 1 (transport) ou technologie d'âge 2 ?
   (§10.3 y répond : âge 2, voir §10.8.)
4. **L'atelier à 0 $** (P0 bis) : le produit le laisse payable en matériaux
   seuls (6 bois + 2 pierre) ; le banc exige 50 $ et gèle la colonie. Faut-il
   libérer le plancher du banc, ou considérer que la colonie doit d'abord
   mothballer pour financer son premier atelier ?

Ordre de passage : **P0 seul d'abord** (il ne touche pas au jeu et rend toutes
les autres mesures croyables), puis **P1 + P2 ensemble** (contenu), puis mesurer,
puis **P4**, puis **P5**.

## 10. L'âge de pierre comme société archaïque — plan de contenu (2026-12-04)

Rien n'est implémenté. Le §9 mesure l'âge tel qu'il est et répare l'instrument ;
ce §10 répond à la question posée juste après : **qu'est-ce que l'âge de pierre
doit raconter, et quelles inventions le font avancer.** L'owner a nommé deux
exemples (la roue, les animaux domestiques) : ils servent ici de test, pas de
liste.

### 10.1 Le contexte tel que je le lis (LECTURE, pas décision)

Une **bande**, pas une ville. Six traits, chacun déjà vrai dans le code :

1. **Elle ne possède pas de monnaie.** FAIT (Step151) : `MONEY_START_AGE = 2`,
   l'ouverture n'a ni atelier ni planche, les routes de l'âge 1 sont gratuites et
   l'atelier n'existe qu'à l'âge 2.
2. **Elle ne se spécialise pas.** FAIT (Step149/150) : un poste = une main, une
   ferme nourrit trois bouches, donc presque toute la bande travaille à manger.
   Le premier « spécialiste » de l'âge est une main **libérée**, pas un bâtiment.
3. **Le pays est fini et meurt sous ses pieds.** FAIT : un camp ne draine que ses
   quatre voisins orthogonaux (`extraction.ts`), et le plateau livré ne porte que
   deux piles de 120 bois — 60 ticks de camp chacune, puis il faut bouger.
4. **L'hiver lui parque ses fermes.** FAIT (`workingFarms`, `seasons.ts`) : les
   fermes se reposent selon ce que le grenier peut payer ; la réserve est plafonnée
   à trois stocks de jour 0 (180).
5. **Son savoir se paie en travail.** FAIT (Step151) : les technologies de l'âge 1
   coûtent 10/10/12 **bois**, jamais d'argent.
6. **Mais elle traverse son âge en 37 ticks**, dont trois jalons sur quatre
   acquis au tick 0 (FAIT, §9.1).

Conséquence de lecture : l'âge de pierre n'est pas court parce qu'il est primitif,
il est court parce que **ses inventions ne lèvent aucune contrainte**. Chercher n'y
change pas ce que la bande sait faire ; cela paie un droit de passage. C'est
exactement ce que veut dire « les recherches permettront d'évoluer ».

### 10.2 La loi de contenu (PROPOSITION, à valider)

Une invention de l'âge de pierre est :

- (a) un **geste réel** que la bande ne savait pas faire, nommé comme tel —
  jamais « +10 % de quelque chose » ;
- (b) une **contrainte de §10.1** qui tombe, mesurable **dans l'âge qui la paie** ;
- (c) un effet adossé à une **quantité qui existe déjà** dans la simulation — au
  pire un levier neuf sur une quantité existante, jamais une ressource ni un
  système neufs ;
- (d) un **prix en travail**, jamais en monnaie.

Deux corollaires, dont le premier est déjà mesuré :

- aucune technologie ne peut être **inerte dans l'âge où elle est achetée**
  (§9.1.3 : `tradeRoutes` coûte 12 bois et ne s'allume qu'à l'âge 2) ;
- aucune technologie ne peut être **acquise d'avance** : une invention est une
  dépense et un choix, pas un état de départ.

### 10.3 La chaîne proposée (PROPOSITION — trois inventions)

Prix ancrés sur le camp (2 bois/tick) et sur le plateau (240), **non mesurés**.

| # | Invention | Contrainte de §10.1 levée | Levier | Prix |
| --- | --- | --- | --- | --- |
| 1 | **Pierre taillée** | la pierre ne sert à rien (1) | `quarryStone` +1 → 3/tick (existe) | 8 bois |
| 2 | **Animaux domestiques** | la bande ne libère aucune main (2) | `farmFood` +1 → 4/ferme (existe) | 12 bois |
| 3 | **Poterie** | l'hiver parque ses fermes (4) | `foodStorage` +1 stock → 240 (NEUF) | 10 bois |

Chacune dit le chiffre qui la prouve :

1. **Pierre taillée** : une carrière rend 3 pierre/tick au lieu de 2. C'est la
   seule invention dont l'effet **dépend d'une autre proposition** : la pierre
   n'a aujourd'hui qu'un consommateur optionnel (la maison de niveau 2, 4 pierre)
   et la mesure compte **0 carrière**. Sans **P3** (faire de cette maison la voie
   de croissance de l'âge), elle rend la carrière moins chère, pas nécessaire.
   *Mesure* : carrières posées, pierre dépensée, pierre au tick 100.
2. **Animaux domestiques** : une ferme nourrit 4 bouches. À population 10, rien
   ne bouge (3 fermes dans les deux cas) ; **à 14, 5 fermes deviennent 4** et une
   main est libérée ; à 20, sept deviennent cinq. C'est la même loi que
   Step150 (3 au lieu de 2) appliquée un cran plus loin : le troupeau est ce qui
   permet enfin un artisan dans la bande. *Mesure* : fermes nécessaires par
   population, mains libres à 14 et 20.
3. **Poterie** : le grenier passe de 180 à 240. L'hiver parque les fermes selon
   ce que le stock peut payer (`LEAN_SEASON_AFFORDABLE_STOCK_SHARE = 0,6`), donc
   le seuil du « grenier plein » passe de **108 à 144** et 60 unités de récolte
   cessent d'être jetées au pic. *Mesure* : nourriture jetée/tick, fermes
   parquées en hiver, nourriture au tick 60.

**La roue** (PROPOSITION B, voir §10.8.2) : telle qu'elle est, elle **ne peut pas**
être une invention de l'âge de pierre, et c'est la mesure qui le dit. Ses deux
leviers possibles sont déjà pris ou muets :

- `logisticsRadius` est **muet sans entrepôt** (`applyLogistics` rend 100 tant
  qu'il n'y en a pas), et l'entrepôt coûte des planches → atelier → âge 2. Ce
  serait le **second péage** du §9.1.3 ;
- l'atteinte d'un camp ne peut pas s'élargir utilement : les piles livrées font
  **une seule cellule** (4,4 et 18,6 ; pierre en 7,18 / 17,17 / 4,15), donc un
  camp déjà adjacent les draine entièrement.

Autrement dit : à l'âge 1, **la distance ne coûte rien** (routes gratuites, pas de
pénalité logistique, piles d'une cellule). Une roue honnête demande qu'on donne
un prix au trajet avant de vendre le moyen de le réduire. Deux façons, toutes
deux des décisions d'owner :

- **(i)** les routes de l'âge 1 coûtent 1 bois par cellule ; la roue les divise
  par deux (elle rouvre une règle validée aujourd'hui : routes gratuites) ;
- **(ii)** la roue reste l'âge 2 — elle y est déjà (`wheelbarrow`, 150 $) et
  devient la première chose que la monnaie achète, ce qui est une jolie
  frontière : la bande invente la roue le jour où elle invente le compte.

**L'échange sort de l'âge** (PROPOSITION qui exécute P2) : `tradeRoutes` passe à
`age: 2`, prix en monnaie. C'est la seule place cohérente : la monnaie naît à
l'âge 2, donc l'échange — qui la suppose — ne peut pas être ce que l'âge de
pierre achète. La bande troque ; elle ne compte pas encore.

### 10.4 La porte : deux découvertes sur trois (PROPOSITION)

Avec trois inventions d'âge 1 et l'échange repoussé, `tech3` devient **`tech2`** :
la porte n'est plus « payer les trois » mais **choisir laquelle on emporte**. Cela
exécute le `tech3 → tech2` de P1 sans toucher à `progression.ts` : aucune
dimension neuve, un seuil.

Version plus forte, plus chère : un jalon **nommé** (`requiresTech`), une
dimension `tech` dans `MilestoneDefinition` (1 champ, sa lecture, un test de
porte). Elle dit « l'âge se termine quand la bande a domestiqué », ce qu'un
compte ne dit pas.

Ce que §10 ne règle pas : `bld8` reste **vrai à t0** (11 bâtiments). §10 ne
relève pas le seuil (§9.4) ; une porte vivante sur ce point reste P1 (`stone12`
+ carrière obligatoire) ou le jalon nommé, jamais un nombre plus haut.

### 10.5 Ce que ça devrait produire (HYPOTHÈSE — à mesurer)

- **La durée ne s'allonge pas par magie.** 30 bois de recherche au total (contre
  32 aujourd'hui), porte à 2 inventions : 18–20 bois au lieu de 32. Attendu :
  **pas plus long, possiblement plus court.** La longueur viendra de P0 (joueur
  compétent) et de P4 (calibrage), jamais du prix seul — c'est le partage des
  rôles entre §9 et §10.
- Ce qui change est **qualitatif et mesurable** : une main libérée à 14, 60 unités
  de récolte sauvées, une carrière qui devient payante. Trois chiffres, trois
  preuves, aucun pourcentage.
- **Falsifiable** : si aucune des trois mesures ne bouge sur 600 ticks, le levier
  est mal branché (comme `logisticsRadius` l'aurait été) — pas « l'invention est
  inutile ».

### 10.6 Ce que je ne propose pas

- **le feu, la chaleur, les outils comme système** : il faudrait une jauge et une
  phase de tick ; l'owner a demandé une société archaïque, pas un second jeu
  (§9.4 tient) ;
- **une ressource neuve** (silex, peaux, bêtes) : quatre leviers suffisent à
  raconter l'âge, une cinquième ressource sans consommateur serait du décor ;
- **la recherche à durée** : ADR-019 la réserve aux âges 4+ ; à l'âge 1, l'achat
  instantané payé en travail est déjà une décision ;
- **les douze âges** : ADR-017 reste la cible, ce lot ne migre rien ;
- **un effet en pourcentage** : le vocabulaire d'effet ne sait pas le faire.

### 10.7 Ordre proposé

1. **P0** (§9) d'abord — sans banc vrai, aucune des mesures ci-dessus n'est
   croyable.
2. **D1** : la chaîne (§10.3) — `techs.ts`, un levier neuf (`foodStorage`) et sa
   lecture dans `storage.ts`, `tradeRoutes` à l'âge 2, tests.
3. **D2** : la porte (§10.4) selon l'arbitrage 4.
4. **D3** : remesurer (mains libérées, récolte sauvée, carrières), puis P4/P5.

### 10.8 Ce qui reste à trancher par l'owner

1. **Le nom de l'âge** : « Age of Founding » reste-t-il, ou devient-il « Stone
   Age » / « Âge de pierre » ? Touche `AGE_NAMES`, l'UI et les e2e.
2. **La roue** : (i) donner un prix au trajet (routes à 1 bois) pour qu'elle
   existe à l'âge 1, ou (ii) la laisser à l'âge 2 comme premier achat de la
   monnaie ? Sans cette décision, elle n'entre pas dans la chaîne.
3. **La poterie** : grenier seul (`foodStorage`), ou rouvre-t-elle **D1**
   (`wellShafts`, sorti du catalogue le 2026-11-19) en plus ?
4. **La porte** : 2 sur 3 sans code de progression, ou deux inventions nommées
   (une dimension neuve) ?
5. **La pierre** : P3 (maison N2 comme croissance de l'âge) est-elle retenue ?
   Sans elle, la pierre taillée est décorative et la chaîne peut se réduire à
   deux inventions.

---

## 11. Deux décisions de l'owner (2026-12-04)

Deux phrases, prononcées après la lecture du bilan §9.3 :

1. « **On va oublier pour l'instant le côté impôts/taxe puisque on est à l'âge
   de pierre, c'est pas logique.** »
2. « **Le camp devrait être choisi par le joueur** (comme ça il peut prendre une
   position pertinente). »

### 11.1 Les impôts sortent du sujet de l'âge 1

**DÉCISION.** L'argent et les taxes ne sont pas un chantier de l'âge 1. Ce qui a
été implémenté le reste : l'âge 1 ne paie rien et ne rapporte rien
(`MONEY_START_AGE = 2`, `INITIAL_TREASURY = 0`).

Conséquence directe : **`P0 bis` (§9.3) est retiré du chemin critique.** Le gel à
0 $ mesuré au §9.3 est vrai, mais il se produit **après** la porte de l'âge 2 —
c'est un problème de l'âge 2, pas une preuve que l'âge de pierre manque de
quelque chose. Le réparer en donnant de l'argent à l'âge 1 contredirait la règle
que l'owner vient de rappeler. Ce qui reste à mesurer dans `P0 bis` est donc
seulement : **le banc doit-il laisser l'atelier se construire à trésor nul ?**
C'est une question d'instrument (§9.2), pas une règle de jeu, et elle ne bloque
plus le contenu.

### 11.2 Le camp est un choix du joueur

**FAIT, déjà vrai dans le jeu** : l'ouverture ne pose **aucun camp**
(`composeD2Colony` : 10 maisons, 5 fermes, 5 puits, 1 parc — et 12 bois pour que
le joueur paie le sien, 2 bois). Le camp est donc placé par le joueur, où il
veut, quand il veut.

Ce que la décision change, c'est la **lecture du banc**, pas la règle :

- `relocateEmptyCamp` (`tests/selfplay.governor.ts`, opt-in, §9.3) n'est **pas**
  une règle de jeu proposée. C'est un **modèle de joueur compétent** : un joueur
  qui choisit sa position près d'une pile vivante. Les 80 ticks gagnés mesurés au
  §9.3 (âge 2 à t70 au lieu de t150) sont donc l'écart entre un joueur qui choisit
  et un joueur qui subit — exactement ce que l'owner veut que la position soit.
- Le « camp mobile » n'existe pas et n'a pas à exister : on ne déplace pas un
  camp, on en pose un autre. Le banc retire et repose parce qu'il rejoue une
  décision ; le joueur, lui, décide une fois.
- Ce qui reste ouvert est un **arbitrage d'instrument** : le joueur de référence
  du banc doit-il placer le camp de façon compétente par défaut (au lieu de
  l'opt-in actuel) ? Oui si l'on veut mesurer l'âge de pierre et non le banc ;
  non si l'on veut garder les 13 pins self-play tels quels (P5).

### 11.3 Ce que ces deux décisions changent dans le plan

| § | avant | maintenant |
| --- | --- | --- |
| §9.3 `P0 bis` | mur de l'argent, priorité 1 | **retiré du chemin critique** (âge 2) ; reste une question d'instrument |
| §10.7 ordre | P0 → D1 (chaîne) → D2 (porte) | D1 (chaîne, revue par §12) → D2, sans P0 bis devant |
| §10.3 roue | indécise entre (i) prix du trajet et (ii) âge 2 | §12 apporte un troisième argument : la roue est **tardive** ; (ii) devient la lecture par défaut, l'owner tranche |
| banc | « joueur qui subit » | « joueur qui choisit son camp » = la posture de référence à mesurer |

Rien de tout cela n'est implémenté dans `src/` : ce sont deux décisions et une
lecture d'instrument.

---

## 12. Audit de la chronologie réelle des inventions (2026-12-04)

Demande de l'owner : « Fais un audit de la chronologie des inventions du réel
(comment est-on passé au feu, puis roue, etc.) ». But : que la fiction se plie à
la séquence réelle, et que l'ordre des technologies du jeu ne raconte pas
l'inverse de ce qui s'est passé.

### 12.1 Méthode et avertissement

Trois règles de lecture, à garder en tête pour tout le §12 :

- les dates sont des **fourchettes** et des **preuves les plus anciennes connues**,
  pas des instants ; elles reculent à chaque fouille ;
- la chronologie est **eurasienne et moyenne** : plusieurs inventions sont
  indépendantes et décalées (poterie en Chine puis au Proche-Orient, métallurgie
  dans les Balkans puis ailleurs, roue en Mésopotamie et peut-être dans les
  Carpates) ;
- une date ne dit rien d'un **effet de jeu**. Le §12 dit l'**ordre** et les
  **dépendances**, jamais les durées.

### 12.2 La frise (FAITS archéologiques)

| date approx. | invention | preuve / note |
| --- | --- | --- |
| 3,3 Ma | premiers outils taillés (Lomekwian) | Kenya ; l'espèce n'est pas connue |
| 2,6 Ma | industrie oldowayenne (éclats, galets aménagés) | Éthiopie, Kenya |
| 1,7 Ma | biface / hachereau (Acheuléen) | Afrique puis Eurasie ; dominant un million d'années |
| ~1 Ma | **usage du feu** (Wonderwerk, Afrique du Sud : végétaux brûlés au fond d'une grotte) | usage, pas encore foyer entretenu |
| ~0,79 Ma | foyers probables (Gesher Benot Ya'aqov, Israël) | bois brûlé, silex brûlés en amas |
| ~450–400 ka | **maîtrise du feu** : les foyers se multiplient dans tout l'Ancien Monde | Menez-Dregan (Finistère), Zhoukoudian (Chine) |
| ~500–300 ka | emmanchement (hache, lance) | geste décisif : l'outil devient un assemblage |
| ~23 000 BP | **chien** domestiqué | le seul cas chez des chasseurs-cueilleurs |
| ~20 000 BP | **poterie** (Xianrendong, Chine) ; en Chine avant 16 000 BCE | la plus ancienne céramique connue |
| 12 000–10 000 BP | **agriculture** (blé, orge, légumineuses) au Proche-Orient | sédentarité + stockage |
| 10 500–10 000 BP | **bétail** : mouton, chèvre, porc, bœuf | dans les mêmes villages que l'agriculture |
| 10 000 BP | millet et riz cultivés en Chine ; porc domestiqué | foyer chinois indépendant |
| ~6 000–3 000 BCE | irrigation par canaux, araire | Mésopotamie |
| ~5 000 BCE | **métallurgie du cuivre** (Belovode, Serbie) | coulé dès ~5 000 ; or ~4 650 ; bronze arsénié ~4 650 |
| ~3 600/3 500 BCE | **écriture** (Uruk) | née de la comptabilité : nombres et marchandises |
| ~3 500 BCE | **tour de potier** et **roue** (pictogramme d'Uruk) | charrettes ~3 000 BCE ; roue à rayons ~2 000 BCE ; plus ancienne roue conservée : Ljubljana, ~3 150 BCE |
| après l'écriture | monnaie | la comptabilité précède la pièce |

### 12.3 Quatre lectures

**1. Le feu et la pierre ne sont pas des inventions de la bande : ce sont des
acquis de l'espèce.** Le feu est maîtrisé depuis ~400 000 ans, la pierre taillée
depuis 2,6 Ma. Une « technologie » qui les vendrait à l'âge 1 vendrait ce que le
jeu donne déjà au tick 0 (l'hiver existe, la pierre existe). Conséquence pour
§10.3 : « **Pierre taillée** » est le mauvais nom et le mauvais levier — elle
n'est pas une découverte, c'est un état de départ. Le premier vrai geste
post-pierre est l'**emmanchement** (hache, herminette), et il sert le **bois**,
pas la pierre.

**2. La poterie précède l'agriculture de huit mille ans, et le bétail arrive
avec l'agriculture, pas avant.** L'ordre réel de l'âge est donc **poterie →
agriculture → animaux**, c'est-à-dire l'inverse de §10.3, où les animaux
passaient avant la poterie. Le jeu a déjà des fermes au tick 0 : son « âge de
pierre » n'est donc pas le Paléolithique, c'est un **Néolithique comprimé** —
et dans un Néolithique, la poterie est la première invention disponible.

**3. La roue est tardive, et l'intuition « feu puis roue » est fausse dans cet
ordre.** Elle arrive ~3 500 BCE, **après** la métallurgie (~5 000) et en même
temps que l'écriture (~3 600/3 500). Elle dépend de deux choses que l'âge de
pierre n'a pas : une **bête de trait** et un **essieu** (bois travaillé, puis
métal). C'est le troisième argument — après la mesure (§10.3 : la distance ne
coûte rien à l'âge 1) — pour que la roue **ne soit pas** une invention de l'âge
de pierre. La mesure et l'archéologie disent la même chose ; l'arbitrage §10.8.2
option (ii) devient la lecture par défaut.

**4. La chaîne des dépendances réelles est courte et lisible :**

```
feu → poterie (cuisson) → stockage → agriculture → bétail → traction → roue
                                 ↘ comptabilité → écriture → monnaie
```

Deux conséquences honnêtes :

- une invention n'existe que si sa **dépendance** est déjà là ; c'est ce que le
  joueur sent, et c'est plus fort qu'un prix ;
- **la monnaie vient après la roue** dans le réel, alors que le jeu la fait naître
  à l'âge 2, donc avant. Ce n'est pas une erreur à corriger maintenant : c'est
  l'aveu que l'âge 2 du jeu est une **société qui compte** (atelier, planches,
  commerce), et que la roue y a sa place comme premier achat de la monnaie.

**Ordre de grandeur de la compression** (CALCUL, pas une mesure de jeu) : 2,6
millions d'années ramenées à 37 ticks font **~70 000 ans par tick**. Le jeu ne
peut donc pas raconter les durées ; il ne peut raconter que l'**ordre** et les
**dépendances**. C'est la seule chose que §12 demande au contenu.

### 12.4 Ce que l'audit change dans la chaîne (PROPOSITION révisée)

Même loi qu'au §10.2 (un geste réel, une contrainte qui tombe, un effet mesurable
dans l'âge qui paie, un prix en travail). Seul l'**ordre** et le **premier**
maillon changent :

| # | Invention (date réelle) | Geste | Contrainte levée | Levier | Prix |
| --- | --- | --- | --- | --- | --- |
| 1 | **Hache emmanchée** (~500–300 ka) | lier un tranchant à un manche | le bois coûte cher (2 bois/tick de camp) | `campWood` +1 (levier **neuf** sur une quantité existante, §10.2c) | 8 bois |
| 2 | **Poterie** (~20 000 BP) | cuire l'argile | l'hiver parque les fermes | `foodStorage` 180 → 240 (comme §10.3) | 10 bois |
| 3 | **Animaux domestiques** (~10 500 BP) | élever un troupeau | la bande ne libère aucune main | `farmFood` +1 → 4/ferme (comme §10.3) | 12 bois |

Le **feu**, la **pierre taillée** et l'**emmanchement** sont acquis au tick 0 :
ce sont les conditions d'existence de la bande, pas ses découvertes. La **roue**
reste à l'âge 2 (`wheelbarrow`, 150 $), et elle y a enfin sa dépendance : le
bétail est une invention de l'âge 1, donc la traction existe quand la roue
s'achète.

Ce que la proposition 1 coûte, et qu'il faut mesurer avant de l'aimer :

- `campWood` est le **premier** levier qui touche le bois. Il rend le camp plus
  productif, donc il **invalide la calibration du §4 bis** (120 + 120 mesuré comme
  le point le plus bas qui tient pour toutes les postures, sans ce levier) : le
  plateau devra être remesuré, pas seulement re-testé.
- Il attaque le goulot **mesuré** (le bois), là où `quarryStone` n'avait aucun
  consommateur (0 carrière au §9.3) et dépendait de P3 pour exister.
- Si l'owner refuse un levier neuf, le repli est de garder `quarryStone` en
  acceptant que l'invention soit décorative sans P3, ou de réduire la chaîne à
  **deux** inventions (poterie, animaux).

La **porte** (§10.4) ne change pas : deux inventions sur trois. La **définition de
l'âge** non plus : trois technologies d'âge 1, dont deux suffisent à sortir.

### 12.5 Ce que l'audit ne tranche pas

- le **nom** de l'âge (§10.8.1) — l'audit dit seulement que « âge de pierre »
  couvre 2,6 Ma et que le contenu réel du jeu est un Néolithique comprimé ;
- les **prix** (8/10/12 bois) : ils restent ancrés sur le camp et non mesurés ;
- la **roue** : l'audit donne un troisième argument pour l'âge 2, il ne décide pas
  à la place de l'owner (§10.8.2) ;
- l'acceptation d'un **levier neuf** `campWood` (§10.2c l'autorise, l'owner
  l'arbitre) ;
- la **géographie** : la frise est eurasienne ; une invention indépendante
  (poterie chinoise, métallurgie balkanique) n'a pas la même date qu'ailleurs.

### 12.6 Sources

- outils de pierre (3,3 / 2,6 / 1,7 Ma), feu ~0,79 Ma : Smithsonian, *Tools &
  Food* — https://humanorigins.si.edu/human-characteristics/tools-food ;
  Lomekwian/Oldowan — https://www.annualreviews.org/content/journals/10.1146/annurev-anthro-071923-112250
- feu : Wonderwerk ~1 Ma, Gesher Benot Ya'aqov ~700 ka, foyers ~450 ka —
  *Phil. Trans. R. Soc. B* (2016), https://royalsocietypublishing.org/rstb/article/371/1696/20150164/22943/The-discovery-of-fire-a-long-and ;
  Inrap, frise chronologique — https://frise-chronologique.inrap.fr/
- chien ~23 000 BP, agriculture 12 000–10 000 BP, bétail 10 500–10 000 BP —
  *Animal Frontiers* (2021), https://academic.oup.com/af/article/11/3/6/6306445
- poterie chinoise avant 16 000 BCE — *Crossroads of Cuisine* (Brill, 2020),
  https://brill.com/display/book/9789004432109/BP000003.xml
- métallurgie du cuivre ~5 000 BCE (Belovode), or et bronze ~4 650 —
  *Journal of World Prehistory* (2021), https://link.springer.com/article/10.1007/s10963-021-09155-7 ;
  *The Rise of Metallurgy in Eurasia* (Archaeopress, 2021),
  http://www.archaeopress.com/Archaeopress/download/9781803270425
- roue ~3 500 BCE, tour de potier, roue à rayons ~2 000 BCE — Britannica,
  https://www.britannica.com/technology/wheel ; World History Encyclopedia,
  https://www.worldhistory.org/article/1859/mesopotamian-inventions
- écriture ~3 600/3 500 BCE et irrigation/araire — OpenStax, *World History
  Volume 1* §3.2, https://openstax.org/books/world-history-volume-1/pages/3-2-ancient-mesopotamia

---

## 13. Point de départ : australopithèque ou technologies de base ? (2026-12-04)

Question de l'owner, après l'audit §12 : « comment on fait ça logiquement d'un
point de vue game design ? Est-ce qu'on commence et on est des australopithèques
ou on accepte des techs de base ? »

### 13.1 La question, reformulée

Ce n'est pas une question de **date**, c'est une question de **ce que l'ouverture
a le droit de donner**. Une ouverture n'est pas un état du monde réel : c'est la
liste des boucles qu'on refuse d'enseigner. Trois boucles existent aujourd'hui
dans le jeu — nourrir (ferme), abreuver (puits), grandir (maison, par la loi
d'admission). Si on retire la ferme de l'ouverture, il faut une **cueillette** à
la place : un système neuf. C'est le vrai prix d'un départ australopithèque.

Deuxième remarque de vocabulaire : l'australopithèque n'a **pas le feu** (feu
utilisé ~1 Ma, maîtrisé ~400 000 ans). Or le camp *est* le foyer du jeu, et il
n'y a pas de système de feu (§9.4). Le plus ancien départ **représentable**
aujourd'hui n'est donc pas « australopithèque » : c'est **un foyer et une
famille** — le Néolithique sans village. C'est déjà autre chose, et c'est déjà
dans le code.

### 13.2 Les trois règles possibles

| | ouverture | ce que le joueur doit faire | ce que ça coûte |
| --- | --- | --- | --- |
| **A. Tabula rasa** | `?empty=1` : le Centre seul, 0 habitant, 20 bois, 60 nourriture | poser maison → ferme → puits → camp, un par un | une boucle de cueillette, sinon rien à manger sans ferme ; longueur multipliée ; 21 pins à refaire |
| **B. Techs de base (héritage)** | le village livré : 22 bâtiments, 10 habitants, 12 bois, 0 $ | poser **son** camp, choisir ses 2–3 inventions | rien : c'est le modèle déjà mesuré (porte t37) |
| **C. Les deux, nommés** | B par défaut, A comme **mode** choisi | mêmes inventions dans les deux | documenter A et le garder hors du contrat de session |

### 13.3 Le critère de décision

**On ne simule pas l'histoire, on simule une contrainte.** Une invention de
l'âge 1 ne vaut que si elle lève une contrainte **que la bande rencontre dans
cette partie** (§10.2b). Donc la seule question qui compte est : *de quoi la
bande souffre-t-elle ?* Les mesures répondent, et elles ne parlent pas de
bâtiments manquants :

- elle **n'a pas d'argent du tout** (0 $ de trésor, aucune taxe, aucun entretien) ;
- **un poste = une main** : sur dix colons, neuf travaillent à manger et à boire ;
- son **pays meurt** : une pile de 120 bois = 60 ticks de camp, puis il faut
  bouger ;
- **l'hiver parque ses fermes** et le grenier plafonne à 180.

La primitivité est là, et elle est mesurée. Elle ne vient pas du nombre de
bâtiments au tick 0 : **elle vient de l'absence de marge**. Un départ nu ne rend
pas la bande plus primitive, il rend la partie plus **longue et plus fragile** —
le joueur répète un ordre de construction au lieu de choisir.

Corollaire, et c'est le critère : **la longueur d'un âge appartient aux décisions
du joueur, pas à l'état de départ.** Trente-sept ticks de choix valent mieux que
cent ticks de corvée.

### 13.4 Ce que le code contient déjà (FAIT)

L'option A **existe, est testée et n'est pas le défaut** :

- `createInitialState(CONFIG, { opening: "empty" })` (`state.ts`) : le Centre de
  colonie seul, **0 route, 0 habitant**, 20 bois, 60 nourriture, 40 eau, 0 planche,
  0 $ (`tests/worldState.test.ts`) ;
- la loi d'admission fait le reste : **une maison → un colon** (vérifié), et
  **deux colons tiennent sur une ferme + un puits** (vérifié sur 300 ticks) ;
- le `?empty=1` est déjà branché dans `main.ts` comme ouverture d'essai.

Autrement dit : le choix « australopithèque ou héritage » n'est pas à construire,
il est à **nommer** et à **choisir comme défaut ou comme mode**.

### 13.5 Recommandation (PROPOSITION)

**C — garder B comme partie normale, promouvoir A comme mode explicite.**

Quatre raisons, dans l'ordre de poids :

1. **Aucune règle de survie ne serait racontée.** En A, le joueur pose ferme et
   puits dès les premiers bois : il *apprend* les mêmes trois boucles, avec huit
   bâtiments de moins. Il ne fait pas un geste plus ancien, il fait le même geste
   plus tard.
2. **Le contrat de session (§P0 de Step145) est mesuré sur le village** : porte
   dans les 50–120 ticks, aucune construction obligatoire. En A, la porte demande
   pop 8 et 8 bâtiments : la session devient une corvée de construction, pas une
   découverte.
3. **Les trois inventions de §12.4 doivent être utiles dans les deux
   ouvertures** — c'est un bon test de contenu, et il est gratuit : la hache
   (bois) vaut partout, la poterie (stockage) vaut plus quand le stock est mince,
   les animaux (mains) valent plus quand il y a déjà un village. Si une invention
   n'est utile que dans une ouverture, c'est qu'elle est un prix, pas un geste.
4. **Le coût de A en défaut est déjà chiffré ailleurs** : 21 pins self-play, la
   calibration 120 + 120 bois (§4 bis), le contrat de session et la journey
   d'onboarding e2e. On paierait cher pour une **couleur**, pas pour une règle.

Ce que ça donne à l'écran, et qui répond à l'intention de l'owner : la partie
normale commence avec **les savoirs des anciens** (on ne réapprend pas à cuire ni
à tailler), et l'âge de pierre vend **ce que la bande ne sait pas encore faire**.
C'est la même chose que « les recherches font évoluer », dit une fois.

### 13.6 Ce qui reste à trancher

1. **Le mode A est-il offert au joueur**, et sous quel nom (« Les premiers »,
   « Bande naïve », « Départ nu ») ? Il existe déjà comme `?empty=1` : l'offrir
   coûte un bouton et une ligne de sauvegarde, pas une règle.
2. **Le nom de la partie normale** : si l'ouverture est un héritage, l'écran doit
   le dire une fois (« votre bande sait déjà cultiver et creuser »), sinon le
   joueur croit qu'il a inventé la ferme.
3. **Le sort de la « pierre taillée »** (§10.8.5, §12.4) : acquise au tick 0 ou
   remplacée par la hache emmanchée ? C'est la même décision vue du départ.

### 13.7 Ce que je ne propose pas

- **une boucle de cueillette** (nourriture tirée du terrain sans ferme) : c'est un
  système neuf, et c'est la seule façon de rendre A vraiment plus ancien que B ;
- **un système de feu** (chaleur, cuisson, combustible) : §9.4 tient ;
- **retirer la maison, la ferme ou le puits du village livré** : chaque retrait
  déplace la porte (pop 8, 8 bâtiments) et 21 pins, pour un gain de couleur.

---

## 14. Alors on commence sans fermes ? Oui — et la cueillette (2026-12-04)

Objection de l'owner, et elle est juste : **une partie à l'âge de pierre ne peut
pas livrer cinq fermes au tick 0.** La ferme est *la* révolution néolithique
(§12.2, agriculture 12 000–10 000 BP) : la donner d'emblée, c'est vendre ensuite
« rotation des cultures +1 » sur un acquis. C'est l'ordre inverse de l'histoire
et de la logique.

### 14.1 Ce que la mesure dit du départ actuel (FAIT)

- 5 fermes × `FOOD_PER_FARM_PER_TICK` 3 = 15 nominal, mais **11/tick réels** en
  jeu (staffing, saison), pour **11 mangés** : le départ est **à l'équilibre
  exact**, sans marge (`e2e/onboarding.spec.ts`, mesuré t30 = 14, t50 = 3,
  t80 = 0) ;
- le Centre de colonie donne **+1 nourriture et +1 bois par tick, sans main**
  (« primitive collection is unstaffed », `content/buildings.ts`) : la
  cueillette primitive **existe déjà** dans le modèle, à l'état de filet ;
- la carte sait déjà faire une ressource **finie** : les piles de bois (120),
  un camp (2/tick), **une main** — et 60 ticks avant épuisement.

Autrement dit : tout est là, sauf le fait que la nourriture n'a **pas** de
gisement. La ferme est un acquis qui ne s'épuise pas ; c'est précisément ce que
l'âge de pierre ne peut pas offrir au tick 0.

### 14.2 La version minimale (PROPOSITION)

**Des gisements de nourriture + une hutte de cueillette, sur la loi exacte du
camp de bûcherons.**

| | ferme (aujourd'hui au départ) | cueillette (proposée) |
| --- | --- | --- |
| coût | 3 bois | 2 bois |
| main | 1 | 1 |
| rendement | **3**/tick | **2**/tick |
| source | aucune — elle produit toujours | un **gisement** adjacent, fini |
| reconstitution | — (la parc ne refait que le bois) | **aucune** : la terre s'épuise |

Ouverture proposée, **à rendement constant** : les 5 fermes sortent, **5 huttes
de cueillette** entrent sur 5 gisements de 50. Le tick 0 produit donc toujours
**11/tick** (10 + le filet du Centre) : la survie mesurée ne bouge pas, l'e2e
non plus, les pins de nourriture non plus. **Ce qui change n'est pas le débit,
c'est la nature** : la nourriture vient de la terre et **elle s'épuise**.

Le compte : 5 gisements × 50 = 250, mangés à 10/tick → **~25 ticks**. Passé ce
point, une bande qui n'a rien inventé meurt de faim. La porte de l'âge est à
**t37**. La horloge de l'âge devient donc le **spectre de la cueillette** —
c'est-à-dire une décision, pas un compte à rebours arbitraire.

### 14.3 Ce que ça fait de la chaîne de §12.4

La ferme devient **la première invention** (agriculture, 10 bois), et les trois
autres prennent leur vrai sens :

1. **Agriculture** — 1 main pour 3 au lieu de 2, et **la source ne s'épuise
   plus**. C'est la sortie de la cueillette, donc le vrai premier achat.
2. **Poterie** — garder ce qu'on a cueilli. Les 3 %/tick de perte
   (`FOOD_SPOILAGE_RATE_PER_TICK`) deviennent un **ennemi** au lieu d'un détail,
   et le plafond 180 → 240 se lit comme une histoire.
3. **Animaux domestiques** — la première nourriture qui **ne s'épuise pas sans
   labour** (lait, œufs) : le complément de la ferme quand la terre est lasse.
4. **Hache emmanchée** — le bois, qui est ce avec quoi on construit tout le
   reste.

La leçon que l'âge enseigne alors est exacte : *cueillir, garder, élever,
cultiver*.

### 14.4 Le prix (ce qu'il faut refaire)

1. **Un type de gisement** (nourriture) : `deposits.ts` traite déjà le bois ; le
   modèle à copier est là, pas à inventer ;
2. **Un bâtiment** (hutte de cueillette) : 2 bois, 1 main, 2/tick, doit toucher
   son gisement — même loi d'adjacence que le camp ;
3. **Une ligne de panneau + l'overlay nourriture** (source, stock, « s'épuise
   dans N ticks ») ;
4. **Les lois qui comptent les fermes** : `farmsNeeded`, la réserve, l'hiver et
   la famine doivent compter **les deux sources**, sinon le cockpit ment ;
5. **La ferme passe derrière une techno** (`requiredAge` 1, coût 10 bois), et
   l'ouverture est réécrite (5 fermes → 5 huttes + 5 gisements) ;
6. **Remesurer** : 21 pins self-play, la calibration bois 120 + 120 (le joueur a
   une main de moins au départ), le contrat de session, l'e2e onboarding.

C'est un pas entier (Step152), pas un réglage — mais **la survie de l'ouverture
ne bouge pas**, ce qui retire le gros du risque.

### 14.5 Points à trancher

1. **L'hiver** : la cueillette s'affaiblit-elle aussi (sinon la ferme perd son
   argument) ? Proposition : oui, même loi de saison que les fermes.
2. **La réserve** : garder les 5 huttes **réparables** (les gisements ne
   reviennent pas, on en pose d'autres plus loin) ou les laisser mourir ?
3. **Le plafond 180** : la cueillette doit-elle plafonner plus bas (cueillir se
   garde mal — c'est le rôle de la poterie) ?

### 14.6 Ce que je ne propose pas

- **chasser** (un gibier mobile, une traque) : c'est un second système, et les
  animaux domestiques (§12.4) racontent déjà mieux le pas suivant ;
- **une cueillette sans main** (nourriture gratuite du sol) : elle rendrait la
  famine impossible et l'âge de pierre confortable — l'inverse du but ;
- **garder des fermes au départ** sous prétexte d'équilibre : c'est l'acquis que
  l'owner vient de refuser, et §14.2 montre qu'on peut le retirer sans casser
  le débit.

---

## 15. Fait : la cueillette est dans le jeu (2026-12-04)

Décisions de l'owner appliquées : **(1)** les fruits de la cueillette périssent
plus vite en hiver, **(2)** les coins épuisés se renouvellent au fil du temps,
**(3)** la cueillette nourrit moins qu'une ferme. Aucune ferme au tick 0.

### 15.1 Ce qui a été écrit (FAIT)

| pièce | fichier | loi |
| --- | --- | --- |
| gisements de nourriture | `domain/world/deposits.ts` (réutilisé), `state.ts` (`foodDeposits`) | finis, 250 par cellule |
| plan des coins | `domain/world/foraging.ts` (nouveau) | **un coin = un sol + une hutte + un chemin**, réservés ensemble ; un coin par hutte ; jamais deux coins adjacents |
| hutte de cueillette | `content/buildings.ts` | 2 bois, 1 main, **2/tick** |
| extraction + prévision | `domain/production/gathering.ts` | plafonnée par le coin atteint, jamais d'ex-nihilo |
| renouvellement | idem, phase du tick | **+1/ cellule tous les 2 ticks**, plafond = capacité |
| hiver | idem + `content/conservation.ts` | **germination 2× plus lente** (1/4 ticks), **aucune perte au sol** : les buissons restent ; et le **taux de conservation du grenier +2 points** (3 % → 5 %) — « le sol devient moins fertile mais les fruits se détériorent plus vite à cause du temps » |
| ouverture | `state.ts` | 10 maisons, **5 huttes sur 5 coins**, 5 puits, 1 parc, 12 bois, 0 $ |
| sauvegarde | `save-format.ts` (v25), `save.ts` | `world.foodDeposits` + `deposits.food`, vieux saves = terrain vide |
| rendu | `renderer/scene/deposits.ts`, `signature.ts` | baies rouges qui maigrissent |
| staffing | `jobs.ts` | une hutte est un poste de nourriture (priorité 0, comme la ferme) |
| diagnostic | `building/activity.ts`, `renderer/overlay.ts` | coin vide → `insufficient_input` ; l'overlay nourriture compte les huttes |
| copie | `app/ui/copy/season.ts` (nouveau) | la ligne de saison nomme les postes réels (« 5 huts »), hors du panneau |

### 15.2 Ce que ça mesure (FAIT, `tests/gathering.test.ts` + banc)

- ouverture : **5 huttes × 2 + filet du Centre = 11/tick** pour 10 bouches ;
- les 10 mains sont **toutes** prises (5 huttes + 5 puits) : zéro marge ;
- le coin se vide à **~7,5/tick** (10 pris − 2,5 repoussés) : 1 250 unités →
  la bande passive vit jusqu'à **t160** (mesuré : t120 sol 320, t150 sol 95,
  t160 sol 20, effondrement à t165) ;
- ligne active de la session : **2 fermes + 1 camp + 3 huttes couchées → porte à
  t16**, 54 nourriture, 10 colons (avant : t14 avec 5 fermes livrées) ;
- ligne passive : 120 ticks, 10 colons, 23 nourriture (contrat de session
  intact) ;
- **la pression n'est pas la famine, c'est la stagnation** : 11 contre 10 mangées,
  donc aucun surplus — rien ne se construit tant qu'une ferme (3/main) n'a pas
  remplacé une hutte (2/main). C'est mesuré, pas supposé.

### 15.3 Ce qui reste rouge (FAIT, mesuré)

- **banc self-play (14 + `measure` 1 + `governor-tools` 1 + `park-*` 7)** : la
  politique de main-d'œuvre du gouverneur date de l'ère des fermes livrées. Deux
  règles lui ont été ajoutées (coucher une hutte pour ouvrir le camp ; viser
  `ceil(pop/foodPerFarm)` quand le coin est mince) et la ligne est passée de
  **pop 1 à pop 12–13 sur 1 500 ticks** — mais elle n'atteint toujours pas
  l'âge 2 (camp non staffé, 2 bois). **La grille P4/P5 reste à faire.**
- Ces échecs sont antérieurs pour 21 d'entre eux ; 2 sont nouveaux
  (`measure` : la ligne de référence n'atteint plus l'âge 2).

### 15.4 Tranché par cette implémentation, à confirmer

1. **L'hiver, arbitré par l'owner (2026-12-04)** : le sol est moins fertile et
   les buissons germent plus lentement, mais ils **restent** — aucune perte de
   gisement par le temps ; et c'est le **grenier** qui se détériore plus vite
   (surcharge de 2 points sur la loi unique de conservation, 3 % → 5 %). La
   première implémentation (rot du sol) est remplacée : elle détruisait ce que
   l'owner voulait conserver.
2. **Le coin rapporte 250** par cellule, et pas 70 : à 70, mesuré, la bande
   passive mourait au tick 60 (contrat de session violé). La réserve est donc
   dimensionnée par le contrat, pas par le goût.
3. **La ferme n'est pas verrouillée** derrière une techno : elle reste
   constructible à l'âge 1 (3 bois). La conséquence est que le joueur peut
   l'acheter dès le tick 1 — ce que la ligne active de la session fait. La
   verrouiller serait un pas séparé (33 sites de tests).

### 15.5 Relecture du code : ce qui a été déplacé, et pourquoi (FAIT)

La règle de l'owner — « pas de features empilées les unes sur les autres » — a
coûté six déplacements, aucun changement de comportement :

| ce qui n'allait pas | pourquoi c'était un empilement | correction |
| --- | --- | --- |
| `seedForagingGrounds` faisait ~100 lignes dans `state.ts` : chercher, réserver, semer | trois décisions dans une fonction d'assemblage | extrait dans `domain/world/foraging.ts` (`planForagingGrounds`) ; `seedForagingGrounds` ne fait plus qu'appliquer le plan (~15 lignes) |
| les règles de placement étaient des commentaires dans une boucle | invisibles, non testables, non nommées | elles sont devenues les 3 règles documentées du module **et** un test : 1 coin = 1 sol + 1 hutte + 1 chemin, 1 hutte par coin, jamais 2 coins adjacents |
| `extractShares` privé dans `extraction.ts` | même boucle que la cueillette allait recopier | `extractFromSources` dans `deposits.ts`, utilisé par le bois, la pierre **et** la cueillette |
| trois filtres « hutte qui travaille » recopiés | trois surfaces pouvaient nommer trois ensembles de travailleurs | un seul prédicat privé `workingHuts`, exporté par son compte (`workingGatheringHuts`) |
| l'overlay nourriture ne connaissait que `farm` | à l'âge de pierre il était **vide** alors que cinq huttes nourrissaient | `computeFoodOverlay` lit `farm` **ou** `gatheringHut` |
| le panneau des saisons affichait « 0 farms » | faux depuis le tick 0 (il y a cinq huttes) | `workingGatheringHuts` dans les stats ; la ligne nomme les postes réels ; la prose a déménagé dans `app/ui/copy/season.ts` (le panneau était à son plafond de 429 lignes — 427 après) |

Deux détails de contrat vérifiés à cette occasion : `produceFood` (fermes +
Centre) et `produceGatheredFood` (huttes) sont deux phases distinctes du tick,
donc `foodProductionPerTick` ne compte jamais un repas deux fois ; et la
réserve (`planFoodReserve`) lit déjà `foodProductionPerTick`, donc la loi de
triage d'hiver inclut les huttes sans qu'on y touche.

Vérifications : `tsc --noEmit` propre, `eslint src tests` propre, `structure`
(ratchet des exports, des lignes et de la copie) **vert**, `gathering` 6/6.
Suite : **328 passent, 23 rouges, 11 ignorés** (362) — les 23 sont la famille
du banc self-play, inchangée.
