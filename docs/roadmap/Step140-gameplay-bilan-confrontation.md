# Step140 — Confrontation avec le bilan gameplay du 18 novembre 2026 (§3 bis)

Statut : **AUDIT-ONLY**. Aucune règle de simulation, aucun test, aucun outil,
aucun scénario, aucune sauvegarde, aucun contenu, aucune dépendance n'a été
modifié. Aucun commit.

Date : 2026-12-03. HEAD au départ : `7fbddad docs(roadmap): record steps 116 to 128`
(branche `main`, worktree propre).

> **Suite (2026-12-03).** Ce rapport est la confrontation §3 bis. Le dossier
> complet des arbitrages D1–D11, avec les vérifications 3.1–3.7 et les
> corrections techniques T1–T13, est dans
> `Step140-opening-design-arbitrations.md`. Une seule mesure diffère : l'âge 2
> y est daté **t=51** (3 technos achetées à t=50) ; le t=58 ci-dessous vient
> d'une sonde qui n'achetait les 3 technos qu'à t=55. L'écart est le tick où la
> trésorerie atteint 150 $, pas une règle ; aucun plancher n'est mesuré.

## 1. Écart de dépôt — à lire avant les chiffres

Le brief de cette étape renvoie à deux sources : le Step139 et le bilan du
18 novembre 2026 « réalisé sur le commit `94cbff2` ». Sur le dépôt présent :

| Source attendue | État constaté | Conséquence |
| --- | --- | --- |
| `docs/roadmap/steps/STEP139.md` | **absent** — `docs/roadmap/` s'arrête à `Step128-park-distinct-deposit.md` | aucune colonne « résultat du Step139 » ne peut être remplie |
| commit `94cbff2` | **inexistant** (`git cat-file -t 94cbff2` → *Not a valid object name*) ; aucun `649fd6f` non plus | aucun diff historique n'est possible ; les causes de différence sont **reconstituées** depuis le code et les rapports Steps 070–128 |
| `docs/roadmap/steps/` (répertoire) | **n'existe pas** ; la convention réelle est plate (`docs/roadmap/StepNNN-<nom>.md`, cf. `README.md` §Naming) | ce rapport suit la convention du dépôt |
| `docs/audits/GAMEPLAY-BILAN-2026-11-18.md` | présent | seule source historique exploitable |

Deux conséquences de méthode, tenues dans tout ce document :

1. Chaque ligne « Step139 » est marquée **INDISPONIBLE** : ce n'est pas « pas
   de problème », c'est « pas de document ». Aucune conclusion n'est tirée d'une
   source que je n'ai pas lue.
2. Aucun chiffre du 18 novembre n'est présenté comme un chiffre actuel. Les
   mesures du HEAD sont refaites, horodatées, avec la commande qui les produit.

## 2. Méthode

Harnais existant uniquement (`tools/agent/run.mjs`, `tools/agent/play.ts`) :
les commandes passent par `applyCommand`, les ticks par le pipeline réel, les
lectures par les queries de l'app. Aucun second moteur, aucun script ajouté au
dépôt ; les scripts de mesure sont dans `/tmp/nova140bis/`.

| Sonde | Commande | Ce qu'elle mesure |
| --- | --- | --- |
| A | `init`, `tick 5`, `report` | ouverture livrée : postes, staffing, économie |
| B | `init`, `tick 5`, `build lumberCamp (5,4)`, `tick 40` | un camp neuf est-il staffé ? |
| C | `init`, `tick 300`, `report` | filet de bois du centre sur la carte livrée |
| D | `init`, `tick 5`, `researchTech cropRotation`, repos de 2 fermes, `build lumberCamp (5,4)` + `workshop (5,5)`, `tick 10`/`30` | chaîne bois → planches atteignable ? |
| E | `--script tools/agent/scenarios/age3.jsonl` (+ `state`) | état d'une partie de référence : postes, gisements, staffing |
| F | ligne E + 1–2 carrières, `tick 20`/`40` | carrière staffée ? pierre livrée ? |
| G | ligne E + repos de 2 fermes + 1 carrière, `tick 40` | la pierre arrive-t-elle quand un bras se libère ? |
| H | G + `build warehouse`, `tick 5` | la chaîne complète ferme-t-elle ? |
| I | `plan` (résidence / ferme / puits / atelier / camp / carrière) sur l'ouverture | économie marginale, capacité, pollution |
| J | `init`, `tick 55`, 3 technos, `tick 3`, `advanceAge` | âge 2 : condition réelle, tick réel |
| K | ligne E + `advanceAge` | âge 4 fantôme |
| L | `init`, `tick 5`, 1 puits + 15 routes (trésorerie vidée), `tick 10` | impasse silencieuse à net 0 |
| M | L avec 2 puits | contraste : net négatif alerté |

Les sept constats du §3 bis sont confrontés ci-dessous dans l'ordre du brief.

## 3. Synthèse

| # | Constat du 18/11 | Step139 | HEAD 2026-12-03 | Catégorie | Confiance |
| --- | --- | --- | --- | --- | --- |
| 1 | Main-d'œuvre exactement saturée | INDISPONIBLE | 10 ouvriers / 12 postes à l'ouverture, 22/25 en âge 3 ; un camp neuf reste vide | `STILL_VALID` | haute |
| 2 | Chaîne industrielle inatteignable | INDISPONIBLE | atteignable, mais seulement après `cropRotation` **et** repos de 2 fermes ; sinon carrières et entrepôts restent vides | `PARTIALLY_VALID` | haute |
| 3 | Filet de bois du centre hors de portée | INDISPONIBLE | 0 bois en 300 ticks, gisements intacts (100/100) | `STILL_VALID` | haute |
| 4 | Commerce indépendant du staffing | INDISPONIBLE | plancher 2/atelier connecté inchangé (2 ateliers vides ⇒ +4/tick) ; +1/planche produite désormais couplé | `PARTIALLY_VALID` | haute |
| 5 | Croissance appauvrissante, impasses muettes | INDISPONIBLE | +1 colon = +1 taxe −2 entretien = **−1/tick** ; net 0 exact toujours muet | `STILL_VALID` | haute |
| 6 | Âges : sprint, âge 4 fantôme, aucun verrou | INDISPONIBLE | âge 2 en **t=58** sur une ligne simple ; âge 4 accepté à t=1141 ; `requiredAge` toujours absent des bâtiments | `PARTIALLY_VALID` | haute |
| 7 | Impasse économique sans avertissement | INDISPONIBLE | alerte ajoutée pour le net **négatif** ; net 0 exact muet ; aucun signal « bras manquants » / « aucun bois n'arrive » | `PARTIALLY_VALID` | haute |

## 4. Constats détaillés

### 4.1 — Saturation de la main-d'œuvre

**Bilan du 18/11.** `ceil((N−1)/2) + ceil(N/2) = N` : à toute population, une
colonie qui se nourrit et s'abreuve exactement n'a aucun ouvrier libre. Mesuré
alors : t=5, pop 10, 12 postes, 10 staffés ; camp posé à t=305 jamais staffé.

**Step139.** INDISPONIBLE.

**HEAD mesuré.**
- Sonde A, t=5 : `pop 10/10 · workforce 10/12`, composition `f5 w5 s2` — les
  deux ateliers sont vides, comme en novembre.
- Sonde B, camp posé à (5,4) (adjacent au gisement de bois 4,4) avec route à
  t=5 : à t=45 `workforce 10/13`, `wood 0`, gisements `100/100` **intacts**,
  planches 11 (le camp a coûté 1 planche). Le camp n'a jamais reçu de bras.
- Sonde E, ligne de référence en âge 3 (t=1141) : `pop 22/22 · workforce
  22/25` — 10 fermes + 11 puits + 1 camp occupent les 22 colon ; 3 ateliers et
  les carrières éventuelles restent vides.

**Pourquoi c'est toujours vrai.** Les rendements n'ont pas bougé
(`FOOD_PER_FARM_PER_TICK = 2`, `WATER_PER_WELL_PER_TICK = 2`), et l'affectation
remplit **tous** les postes de fermes puis de puits avant le seau « reste »
(`staffPriority` dans `src/domain/jobs/jobs.ts`). Aucune règle ne plafonne les
fermes au besoin réel : une colonie qui surdimensionne ses fermes immobilise
ses bras sans que rien ne le dise. Le seul levier qui aurait desserré la
contrainte à population constante — `wellShafts` (+1 eau/puits) — reste
**hors catalogue** (`shipped: false`, décision D1 du 2026-11-19).

**Ce qui a changé depuis novembre.** Rien sur la loi ; le harnais et l'interface
savent maintenant nommer l'inactivité par bâtiment (§4.7).

**Confiance.** Haute (mesures directes, deux états de partie différents).

**Catégorie.** `STILL_VALID`.

### 4.2 — Accessibilité de la chaîne industrielle

**Bilan du 18/11.** Camp, carrière et entrepôt seraient du contenu mort : sans
bras libre, le bois ne rentre jamais, les planches n'apparaissent qu'en creux de
population, la carrière (5 planches) et l'entrepôt (2 planches) sont
inatteignables.

**Step139.** INDISPONIBLE.

**HEAD mesuré — la chaîne est vivante.**
- Sonde D : `cropRotation` (50 $, à t=5), puis **repos de 2 fermes** (3 fermes
  à 3 nourriture = 9 + 1 du centre = 10 = population) libère 2 bras. Camp à
  (5,4) + atelier à (5,5) : `planches 12 → 25 à t=20 → 69 à t=50`, gisement
  `100 → 84 → 40` (le camp coupe réellement), `money +3/tick`.
- Sonde E : la ligne de référence termine à t=1141 avec **710 bois** et
  **590 planches** ; le camp est staffé et les parcs régénèrent les gisements
  (ils restent à `100/100`).
- Sonde G : sur cette même partie, repos de **2 fermes** ⇒ la carrière passe de
  « construite, jamais staffée » à `stone 152` en 40 ticks, gisements
  `720 → 568`, **population stable à 22**, `food 87`, net `+3/tick`.
- Sonde H : l'entrepôt s'achète et fonctionne (`food 89/240`, `water 74/120`).

**HEAD mesuré — la chaîne reste fermée par défaut.**
- Sonde F : deux carrières bâties sur la ligne de référence (4 planches
  chacune, payées), 40 ticks : `workforce 22/27`, **`stone 0`**, gisements
  `720/720` intacts. Aucune carrière staffée, aucune alerte.
- Repos de 4 fermes (au lieu de 2) : `stone 92` mais `food 0`,
  `18 colonists unfed`, **pop 22 → 18** — la marge de fermes n'est pas
  identifiable sans calcul.

**Lecture.** Le constat « inatteignable dans le jeu livré » n'est plus exact au
sens strict : la chaîne est atteignable et complète (bois → planches → pierre →
entrepôt → niveaux de maison). Elle est en revanche **inatteignable sans une
action que le jeu ne suggère nulle part** : rechercher `cropRotation`, puis
mettre deux fermes au repos — et pas trois, sous peine de famine. Le défaut
n'est donc plus l'absence de contenu, c'est l'absence de **signal** et de
**marge lisible**.

**Confiance.** Haute sur les mesures, moyenne sur la généralisation « un joueur
normal ne le découvre pas » (aucun test humain ici).

**Catégorie.** `PARTIALLY_VALID`.

### 4.3 — Production du centre

**Bilan du 18/11.** Centre ancré en (23,23), gisements en (4,4) / (18,6) /
(7,18) : son filet de 1 bois/tick ne touche aucun gisement, donc 0 pour
toujours.

**Step139.** INDISPONIBLE.

**HEAD mesuré.** Sonde C, 300 ticks sans camp : `wood 0`, `deposits: wood
100/100 (2 cells)`, aucune alerte bois. `produceWood` n'ajoute une source
centre que sur un gisement **adjacent** (`extractAdjacent`) ; sur
`SHIPPED_WORLD_CONFIG` le centre n'en borde aucun (`SHIPPED_WOOD_DEPOSITS =
(4,4) 60 · (18,6) 40`).

**Ce qui a changé.** Les gisements de pierre, eux, sont devenus abondants et
proches (trois piles de 240, dont `(7,18)` à portée de la colonie) par Step112.
Le bois, non : le filet du centre reste mort sur la carte livrée.

**Confiance.** Haute.

**Catégorie.** `STILL_VALID`.

### 4.4 — Commerce des ateliers

**Bilan du 18/11.** Le commerce est indépendant du staffing et de la production
réelle : 12 ateliers vides rapportent 24–36/tick. Assumé par commentaire.

**Step139.** INDISPONIBLE.

**HEAD mesuré.**
- Ouverture (sonde A) : `money net +1/tick` avec taxes 10 + commerce 4 −
  entretien 13, alors que les **deux ateliers sont vides** (`workforce 10/12`).
- Sonde I, `plan workshop` : `money net +2/tick` (contre +1 avant) — soit
  +2 commerce −1 entretien, atelier non staffé.
- Code : `commercePerTick` compte `connectedWorkshops(state)` sans lire
  `staffed` (décision Step001/Step065) ; le seul terme couplé est
  `+1 par planche réellement produite` (Step012).

**Ce qui a changé.** Un étage de commerce est désormais couplé au travail réel
(la planche), mais le plancher `2 × ateliers connectés` reste libre de tout
bras — et c'est lui qui porte l'ouverture.

**Confiance.** Haute (code + mesure).

**Catégorie.** `PARTIALLY_VALID`.

### 4.5 — Économie marginale et impasses

**Bilan du 18/11.** Grandir appauvrit : +1 taxe, deux postes d'entretien en
plus = −1/tick, pour 75 $ de mise. Impasse muette à 0/tick avec 11 pièces.

**Step139.** INDISPONIBLE.

**HEAD mesuré.**
- Sonde I : `plan farm` ⇒ `money net +0` (donc −1) ; `plan well` ⇒ `+0` (−1).
  Un colon de plus = +1 taxe −2 entretien = **−1/tick**, comme en novembre.
- Sonde L : ouverture, 1 puits de plus + 15 routes (trésorerie vidée) ⇒ t=15
  `money 1 · net +0/tick`, alertes : **granary seulement**, `assess` ⇒
  `verdict=HEALTHY`, `reasons: none`. L'impasse exacte est toujours muette.
- Sonde M (contraste) : net −1 ⇒ `[info] Budget: net -1/tick before trade`.
- Nouveau depuis novembre : la foule (Step072) coûte `floor((pop−10)/5)` et
  durcit la pente au-delà de 10 colons ; la qualité des maisons (Step112)
  ajoute 1–2 pièces par maison de niveau 2–3, ce qui donne enfin un revenu à
  la hauteur bâtie.

**Confiance.** Haute sur les chiffres, haute sur la lecture de l'alerte
(comportement exécuté).

**Catégorie.** `STILL_VALID` (coût marginal), `PARTIALLY_VALID` (silence,
puisque le négatif est désormais dit).

### 4.6 — Progression des âges

**Bilan du 18/11.** Âge 2 à t=153, âge 3 à t=229, « âge 4 » accepté à t=230,
`AGE_NAMES[4]` indéfini, aucun bâtiment verrouillé par âge (`requiredAge`).

**Step139.** INDISPONIBLE.

**HEAD mesuré.**
- Sonde J : ouverture, 3 technos à t=55 (150 pièces), `food 30` atteint à
  t=58 ⇒ **`ok · t=58`**, `age2 Age of Expansion`. Le sprint tient toujours :
  le verrou de l'âge 1 est l'argent des trois technos + un grenier à 30.
- Ligne de référence : âge 2 à **t=720**, âge 3 à **t=1140** (la ligne
  scriptée paie ses technos tard ; ce n'est pas un plancher).
- Jalons actuels : âge 1 = pop 8 / 8 bâtiments / food 30 / **3 technos** ;
  âge 2 = pop 15 / 14 bâtiments / food 60 / **5 technos** ; âge 3 = pop 20 /
  food 75 / 30 bâtiments / 20 logements. Plus aucun seuil de trésorerie
  (Step070).
- Sonde K : à t=1141, `advanceAge` depuis l'âge 3 ⇒ **`ok`**, état
  `age4 Age 4`, `milestones pending: none`, `canAdvanceAge=false`,
  `assess verdict=HEALTHY`. L'âge fantôme existe toujours et s'affiche
  « Age 4 ».
- `requiredAge` : toujours **absent de `BUILDING_DEFINITIONS`** ; seul le
  niveau 3 des maisons est verrouillé à l'âge 3 (`RESIDENCE_LEVELS`). Le
  déblocage par âge des bâtiments reste du code mort (`placement.ts`,
  `controlsPanel.ts`, `boot.ts` lisent un champ que le contenu ne renseigne
  jamais).

**Ce qui a changé.** Les jalons ont été réécrits (technos 3 puis 5, plus de
trésorerie) : l'âge ne s'achète plus, mais il se paie toujours en argent de
technos et en grenier. Rien n'a borné `state.age`.

**Confiance.** Haute.

**Catégorie.** `PARTIALLY_VALID`.

### 4.7 — Alertes économiques

**Bilan du 18/11.** Aucune alerte pour l'impasse à 0/tick ; l'ouvrier manquant
n'est jamais expliqué ; la chaîne morte ne se signale pas.

**Step139.** INDISPONIBLE.

**HEAD mesuré.**
- `moneyAlert` (Step073) lit le budget **debout** et parle dès qu'il est
  négatif : sonde M, `[info] Budget: net -1/tick before trade` ; à trésorerie
  0 il passe en `warning`. À net **exactement 0**, il se taît — sonde L.
- `workforceAlert` (Step025/057) ne porte que les postes **sans route** :
  `workforce 22/25` avec 3 ateliers vides ne produit aucune ligne d'alerte
  (sonde E).
- L'inspecteur d'un bâtiment, lui, dit pourquoi il ne produit pas :
  `staffing <rang>/<total> · idle` + `activityLine` (« Aucun travailleur
  disponible », « Matière première insuffisante »…). Le défaut de novembre
  « l'ouvrier manquant n'est jamais expliqué » est donc **résolu par
  inspection**, pas par le flux d'alertes ni par le HUD.
- `woodAlerts` ne parle que d'un camp **existant** (`starvedCamps`,
  `ticksToEmpty`) : sans camp, 300 ticks à `wood 0` ne disent rien (sonde C) ;
  avec un camp vidé, l'alerte tombe (sonde D, `Wood: 1 camp(s) with no deposit
  in reach`).

**Confiance.** Haute.

**Catégorie.** `PARTIALLY_VALID`.

## 5. Ce que la confrontation change pour les arbitrages

Les deux constats que le brief désigne comme prioritaires sont confirmés, mais
pas dans la forme du 18 novembre :

1. **La saturation est réelle et structurelle, mais elle n'est plus une
   identité arithmétique.** Avec `cropRotation` (et demain `irrigation`), le
   besoin en fermes descend sous `ceil((N−1)/2)` ; la saturation devient un
   **choix de composition** que le joueur subit sans le voir. Ce n'est donc pas
   « il manque une règle de rendement » : c'est « rien ne dit au joueur que ses
   fermes excédentaires lui coûtent ses bras ».
2. **La chaîne industrielle n'est pas du contenu mort ; elle est du contenu
   sans mode d'emploi.** Camp, atelier, carrière et entrepôt fonctionnent tous
   (mesuré), mais uniquement après une manipulation (tech + mise au repos) que
   ni l'alerte, ni le HUD, ni la palette ne mentionnent, et dont le dosage
   exact (2 fermes, pas 4) décide entre la pierre et la famine.

Classement des quatre natures demandées :

| Nature | Constats concernés | Pourquoi |
| --- | --- | --- |
| Contrainte de gameplay **volontaire** | commerce indépendant du staffing (4), `wellShafts` hors catalogue (1) | décisions écrites (Step001/065, D1), cohérentes avec le contrat D2 |
| Contrainte qui rend du contenu **inaccessible** | chaîne industrielle par défaut (2) | carrière et entrepôt sont payés puis inertes ; la seule sortie est une action non signalée |
| Conséquence économique **involontaire** | −1/tick par colon (5), filet de bois du centre (3) | personne n'a décidé que grandir appauvrit ni que le centre ne collecte jamais |
| Défaut de **présentation** d'une règle cohérente | alertes (7), âge 4 (6), `requiredAge` (6) | les règles sont lisibles dans le code, pas dans le jeu |

## 6. Recommandations (aucune n'est implémentée ici)

Distinguées par nature, pour que l'arbitrage propriétaire reste possible.

**Corrections techniques (pas de changement de règle)**
- T1. Rendre le sur-effectif lisible : afficher, à côté de `workforce 22/25`,
  le **besoin** (`ceil((pop−1)/foodPerFarm)` fermes, `ceil(pop/waterPerWell)`
  puits) et le nombre de postes excédentaires. Même source que l'affectation.
- T2. Alerter sur la chaîne muette : « aucun bois ne rentre » quand un atelier
  est debout, sans camp staffé ni stock, et « N postes attendent un bras »
  quand des lieux de travail éligibles restent vides (information, pas
  warning).
- T3. Borner `state.age` à `AGE_NAMES` (refus `ageMaxReached`) ou renseigner
  les jalons de l'âge 4 ; dans les deux cas, ne plus afficher « Age 4 ».
- T4. Soit renseigner `requiredAge`, soit retirer le mécanisme du contenu, de
  la validation et de la palette — c'est aujourd'hui un champ lu par trois
  surfaces et écrit par aucune.

**Arbitrages gameplay (décision propriétaire)**
- D-A. **Saturation** : plafonner l'affectation des fermes/puits au besoin
  réel (les postes au-delà restent non staffés **volontairement**), ou laisser
  la loi telle quelle et traiter le sujet par la présentation (T1/T2).
  Conséquence mesurée : plafonner libère mécaniquement des bras pour la chaîne
  — c'est un changement d'équilibre, pas un correctif.
- D-B. **Commerce** : conserver le plancher indépendant (statu quo, mesuré à
  +1/tick à l'ouverture avec 2 ateliers vides) ou l'indexer sur le staffing,
  ce qui exige de re-calibrer D2 avant (le bilan de novembre chiffrait la
  chute à −2/tick).
- D-C. **Coût de la croissance** : garder −1/tick par colon (et la foule
  au-delà de 10) ou déplacer le coût vers les matériaux ; mesuré aujourd'hui :
  +1 taxe, −2 entretien.
- D-D. **Filet du centre** : l'ancrer près d'un gisement, ou déplacer la
  collecte sur le gisement le plus proche, ou assumer que le centre ne
  collecte pas et le dire dans le détail du bâtiment (aujourd'hui
  `BUILDING_DETAIL` annonce « +1 food/tick » sans mentionner le bois).

**Questions empiriques ouvertes (à mesurer, pas à trancher)**
- Q1. Quel est le **coût en bras** d'une ferme excédentaire dans une partie
  réelle ? La mesure F/G donne un ordre de grandeur (1 carrière staffée = 2
  fermes au repos à pop 22), pas une loi.
- Q2. La chaîne complète tient-elle à pop 10–14 (avant la foule), ou faut-il
  attendre l'âge 2 ? Seul un essai contrôlé le dira.
- Q3. L'âge 2 « rapide » (t=58) est-il représentatif ou seulement possible ?
  La ligne de référence le met à t=720 ; l'écart est un choix de joueur, pas
  une constante.

## 7. Validations

| Vérification | Résultat |
| --- | --- |
| `git status --short` avant/après | seuls ce fichier et `docs/roadmap/README.md` apparaissent |
| `git diff --stat -- src tests tools e2e playwright.config.ts` | vide — aucune règle, aucun outil, aucun scénario touché |
| Sondes A–M | exécutées avec `node tools/agent/run.mjs` ; sorties brutes dans `/tmp/nova140bis/*.jsonl` et `*.out` |
| Tests applicatifs | **non lancés** — étape documentaire, aucune ligne de `src/` modifiée |
| Build | **non lancé** |
| Navigateur | non lancé (aucune vérification visuelle revendiquée) |
| Commit / push | **aucun** |

## 8. RESULT

Confrontation §3 bis faite sur le HEAD `7fbddad`, sans seconde source : le
Step139 et le commit `94cbff2` sont absents de ce dépôt, ce qui est consigné en
§1 et interdit de citer le Step139 comme contre-lecture.

- **1 constat confirmé tel quel** : le filet de bois du centre ne produit
  toujours rien sur la carte livrée (0 bois en 300 ticks, gisements intacts).
- **1 constat confirmé en substance** : la saturation de la main-d'œuvre
  (10/12 à l'ouverture, 22/25 en âge 3, camp jamais staffé), avec un mécanisme
  désormais dépendant de la composition (technos) plutôt que d'une identité
  arithmétique.
- **4 constats partiels** : chaîne industrielle vivante mais sans mode d'emploi
  (planches 590, pierre 152 après repos de 2 fermes), commerce couplé
  seulement par la planche (+4/tick à vide à l'ouverture), âges toujours en
  sprint (t=58) et âge 4 toujours atteignable, alertes négatives ajoutées mais
  net 0 exact toujours muet.
- **1 constat toujours valide sur son cœur économique** : +1 colon = −1/tick.

Aucune règle n'est proposée comme certaine : les deux sujets prioritaires du
brief (saturation, accessibilité de la chaîne) sont bien des **arbitrages**, pas
des correctifs de tooltip — les corrections techniques T1–T4 rendent seulement
le problème visible, et D-A/D-D le résolvent au prix d'un changement
d'équilibre.
