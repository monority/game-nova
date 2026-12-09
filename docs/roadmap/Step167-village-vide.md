# Step167 — Le village vide (plan)

> Statut : **PLAN VÉRIFIÉ, PRÊT À EXÉCUTER — rien de `src/` n'a encore bougé.**
> Le design est figé (§1.5 : deux points restent ouverts et ne bloquent pas P1),
> et la vérification du plan (§8, V1–V14) a corrigé quatorze écarts, dont trois
> qui changent la forme de P1.
>
> Décisions du propriétaire (2026-12-08, session orale) : le village **commence
> vide** et le joueur place la colonie « de manière stratégique » ; une
> **maison = 4 lits** (5 puis 6 avec les âges) et **c'est la pose d'une maison
> qui fait venir un habitant** ; l'âge suivant demande **20 habitants et une
> économie stable**, puis **50** ; « économie stable » = **niveau de
> satisfaction bon** ; la satisfaction s'affiche **en pourcentage avec une
> barre, par paliers** ; au début elle ne compte que **manger, boire et un
> toit** (le toit a été ajouté après « il peut rester, mais si la satisfaction
> est trop basse pour un moment, il s'en va ») ; la maison **coûte du bois** (jamais de la pierre : on ne bâtit pas une maison en
> pierre à l'âge de pierre) ; le stock de départ **ne doit pas bloquer** ;
> « il faut que ça reste simple au début ».

---

## 1. Les règles cibles

### 1.1 Le départ

| fait | aujourd'hui | cible |
| --- | --- | --- |
| plateau | 22 bâtiments offerts (`D2_OPENING`), centre posé en bas à droite | **vide** : le centre seul, **posé par le joueur** |
| population | 10 | **5 colons offerts**, sans aucune maison (« les 5 premiers sont disponibles directement ») ; le 6ᵉ arrive par la loi d'admission, donc par une maison |
| maison | 3 bois, 1 lit (niveau 1) | 3 bois, **4 lits** |
| stock | 12 bois / 60 nourriture / 40 eau | **`START_KIT` : 30 bois, 180 nourriture, 80 eau** (mesuré, §V11 : à 5 bouches et sans producteur, 120 nourritures tiennent **22 ticks**, 180 en tiennent **29** ; 80 eau = la cuve pleine, un puits suffit à la tenir). `D2_OPENING` **reste** la référence des capacités de stockage (`storage.ts:26-27`), le kit de départ devient une constante à part |
| routes | gratuites avant l'âge 3 | inchangé |

Le kit n'est plus celui de l'ouverture vide actuelle (20 bois / 60 nourriture /
40 eau, `state.ts:222-233`) : à cinq bouches et sans producteur il ne tient que
**22 ticks** (§V11). Les 30 bois couvrent la première boucle avec du rabiot :

centre (0) + deux maisons (6) + deux huttes (4) + deux puits (10) = **20** sur
les 30 disponibles, et il reste 10 pour une ferme (3) et un camp (2).

### 1.1.1 Le toit est un besoin : cinq colons, zéro lit

Cinq colons et zéro lit est un départ **légal** : la loi d'admission n'interdit
pas d'être plus nombreux que les lits, elle interdit seulement d'**admettre**.
Ce qui manque est une conséquence, et elle est demandée : « il peut rester, mais
si la satisfaction est trop basse pour un moment, il s'en va ».

**Le toit entre dans la satisfaction.** C'est le besoin que le départ met en
tension, et il n'y a aucun nombre magique à inventer :

- un habitant est **satisfait** quand il a **mangé, bu et un lit** ;
- `satisfaction = 100 × satisfaits ÷ population`.

| moment | population | lits | satisfaction |
| --- | --- | --- | --- |
| départ | 5 | 0 | **0 %** — personne n'a de toit |
| une maison | 5 | 4 | **80 %** — palier Correct |
| deux maisons | 5 | 8 | **100 %** |

- **Départ d'un colon** : si la satisfaction reste **sous 50 % (Précaire)
  pendant 60 ticks**, un habitant s'en va, et le compteur repart de zéro.
- L'alerte l'annonce dès l'entrée en Précaire : « Village mécontent — un
  habitant partira dans X ticks ».
- Un seul champ d'état (`mecontentementTicks`, défaut 0) → pas de migration.

Le premier geste reste **deux maisons** : une pour le toit, l'autre pour finir
la rancune. Et le 6ᵉ habitant n'arrive qu'ensuite, quand un lit est libre et que
la récolte le nourrit.

### 1.2 La maison fait l'habitant

La loi livrée en Step166 reste la loi : un colon n'arrive que si la **récolte**
du tick le nourrit (`harvestAllowsAdmission`, `population.ts`), et seulement
si un lit est libre — et le centre n'en donne aucun (`buildings.ts:197`). Les
cinq premiers sont offerts (§1.1.1) ; **à partir du sixième, c'est la maison qui
appelle l'habitant**. Une maison en construction ne loge personne : `isActive`
exige `operational` (`building.ts:52-54`), donc un lit n'existe qu'une fois la
maison finie. Une maison posée sans nourriture ne donne pas d'habitants : elle
donne des **lits vides**, et la règle de récolte les remplit quand la terre
suit. Aucune seconde règle d'arrivée n'est ajoutée : un lit libre + la récolte =
un colon, au tick suivant, comme aujourd'hui.

### 1.3 Les lits suivent l'âge, le palier suit la satisfaction

| âge | lits par maison | ce qui ouvre le palier |
| --- | --- | --- |
| 1 | **4** | le socle |
| 2 | **5** | la satisfaction du village tient le palier **Correct** (et le besoin neuf de l'âge 2 : l'air) |
| 3 | **6** | le palier **Prospère** |

`RESIDENCE_LEVELS` (`content/buildings.ts:335-354`) passe de `1/2/3` lits à
`4/5/6`, et **le niveau n'est plus acheté** : il est écrit par le tick quand le
village tient le palier de l'âge. `upgradeResidence` disparaît (commande,
bouton, refus). Une maison ne **rétrograde jamais** : elle cesse de monter.

Conséquence de sauvegarde : `building.level` existe déjà et reste le champ
écrit ; les sauvegardes se chargent sans migration (un niveau 1 vaut 4 lits).

### 1.4 La satisfaction

**Un chiffre, 0 à 100** : la part des habitants dont les besoins **de l'âge
courant** sont couverts ce tick.

| âge | besoins |
| --- | --- |
| 1 | mangé, bu **et logé** (le toit, §1.1.1) |
| 2 | + air respirable (`environmentalQuality >= MIN_QUALITY_FOR_ADMISSION`) |
| 3 | + confort : **1 parc actif pour 10 habitants** (règle de compte, pas de distance — aucune loi spatiale n'existe pour un parc, et en inventer une serait un second chantier) |

Les données existent déjà dans la phase de récolte : `fedColonists`,
`waterServed`, `foodProduced` (`tick.ts:165-180`), et la qualité de l'air est
une fonction pure (`environmentalQuality`). Aucune donnée n'est inventée.

Palier nommé, affiché sous le pourcentage :

| palier | seuil |
| --- | --- |
| **Précaire** | < 50 % |
| **Fragile** | 50 – 69 % |
| **Correct** | 70 – 84 % |
| **Prospère** | 85 – 100 % |

Population 0 : **100 %** (aucune bouche à satisfaire), et c'est la porte
« habitants » qui empêche d'en profiter.

### 1.5 Les portes d'âge

| âge franchi | porte |
| --- | --- |
| 1 → 2 | **20 habitants** + palier **Correct** tenu **30 ticks** |
| 2 → 3 | **50 habitants** + palier **Prospère** tenu **60 ticks** |

Les portes actuelles (14/24 bâts/100 nourriture/2 techs puis 15/14/60/5 techs)
disparaissent : elles mesurent un plateau de 22 bâtiments qui n'existe plus.
`AGE_MILESTONES[3]` (20/75/30/20 couchages) n'est **jamais** évaluée comme
porte : `maxAge()` vaut 3 et `canAdvanceAge` refuse à l'âge maximal
(`progression.ts:84-96`) — elle est donc hors sujet ici, et sera re-décrite ou
supprimée dans le lot qui touche à la table.

### 1.5.1 Décidé par le propriétaire (figé)

| # | décision | valeur |
| --- | --- | --- |
| D1 | village vide, centre gratuit posé par le joueur | oui |
| D2 | cinq premiers colons offerts, sans maison | oui |
| D3 | maison en **bois**, jamais en pierre | 3 bois |
| D4 | lits par âge | **4 / 5 / 6** |
| D5 | le toit est un besoin de l'âge 1 | oui |
| D6 | mécontent = sous **50 %** | oui |
| D7 | durée avant un départ | **60 ticks** |
| D8 | portes | **20** puis **50** habitants + palier tenu |
| D9 | kit de départ | 30 bois / 180 nourriture / 80 eau / 5 colons |
| D10 | confort de l'âge 3 | 1 parc actif pour 10 habitants |

### 1.5.2 Reste ouvert (ne bloque pas P1)

1. **Les seuils des paliers** Fragile/Correct/Prospère (50/70/85) et les
   **durées** des portes (30 / 60 ticks) : ce sont des jugements à mesurer au
   P4, pas des lois à décider maintenant.
2. **`upgradeResidence` supprimée** plutôt que conservée en « qualité » : P2 la
   supprime parce que le niveau est désormais écrit par le tick, et le
   propriétaire revoit le lot avant qu'il soit fusionné.

---

## 2. L'inventaire (vérifié dans le code, 2026-12-08)

| surface | ce qui la lit | effet |
| --- | --- | --- |
| `housingCapacity` (`population.ts:20-29`) | **31 fichiers** (tests, outils, UI, renderer) | lit `housingOf` par bâtiment : rien à changer, c'est la **source** des lits qui doit passer à 4 |
| `housingOf` (`residence.ts:29-33`) / `RESIDENCE_LEVELS` (`buildings.ts:335-354`) | `housingOf` : 1 fichier ; `residenceLevelDefinition` : 5 fichiers | 4/5/6, et un écrivain nouveau (le tick) |
| `upgradeResidence` | **6 fichiers** : `commands.ts:39`, `handlers/colony.ts`, `callbacks.ts`, `residence-levels.test.ts`, `selfplay.governor.ts`, `scene-signature.test.ts` | supprimé, avec son bouton et ses refus |
| `AGE_MILESTONES` (`content/progression.ts:59-125`) | `progression.ts:84` (`canAdvanceAge`), `objective-copy.test.ts`, selfplays, e2e | réécrit, plus une dimension `satisfaction` |
| `prePlaceColonyCenter` (`state.ts:184`) | la création de partie | devient le **secours** (fixtures, bancs), pas le départ |
| `validatePlacement` (`placement.ts:73-76`) | toute pose de bâtiment | le refus inconditionnel du centre devient conditionnel |
| `seedForagingGrounds` (`opening.ts:38-52`) | la création de partie | appelé **à la pose du centre**, plus à la création |
| `ui/kit.ts:24` | la palette | le centre y entre tant qu'il n'existe pas |
| `composeD2Colony` (`opening.ts:153-176`) | la création de partie seulement | **code mort** si le plateau n'est plus livré : à garder pour les bancs de mesure, ou à supprimer — décision de P6, pas de P1 |
| `grantEmptyOpening` (`state.ts:222-233`) | `opening: "empty"` | devient le départ par défaut, servi par `START_KIT` |
| la loi d'admission (`population.ts:73-100`) | le tick, l'alerte d'air | **inchangée** ; le surpeuplement est une conséquence séparée, pas une seconde condition d'admission |
| alertes (`alerts/`) | le panneau | une alerte neuve : sans-toit, avec le compte à rebours |
| `D2_OPENING` (`content/openings.ts`) | composition du plateau, capacités de stockage (`storage.ts`) | garde son rôle de **kit** et de référence de stock ; son plateau n'est plus livré |
| selfplays (`selfplay.growth.ts`, `selfplay.governor.ts`, `selfplay.objectives.ts`, 3 mesures) | tout : ils partent du plateau D2 | doivent apprendre à jouer **depuis une carte vide** et choisir un site |
| e2e : **10 specs**, dont `placeBuilding` dans 3 (`interaction`, `progression`, `simulation`) | les assertions de plateau de `onboarding`, `interaction`, `progression`, `simulation` | à réécrire sur le nouveau départ ; les 6 autres specs passent par l'UI et devraient tenir |
| `?empty=1` | `session.ts:116`, 3 tests | n'est plus une option : c'est le jeu |

Mesure de départ : suite unitaire **387 passés / 11 ignorés** (Step166), e2e
**20/20**, `check-scenarios` **9/9**. Ces chiffres sont le point de comparaison.

---

## 3. Les lots et leurs portes

Chaque lot est un commit vert : `tsc`, `eslint`, suite unitaire et les selfplays
touchés. On ne relâche **aucune** assertion ; on re-mesure et on date.

### P0 — Mesure de référence — **FAIT (2026-12-08, §V11)**

- 200 ticks sur `opening: "empty"` sans joueur : **population 0**, grenier
  60 → 180. Rien ne se passe : sans lit, aucune admission n'est possible. La
  mesure joueur-seul ne dit donc **rien** d'utile, et c'est mesuré, pas supposé.
- 5 colons sans producteur : première perte à **t22** (120 nourritures) et
  **t29** (180). Avec 40 eau : la cuve est vide avant t20 — **l'eau est le
  premier mur**, d'où les 80 du kit.

Porte : **remplie**. Ce que la mesure a coûté et appris est reporté en P1 (la
survie à 60 ticks est la porte utile).

### P1 — le centre est posé par le joueur, et le kit de départ — **FAIT (voir §9)**

Trois obstacles réels, tous vérifiés dans le code (§V12–V14) : la loi refuse le
centre, les terrains de cueillette n'existent pas sans lui, et le menu ne
l'offre pas.

- **La loi** : `validatePlacement` refuse `colonyCenter` **inconditionnellement**
  (« The Colony Center anchor is never player-placed », `placement.ts:74-76`).
  Elle devient conditionnelle : refusée **si un centre existe déjà**, acceptée
  sinon (gratuite, opérationnelle d'emblée, comme `prePlaceColonyCenter`).
- **Les terrains de cueillette** : `seedForagingGrounds` retourne `[]` sans ancre
  (`opening.ts:42-44`). Ils doivent donc être semés **au moment de la pose**, et
  pas à la création : c'est ce qui rend le placement « stratégique » — la terre
  nourrit la colonie là où elle s'installe. Le semis est déterministe
  (`planForagingGrounds` ne tire pas au sort).
- **Le menu** : la palette ne contient que les bâtiments de jeu
  (`ui/kit.ts:24`). Le centre y entre **tant qu'il n'existe pas**, et en sort
  après.
- `START_KIT` (contenu neuf **à côté** de `D2_OPENING`, pas à sa place) :
  5 colons, 30 bois, 180 nourriture, 80 eau.
- `prePlaceColonyCenter` reste pour les fixtures et les bancs (les selfplays
  n'ont pas à cliquer), mais n'est plus le départ par défaut.
- Sauvegarde : un chargement sans centre ouvre la pose au lieu de bloquer
  (récupération, pas une migration). Le tick tolère déjà l'absence d'ancre :
  toutes les lectures sont gardées (`if (anchor)`, `forest.ts:268`).

Porte : tests de commande (**6 refus** : deuxième centre, occupé, bloqué,
minéralisé, hors carte, hors tour ; **1 acceptation**), un test qui prouve que
la pose **sème les terrains** et que deux positions différentes donnent deux
semis différents, `persistence` (save sans centre → pose possible),
`worldState`, e2e qui pose le centre au clic et voit la colonie apparaître, et
**un** test qui prouve que 5 colons tiennent **60 ticks** avec deux maisons,
deux huttes et un puits, plus un qui date la première perte sans producteur
(**t29**, V11).

### P2 — la maison loge, retient, et le tick seul écrit le niveau — **BLOQUÉ (voir §10)**

- `RESIDENCE_LEVELS` 4/5/6, `requiredAge` 1/2/3, coûts matériels retirés.
- Le tick écrit `level` **depuis l'âge** (`min(age, 3)`, jamais à la baisse).
  Corrigé en §10 : « quand le village tient le palier » supposait la
  satisfaction, alors que les lits suivent l'âge et que c'est l'âge qui est gaté.
- `upgradeResidence` supprimée, bouton retiré, refus retiré.
- **Le mécontentement** (§1.1.1) : compteur `mecontentementTicks`, sous 50 %
  pendant 60 ticks → un départ, et l'alerte qui l'annonce.

Porte : `residence-levels` réécrit sur la loi (pas sur le clic), `population`
(4 lits = 4 bouches au maximum, jamais 5 ; 3 lits libres admettent 3 colons),
`worldState` (les pins de plateau re-mesurés), un test par borne du
mécontentement (59 ticks sous 50 % → 0 départ, 60 → 1 ; une maison posée → la
satisfaction remonte et le compteur retombe à 0), et `selfplay` : **aucune** des
11 marques n'est relâchée.

### P3 — la satisfaction, avec son pourcentage et sa barre

- Module `domain/population/satisfaction.ts` : une fonction pure, une seule.
- Deux champs d'état : `satisfaction` (0-100, calculée au tick) et
  `satisfactionPalierTicks` (durée du palier courant, remise à 0 quand il
  change). Défauts dans le chargeur : 100 et 0 → **pas de migration**.
- UI : `92 %` + barre + nom du palier, dans le panneau du joueur.
- Le besoin neuf de l'âge 2 (air) entre ici, derrière son âge.

Porte : tests de la formule (0 bouche, bouche nourrie, bouche non abreuvée,
bouche non nourrie), un test par palier, `player-view`/`cockpit-view`, et une
sonde de mutation : forcer `satisfaction = 100` doit rougir la porte de l'âge.

### P4 — les portes d'âge

- Dimension `satisfaction` dans `MilestoneDefinition` (seuil + durée exigée).
- `AGE_MILESTONES[1]` = `{ pop20, satCorrect30 }` ;
  `AGE_MILESTONES[2]` = `{ pop50, satProspère60 }` ; `[3]` re-décrite ou retirée.
- Panneau d'objectifs et copie.

Porte : `progression.test`, `objective-copy`, `session-contract` (la ligne
passive tient toujours), e2e `progression` sur les deux passages d'âge.

### P5 — le joueur de référence joue depuis une carte vide

- `siteChoice` déterministe : la même case pour toutes les mesures (le centre
  près des dépôts et d'un terrain de cueillette), avec un test qui prouve que
  le choix est stable, puis **une** mesure qui dit ce que le choix vaut.
- Le gouverneur : centre → maison → route + hutte → puits → ferme → camp.
- Les 11 marques re-mesurées et datées, plus les 3 scénarios
  `tools/agent/scenarios/*.jsonl` (`check-scenarios`) réécrits.

Porte : les 11 selfplays **verts**, les 9 scénarios **9/9**, et une mesure
« le village atteint-il 20 habitants, et à quel tick ? ». Si le gouverneur ne
peut pas y arriver, **c'est la porte qui est fausse** — on ne baisse pas le
gouverneur.

### P6 — copie, tutoriel, documentation

- Bandeau d'objectifs, `emptyOpeningHint`, panneau de départ, overlay.
- e2e : `onboarding` parcourt les dix premières minutes ; `worldState`,
  `interaction`, `progression`, `simulation` re-pinés.
- `docs/STATE.md`, ce rapport, et la ligne Step165 marquée « remplacée ».

---

## 4. Les risques, nommés

| # | risque | pourquoi c'est réel | parade |
| --- | --- | --- | --- |
| R1 | **le gouverneur ne sait pas démarrer à vide** | il suppose un plateau bâti : pas de centre à poser, des postes déjà ouverts | P5 est un lot à part entière, pas une retouche ; le gouverneur joue la boucle de départ comme un joueur |
| R2 | **la carte ne tient pas 50 habitants** | 45-47 bâtiments + routes sur 24 × 24 = 576 cases (mesuré au calcul, §5) | mesure au P5 ; si ça manque, c'est la taille de carte ou le seuil, et c'est une décision du propriétaire |
| R3 | **les lits 4/5/6 rendent la place indolore** | 4 lits pour 3 bois, c'est presque gratuit | la place reste contrainte par la nourriture et l'eau, pas par les lits ; à re-mesurer avec les objectifs (`SLOTS_GOAL`) |
| R4 | **la satisfaction à 100 % au début ne mesure rien** | 2 colons nourris = 100 % | la porte exige 20 habitants **et** le palier tenu : c'est la population qui porte la difficulté au début |
| R5 | **la suppression de `upgradeResidence` casse 6 fichiers** | commande, bouton, refus, signature de scène, selfplay, test | lot P2 isolé, avec le test de signature re-mesuré (pas supprimé) |
| R6 | **le niveau écrit par le tick est un nouvel écrivain** | aujourd'hui `level` ne bouge que par commande | un test « le tick ne rétrograde jamais », et la sauvegarde relue après upgrade automatique |
| R7 | **5 colons au départ mangent 5/tick sans produire** | **mesuré** : sans producteur, la première perte tombe à **t22** (120 nourritures) et **t29** (180). Doubler le stock n'achète que 7 ticks, parce que la conservation croît avec le stock | la porte de P1 mesure la limite basse ; si c'est trop court, ce n'est pas le stock qu'il faut monter (il achète peu) mais la première hutte qu'il faut rendre plus évidente |
| R8 | **le mécontentement crée une boucle** | un colon parti libère un lit, ce qui remonte la satisfaction et rouvre l'admission ; le churn peut être continu | test de stabilité : un départ rend la satisfaction à 100 % (4 pop / 4 lits), donc le compteur retombe et la colonie **ne perd pas un deuxième colon** ; le retour d'un habitant reste borné par la récolte (Step166) |
| R9 | **0 % de satisfaction au tout premier tick** | le joueur voit une barre vide avant d'avoir joué | c'est le tutoriel, mais il doit être **écrit** : le panneau dit pourquoi (« personne n'a de toit »), et l'alerte dit combien de temps il reste |

---

## 5. Le compte du village à 50 habitants (calcul, pas mesure)

À 6 lits : **9 maisons** = 54 lits. 50 bouches : **17 fermes** (3 chacune = 51)
et **17 puits** (3 chacun = 51). Postes : 34, mains : 50 → 16 libres.
Bâtiments : 9 + 17 + 17 + centre + parc + carrière + atelier = **47**.
Avec les routes, environ 100 cases sur 576. **Ça tient**, mais c'est la moitié
d'une carte : à vérifier en P5, pas à supposer.

À 20 habitants : 5 maisons (20 lits), 7 fermes, 7 puits = 21 bâtiments,
14 postes pour 20 mains → 6 libres.

---

## 6. Ce que ce plan ne fait **pas**

- Il ne change pas la loi d'admission livrée en Step166 : la récolte reste le
  frein, la maison devient le déclencheur.
- Il ne touche pas aux saisons, à la pollution, aux impôts, à la monnaie
  (âge 2), ni aux dépôts.
- Il ne re-price pas les bâtiments : les coûts du §1.1 sont ceux d'aujourd'hui.
- Il ne promet pas un arbre vert sans toucher les tests du plateau : ils
  mesurent un plateau qui n'existe plus, et les re-mesurer **est** le travail.

---

## 7. Journal d'exécution

| lot | date | état | preuve |
| --- | --- | --- | --- |
| P0 | 2026-12-08 | **fait** | §V11 : plateau vide 200 ticks → pop 0, grenier 60→180 ; 5 colons → perte t22 (120) / t29 (180) ; l'eau est le mur |
| P1 | 2026-12-08 | **fait** | §9 : loi du centre, semis à la pose, `START_KIT`, palette, consigne, sauvegarde tolérante ; unit 396/11, e2e 21/21, scénarios 9/9, vacuité 0 |
| P2 | | | |
| P3 | 2026-12-08 | **fait** | §11 : loi pure + 3 champs sans migration + barre et palier + mécontentement (60 ticks) ; unit 412/11, scénarios 9/9, e2e 21/21 |
| P4 | | | |
| P5 | | | |
| P6 | | | |

---

## 8. Vérification du plan (2026-12-08)

Le plan a été relu contre le code, ligne par ligne. **Trois erreurs trouvées et
corrigées**, quatre affirmations confirmées, un risque confirmé.

### V1 — corrigé : le centre n'attire pas le premier colon

Le plan disait « 0 population — le centre attire le premier colon ». Faux :
`BUILDING_DEFINITIONS.colonyCenter.housingCapacity = 0` (`buildings.ts:197`) et
l'admission exige `state.population < housingCapacity(state)`
(`population.ts`). Un centre seul ne loge personne, donc n'admet personne. Le
premier habitant vient de **la première maison** — ce qui est exactement la
règle demandée par le propriétaire, et rend le premier geste obligatoire.
Corrigé en §1.1 et §1.2.

### V2 — corrigé : « parc à portée » n'existe pas

Aucune loi spatiale ne lie un parc à une maison : le parc absorbe la pollution
et régénère le bois par **adjacence de cases**, il ne « dessert » pas un
quartier. Le besoin de confort de l'âge 3 est donc ramené à un **compte** :
1 parc actif pour 10 habitants. Corrigé en §1.4 et ajouté aux points à
trancher.

### V3 — corrigé : références de lignes et comptes de fichiers

- `canAdvanceAge` est à `progression.ts:84`, pas 99.
- `prePlaceColonyCenter` est à `state.ts:184`, pas 186.
- « 31 fichiers » désigne `housingCapacity`, pas `housingOf` ;
  `residenceLevelDefinition` n'est lu que par 5 fichiers.
- « 15 assertions e2e » est remplacé par le fait vérifié : **10 specs**, dont
  `placeBuilding` dans 3 (`interaction`, `progression`, `simulation`).

### V4 — ajouté : `composeD2Colony` devient du code mort

Le plateau D2 n'est plus livré, mais `composeD2Colony` (`opening.ts:153-176`)
est toujours appelé par `createInitialState` quand `opening !== "empty"`. La
décision (le garder pour les bancs, ou le supprimer) appartient au lot P6 ; le
plan la nomme au lieu de la laisser surgir.

### V5 — confirmé : pas de migration de sauvegarde

Les deux champs neufs (`satisfaction`, `satisfactionPalierTicks`) sont
optionnels : la convention documentée dans `save-migrations.ts:21-24` veut que
l'absence d'un champ ait une valeur par défaut dans le chargeur, sans étape de
migration (c'est déjà le cas de `residence level`, des terrains de cueillette
et de `ageStartPopulation`).

### V6 — confirmé : les deux portes sont atteignables sous la loi Step166

L'admission exige `récolte ≥ population + 1`. Donc 20 habitants demandent une
récolte de 21 : **7 fermes (21) + le trickle du centre (1) = 22**. Et 50
habitants demandent 51 : **17 fermes (51) + 1 = 52**. Les comptes de §5 sont
cohérents avec la loi livrée, pas avec l'ancienne.

### V7 — confirmé : les routes sont gratuites avant l'âge 3

`ROAD_PRICE_START_AGE = 3`, `ROAD_MONEY_COST_PER_CELL = 5`
(`buildings.ts:298-304`) : avant l'âge 3, une route ne coûte rien en argent,
seulement la case. Le départ à 20 bois reste donc le vrai budget du premier
quart d'heure.

### V8 — risque confirmé : la moitié de l'e2e dépend du plateau

Sur 10 specs, 3 posent des bâtiments et 4 lisent un état de plateau
(`onboarding`, `interaction`, `progression`, `simulation`). Ce n'est pas un
détail de finition : c'est le lot P6, et il doit être mesuré par une exécution
Playwright complète, pas par une relecture.

### V9 — corrigé : le départ à cinq colons change le kit et le premier geste

Ajouté après la décision du propriétaire (2026-12-08). Trois conséquences,
toutes recalculées :

- **Le kit à 20 bois ne tient plus.** Il était calculé pour un colon ; à cinq
  bouches, 60 nourritures valent ~10 ticks (5 mangées − 1 du centre, plus la
  conservation). D'où `START_KIT` — dont les chiffres exacts sont fixés par la
  mesure de V11 : 30 bois, 180 nourriture, 80 eau.
- **Le premier geste est deux maisons**, pas une : 4 lits pour 5 colons laisse un sans-toit, donc une satisfaction à 80 % (Correct) et un compteur de mécontentement qui continue de courir tant que le cinquième n'est pas logé.
- **La loi d'admission ne change pas.** Le surpeuplement est une conséquence
  séparée ; sinon on aurait deux règles pour la même question (« qui peut
  rester »), et la seconde contredirait la première.

### V10 — corrigé : la punition passe par la satisfaction, pas par un compteur de sans-toit

Décision du propriétaire (2026-12-08) : « il peut rester, mais si la
satisfaction est trop basse pour un moment, il s'en va ». Le plan proposait
l'inverse (un compteur de surpeuplement qui fait partir directement). Corrigé :

- **Le toit devient un besoin de l'âge 1** (`mangé, bu, logé`). Aucun nombre
  magique : la barre se lit comme une part d'habitants, et elle remonte d'un
  coup quand une maison est posée.
- **Deux nombres seulement** : le seuil (50 %, le palier Précaire) et la durée
  (60 ticks). Le compteur ne dépend plus du nombre de sans-toit.
- **Une conséquence de conception à assumer** : à la première seconde, la
  satisfaction vaut **0 %** parce que personne n'a de toit. Ce n'est pas un bug,
  c'est le tutoriel — mais le panneau et l'alerte doivent le dire, d'où R9.

### V11 — mesuré : le plateau vide ne produit rien, et l'eau est le premier mur

Sonde jetable du 2026-12-08 (`createInitialState(config, { opening: "empty" })`,
24×24, seed `empty-probe`), supprimée après lecture. Quatre résultats :

1. **P0 tel qu'écrit ne mesurerait rien.** Plateau vide, 200 ticks, aucun
   joueur : **population 0**, grenier 60 → **180** (le trickle du centre, que
   personne ne consomme et que la conservation ne touche pas faute d'habitants).
   Rien ne se passe, parce que sans lit aucune admission n'est possible. La
   mesure utile est donc celle du départ à 5 colons, et elle appartient à P1.
2. **La première perte arrive tôt.** 5 colons, aucun producteur : première perte
   à **t22** avec 120 nourritures, **t29** avec 180. À 3 colons et 120
   nourritures : **t34**. Le stock achète peu (7 ticks), la conservation
   augmentant avec lui : c'est un problème de **premier geste**, pas de kit.
3. **L'eau est le premier mur, pas la nourriture.** Avec 40 eau et 5 bouches,
   la cuve est vide avant t20 et la colonie perd ses habitants avant la faim ;
   avec 80 eau et **un** puits, l'eau tient (34 à t20, puis stable à 62). D'où
   les 80 du `START_KIT` — la cuve de base — et non 40.
4. **Une hutte mal placée ne produit rien.** Placée à côté d'une route mais
   hors terrain de cueillette, elle n'ajoute pas un point de récolte : le
   premier geste utile doit être guidé (c'est un objectif de P1, pas un détail).

Conséquence pour le plan : le `START_KIT` passe à **30 bois / 180 nourriture /
80 eau**, et la porte de P1 mesure la survie à 60 ticks avec deux maisons,
deux huttes et un puits — la suite de gestes que le tutoriel doit rendre
évidente.

### V12 — corrigé : la loi refuse le centre inconditionnellement

`validatePlacement` sort `{ ok: false, reason: "colonyCenterExists" }` **avant**
tout autre contrôle, pour tout `colonyCenter` (`placement.ts:73-76`, commentaire
« The Colony Center anchor is never player-placed (day-0 bootstrap) »). P1 n'est
donc pas une affaire d'interface : c'est une **loi à changer**. Le plan le dit
maintenant, avec le refus à conserver (un seul centre) et les cinq autres
refus déjà payés par la validation existante (occupé, bloqué, minéralisé, hors
carte, hors tour).

### V13 — corrigé : les terrains de cueillette dépendent de l'ancre

`seedForagingGrounds(state)` commence par `const anchor =
state.buildings[COLONY_CENTER_ID]; if (!anchor) return [];`
(`opening.ts:42-44`). Sur un plateau sans centre, **aucun terrain n'est semé**.
Si le centre est posé par le joueur, le semis doit donc avoir lieu **à la pose** —
au moment où l'ancre existe. C'est aussi ce qui donne un sens à « placer la
colonie de manière stratégique » : les terrains sont planifiés autour de
l'ancre (`planForagingGrounds`), donc l'endroit choisi décide de la nourriture
disponible. Le plan l'écrit et le met dans la porte de P1.

### V14 — confirmé : le tick tolère l'absence de centre, et le menu ne l'offre pas

- Toutes les lectures de l'ancre sont gardées : `if (anchor)` dans
  `forestProjection` (`forest.ts:268`), boucles par type dans `production.ts:104`
  et `extraction.ts:73`, exemption d'entretien par type
  (`economy.ts:210`). Un état sans centre ne lève donc pas : il ne produit juste
  rien, ce qui est exactement le comportement voulu avant la pose.
- La palette de construction est une liste explicite qui commence par
  `residence` (`ui/kit.ts:24`) : le centre n'y est pas. Il doit y entrer tant
  qu'il n'existe pas.
- Les bâtiments coûtent 2 ticks de construction (`content/buildings.ts:74` et
  suivants), mais le centre posé doit être **opérationnel d'emblée**, comme
  `prePlaceColonyCenter` le fait aujourd'hui (`status: "operational"`,
  `constructionTicksLeft: 0`) — sinon le premier colon n'aurait pas de trickle.

### V15 — trouvé en exécutant : une sauvegarde sans Centre était refusée

`readBuildings` levait `SaveValidationError("save is missing the Colony Center
anchor")` dès qu'une sauvegarde n'avait pas d'ancre
(`application/persistence/save-sections.ts:249-251`). Un village sauvegardé
**avant** que le joueur pose son Centre aurait donc été perdu au chargement —
le chemin de récupération que P1 promettait n'existait pas. L'ancre est
désormais « au plus une », pas « au moins une » : la règle a été retirée de
`save-sections.ts`, remplacée par un commentaire qui dit pourquoi, et son cas de
refus a quitté `persistence.test.ts`. C'est le test de round-trip de
`tests/village-start.test.ts` qui garde la nouvelle loi : une sauvegarde sans
ancre se recharge, et la pose du Centre y est encore possible.

### V16 — trouvé en exécutant : le premier tour de jeu inclut les routes

La porte « 5 colons tiennent 60 ticks avec 2 maisons, 2 huttes, 1 puits » a
échoué à la première écriture : **la population tombait de 5 à 1 en 60 ticks**.
La cause n'est pas le kit : tous les postes étaient `no-road` (raison
d'affectation), donc personne ne produisait, et tout le monde mourait de faim et
de soif vers t29. Un poste a besoin d'une **route voisine** pour être affecté, et
les routes sont gratuites avant l'âge 3. Avec les routes, la porte passe.
Conséquence pour la copie : la consigne du village doit nommer la route, comme
le fait déjà celle du plateau vide.

### Verdict

**Le plan passe, après quatorze corrections.** Le design est figé (§1.5.1) ;
il reste **deux** points ouverts qui n'empêchent pas d'exécuter P1 (§1.5.2).

Ce que la vérification a réellement changé dans la forme du travail :

- **P0 est fait et n'a servi qu'à éliminer une fausse piste** : mesurer un
  plateau vide sans joueur ne dit rien, parce que rien ne s'y passe.
- **P1 est une loi, pas une interface** : `validatePlacement` refuse le centre
  avant tout autre contrôle, et `seedForagingGrounds` a besoin de l'ancre.
- **Le kit a été fixé par la mesure**, pas par le goût : 30 / 180 / 80.

Aucune ligne de `src/` n'a bougé.

---

## 9. Exécution de P1 (2026-12-08)

### 9.1 Ce qui a été écrit

| fichier | changement |
| --- | --- |
| `src/content/openings.ts` | `START_KIT` (5 colons, 30 bois, 180 nourriture, 80 eau), à côté de `D2_OPENING` |
| `src/domain/simulation/opening.ts` | `placeColonyCenter(state, x, y)` : ancre opérationnelle d'emblée, puis semis des terrains |
| `src/domain/building/placement.ts` | le refus inconditionnel devient « un seul centre » |
| `src/domain/simulation/commands.ts` | `placeBuilding` + `colonyCenter` : identifiant fixe, gratuit, sans chantier, semis |
| `src/domain/simulation/state.ts` | ouverture `"village"` : plateau nu, 5 colons, kit, `ageStartPopulation` à 5 |
| `src/application/persistence/save-sections.ts` | une sauvegarde sans ancre se charge |
| `src/app/ui/kit.ts` + `session.ts` | le centre entre dans la palette **tant qu'il n'existe pas**, et disparaît ensuite |
| `src/app/ui/copy/session.ts`, `copy/controls.ts`, `shared/controls/scenarios.ts` | consigne du village, libellé du bouton de scénario |
| `tests/village-start.test.ts` | 9 tests : kit, loi, semis, stratégie, sauvegarde, survie |
| `e2e/village.spec.ts` | le parcours : scénario, consigne, clic, centre posé |

### 9.2 Ce que la porte a mesuré

- **60 ticks, 5 colons, 2 maisons + 2 huttes + 1 puits + routes : 5 colons.** La
  porte passe, mais seulement **avec** les routes (V16).
- Sans producteur, la perte tombe bien à **t29** sur 180 nourritures (V11).
- Le kit est exactement à la capacité : `foodCapacity` = 180 et
  `waterCapacity` = 80 (`storage.ts:24-27`), donc rien n'est perdu au départ.

### 9.3 Vérification d'exécution

| contrôle | résultat |
| --- | --- |
| `tsc --noEmit` | propre |
| `eslint .` | propre |
| `vitest run` | **396 passés / 11 ignorés** (59 fichiers) |
| `check-scenarios` | **9/9** |
| `audit-vacuity` | **0 découverte** |
| e2e Playwright | **21/21** (dont le nouveau parcours village) |

### 9.4 Ce que P1 laisse ouvert

- L'ancien départ `d2` reste le défaut : basculer le jeu sur `"village"` est le
  lot P5/P6, et il faudra alors réécrire les e2e qui comptent 10 colons.
- `prePlaceColonyCenter` reste pour les fixtures et les selfplays.
- Le gouverneur de référence ne sait pas encore jouer depuis une carte vide
  (P5) : la sonde a montré qu'il ne pose pas le centre.

---

## 10. P2 — vérifié puis arrêté (2026-12-08)

### 10.1 Ce que la vérification du plan a corrigé

P2 disait « le tick écrit `level` quand le village tient le palier ». C'était
faux : la satisfaction n'arrive qu'en P3, et §1.3 fait suivre les lits **à
l'âge** (c'est l'âge qui est gaté par le palier, P4). Le niveau est donc
`min(age, 3)` : aucune dépendance à P3. Le seul morceau de P2 qui a vraiment
besoin de la satisfaction est le **mécontentement**, et il part avec P3.

### 10.2 Ce que l'exécution a mesuré

Le lot a été écrit en entier : `RESIDENCE_LEVELS` à **4/5/6** sans coût,
`writeResidenceLevels` appelé au tick, `upgradeResidence` supprimée de bout en
bout (commande, validation, bouton, ligne de prix, handler, callbacks, copie).

Puis la suite a parlé : **19 fichiers de tests tombent**, et pas sur des
détails :

- `population`, `economy`, `environment`, `food-reserve`, `deactivation`,
  `removal`, `analysis`, `overlay`, `park-*` : le plateau D2 offert passe de
  **10 lits à 40 lits** (10 maisons × 4), donc la croissance, la famine, la
  pollution, les recettes et les alertes changent de trajectoire ;
- `selfplay` : **11 marques** à re-mesurer ;
- `residence-levels`, `governor-tools`, `scene-signature` : ils testent la
  ladder achetée, qui n'existe plus ;
- `measure-ladder-depth`, `measure-residence-ladder` : ces deux bancs mesurent
  une ladder qui n'existe plus, et `measure-lot-d` lit `stoneCost`.

Autrement dit : **le lot est correct et il est inséparable de la re-mesure du
plateau offert**, que le plan a placée en **P5** (« les 11 marques re-mesurées
et datées, plus les 3 scénarios réécrits »). Le livrer maintenant, c'est
re-mesurer tout, puis re-mesurer encore une fois quand le village devient le
départ par défaut.

### 10.3 Décision

L'arbre a été **restauré à P1** (vert : `tsc`, `eslint`, 396 passés / 11
ignorés), et P2 est arrêté net plutôt que laissé rouge. Deux façons de le
reprendre, au choix du propriétaire :

1. **P2 + re-mesure complète** — un lot unique : la loi des lits, les deux
   bancs de ladder supprimés (ils mesurent une ladder disparue), les 11 marques
   re-mesurées, les pins `population`/`economy`/`environment`/`overlay`
   réécrits sur les nouvelles trajectoires. C'est le prix réel du changement.
2. **P2 après P5/P6** — le village devient le départ par défaut, et la re-mesure
   du plateau se fait une seule fois, sur le plateau qui restera.

Recommandation : **2**. Le plateau D2 va disparaître ; re-mesurer ses 40 lits
serait payer deux fois la même facture.

### 10.4 Vérification du 10.2 (isolée, 2026-12-08)

Le 10.2 mêlait deux causes. Elles ont été séparées, en changeant **les seuls
chiffres de `housing`** dans `RESIDENCE_LEVELS` (4/5/6), sans rien retirer
d'autre :

| mesure | résultat |
| --- | --- |
| suite unitaire | **15 fichiers / 40 tests** tombent (dont 15 dans `selfplay`) |
| `check-scenarios` | **4/9** — cinq journeys ne terminent plus sains |
| après restauration | 396 passés / 11 ignorés, **9/9** scénarios |

Les quatre fichiers restants de la mesure à 19 venaient donc bien de la
**suppression de la ladder** (`residence-levels`, `governor-tools`,
`scene-signature`, bancs de mesure), pas des lits.

Conclusion vérifiée : **les 4 lits seuls suffisent à faire tomber 15 fichiers
et 5 scénarios**, parce qu'ils doublent la capacité du plateau offert sans
changer ce que le plateau produit. Ce n'est pas un prix de détail : c'est la
re-mesure du plateau, et elle est déjà planifiée en P5. Le 10.3 n'est pas une
préférence, c'est la lecture de ces chiffres.

---

## 11. P3 exécuté (2026-12-08) — la satisfaction, sa barre, son mécontentement

### 11.1 Ce qui a été posé

| fichier | rôle |
| --- | --- |
| `domain/population/satisfaction.ts` | la loi, une fonction pure : `satisfactionPercent` + `satisfactionPalier` + `updateSatisfaction` + `ticksUntilDiscontentDeparture` |
| `domain/simulation/state.ts` | `satisfaction` (0-100), `satisfactionPalierTicks`, `mecontentementTicks` ; la valeur d'ouverture est calculée à la création |
| `domain/simulation/tick.ts` | un appel, **avant** `updatePopulation` : le pourcentage mesure la colonie qui a mangé et bu ce tick |
| `application/persistence/*` | trois champs optionnels, lus avec les défauts 100 / 0 / 0 → **aucune migration** |
| `application/queries/stats.ts` | `satisfaction`, `satisfactionPalier`, `discontentTicksAway` (lus, jamais recalculés) |
| `application/queries/alerts/workforce.ts` | `discontentAlert` : « Village mécontent (20 %) · un habitant partira dans 42 ticks », en `warning` |
| `app/ui/shared/player/*`, `copy/player.ts` | `92 % · Prospère`, la barre sous la ligne, et la cause en dessous quand il y en a une |
| `styles/nova.css` | `.nova-satisfaction` + `data-band` (précaire = danger, fragile = attention) |
| `tests/satisfaction.test.ts` | **15 tests** : formule, quatre paliers aux bornes, air de l'âge 2, confort de l'âge 3, 60ᵉ tick, remise à zéro, sauvegarde |

### 11.2 Trois mesures qui ont changé le plan

1. **Le palier est dans la valeur, pas sur une ligne à lui.** Le panneau joueur
   débordait de **17 px** (e2e `player-view`, 513 pour 496) avec une troisième
   ligne. `92 % · Prospère` tient sur la ligne existante ; la ligne du dessous
   n'apparaît plus que s'il y a une cause (départ annoncé, sans-toit). Le test
   e2e repasse.
2. **`satisfactionPalierTicks` vaut 1 au tick où le palier est atteint**, pas 0.
   Sinon « tenu 30 ticks » demanderait 31 ticks à P4 : l'erreur d'un cran est
   corrigée ici, avant que la porte ne soit écrite dessus.
3. **Deux fixtures mentaient sur la loi en vigueur** : `water-crisis` montait
   douze bouches **sans une seule maison** (0 %, donc un départ tous les 60
   ticks au milieu d'un test d'eau) et `village` donnait « deux maisons, huit
   lits » alors que l'échelle livre **un** lit par maison. La première reçoit une
   maison par colon (sa loi est l'eau, pas le toit) ; la seconde écrit la loi qui
   tourne : **une maison par colon**, cinq maisons pour cinq colons.

### 11.3 La conséquence à trancher : le premier geste vaut 5 maisons

Tant que **P2** n'est pas livré, une maison loge **un** colon ; avec la
satisfaction, le premier geste d'un village est donc **cinq maisons** (15 bois)
et non deux (6 bois). Ce n'est pas un bug : c'est la décision D4 non encore
posée qui se voit. Dès que les lits passent à 4/5/6, deux maisons suffisent,
comme le plan l'écrit — et le test `village-start` reste vrai dans les deux
mondes (cinq maisons logent cinq colons sous les deux échelles).

P2 devient donc **le prochain lot par nécessité de jeu**, pas par élégance : la
satisfaction rend le toit contraignant, et le toit ne fait encore qu'un lit.

### 11.4 Non fait, et pourquoi

- **Sonde de mutation « forcer satisfaction = 100 rougit la porte »** : la porte
  n'existe pas encore (P4). Elle se fait avec elle.
- **Ligne cockpit** : le pourcentage vit sur l'écran joueur, comme demandé ; une
  seconde ligne cockpit aurait doublé le fait sans répondre à une question du
  joueur. Le cockpit garde le mécontentement par l'alerte, qui y est affichée.
- **`upgradeResidence`** : intacte (P2).

### 11.5 Preuve

`tsc` propre · `eslint` propre · **412 passés / 11 ignorés** (396 → 412, dont 15
neufs + 1 vue joueur) · scénarios **9/9** · vacuité **0** · e2e **21/21**.

---

## 12. P2 exécuté (2026-12-08) — les lits suivent l'âge

### 12.1 Ce qui est en place

| fichier | rôle |
| --- | --- |
| `content/buildings.ts` | `RESIDENCE_LEVELS` = **4 / 5 / 6** lits, **sans coût ni âge requis** : le niveau ne s'achète plus |
| `domain/building/residence.ts` | `residenceLevelForAge(age)` = `min(age, 3)` et `writeResidenceLevels(state)` : le tick écrit la bauge, **jamais à la baisse** |
| `domain/simulation/tick.ts` | l'appel, juste après `advanceConstruction`, **avant** les factures |
| `domain/simulation/commands.ts` | `upgradeResidence` supprimée (commande, validation, application) |
| `app/*` | ligne de prix, bouton « Monter », handler, callbacks, refus et copie retirés ; l'inspection montre le niveau, pas un achat |
| `tests/residence-levels.test.ts` | réécrit sur la loi : 4/5/6, `min(age,3)`, jamais à la baisse, porte d'âge sur les **lits**, facture du dernier étage (Step112) conservée |
| `tests/satisfaction.test.ts`, `population`, `economy`, `deactivation`, `water-crisis`, `structure`, `player-view` | re-mesurés sur la nouvelle loi |

Deux bancs sont **supprimés** parce qu'ils mesuraient la ladder achetée :
`measure-ladder-depth`, `measure-residence-ladder`. La dimension `residence`
du gouverneur (`never`/`prefer`/`planksShort`/`depth`) part avec eux
(`selfplay.growth.ts`, `selfplay.governor.ts`, `learn-governor`,
`measure-session-ai`, `measure-stone-age`, `ai-bilan`, `ai-famine`,
`governor-tools`, `park-before-camp`), et `measure-lot-d` perd sa moitié
« level 2 » : il ne reste que sa mesure de terre et d'hiver.

### 12.2 Ce qui est vert

`tsc` propre · `eslint` propre · sont verts : `residence-levels` (9),
`satisfaction` (15), `population` (6), `economy` (5), `deactivation` (4),
`water-crisis` (46), `structure` (6), `player-view`.
**Le retrait de la commande ne casse rien** : les 4 fichiers de l'ancienne
ladder sont supprimés, pas contournés.

### 12.3 Ce qui reste rouge : les marques du plateau D2

Douze fichiers, tous à cause de la **même** cause, celle que §10.2 avait
mesurée : le plateau D2 offert passe de 10 lits à **40** (10 maisons × 4), donc
la colonie de référence ne tient plus 10 habitants mais en admet jusqu'à 40.
Chaque assertion rouge est un nombre du plateau :

- `selfplay` (14 assertions) et les marques datées ;
- `park-before-camp` (3), `park-distinct` (1) : le gouverneur construit un parc
  à un autre tick ;
- `session-contract` (2) : la ligne « passive » perd des colons ;
- `analysis` (2), `environment` (2), `worldState` (1), `removal` (1),
  `overlay` (1), `food-reserve` (1), `measure` (1), `governor-tools` (1).

Ce ne sont pas des tests faux : ils décrivent un plateau qui n'existe plus. Les
re-mesurer EST le travail annoncé, et c'est exactement ce que §10.2 avait
chiffré (15 fichiers, 5 scénarios).

### 12.4 La décision qui reste

Le plateau D2 **disparaît en P5** (le village devient le départ par défaut, et
son gouverneur est réécrit pour jouer depuis une carte vide). Deux façons de
finir P2 :

1. **Re-mesurer les 12 fichiers maintenant** : on paie la facture une fois
   aujourd'hui, et une seconde fois en P5 quand le plateau change encore.
2. **Faire P5 d'abord** (le village comme départ par défaut, gouverneur depuis
   carte vide, marques re-datées), puis re-mesurer une seule fois les fichiers
   qui restent — les marques D2 meurent avec la bascule.

Recommandation : **2**, pour la même raison qu'en §10.3, désormais mesurée deux
fois.

---

## 13. P5 démarré (2026-12-08) — le gouverneur joue la carte vide

### 13.1 Ce qui est en place

- `playGame({ opening: "village" })` : le banc part d'une **carte vide**, pose son
  Centre, puis joue. Défaut `d2`, donc aucun appelant existant ne bouge encore.
- `placeStartingCenter` : le choix de site est **déterministe** — la case libre
  (hors dépôt) qui minimise la distance à la cueillette plus la distance au bois,
  départage par ligne puis colonne. C'est le `siteChoice` que §P5 demandait.
- Trois portes de croissance réécrites pour un monde à **4 lits** :
  1. **un toit d'abord** : plus de bouches que de lits → une maison, sans autre
     condition (sinon les 5 colons du village ne construisaient jamais) ;
  2. **les lits pleins**, plus « autant de maisons que de colons » — l'ancien
     test venait de l'époque du lit unique ;
  3. **l'eau se lit sur les LITS** ; **la nourriture aussi** (`fermes ≥
     farmsNeeded(pop + 1)`).

### 13.2 La mesure (carte vide, `SHIPPED_BENCH_CONFIG`, 3 000 ticks)

| tick | bouches | maisons | puits | fermes | eau | satisfaction |
| --- | --- | --- | --- | --- | --- | --- |
| 20 | 11 | 3 | 5 | 3 | 2 | 100 % |
| 40 | 20 | 5 | 8 | 6 | 54 | 100 % |
| 60 | 26 | 7 | 10 | 7 | 80 | 100 % |
| 100 | 32 | 7 | 10 | 8 | 79 | 100 % |
| 120 | 35 | 7 | 10 | 8 | 5 | **0 %** |

Marques mesurées : **`pop12@21`**, **`ready@96`**, **`age2@96`** — le village
tient la porte de l'âge 1 en 96 ticks. **La porte du lot est donc franchie** :
« le village atteint-il 20 habitants, et à quel tick ? » → **tick 40**.

### 13.3 Les deux défauts mesurés (à corriger avant de dater les 11 marques)

1. **L'âge 2 fait sauter les lits de 25 % d'un coup.** En passant de l'âge 1 à
   l'âge 2, `writeResidenceLevels` écrit le niveau 2 sur **toutes** les maisons :
   7 maisons passent de 28 à 35 lits. L'admission ne regarde que le toit, donc
   la colonie se remplit à 35 pendant que 10 puits servent 30 → eau 0,
   satisfaction 0, la colonie se vide par le bas (35 → 31 à t400, 1 à t3000).
   **C'est exactement le churn que R8 annonçait**, et c'est la satisfaction qui
   le rend visible : la loi marche, c'est le joueur de banc qui ne prévoit pas
   la marche.
2. **Le bois n'arrive plus aux puits.** À partir de t60, la porte des puits
   demande 13 puits pour 35 bouches et le banc reste à 10 : `canPay("well")`
   échoue tous les ticks, le bois part aux maisons et aux fermes. Le village
   n'a pas de réserve pour l'eau.

### 13.4 Ce qui reste pour finir P5

- Arbitrer la marche de l'âge 2 : soit le banc réserve les puits de l'âge
  suivant **avant** de franchir la porte (c'est un joueur qui lit la règle), soit
  le jeu adoucit la marche (une maison sur deux ?) — **décision propriétaire**,
  elle change le rythme du jeu, pas le banc.
- Donner au village une réserve d'eau : les puits passent avant les fermes dans
  l'ordre de construction tant que `puits × 3 ≤ lits`.
- Puis : les 11 marques datées sur le village, les 3 scénarios `tools/agent/scenarios/*.jsonl`,
  et les 12 fichiers rouges de §12.3 re-mesurés **une seule fois**.

`tsc` et `eslint` sont propres à cet arrêt ; **rien n'est commité**.

### 13.5 Le gouverneur joue — et le mur est le BOIS (mesuré)

Après les correctifs de §13.3 (eau dimensionnée sur les lits, fermes sur les
bouches, chaîne de bois qui suit la population, porte d'âge qui attend l'eau de
l'âge suivant), le village **tient** :

| tick | forêt | bouches | camps | maisons | puits | fermes | bois | nourriture | eau | satisfaction |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 100 | **0** | 28 | 3 | 7 | 10 | 7 | 0 | 15 | 80 | 100 % |
| 500 | 0 | 27 | 3 | 7 | 10 | 7 | 0 | 29 | 80 | 100 % |
| 1 500 | 0 | 27 | 3 | 7 | 10 | 7 | 0 | 22 | 80 | 100 % |

`pop12@21` reste vrai ; `ready` et `age2` **ne viennent plus** : à 0 bois, plus
un puits ne se paie, et la colonie est figée à 27 bouches, en pleine santé
(satisfaction 100 %, eau 80, nourriture 15-33).

**La cause est dans le contenu, pas dans le gouverneur** : `SHIPPED_WOOD_DEPOSITS`
= **deux piles de 120, soit 240 bois pour toute la partie**, sans repousse. Un
village qui paie ses maisons, ses routes, ses puits et ses fermes brûle ces
240 bois **avant le tick 100**. Sur D2 le mur était invisible : le plateau offre
22 bâtiments déjà payés.

Trois issues, et c'est une **décision propriétaire** :

1. **Plus de bois sur la carte** (quatre piles de 120, ou 3 × 240) — c'est le
   levier le plus simple ; il ne change aucune loi, seulement l'offre.
2. **Une repousse** (les piles se reforment lentement) — le jeu devient
   durablement jouable sur 50 habitants, mais la forêt n'est plus une limite.
3. **Des bâtiments moins chers en bois**, ou des routes gratuites — cela
   change le prix de tout le reste, donc à mesurer, pas à supposer.

Tant que ce choix n'est pas fait, le gouverneur reste **bloqué à 27 bouches** et
les 11 marques ne peuvent pas être datées sur un village qui n'atteint pas 50.

---

## 14. P4 exécuté, et le mur du bois tranché (2026-12-08)

### 14.1 D'abord : le mur de §13.5 était mal mesuré

§13.5 concluait « le village se fige à 27 bouches, forêt 0 dès le tick 100 ».
Re-mesuré sur **le plateau que le jeu livre** (`SHIPPED_WORLD_CONFIG` : 24 × 24,
deux piles de 120) et non sur `SHIPPED_BENCH_CONFIG` (le plateau de self-play de
2026-10 : 16 × 16, **60 + 40** bois), le même joueur donne :

| tick | bouches | lits | maisons | puits | fermes | forêt | satisfaction |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 60 | 30 | 36 | 9 | 13 | 8 | 0/240 | 100 % |
| 90 | 56 | 56 | 14 | 20 | 15 | 0/240 | 100 % |
| 240 | 56 | 56 | 14 | 20 | 15 | 0/240 | 100 % |

La forêt tombe à zéro au tick 60, mais **trois parcs la reforment** (1/tick
chacun) et le village vit dessus : le stock de bois **monte** de 0,5/tick. Le
mur de §13.5 était donc celui d'un plateau de banc qui ne ship plus. `selfplay`
mesure toujours `SHIPPED_BENCH_CONFIG` (c'est sa graine datée) ; **le village,
lui, doit jouer `SHIPPED_WORLD_CONFIG`** — c'est ce que la mesure ci-dessus fait.

### 14.2 La porte de l'âge était la vraie bloqueuse — P4 est livré

Sur ce plateau, le seul jalon d'âge 1 qui manquait était `food100`, et il était
**impossible** : le village mange 56/tick, il ne tiendra jamais un grenier de
100. C'est exactement le cas que P5 annonçait (« si le gouverneur ne peut pas y
arriver, c'est la porte qui est fausse »). P4 est donc livré :

- `MilestoneDimension` gagne `satisfaction`, et `MilestoneDefinition` gagne
  `ticks` : la barre doit être **tenue**, pas photographiée. Le compteur lu est
  celui que le tick tient déjà (`satisfactionPalierTicks`, remis à 1 quand le
  palier change), donc aucune seconde horloge.
- `AGE_MILESTONES[1]` = **20 habitants + 70 % tenus 30 ticks** ;
  `AGE_MILESTONES[2]` = **50 habitants + 85 % tenus 60 ticks**. Les quatre
  jalons de Step154 et les quatre de Step021 (plateau D2) disparaissent.
- Garde neuve (`progression.test`, 4 cas) : les deux seuils **sont** les
  planchers des paliers `correct` et `prospere` (`satisfactionPalier(70)` /
  `(85)`, et un point en dessous n'est plus le bon palier) ; 29 ticks de palier
  ne suffisent pas, 30 suffisent ; 19 bouches à 100 % ne suffisent pas ; 20
  bouches à 60 % non plus ; l'âge 2 en demande plus que l'âge 1.
- `AGE_MILESTONES[3]` n'est pas touchée : `maxAge()` vaut 3 et
  `canAdvanceAge` refuse à l'âge maximal, donc elle n'est jamais une porte.

### 14.3 Le bois : option 1, et la plus petite qui marche

Mesuré sur la carte vide du jeu, trois budgets, 3 000 ticks, même joueur :

| bois sur la carte | résultat |
| --- | --- |
| 2 × 120 = **240** (Step151) | 41 bouches au tick 60, puis **effondrement** (1 bouche à t3000, satisfaction 0) : la forêt morte ne paie plus les parcs qui donneraient de l'air |
| 4 × 120 = **480** | **70/70 bouches, 100 % de satisfaction, de t120 à t3000**, 119 bois encore au sol, 29 puits, 16 fermes, 3 parcs |
| 4 × 240 = **960** | **la même colonie**, 3 bois au sol à la fin — les 480 de plus n'achètent pas une bouche |

`SHIPPED_WOOD_DEPOSITS` passe donc à **quatre piles de 120** : c'est l'option
« plus de bois sur la carte » du §13.5, dans sa plus petite valeur mesurée. Aucune
loi ne bouge, seule l'offre.

### 14.4 Deux règles du joueur de banc, et pourquoi

1. **Les puits visent les lits de l'âge suivant** (`bedsAhead`, mode village
   seulement). Mesuré : le village s'arrêtait à 20 puits (`ceil(56/3)+1`, les
   lits de l'âge 1) alors que l'âge 2 en écrit 70, donc 24 puits — la garde
   d'avancement attendait une eau que la ligne des puits ne construisait jamais,
   et la porte restait fermée pour toujours. Hors village, `bedsAhead` vaut la
   capacité du moment : **aucun pin des Steps032–166 ne bouge**.
2. **Le village joue les trois âges** (`advance` borné à l'âge 2 pour la posture
   « shipped », à l'âge 3 pour le village). Mesuré : sans cette ligne, le
   village tient 70 bouches à 100 % et ne franchit jamais l'âge 3 — le banc
   s'arrêtait sur sa propre posture, pas sur une loi du jeu.
3. **On ne franchit pas une porte qu'on ne tiendra pas — le confort aussi.**
   La garde d'eau existait (`waterHoldsNextAge`) ; la garde de confort la
   complète : l'âge 3 demande un parc pour dix habitants, donc sept parcs pour
   les 70 lits du village. Mesuré sans elle (14.6) : la barre tombe à 0 % au
   tick qui suit le passage. Et la porte des parcs suit la même loi (le plafond
   de trois parcs de Step074 répondait à l'air ; il ne s'applique plus quand
   l'âge suivant change les lits), sans toucher D2.
4. **Le village banque en `grow`** (nouveau défaut du mode village) : ses portes
   ne demandent plus une seule technologie, donc la course à la recherche ne
   mène nulle part. Mesuré avec `shipped` : quatre ateliers pour la banque,
   pollution 64, le village meurt d'air.

### 14.5 La mesure du village, maintenant

`playGame({ opening: "village", stopEarly: false, tickBudget: 3000 })` — le
defaut du banc est désormais le village, `bankingRule` y vaut `grow` (§14.4) et
le plateau est `SHIPPED_WORLD_CONFIG` :

**`pop12@21` · `ready@48` · `age2@48`**

| tick | bouches | lits | âge | maisons | parcs actifs | satisfaction | forêt |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 48 | 29 | 36 | 1 | 9 | 0 | 100 % | 304 |
| 61 | 34 | 45 | 2 | 9 | 0 | 100 % | 251 |
| 79 | 51 | 55 | 2 | 11 | 3 | 100 % | 209 |
| 301 → 3001 | 70 | 70 | 2 | 14 | 0-4 | **100 %** | 115 |

Les deux portes du plan sont franchies : la porte de l'âge 1 s'ouvre **au tick
48**, et les **50 bouches** du second seuil sont tenues à 100 % dès le tick 79.
La question de la porte du lot P5 — « le village atteint-il 20 habitants, et à
quel tick ? » — a donc sa réponse : **tick 48**.

### 14.6 Le mur suivant, nommé, et hors de la cible du plan

Le village **tient 70 bouches à 100 % jusqu'au tick 3000** et ne franchit pas
l'âge 3. Ce n'est pas un oubli : la garde `parksHoldNextAge` (le confort de
l'âge 3 demande un parc pour dix habitants, donc **7 parcs** pour 70 lits) ne
laisse pas passer une porte que la colonie ne tiendra pas. Mesuré, sans cette
garde : le village franchit l'âge 3 au tick 79 avec trois parcs, ses 14 maisons
passent à six lits = 84 bouches, le confort vaut 30/84 et la barre tombe à
**0 %** au tick suivant. Et la cause est le bois, pas la loi :

| bois sur la carte | résultat à 2 000 ticks |
| --- | --- |
| **480** (livré) | âge 2, 70/70, **100 %**, 4 parcs : les 7 du confort ne sont pas payables |
| 960 | âge 2, 70/70, 100 %, 4 parcs, 2 bois en caisse — **pas un parc de plus** |
| 1 440 | âge 3 **franchi (t93)**, 84 bouches, 8 parcs… et la barre lit 0 % à la fin |

Autrement dit : la loi du confort (D10, un parc pour dix) coûte, à l'échelle du
plateau, plus de bois que la forêt n'en donne, **et** à 84 bouches l'âge 3 lit
encore autre chose que le confort (0 % pour 80 satisfaits possibles sur 84).
Deux décisions, toutes deux hors de P5 et à prendre par le propriétaire :

1. **le taux du confort** (1 parc pour 10, 15 ou 20 habitants) — une loi, donc
   à mesurer sur les deux autres plateaux avant de bouger ;
2. **la cible du village** — 14 maisons à six lits font 84 bouches, bien
   au-delà des 50 du plan ; un plafond à 10 maisons (60 lits) demanderait six
   parcs et resterait dans la portée de la forêt.
### 14.7 Ce qui reste

- **Re-mesurer une seule fois** les 12 fichiers de §12.3 : 30 assertions rouges
  (`selfplay` 14, `analysis` 2, `environment` 2, `park-before-camp` 3,
  `session-contract` 2, `food-reserve`, `governor-tools`, `measure`, `overlay`,
  `park-distinct`, `removal`, `worldState`). Plusieurs le sont **à cause de P4**
  et non du plateau : la porte de l'âge 1 demande maintenant 20 bouches, donc
  `selfplay` et `session-contract` datent un autre passage.
- **3 scénarios** sur 9 (`journey-balanced`, `journey-age2`, `journey-age3`) :
  `check-scenarios` mesure **4/9**, inchangé depuis §13.
- **Basculer le défaut** de `playGame` sur `village` (P5 complet) et re-mesurer
  ce que cela déplace.
- Copie et tutoriel (P6), puis `docs/STATE.md`.

`tsc` et `eslint` sont propres ; suite unitaire **378 passés / 30 rouges / 8
ignorés** sur 416 (412 + les 4 gardes de P4), exactement les 12 fichiers de
dette déjà nommés — aucun fichier rouge de plus. **Rien n'est commité.**

---

## 15. La carte de base est refaite, et l'âge 1 mesuré seul (2026-12-08)

Décision du propriétaire : « que la carte de base contienne pas mal de bois +
pierre et nourriture. Pour l'instant on se concentre uniquement sur l'âge 1. Il
faut que l'âge 1 soit super solide avant d'établir le reste. »

### 15.1 La carte

`SHIPPED_WORLD_CONFIG` (24 × 24, ce que `src/app/boot.ts` distribue) :

| ressource | avant | maintenant | pourquoi ce chiffre |
| --- | --- | --- | --- |
| bois | 2 × 120 = 240 | **6 × 240 = 1 440** | mesuré (§14.3 et 14.6) : 480 tient l'âge 2 mais ne paie jamais les sept parcs du confort ; 1 440 franchit l'âge 3 |
| pierre | 3 × 240 = 720 | **4 × 240 = 960** | la pierre ne repousse pas : c'est elle qui borne une partie longue |
| nourriture | 5 terrains × 250 = 1 250 (semés autour du centre) | **8 terrains × 400 = 3 200** (village seulement) | mesuré : à 1 250 le hameau vit sur une corde (11/tick contre 10 mangés, la cinquième hutte est déjà la limite) ; à 3 200 il peut se tromper une fois sans que la famine soit la réponse |

La forêt reste **finie** : aucune repousse hors des parcs. Six piles sont une
réserve de départ, pas une source. La récolte reste une **étape** : chaque
cellule s'épuise et ne repousse que d'une unité tous les deux ticks, donc la
ferme (3 bouches par main contre 2) reste l'amélioration et pas un doublon.
`D2_FOOD_GROUNDS` garde ses 5 × 250 : le plateau de self-play est une graine
datée et ne bouge pas. Nouveaux noms : `VILLAGE_FOOD_GROUNDS`,
`VILLAGE_FOOD_GROUND_AMOUNT_PER_CELL`, et `seedForagingGrounds` prend le compte
et le montant en arguments (défauts inchangés).

### 15.2 Le banc s'arrête à la porte de l'âge 1

`playGame({ opening: "village", stopEarly: true })` s'arrête sur la marque
`ready` — la porte de l'âge 1 tenue — au lieu d'attendre `pop12 + age2`. La
suite (âge 2, confort, âge 3) est un autre chantier, et la mélanger à cette
mesure cacherait la seule chose qu'on regarde.

### 15.3 Ce que la mesure a trouvé : la soif des douze premières secondes

Sur la nouvelle carte, le village atteignait la porte mais **l'eau tombait à
zéro au tick 15 et la barre à 33 %** : la ligne construisait trois maisons
(12 lits) pour deux puits (6 eau) parce que le toit passait avant tout. Deux
règles du joueur, mesurées, corrigent cela :

1. **Le toit attend la première eau** : un toit ne s'ouvre que si
   `puits × 3 + eau en cuve > bouches` — on n'ouvre pas un lit qu'on ne peut pas
   abreuver.
2. **La soif hisse le puits devant tout** (`wellHoist`, mode village seulement,
   comme le hissage du parc de Step127) : dès que `puits × 3 < bouches`, le
   groupe `well` se présente avant le toit, la ferme et l'industrie. La soif est
   le seul besoin qui tue en un tick.

Hors village, les deux règles ne s'appliquent pas (la seconde est gardée par
`opening === "village"`), donc les pins datés des Steps032–166 ne bougent pas —
mesuré : **12 fichiers / 30 assertions rouges, exactement les mêmes qu'avant**.

### 15.4 L'âge 1, mesuré

`playGame({ opening: "village", stopEarly: true })`, carte livrée :

| tick | bouches | lits | satisfaction | nourriture | eau | bois |
| --- | --- | --- | --- | --- | --- | --- |
| 5 | 5 | 4 | 80 % | 136 | 55 | 4 |
| 10 | 5 | 12 | 100 % | 98 | 30 | 5 |
| 15 | 8 | 12 | 100 % | 88 | **5** | 7 |
| 20 | 12 | 12 | 100 % | 84 | 9 | 4 |
| 25 | 12 | 16 | 100 % | 86 | 36 | 15 |
| 30 | 17 | 20 | 100 % | 85 | 65 | 19 |
| **35** | **20/20** | 20 | **100 %** | 80 | 80 | 21 |

**Marques : `pop12@20 · ready@35`.** Planchers de la traversée : nourriture
**80**, eau **5**, bois **1** (un tick), satisfaction **80 %** au tick 5 (cinq
bouches, quatre lits) puis 100 %. Aucun colon perdu, aucune ressource à zéro.

Avant les deux règles de §15.3 : porte au **tick 48**, eau **0** au tick 15,
satisfaction **33 %**, nourriture minimum 66.

### 15.5 La question qui reste, et qui est une décision

L'âge 1 est maintenant **solide mais court : 35 ticks**, une saison. Il ne
contient qu'un seul vrai choix (hutte ou maison), et le joueur qui suit la barre
n'a plus rien à décider après le tick 20. Trois leviers, à choisir avant de
toucher au reste :

1. **la porte** : 20 bouches est atteint en 35 ticks parce qu'une maison donne
   quatre lits pour trois bois ; une porte à 25 ou 30 bouches allonge l'âge sans
   changer une loi ;
2. **le prix de la maison** : trois bois pour quatre lits est presque gratuit
   (plan R3) — quatre ou cinq bois ralentiraient la croissance par la forêt ;
3. **le rythme d'admission** : la colonie remplit chaque lit au tick suivant sa
   pose ; une admission plus lente ferait lire le panneau au lieu de le suivre.

Rien n'est commité ; `tsc` et `eslint` propres.

---

## 16. Le jeu livré démarre enfin sur le village (2026-12-08)

Le défaut de fond, et il explique la sensation de tourner en rond : **le jeu
distribué démarrait toujours sur la colonie D2** (22 bâtiments déjà posés,
10 colons). Tout ce que les §13–15 mesuraient était le banc ; le joueur, lui,
jouait l'ancien plateau. Corrigé : `main.ts` démarre sur `opening: "village"`
(`?empty=1` et `?d2=1` restent joignables), et `session.scenario` suit.
Le défaut du **domaine** reste `d2` : les fixtures datées ne bougent pas.

### 16.1 Le premier écran, mesuré dans le navigateur

Panneau du joueur à 1280 × 720 : **636 px de contenu pour 495 disponibles**, et
trois alertes avant le premier geste — « Nourriture : -9/tick · 150 → 22
ticks », « Grenier : 4/tick se gâte », « Village mécontent (0 %) ». Donc un
village vide annonçait une famine avant même que le joueur ait posé son Centre.

Trois corrections, toutes mesurées :

1. **Pas d'ancre, pas d'alerte** (`getAlerts`) : avant la pose du Centre il n'y a
   pas de colonie à avertir, et les alertes de famine décrivaient un village qui
   n'existe pas. Elles reviennent au tick qui suit la pose.
2. **La note de départ tient sur une ligne** : « Place ton Centre de colonie :
   il ouvre la terre tout autour. » (deux lignes = +22 px de débordement).
3. **Le panneau tient sans défilement** : marges du panneau joueur resserrées
   (horloge 4 → 2 px, sections 4 → 3 px, détails 2 → 1 px) et la ligne
   « couchages pleins » ne s'affiche plus à zéro lit, où elle était fausse.

Mesure : **492 px pour 492**. L'e2e `player-view` repasse, et `village.spec` +
`smoke.spec` sont réécrits sur le départ vide (ils décrivaient D2 : 10 colons,
10 maisons).

### 16.2 Les e2e qui décrivent l'ancien départ

**15 passés / 6 rouges** (contre 14/7 avant ce paragraphe) :

- `accessibility` — annonces d'alertes calibrées sur D2 (« Citerne pleine ») ;
- `interaction` ×2 — infobulles des contributeurs et cause d'inactivité, sur un
  plateau bâti ;
- `onboarding` — « le départ livré accepte une première maison et un premier
  puits, et garde le onzième colon » : D2, 10 colons dans 10 maisons ;
- `progression` — la boucle âge 1 → 2 → 3 par le panneau, sur les anciens jalons ;
- `simulation` — parcs et air sur le plateau D2.

Ce sont les mêmes que les 12 fichiers unitaires rouges : ils datent un plateau
qui n'est plus distribué.

### 16.3 Le vrai sujet suivant, mesuré après la pose du Centre

Le kit livré (D9 : 30 bois, 180 nourriture, 80 eau) **se gâte tout seul** : à
3 %/tick, 150 nourritures perdent 4/tick, et cinq bouches en mangent 5 — la
première alerte après la pose dit « -9/tick · 22 ticks ». La récolte n'existe
pas encore, donc le joueur a ~22 ticks pour poser trois huttes (2 bois chacune,
6/tick pour 5 bouches). C'est jouable — le banc y arrive au tick 35 — mais c'est
la première chose que le joueur lit. Décisions possibles, toutes sur le contenu
du kit : un stock de nourriture plus petit (il se gâte moins, mais le compte à
rebours raccourcit), des terrains de cueillette plus proches, ou une première
hutte offerte.

---

## 17. Step167-bis — l'âge 1 redevient un jeu de gestion (2026-12-08, retour joueur)

Le propriétaire a joué le village livré : « les ressources descendent beaucoup
trop vite », « j'ai mis un puits, deux cueillettes et un truc de bois et
j'arrive pas à avoir de l'eau », « un puits devrait au moins sustenter deux
maisons », « ce n'est pas parce qu'on place le centre que les ressources
apparaissent ». Les trois causes étaient dans les lois de base, pas dans
l'équilibrage fin :

1. **Un puits servait 3 bouches pour des maisons de 4 lits** : un puits ne
   couvrait même pas une maison. `WATER_PER_WELL_PER_TICK` 3 → **10** (deux
   maisons), `FOOD_PER_FARM_PER_TICK` 3 → **10** (deux maisons),
   `FOOD_PER_GATHERING_HUT_PER_TICK` 2 → **5** (une maison, deux huttes = deux
   maisons).
2. **La conservation mangeait 3 % du grenier par tick** : à 180 unités, 5,4
   perdues par tick, plus que les cinq colons qui le vidaient. Le taux passe à
   **0,2 %/tick** (hiver 0,4 %), ce qui garde la loi visible sans jamais être
   la première cause d'une famine au démarrage.
3. **Les terrains de cueillette naissaient de la pose du Centre** et un terrain
   de 250 tenait 50 ticks à la nouvelle hutte. Les ressources sont désormais
   **sur la carte dès le tick 0** (`SHIPPED_FOOD_DEPOSITS`, 16 × 2 000 ;
   bois 8 × 400 = 3 200 ; pierre 6 × 300 = 1 800), la pose du Centre ne sème
   plus rien, et `FOOD_GROUND_AMOUNT_PER_CELL` passe à **1 000** (200 ticks à
   plein régime).

Le kit de départ devient une réserve de découverte : **60 bois / 1 200
nourriture / 800 eau**, avec un grenier de base de **2 400** et une citerne de
**1 600** (entrepôt : +600 / +400). Le mécontentement laisse **240 ticks**
(deux minutes à 1×) avant un départ, au lieu de 60.

Enfin, la demande sur les routes : **le Centre et son carré comptent comme
accès**. Un poste posé autour du Centre travaille sans route à tracer ; les
routes posées étendent le réseau au-delà. La cause `no-road`, l'overlay, la
palette et l'inspecteur lisent tous `villageAccessCells` (une seule règle).

### Mesure sur le jeu réel (sonde jetable, supprimée)

Village, `SHIPPED_WORLD_CONFIG` : Centre, 2 maisons, 2 huttes, 1 puits posés
autour du Centre, 200 ticks → **8 colons**, 8 lits pleins, **100 %**, nourriture
stable autour de 1 200, eau croissante, 45 bois restants sur 60. La colonie
D2 de banc, elle, tient ses 26 bouches à 100 % (elle mourait à t60 avant la
hausse des terrains, mesuré).

### Vérification (première passe)

- `tsc --noEmit` : propre. `eslint .` : propre.
- Tests unitaires : **362 passés / 46 rouges / 8 ignorés sur 416**. Les 46
  rouges sont **tous** des pins d'anciens bancs D2 ou de l'ancienne porte
  d'âge, pas des lois neuves : `selfplay` (11), `food-reserve` (7),
  `famine-recovery` (4), `cockpit-forecast` (4), `session-contract` (4),
  `park-before-camp` (2), `environment` (2), `governor-tools` (2), un chacun
  `analysis`, `deactivation`, `measure`, `park-distinct`, `removal`. Ils
  décrivent un plateau de 10 lits par maison, une porte qui demandait encore
  des recherches, et des dates mesurées sur 3 %/tick.
- e2e : **non exécuté** dans cette passe (environnement Playwright).

## 17.1 La passe de re-datage (même jour)

Les 46 pins ont été re-mesurés un par un, sans relâcher une seule assertion.
Trois causes de fond sont sorties de la mesure :

1. **`planFoodReserve` ne voyait aucun compte qui nourrit.** À 0,2 %/tick, le
   premier compte capable de couvrir la demande sature le grenier : son
   équilibre dépasse le plafond, la doctrine le jugeait hors bande et rejetait
   TOUS les candidats — d'où « 0 ferme » sur des colonies qui en avaient deux.
   `src/domain/storage/reserve.ts` lit désormais l'équilibre **plafonné**
   (`Math.min(steady, ceiling)`) et retombe sur le premier compte qui déborde
   (`firstAtCap`) quand aucun ne tient sous le plafond.
2. **Le harnais de banc confondait la cible d'eau et la porte du parc.** Les
   deux lisaient les mêmes lits ; à 10 eau/tick, D2 achetait quatre parcs au
   tick 11. `GrowthContext.waterBeds` (les lits APRÈS la poussée de croissance)
   est maintenant distinct de `bedsAhead` (la capacité hors village, seule
   lecture de la porte du parc).
3. **`session-contract` décrivait encore le plateau D2.** Il rejoue le village
   livré (`opening: "village"`, `SHIPPED_WORLD_CONFIG`) : `ready@35`, 27 bouches,
   100 %.

Mesures de référence de la passe : village `ready@35`, pop 27, 100 % ; D2
`ready@30`, pop 60, 100 % ; `planFoodReserve` à pop 16 (rotation des cultures)
→ 2 fermes, équilibre **2 399** ; capacité courte à pop 480 pour une cible de
2 400 ; `foodEquilibriumStock(10, 13, 0.004) = 737` (à 0,002 : 1 487).

- Tests unitaires : **408 passés / 0 rouge / 8 ignorés sur 416**.
  `tsc --noEmit` et `eslint .` propres.
- Scénarios (`tools/agent/scenarios/*.jsonl`) : **8/9**. Les tails de
  `balanced.jsonl` (2 fermes + 1 puits, t57) et `age2.jsonl` (2 fermes +
  3 puits) ont été re-mesurés et réécrits.
- e2e Playwright : **21/21**. Les sept specs rouges décrivaient l'ancien
  départ : `village` (16 terrains dès le tick 0, kit 60/1 200/800), `smoke`
  (bois 60), `onboarding` (réécrit sur la première minute livrée : Centre →
  maison → puits, les cinq colons tenus), `progression` (les deux portes
  neuves, lues par le panneau et le bouton), `simulation` et `interaction`
  (le banc pose son Centre et sa route avant de chercher des sites),
  `accessibility` (les deux alertes persistantes du village nu sont le grenier
  qui se gâte et le mécontentement, pas « Citerne pleine » : le village livré
  n'a pas de puits, donc pas de citerne pleine).

### Ce qui reste (ordre)

1. **`journey-age3` reste rouge, et c'est une décision de périmètre.** Mesuré
   t183/193 : « Nourriture -2/tick » et « Village mécontent (34 %) ». Le confort
   de l'âge 3 demande ~9 parcs pour 89 bouches ; la porte de l'âge 3 n'est pas
   en cause, c'est le confort de l'âge 3 qui coûte plus que ce que le village
   produit. À trancher quand l'âge 3 sera la cible.
2. **La doctrine de réserve à 0,2 %** mérite un test dédié : le cas
   « premier compte au plafond » n'est couvert qu'indirectement par
   `food-reserve`.
3. **Jouer l'âge 1 en entier** (jusqu'à la porte 20 bouches + palier) au
   navigateur, à la main : la mesure de banc dit 27 bouches à t35, la main du
   joueur n'a pas encore été passée dessus.

---

## 17.2 Step167-ter — une hutte suffit au premier village (2026-12-08)

Retour joueur, mot pour mot : « une hutte de cueillette en premier âge devrait
être assez pour contenter un village au tout début ». Mesuré avant : une hutte
rendait 5/tick, cinq bouches en mangent 5, le gâchis en prenait 2,4 — et la
porte d'admission (`récolte ≥ population + 1`, Step166) demandait 6 sur une
récolte de 5. **Une seule hutte ne pouvait ni tenir ni faire venir le sixième
colon** : le premier village était obligé d'en poser deux avant d'exister.

### La loi

| poste | avant | après | couvre |
|---|---|---|---|
| hutte de cueillette | 5 | **8** | 2 maisons (8 bouches) |
| ferme | 10 | **12** | 3 maisons (12 bouches) |
| puits | 10 | 10 | 2,5 maisons |

La doctrine « chaque poste est dimensionné en maisons de 4 lits » tient, et la
ferme reste l'amélioration : +50 % de rendement pour une main, et un sol qui ne
s'épuise jamais (la hutte reste bornée par ses terrains, 1 000 par cellule =
125 ticks à plein régime).

### Mesuré (sonde jetable, supprimée)

Village livré, terrains à côté, tick par tick sur 120 ticks :

- **1 hutte, aucune maison** : 5 colons, la nourriture monte jusqu'à ~1 300
  (la hutte couvre les cinq bouches et le gâchis) — la récolte nourrit.
- **1 hutte + 2 maisons + 1 puits** : **8 bouches au tick 10** (les 8 lits
  pleins), 100 % de satisfaction, eau croissante (+5/tick), nourriture en très
  légère baisse (−2/tick de gâchis sur 1 200, soit ~500 ticks de réserve).
- **2 huttes** : la même limite de lits, donc le deuxième poste est ce qui
  permet la TROISIÈME maison — c'est la première décision du jeu.

### Vérification

- `tsc --noEmit` et `eslint .` : propres.
- Tests unitaires : **408 passés / 0 rouge / 8 ignorés (416)**, tous re-mesurés,
  aucune assertion relâchée. Les pins touchés : `gathering` (5/10 → 8/12),
  `water-crisis` (5·12+1 = 61, 7·12+1 = 85, 16·12+1 = 193), `food-reserve`
  (fermes 4/7/41, équilibres 2 399 et 2 999), `famine-recovery` (E2 passe à
  pop 30 / 2 fermes, E3 à pop 13 / 1 ferme pour rester des déficits),
  `park-before-camp` et `park-distinct` (parcs t50/t51, budget 618), `selfplay`
  (plafond 70 au lieu de 330, comparaisons de postures retournées — voir les
  commentaires datés).
- Scénarios : **8/9**. `idle-hold` re-daté (40 colons sans commande : tous les
  lits du plateau D2), `journey-balanced` complété (3ᵉ ferme, 2 puits et 6
  ticks d'attente : t=63, 56/56, nourriture 1 635, sain, 34 étapes),
  `journey-age2` inchangé (t=143, 75/75).
- e2e Playwright : **21/21**, sans modification : l'ouverture du navigateur ne
  construit pas de hutte, donc elle reste à cinq colons.

### Ce qui reste

`journey-age3` reste rouge pour la même raison qu'en §17.1, mesurée à nouveau :
à t=193 la ligne est à 75 bouches, l'eau tombe à **70 servis sur 75** (7 puits)
et le palier de prospérité retombe, donc `advanceAge` est refusé
(`milestonesIncomplete`). Ce n'est pas la porte de l'âge 1 : c'est l'eau et le
confort de l'âge 2→3, hors de la cible « stabiliser l'âge 1 ».

## 17.3 Step167-quater — le rythme d'un city builder (2026-12-09)

Retour joueur : « j'ai dû placer deux huttes bizarrement, il faut vérifier la
distance et le taux des huttes. Les saisons vont beaucoup trop vite. Il faut
ralentir le jeu. C'est un city builder, c'est censé être lent. »

### Audit (mesuré avant la passe)

| fait | mesure | conséquence |
|---|---|---|
| horloge | 1 tick = 500 ms, 1× = 2 ticks/s | tout le jeu deux fois plus vite qu'affiché |
| saison | 15 ticks = **7,5 s** | une année en **30 s** ; à 8×, 3,75 s |
| croissance | +1 colon par tick éligible | 5 → 20 bouches en **7,5 s** |
| portée hutte | 4 voisins orthogonaux seulement | ~11 % des cases libres touchent un terrain ; une case d'écart ou une diagonale = 0/tick |
| débit hutte | 8/tick sur un patch de 1 000 | un patch vidé en **~1 min de jeu réel** |
| copies | palette | hutte « 2/tick », ferme « +3 », puits « +3 », entrepôt « base 180/80 », maison « Loge 1 colon » |

### Ce qui est livré

1. **Horloge** : `BASE_TICK_MS` 500 → **1 000** (1× = 1 tick/s ; vitesses
   1/2/4/8), `tests/pace.test.ts` épingle la durée réelle d'une année.
2. **Saisons** : `SEASON_LENGTH_TICKS` 15 → **30**. Une saison = 30 s, une année
   = **2 min** à 1× (15 s à 8×). L'hiver passe de 7,5 s à 30 s : le parcage des
   fermes devient une décision. Aucune loi saisonnière ne change — seule la durée
   sur laquelle elle s'applique double, donc `forecastLeanSeason` passe de 4 à 7
   unités de coût par hiver.
3. **Huttes** : portée **rayon 2** (Manhattan, 12 cases) au lieu des 4 voisins.
   Le rendement (8) est **partagé par poids** — case adjacente 1, case à deux
   cases 0,75, plus fort reste au plus proche — au lieu d'être bu sur une seule
   case. La portée est **tracée sur le plateau** au survol et **nommée dans
   l'inspecteur** (« 2 terrains à portée · 1 240 nourriture »), et le tooltip de
   placement l'annonce avant le clic.
4. **Copies** : hutte 8/tick, ferme +12, puits +10, entrepôt +600/+400 (base
   2 400/1 600), maison « 4 lits en âge 1, 5 en âge 2, 6 en âge 3 ».

### Mesuré après

- Une année à 1× : **120 s** (2 min), une saison **30 s** ; à 8×, 15 s par année.
- Hutte posée **deux cases** d'un terrain : **8/tick** (elle en rendait 0).
- Hutte entre un terrain adjacent et un terrain à deux cases : **5 / 3** par
  tick, les deux terrains entamés — plus de patch vidé pendant que les autres
  restent pleins.
- Hutte à **trois** cases : toujours 0/tick (la portée est une règle, pas une
  générosité).

### Ce qui n'est PAS livré (décision propriétaire)

La croissance reste **+1 colon par tick éligible** : à 1× c'est encore une
bouche par seconde. La cadence essayée (un colon tous les 5 ticks éligibles,
compteur persistant, sauvegarde v27) a été **mesurée puis retirée** : elle casse
23 tests dont les bases selfplay, les scénarios `journey-*` et les portes d'âge —
les pins de trésorerie avaient été mesurés sur une colonie qui grandissait à
chaque tick ouvert. C'est un changement de design de la même taille que Step167,
pas un réglage de rythme : à décider et à re-dater en lot séparé.

### Vérification

- `tsc --noEmit` et `eslint .` : propres.
- Tests unitaires : **413 passés / 0 rouge / 8 ignorés (421)**, aucun test
  désactivé. Pins re-datés : `pace` (nouveau — année en secondes, vitesse 1×/8×),
  `loop` (1 000 ms à 1×, 125 ms à 8×), `conservation` et `food-reserve`
  (hiver 90-119, coût 7), `gathering` (portée 2, partage 5/3, deux cases = 8,
  trois cases = 0), `measure-scale` (budget 125 ms à 8×).
- Scénarios : **8/9** (`journey-age2` re-mesuré t=143, 75/75).
- Build : OK (149 modules). e2e Playwright : **21/21**.

## 17.4 Step167-quinquies — le pronostic ne ment plus (2026-12-09)

### Ce qui a été trouvé

En relisant `gathering.ts`, un défaut de logique, **mesuré** : le pronostic
(`gatheringYieldForTick`) calculait chaque hutte **séparément**, alors que la
phase de récolte les applique **l'une après l'autre**. Deux huttes se partageant
un terrain presque vide comptaient donc le même sol deux fois.

Mesure avant correction (terrain à 5 unités, deux huttes à portée) :
**pronostic 10, récolte réelle 5**, terrain vidé. Le chiffre affiché au joueur
mentait, la récolte, elle, restait juste.

### Ce qui est livré

1. **Un seul plan** : `hutTakePlans(state)` (interne, pur) rend les prises de
   toutes les huttes **dans l'ordre canonique de la phase**, chaque hutte voyant
   ce que les précédentes ont déjà réservé (`reserved` dans `hutTakePlan`). Le
   pronostic et la récolte lisent le **même** plan : ils ne peuvent plus
   diverger.
2. **Marqueurs de portée** : le `12` écrit en dur dans `hover.ts` est remplacé
   par `2 * FOOD_HUT_REACH * (FOOD_HUT_REACH + 1)` — la taille du losange pour
   un rayon `r`. Le jour où la portée change, les marqueurs suivent.

### Ce qui reste vrai (limites assumées)

- Deux huttes qui se partagent un terrain : la hutte **la plus proche en ordre
  canonique** sert la première. C'est déterministe et annoncé, pas équitable —
  changer cela serait une règle de jeu, pas une correction.
- Les marqueurs de portée n'ont **toujours pas été regardés dans un
  navigateur** (aucun Chrome dans l'environnement). `tests/hover.test.ts` couvre
  la mécanique sans pixels : un marqueur par case de portée, les bons suivis,
  effacement propre. L'aspect (taille, couleur, opacité) reste à valider à l'œil.

### Vérification

- Nouveau test `gathering` « never promises the same ground to two huts » :
  terrain 5, deux huttes → pronostic **5** = récolte **5**, terrain à 0.
- Nouveau fichier `tests/hover.test.ts` (2 tests) : 12 marqueurs pour la portée 2,
  suivi des cases données, effacement.
- `tsc --noEmit`, `eslint .`, audit, tests, scénarios, mutations et build :
  voir le bilan ci-dessous.

## 17.5 Step167-sexies — la portée du camp de bûcherons se voit (2026-12-09)

### Ce qui a été trouvé

La hutte de cueillette annonçait sa portée (marqueurs + phrase au curseur,
Step167-quater) ; le camp de bûcherons, lui, n'avait **ni champ nommé, ni
affichage**. Sa portée vivait en dur dans `extractAdjacent` — les quatre cases
orthogonales — et nulle part ailleurs : ni constant, ni ligne d'inspection. Le
palette disait « gisements adjacents », le joueur devait deviner quels gisements.

### Ce qui est livré

1. **Un nom** : `LUMBER_CAMP_REACH = 1` et `lumberCampReachCells(x, y)`
   (`production/extraction.ts`), sur un helper générique `diamondCells`
   (`shared/cells.ts`). Le prévisionnel (`projectedExtraction`) lit cette liste,
   donc l'annonce et la phase regardent les mêmes cases.
2. **L'affichage** : en pose, le camp montre ses quatre cases (mêmes marqueurs
   que la hutte) et le curseur dit « N gisements à portée · M bois » ou
   « aucun gisement à 1 case ». Une fois posé, l'inspecteur ajoute la même
   phrase à la description du bâtiment.
3. La palette dit « gisements **à portée** » au lieu d'« adjacents ».

### Ce qui n'a pas changé

- **La loi du jeu reste les quatre cases orthogonales.** Le camp ne prend pas
  au-delà, et le test le prouve : un gisement à distance 2 n'est pas entamé.
  Élargir à 2 (comme la hutte) changerait l'économie du bois et tous les pins
  qui la mesurent : c'est une décision de design séparée, pas ce lot.
- Les marqueurs **n'ont toujours pas été vus dans un navigateur** (aucun Chrome
  ici). `tests/hover.test.ts` couvre la mécanique (4 marqueurs, suivi,
  effacement), pas l'aspect.

### Vérification

- `tests/extraction.test.ts` : 2 cas neufs — les 4 cases nommées, et la preuve
  qu'un camp draine la case adjacente (5 → 3) sans toucher celle à distance 2
  (20 → 20). `tests/hover.test.ts` : 1 cas neuf (4 marqueurs).
- `tsc --noEmit`, `eslint`, `structure` : propres. Suite unitaire :
  **419 passés / 8 ignorés (427)**.
