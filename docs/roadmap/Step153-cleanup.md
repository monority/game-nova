# Step153 — Plan de nettoyage et de refactor (2026-12-04)

**Statut : PLAN VIVANT.** Les mesures sont des FAITS du 2026-12-04 ; les
corrections sont des PROPOSITIONS, exécutées une par une, jamais en bloc.

| pas | état |
| --- | --- |
| P0 bis — 20 e2e vertes | **FAIT** (§4) |
| P1 — couche `app` découpée | **FAIT** (§4) |
| P2 — `isFoodPost`, `isWorking` | **FAIT** (§4) |
| P3 — banc self-play | **PARTIEL** : boucle MVP verte ; routes payantes et entretien décalés à l'âge 3 (décision 2026-12-05) ; 18 gardes à re-mesurer quand le prix en argent existera (§4) |
| P4 — 60 exports orphelins | **FAIT** (§4, pas 8 : `EXPORT_BASELINE` 41 → 0, 0 périmé sur 71 gardes) |
| P5 — `STATE.md` redevient un état | à faire |
| P6 — cycle de vie des docs d'étape | à faire |

## 1. Ce que la mesure dit (FAIT)

| mesure | commande | résultat |
| --- | --- | --- |
| code mort (imports, locaux, paramètres) | `tsc --noEmit --noUnusedLocals --noUnusedParameters` | **0** |
| fichiers jamais importés | graphe d'imports sur `src/**/*.ts` | **0** (86 fichiers, `main.ts` = entrée) |
| classes CSS mortes | 39 classes de `styles/nova.css` vs `src` + `index.html` | **0** |
| exports sans consommateur | `tests/structure.test.ts` | **60** (plafond du ratchet, inchangé) |
| fichiers `app` au plafond | `wc -l` vs plafonds de `structure.test.ts` | `boot.ts` 380/380, `controlsPanel.ts` 349/349, `playerPanel.ts` 339/339, `statsPanel.ts` 427/429 |
| tests rouges | `vitest run` | **23** (`selfplay` 14, `park-*` 7, `governor-tools` 1, `measure` 1) |
| `docs/` | `du -sh docs`, `wc -c docs/STATE.md` | 208 fichiers / 3,0 Mo ; `STATE.md` 162 Ko, une ligne de 13 108 caractères |

La conclusion de la chasse au code mort : **il n'y a pas de déchets à
ramasser**, il y a des **coutures mal placées**. Le nettoyage est donc
structurel, pas cosmétique.

## 2. Les pas, dans l'ordre (PROPOSITION)

Chaque pas est indépendant, vérifiable, et réversible. Un pas = un lot de
commits. Aucun pas ne change une règle du jeu sans le dire.

### P1 — Dégraisser la couche `app`
Trois fichiers sont **pile sur leur plafond** : y ajouter une ligne rend la
suite rouge (c'est ce qui a forcé le déménagement de la copie de saison en
`ui/copy/`). Découpage par coutures existantes, puis **plafond baissé dans le
même pas** (le ratchet suit vers le bas, il ne monte jamais).

- `boot.ts` : le modèle de session (`session.ts`) et les rappels d'interface
  (`callbacks.ts`) sortent ; `boot()` ne garde que la composition.
- `controlsPanel.ts` : la palette (boutons de construction, libellés, verrous
  d'âge) sort dans `ui/palette.ts`.
- `playerPanel.ts` : les cellules de matière et les rangées de faits sortent
  dans `ui/playerFacts.ts`.

Vérif : `structure`, `tsc`, `eslint`, suite unitaire. Risque : faible
(déplacement pur), vérification e2e impossible dans ce sandbox (Chromium).

### P2 — Un seul mot pour « poste de nourriture »
Quatre sites comparent encore le type à la main (`renderer/overlay.ts`,
`production/production.ts`, `jobs/jobs.ts`, `building/activity.ts`) et quatre
répètent « actif **et** staffé ». C'est la famille du bug corrigé deux fois le
2026-12-04 (overlay vide, « 0 farms »). Un prédicat `isFoodPost`, un prédicat
`isWorking`, un test qui dit oui pour la ferme **et** pour la hutte.

### P3 — Remettre le banc self-play au vert
23 rouges permanents = instrument cassé ; toute régression future s'y cache.
On répare la **politique** du gouverneur (elle date de l'ère des fermes
livrées), jamais un pin. Si un pin est devenu faux, on le documente
(`park-before-camp` est déjà inerte depuis Step151).

### P4 — Faire descendre les 60 exports orphelins
Par lots de ~10, en baissant la constante à chaque lot : (a) code mort franc →
supprimer ; (b) constante épinglée par un test → la garder et le dire ;
(c) type d'un paramètre interne → le rendre privé.

### P5 — `STATE.md` redevient un état
162 Ko et des cellules de 13 000 caractères : c'est un journal, pas un état.
`STATE.md` = ce qui est vrai aujourd'hui (une ligne par sujet) ; l'archéologie
déménage dans les documents d'étape qui existent déjà.

### P6 — Cycle de vie des 113 étapes de roadmap
HYPOTHÈSE à vérifier : beaucoup sont closes. Mesurer, puis archiver les closes
dans `docs/roadmap/archive/`. Aucune suppression (règle de traçabilité).

## 3. Ce qui est GARDÉ (ce n'est pas de la dette)

- **Nombres en dur dans `app/details.ts`** (« +3 food/tick ») : convention du
  fichier, assumée par un commentaire ; les dériver casserait le ratchet de
  copie pour zéro gain.
- **Les 9 bancs opt-in** (`measure-*`, `learn-governor`) et
  `tools/dev/serve-files.mjs` : ne tournent pas par défaut, c'est voulu.
- **La taille du domaine** (`save.ts` 423, `state.ts` 395, `reserve.ts` 349) :
  gros mais une responsabilité par fichier ; aucun découpage sans mesure.

## 4. Exécuté (FAIT, 2026-12-04)

### P1 — la couche `app` est découpée

| fichier | avant | après | ce qui est sorti |
| --- | --- | --- | --- |
| `src/app/boot.ts` | 380 (plafond 380) | **99** | la session mutable → `app/session.ts` (126), les `UiCallbacks` → `app/callbacks.ts` (240) |
| `src/app/ui/controlsPanel.ts` | 349 (plafond 349) | **220** | la palette et sa sélection → `ui/shared/palette.ts` (167) |
| `src/app/ui/playerPanel.ts` | 339 (plafond 339) | **257** | les deux widgets `factRow`/`materialCell` → `ui/shared/facts.ts` (89) |
| `src/app/ui/statsPanel.ts` | 427 (plafond 429) | 427 | rien — **le plafond descend à 427** (découpé au pas 6 : 131) |

Conséquences structurelles, mesurées par `structure` :
- le tableau des plafonds ne contient plus qu'une entrée (`statsPanel`) : les
  trois autres fichiers sont sous la base de 300 lignes, donc **modifier l'un
  d'eux ne rend plus la suite rouge** ;
- la liste des dérogations « un panneau n'importe pas un autre panneau » passe
  de **2 à 1** : `controlsPanel` n'importe plus `../details.js`, puisque la
  palette vit dans `ui/shared/`, le logement que la règle nommait déjà.
  Reste `playerPanel → statsPanel` (`idleLine`/`idleDetail`, lot R1).

### P2 — un mot pour « travaille »

`isWorking(building)` (`isActive` **et** staffé) remplace la paire écrite à la
main dans **cinq** phases : les deux comptages du bill d'outils
(`tools.ts` × 2), les fermes et les puits qui produisent (`production.ts` × 2),
et les ateliers qui transforment (`transformation.ts`). La règle « qui reste au
repos faute d'outil » n'en fait pas partie : un poste qui se repose reste
staffé, et les appelants qui s'en soucient écrivent `!isRestingForTools`.
Aucune règle du jeu ne change : suite unitaire identique avant/après
(**328 passent / 23 rouges**), `tsc` et `eslint` propres.

### P2 (fait pour la partie qui comptait) — un seul mot pour « poste de nourriture »

`isFoodPost(type)` vit dans `domain/building/building.ts` et remplace trois
comparaisons à la main : l'ordre de staffing (`jobs.ts`), l'overlay nourriture
et la fiche « contributeurs » (`analysis.ts`). Le quatrième site
(`activity.ts`, `insufficient_input`) reste une règle **propre à la hutte** —
une ferme n'a pas d'intrant à manquer — ce n'est pas une duplication.

Cet oubli était réel et mesuré : la fiche des contributeurs affichait
« Food — contributors … No producing buildings » au tick 0, alors que cinq
huttes nourrissaient la colonie. Corrigé ; le e2e correspondant franchit
désormais cette assertion et s'arrête plus loin, sur un pin d'économie.

### P0 bis — les 11 e2e de l'âge de pierre (FAIT, 2026-12-04)

**20 specs vertes, aucune ignorée.** Mesure de départ : 9 vertes / 11 rouges.
Chaque rouge décrivait le jeu d'avant Step150/151, pas un câblage cassé ; ils
ont été réécrits sur les faits mesurés de l'ouverture (pop 10, **10/10 staffés**,
bois 12, argent 0, planches 0, 5 huttes de cueillette, 5 puits, 1 parc).

| spec | pin périmé | pin actuel |
| --- | --- | --- |
| `smoke` | argent > 100 après 3 ticks | argent **= 0**, bois > 0, planches 0 |
| `onboarding` | maison 1 planche + puits 25 $ | maison **3 bois**, puits **5 bois**, argent inchangé |
| `progression` | 3 technos à l'argent | 3 technos au **bois** (10+10+12) ; 22 bâtiments opérationnels au lieu de 24 |
| `simulation` (croissance) | 500 $ pour bâtir | + 200 **bois** (3 fermes + 3 puits + 6 maisons = 42) |
| `simulation` (parcs) | atelier payé en planches | scénario ouvert en **Age 2** + bois/pierre (l'atelier est un bâtiment d'Age 2) |
| `interaction` (placement) | carrière 4 planches, ferme 1 planche | carrière **8 bois**, ferme **3 bois** |
| `interaction` (inspection) | `maintenancePerTick` | `workingFarms` : en Age 1 il n'y a pas de budget, il y a des **mains** (un puits retiré libère le poste, une route réelle est posée) |
| `interaction` (overlays) | pollution injectée et stable | pollution **tenue** : l'ouverture n'a plus d'émetteur avant l'Age 2 et son parc absorbe 2/tick |
| `interaction` (W1) | atelier payé en planches | **Age 2** + 6 bois + 2 pierre + 100 $ (les routes d'Age 2 sont payantes) |
| `accessibility` (alertes) | alerte d'environnement qui monte | alerte du **grenier** : le taux (3 % du stock) change chaque tick, le genre non — ce que le test mesurait, sans injection |

Deux pins étaient faux **indépendamment** de l'économie et sont corrigés :
la regex `staffing · N/N · staffed` (elle n'acceptait que la branche « no road
access », le texte réel est `staffing 1/10 · staffed`), et le compteur de
bâtiments de l'Age 3. Stabilité : `--repeat-each=2` sur `accessibility` et
`interaction` → **18/18**.

### P3 — ce qui a été réparé, et le mur qui reste

**Six réparations de politique, chacune mesurée.** Le banc ne se coupe plus au
tick 10 et la boucle MVP (`plays the full MVP loop to Age 2`) est **verte**.

| réparation | ce que la mesure disait |
| --- | --- |
| `getters` de `shipped` : `shipped` → **`managed`** | la posture livrée met le camp en veille sous le plancher de triage et ne le réveille **jamais** : pop 12 figée, âge 1, 1 techno, 2 bois, eau 0 au tick 600. Avec `managed` : âge 2 au tick 131. |
| condition d'arrêt du banc : `pop12` **et** `age2` | le code sortait dès `pop12`, ce que le commentaire au-dessus décrivait comme un « et ». En âge de pierre pop 12 tombe au tick 10 : le banc se coupait avant sa propre boucle. |
| plancher de pierre (`stoneAgeReserve`) | sans lui le joueur dépensait chaque bûche : 40 bâtiments au tick 150, forêt rasée, **0** bois pour la carrière (8) et les trois technologies (32) — colonie figée à pop 17 jusqu'au tick 1 500. |
| `canPay` par monnaie | une maison payée en **bois** était jugée sur `money > 60` ; une colonie qui entre en âge 2 n'a pas un sou (la monnaie naît là) : 1 400 ticks sans une seule construction, avec 8 bois et 193 cellules libres. |
| `tryBuild` : la réserve d'argent ne parle qu'aux prix en argent | la route d'âge 2 coûte 5 $, pas les murs ; `money < 20` bloquait tout bâtiment. |
| `retireDeadHuts`, `farmTarget` sur la loi, `relocateCamp` par défaut | 5 huttes mortes tenaient 5 mains pour 0 nourriture, et le camp restait sur une pile vide : 0 bois, famine, pop figée. |
| plateau du banc | 60/60 bois/pierre : `woodLeft = 0`, pop 13, 6 technos, 795 $ inutilisables. Step151 avait déjà mesuré 120 + 120 sur le plateau livré ; le banc joue maintenant le plateau du jeu. |

**Résultat mesuré** (banc, 1 500 ticks, graine `selfplay`) : âge 2 au tick **30**,
pop **16**, 16/16 servis en eau, pression 0, 160 bois en caisse, 6 → 3 technos.
26 rouges au départ du pas, **19** à la fin (`tsc`, `eslint`, `structure` propres,
332 tests verts).

**Le mur, mesuré lui aussi : l'arrivée en âge 2 est insolvable.** À pop 16 :
impôts **16/tick**, entretien **30/tick** (30 bâtiments opérationnels), trésor
**0**. Les routes coûtent 5 $ la cellule à partir de l'âge 2, et sans route pas
de ferme, de puits ni d'atelier — donc aucun moyen de gagner de l'argent. La
colonie est coincée à 16 habitants avec 160 bois qu'elle ne peut pas dépenser :
c'est exactement le « mur de l'argent » mesuré par Step149, déplacé d'un âge.

Ce n'était **pas** un pin ni un manque de compétence du gouverneur : aucune
suite d'actions légale n'en sortait.

#### Relecture du code (2026-12-05) — ce qui a été défait

Le pas P3 avait empilé quatre helpers de solvabilité dans la boucle
(`stoneAgeReserve`, `affordable`, `canPay`, `canPaySurvival`) et deux calculs de
fermes. Relecture faite, empilement défait :

| avant | après |
| --- | --- |
| 4 helpers de solvabilité dans `playGame` | **1** `canPay(state, type, { moneyFloor, reserve })` + **1** `stockAllowsPlacement(state, type, road, reserve)` — l'intention (politique) et le stock (placement), deux questions, deux noms |
| 2 écritures de « fermes nécessaires » | `farmsNeeded(state, population)` |
| 2 prix de route écrits à la main, dont **un faux** (`road ? 5 : 0` à l'âge 2, alors que la loi le dit gratuit) | `roadMoneyCostPerCell(state)`, une source |
| ~150 lignes de politique de pierre dans un fichier de 2 000 | `tests/selfplay.stoneage.ts`, **107 lignes**, une règle par fonction |

Deux choses mesurées puis **rejetées** : une règle de hutte à double sens (réveil
dès qu'un coin repasse à 1) fait osciller les huttes et vole la main aux puits
— pop 2, zéro étape, la colonie s'effondre ; le geste reste à sens unique. Et
une règle de croissance gardée par l'eau (`puits × 2 > pop`) : elle est juste,
mais elle plafonne la colonie à 16 parce que les puits coûtent du bois — le mur
est le bois, pas l'eau.

#### Refactor du gouverneur — pas 1 fait, prouvé par la trace (2026-12-05)

`playGame` prenait **24 paramètres positionnels**, appelés **35 fois** dans 13
fichiers, du genre `playGame(-1, false, 240, 86, false, undefined, config,
1500, 1, 4, "conditional-wood", undefined, "never", tuning, ...)`. Une
inversion de deux positions ne cassait rien bruyamment : elle changeait
seulement le résultat d'une mesure. La signature est maintenant un objet
nommé, `PlayOptions`, un champ documenté par réglage ; les 35 appels ont été
réécrits et les `undefined` de remplissage ont disparu.

**Preuve que le refactor est neutre** — pas une impression, une trace. Avant de
toucher au fichier, cinq scénarios (`default`, `long`, `crisis`, `events`,
`ladder`) ont été joués et figés : phases atteintes, trajectoire complète et
état final (tick, pop, six ressources, âge, technos, bâtiments, postes
staffés). Après le refactor, la trace est **identique ligne pour ligne**
(`diff` vide). La suite, elle, rend le même compte : **333 verts / 18 rouges**,
exactement comme avant — les rouges sont les gardes de l'ancienne économie,
inchangées par ce pas.

#### Pas 2 — les bandes de repos sorties, par couture (2026-12-05)

`manageMothballs` faisait **225 lignes**. Il est devenu **10** : il lit la
facture d'outils, décide si la garde parle, et délègue. Les cinq règles vivent
dans `tests/selfplay.mothballs.ts` (**308 lignes**), une fonction par question :

| fonction | la question à laquelle elle répond |
| --- | --- |
| `workshopBand` | quand reposer / réveiller les ateliers, garde outil comprise |
| `farmsBand` | combien de fermes la réserve demande |
| `standDownHuts` | quelle hutte coucher pour libérer la main qui manque |
| `tailBands` | les extracteurs, les puits et les parcs, motif par motif |
| `applyMothballBands` | l'ordre dans lequel ces règles parlent |

La couture n'est pas la longueur : `projectedCampCut` est parti avec la bande
qui le lit, et l'ordre d'application est resté dans le gouverneur, parce que
c'est la seule chose qui doit rester décidée à un seul endroit. Preuve : la
**trace des cinq scénarios est identique ligne pour ligne** après la découpe, et
la suite rend le même compte (333 / 18). Fichier : 2 091 → **1 857 lignes**.

#### Pas 3 — les cinq groupes de croissance sortis (2026-12-05)

Les conditions de croissance vivaient dans `playGame`, au milieu de la boucle,
sur ~130 lignes. Elles sont maintenant dans `tests/selfplay.growth.ts`
(**218 lignes**) : `housing`, `farm`, `well`, `industry`, `park`, plus les deux
portes partagées (`parkGate`, `secondCampNext`) que le noyau consulte pour
l'ordre parc/camp.

Ce qui est resté dans la boucle est ce qui doit y rester : **l'ordre** dans
lequel les groupes parlent (le groupe par son nom, via `groupOf`), le noyau fixe
(nourriture d'urgence, chaîne de la banque, recherche, ateliers, entrepôts), et
le splice `park-before-camp`.

Deux gestes ont dû changer de forme pour que la couture tienne :

- `tryBuild` était une **fermeture** de `playGame` ; c'est devenu une fonction
  exportée qui prend l'état, sinon les groupes auraient dû recevoir la boucle
  entière ;
- les groupes reçoivent leurs gestes par un objet `GrowthDeps` (`count`,
  `build`, `buildNearDeposit`, `buildPark`, `upgrade`, `foodGround`) au lieu de
  rappeler le gouverneur — donc **aucun cycle d'import** entre les deux
  modules.

Preuve : la **trace des cinq scénarios est identique ligne pour ligne**, suite
inchangée à 333 / 18, `tsc` et `eslint` propres. `playGame` : 481 → **368**
lignes ; `selfplay.governor.ts` : 1 857 → **1 791**.

#### Pas 4 — le loader découpé par section de document (2026-12-05)

`parseSave` faisait **257 lignes** de validations enchaînées dans un fichier de
424. Le dossier avait déjà sa logique (`save-format`, `save-guards`,
`save-migrations`) ; il manquait la pièce qui lit CHAQUE SECTION du document.

`src/application/persistence/save-sections.ts` (**429 lignes**) :

| lecteur | la question |
| --- | --- |
| `readWorld` | la carte et ses gisements, regénérés depuis la config (ADR-005) |
| `readResources` | le stock et le report de pourrissement (Step067) |
| `readBuildings` | la grille bâtie, ses cellules, ses niveaux de logement |
| `readRoads` | les routes, contre la carte ET contre la grille bâtie |
| `readCounters` | population, tick, compteurs d'identifiants |
| `readEnvironment` | pollution, pression, latch de réserve, âge |
| `readTechs` | les technologies achetées |
| `readEvents` | les événements contrôlés (Step047) |
| `readWear` | l'usure, dont la valeur par défaut v23 |

`save.ts` fait **115 lignes** et ne garde que ce qui doit rester à un seul
endroit : **l'ordre** des vérifications (le monde d'abord, tout le reste jugé
contre ses bornes) et **l'assemblage** de l'état — la seule décision
« qu'est-ce qu'une colonie valide ». Il reste la face publique du dossier, avec
les mêmes exports : aucun appelant ni test n'a bougé.

Deux preuves, pas une : la suite de persistance (38 tests, aller-retour complet
et sauvegardes corrompues) est verte, et les **42 messages d'erreur du parseur
sont identiques au caractère près** à ceux d'avant la découpe (`git show HEAD`
contre les deux fichiers réunis) — un test de corruption ne peut donc pas
passer pour la mauvaise raison. Suite : **333 / 18**, `tsc` strict et `eslint`
propres, `structure` 6/6.

#### Pas 5 — l'entrée découpée : décrire / agir (2026-12-05)

`attachInput` faisait **244 lignes** et deux métiers à la fois. La couture est
celle des deux verbes :

- `src/app/inspection.ts` (**141 lignes**) — **décrire**. `describeCell(state,
x, y)` (le survol) et `inspectionFor(state, x, y)` (le contenu du panneau),
les deux **pures**, prenant l'état en argument ; plus les deux lectures qui les
nourrissent (logistique, pollution), jusqu'ici fermées dans la fonction.
- `src/app/input.ts` (**184 lignes**) — **agir**. Écouteurs, mode route,
commandes, raccourcis. Plus rien n'y est décidé : `inspectAt` demande le
contenu et le pose.

Détail de comportement conservé : `inspectionFor` rend `null` quand il n'y a ni
bâtiment ni route — l'appelant efface le panneau **sans** écrire de statut,
comme avant.

Preuve : **20/20 e2e** (dont `interaction.spec.ts`, qui clique, survole, pose
et inspecte) et suite unitaire inchangée à **333 / 18** ; `tsc` strict,
`eslint` et `structure` (6/6) propres.

#### Pas 6 — le cockpit : lignes / prévision / copie (2026-12-05)

`statsPanel.ts` était **le dernier fichier de `src/app` au plafond** : 427 lignes
sur 429, et `createStatsPanel` en faisait **355** à lui seul. Le fichier tenait
trois métiers qu'il ne distinguait pas : **quels nombres** le cockpit affiche,
**comment** il les rafraîchit, **où** il les range. La couture est celle-là :

| fichier | lignes | la question à laquelle il répond |
| --- | --- | --- |
| `ui/shared/cockpitRows.ts` | **229** | quelles lignes, dans quel ordre, et ce que chacune écrit (`cockpitRows`, `writeCockpitStats`, `capRowFor`) |
| `ui/shared/forecastBlock.ts` | **84** | la liste de prévision : un `<button>` persistant par ressource, clic branché une fois, ligne retirée quand la ressource sort |
| `ui/copy/workforce.ts` | **56** | `workforceLine`, `idleLine`, `idleDetail` — la copie que le cockpit **et** l'écran joueur lisent |
| `ui/statsPanel.ts` | **131** | l'assemblage : où chaque bloc se pose, et l'ordre `updateStats → updateForecast → setAlerts` |

Ce qui n'a **pas** été inventé : les alertes et la note de départ restent dans le
panneau (40 lignes, une décision : ne pas re-rendre si la signature n'a pas
changé). Le compte à rebours « full in » reste **écrit sur la ligne de la
ressource**, en haut, et le bloc prévision le reçoit par `capRowOf` : la règle de
Step102 ne change pas de place, elle change de propriétaire.

Conséquence structurelle, et c'est le vrai gain : **le tableau des plafonds de
`structure.test.ts` est vide**. Les quatre fichiers de `src/app` qui vivaient sur
un plafond nommé (`boot`, `controlsPanel`, `playerPanel`, `statsPanel`) passent
tous par la base de 300 lignes, et le dernier import panneau → panneau
(`playerPanel → statsPanel`) a disparu avec la copie workforce. La liste des
dérogations est désormais **vide et épinglée** : la prochaine violation échoue.

Preuve : **20/20 e2e**, dont `performance.spec.ts` (« stats rows keep their
identity and load cycles keep the mesh set flat ») qui compte le churn DOM —
c'est lui qui prouve que la table déplacée n'a pas reconstruit une seule ligne ;
suite unitaire inchangée à **333 / 18** ; `tsc` strict, `eslint` et `structure`
(6/6) propres. Le ratchet de copie descend de **126 à 117** (mesuré, pas estimé :
les trois littéraux de la copie workforce sont maintenant dans `ui/copy/`).

**Reste** : `playGame` à 368 lignes, dont le noyau fixe (~90) et la mécanique de
boucle (traces, jalons, arrêt). La prochaine couture évidente serait le noyau
fixe (`selfplay.core.ts`), mais elle demande de décider ce qui est « noyau » et
ce qui est « boucle » — un choix de conception, pas un déplacement. Le lot R2
(les exports orphelins) a été fait au pas 8 : le dépôt n'a plus de surface morte
épinglée.

#### Pas 7 — le banc agent (2026-12-05)

`tools/agent/play.ts` tenait **782 lignes** et cinq métiers dans un seul fichier :
lire un protocole, router une commande, simuler un plan à blanc, juger l'état,
le mettre en phrases. Le découpage suit les **coutures existantes** — chaque
module répond à une question et à une seule :

| fichier | lignes | la question à laquelle il répond |
| --- | --- | --- |
| `tools/agent/play.session.ts` | **56** | ce que tous les ordres partagent : `Runner`, `Sample`, `Session`, `Reply`, `sampleOf`, `asNumber` |
| `tools/agent/play.board.ts` | **26** | une case est-elle libre, quels sont ses voisins — la question que `build` **et** `plan` posent, avec la vue du jeu |
| `tools/agent/play.report.ts` | **151** | comment un état se dit à un agent : `report`, `map`, et les fragments que `assess` réutilise (`signed`, `formatReserve`, `admissionNote`) |
| `tools/agent/play.plan.ts` | **184** | le dry-run : clones, top-up, population épinglée, plafonds et headroom |
| `tools/agent/play.assess.ts` | **170** | le verdict : `assess` (tight / critical et leurs raisons) et `formatAssessment` |
| `tools/agent/play.ts` | **261** | le protocole, la table de routage et le chemin d'écriture (`init`, `tick`, `do`, `build`, `wear`, `save`, `load`) |

Ce qui n'a **pas** été inventé : `handle` reste le seul endroit qui route, `run`
le seul qui lit stdin et émet, et aucun module ne réimplémente une règle — ils
appellent tous la couche de commandes et les requêtes de l'app, comme avant. Le
seul déplacement de code est mécanique : `admissionNote`, `signed` et
`formatReserve` étaient partagés par `plan` et `assess`, ils vivent maintenant
dans le module de lecture qui les produit.

Preuve : la trace JSONL du banc est **identique au caractère près avant / après**
sur les **cinq scénarios** (`opening`, `balanced`, `age2`, `age3`,
`idle-industry`, `diff` vide, codes de sortie compris) **et** sur un script de
**30 commandes** qui touche chaque ordre du protocole, y compris ses erreurs
(`invalid JSON`, `unknown cmd`, `plan` vide, type de bâtiment inconnu, save sans
chemin, load refusé, `--json`). `tsc` strict, `eslint tools` propres.

Ce que la preuve **ne** dit pas : `check-scenarios` lit **5/9** — les mêmes 4
échecs qu'avant ce pas (`idle-hold`, et les trois journeys qui sortent en 1 sur
`insufficientWood` / `milestonesIncomplete`). Ils sont dans le contenu, pas dans
le fichier : c'est le mur du bois de l'âge 2 décrit plus bas, et il attend la
même décision A/B/C. Le refactor n'a rien ajouté à cette liste.

#### Décision du propriétaire (2026-12-05) — appliquée

> « on va faire des tiers de route. les routes seront dispo plus tard pour
> améliorer la vitesse mais en âge simple ce n'est pas nécessaire. L'entretien
> commencera plus tard aussi »

Deux règles changées, et un seul âge pour les deux :

| règle | avant | après |
| --- | --- | --- |
| prix d'une cellule de route | 5 $ dès l'âge 2 | **0 jusqu'à l'âge 3** (`ROAD_PRICE_START_AGE`) — ce qui s'achète plus tard, c'est la route d'ouvrage qui améliore la vitesse (`cobbledRoads`), pas le sentier |
| entretien | 1 $/bâtiment opérationnel dès l'âge 2 | **0 jusqu'à l'âge 3** (`MAINTENANCE_START_AGE`) — l'âge 2 est celui où le commerce se découvre, pas celui où il paie une dette |

**Effet mesuré** (banc, 1 500 ticks, graine `selfplay`) : le piège monétaire a
disparu — **25 384 $** au tick 1 500 (contre 0), 884 planches, 6 technologies.
La colonie s'installe à **pop 14**, nourrie (food 35, prod 16) et servie en eau
(23, prod 14).

**Le mur suivant se voit à la même mesure : le bois.** 1 bûche en caisse, et
plus un arbre sur un plateau de 240 : la maison, le puits, la ferme et l'atelier
sont tous vendus en bois, donc 25 384 $ et 884 planches n'achètent plus rien.
C'est une question de CONTENU (quel prix se paie en argent à partir de l'âge 2 ?),
pas de politique : elle appartient à la chaîne monétaire de Step149, et c'est
pourquoi elle n'est pas tranchée ici.

État de la suite : `tsc`, `eslint`, `structure` propres, e2e **20/20**, unitaire
**333 verts / 18 rouges**. Les 18 rouges sont les 11 gardes self-play et les 7
gardes de parc : tous mesurent l'ancienne fin de partie (pop 86, dates de bandes,
marks 0,86) et doivent être re-mesurés quand le prix en argent existera — les
figer maintenant figerait des chiffres qui vont encore bouger.

Les fixtures qui mesurent l'entretien et le prix des routes ont été portées à
l'âge 3 (le même jour), sans toucher une assertion : c'est la règle qui a bougé,
le test continue de mesurer ce qu'il mesurait.

### P3 — mesure initiale (gardée) : le banc s'arrêtait au tick 10

Le banc ne « stagne » pas, il **s'arrête** : `playGame()` sort de la boucle dès
que `pop12` est vu (`stopEarly`), et le gouverneur atteint pop 12 au **tick 10**.
Trajectoire mesurée : `t1 … t10`, l'ouverture dépense ses 12 bois en **deux
maisons** (groupe `housing` en tête de `BUILD_ORDERS.shipped`), la nourriture
tombe de 50 à 28 en dix ticks, et le camp de bûcherons posé au t6 n'a plus de
bois à couper.

C'est la politique de main-d'œuvre de l'ère des fermes : elle suppose que grandir
ne coûte rien, parce qu'un logement était alors payé en planches qu'un atelier
livré produisait. En âge de pierre, la première maison coûte **deux ticks de
camp** — donc la chaîne bois doit précéder les lits, sinon le banc se coupe
lui-même avant d'avoir vu un seul tick d'Age 2. Aucun pin n'a été touché : les
14 rouges restent rouges, et c'est la politique qui est à réécrire.

#### Pas 8 — R2, la surface morte (2026-12-05)

Le cliquet d'exports comptait les consommateurs dans `src/`, `tests/` et `e2e/`,
**jamais dans `tools/`**. Sur les 38 orphelins annoncés, **quatre étaient
vivants** : `ROAD_MONEY_COST_PER_CELL` (le `plan` du banc et le prober de
mutations), `AdmissionGate` (`play.report.ts`, `play.assess.ts`),
`STARVATION_LOSS_PER_TICK` et `StoredSpeedId` (le prober). Le corpus lit
maintenant `/{src,tests,e2e,tools}/**/*.{ts,mjs}` ; le recompte donne **36**.

Ces 36 — **24 types et 12 constantes** — étaient tous utilisés *dans leur propre
module* : retirer le mot `export` n'enlève que de la surface. Une seule ligne de
ré-export (`type SaveDocument` dans `save.ts`) est partie avec, la déclaration
vivant dans `save-format.ts`. `EXPORT_BASELINE` passe de **41 à 0** : un nouvel
orphelin échoue désormais, il n'est plus toléré.

Deux nettoyages sont venus avec, et c'est la partie qui compte :

| trouvé | mesure | réparé |
| --- | --- | --- |
| `eslint .` rouge sur toute machine ayant lancé l'e2e | **3 997 erreurs**, toutes dans `playwright-report/` et `test-results/` — gitignorés mais pas lint-ignorés, donc le CI restait vert et `pnpm check` échouait là où personne ne pouvait agir | les deux dossiers sont dans `ignores` ; `eslint .` sort en 0 |
| `probe-mutations` avait perdu **9 de ses 10 gardes de sauvegarde** | 8 déjà périmées à HEAD (`P8`/`E4` visaient une migration déplacée dans `save-migrations.ts`), puis `P1`–`P7` laissées sur `save.ts` quand `parseSave` est parti dans `save-sections.ts` (pas 4), `A1`/`A2`/`A3`/`A5` sur `analysis.ts` quand les alertes sont parties dans `queries/alerts/*`, `M7` et `F2` après `housingOf` et la réécriture de l'équilibre, `S1` quand la raison d'inactivité a cessé d'être codée en dur | chaque `find` est ré-ancré sur le code qui possède vraiment la règle : **0 périmée sur 71** |

**Preuve** : les 16 mutations ré-ancrées ou réutilisées ont été **relancées** —
`16 caught · 0 expected survivor · 0 problem · 283 s`. `tsc --noEmit
--noUnusedLocals` 0, `eslint src tests tools` 0, `eslint .` 0, `structure` 6/6,
suite unitaire **333 verts / 18 rouges / 11 ignorés** — les mêmes 18 que la règle
de l'âge 2 bloque —, e2e non relancés (aucun fichier d'UI touché).

**Limite, dite franchement** : les 55 autres mutations ont été vérifiées
*statiquement* comme pointant encore sur du code existant, elles n'ont pas été
relancées. Le banc complet coûte ~15 min et ne change pas la conclusion du jour.

Effet sur le plan : il ne reste **qu'un chantier nommé**, le noyau de `playGame`,
et il attend une décision de conception (« noyau » contre « boucle »), pas un
déplacement de lignes.

---

## Pas 9 — les deux prix de l'âge 2 (2026-12-05)

Décision du propriétaire, deux règles, mesurées ensemble.

**1. Les bâtiments légers se paient en planches à l'âge 2.** Maison, ferme,
hutte, camp et puits : le prix de l'âge 1 (3, 3, 2, 2, 5 bois) devient le même
nombre en planches. Une seule source de vérité, `buildingMaterialCost(type, age)`
dans `src/content/buildings.ts`, lue par les quatre endroits qui décident d'un
prix : `validatePlacement`, le débit de `applyPlaceBuilding`, l'étiquette de la
palette (`ui/shared/palette.ts`, qui reçoit l'âge) et le joueur du banc
(`canPay` dans `selfplay.stoneage.ts`, `stockAllowsPlacement` dans
`selfplay.governor.ts`). Hors balayage, avec la raison écrite dans le code :
l'atelier (il **produit** les planches — le payer en planches est une boucle),
la carrière (seule source de pierre) et l'entrepôt (déjà en planches + pierre).
Parité 1 planche = 1 bois : un lot d'atelier fait 2 bois → 2 planches.

**2. Le puits passe de 2 à 3 eau/tick.** `WATER_PER_WELL_PER_TICK = 3`. La loi
mesurée à l'âge 2 : à 2, une colonie de 15 a besoin de **13 postes de survie**
(5 fermes + 8 puits) et ne staffe jamais un atelier — 0 planche. À 3 elle en a
besoin de 10, et la ligne du banc passe de **pop 15 à pop 21**, l'âge 2 de
**t97 à t28**. La sécheresse reste un retrait plat de 1 bouche : à 3 elle coûte
un tiers du débit au lieu de la moitié — c'est un adoucissement réel de
l'événement, noté dans `production.ts`.

| mesure | avant | après |
| --- | --- | --- |
| population à t1500 | 15 | **21** |
| âge 2 atteint | t97 | **t28** |
| planches en stock à t1500 | 1 | 2 |
| gardes rouges (suite unitaire) | 18 | **16** |
| dont self-play | 11 | **9** |

Les 14 gardes d'eau ont été **recalculées** sur la nouvelle loi, jamais
relâchées : réserve = ⌈pop/3⌉ (10 → 4, 8 → 3, 6 → 2, 2 → 1), production d'un
puits staffé = 3, la sécheresse = débit − 1 (relu sur la constante, pas en dur),
la techno `wellShafts` donne une **quatrième** bouche (10 colons : 4 puits sans
elle, 3 avec). Le test d'oscillation 74/75 a changé de **scène**, pas d'intention :
à 3/tick, 3 puits couvrent 90 % de 10 colons, la jauge n'atteint plus la bande,
donc la trappe qu'il mesure ne s'armait plus — il joue maintenant 12 colons et
6 puits, où l'ordre ordinaire laisse 50 % et où la réserve ramène 100 %.

**Limite, dite franchement** : les 7 gardes de parc restent rouges. J'ai testé le
parc hors balayage (il repasserait en bois) : aucun effet, le joueur de référence
ne pose **aucun** parc, donc le prix n'est pas la cause. Les 9 gardes self-play
restantes tombent sur ce que le joueur du banc ne fait pas (ateliers jamais
staffés, parcs jamais posés), plus sur des dates et des bilans qui attendent un
re-cadrage. Le banc des 71 mutations n'a pas été relancé sur cet arbre.

## Pas 10 — la boucle fermée des planches (2026-12-05)

Le prix en planches du pas 9 a créé une boucle que le joueur du banc ne savait
pas voir, et elle se lit en trois lignes :

    l'eau manque → la bande d'eau couche TOUS les ateliers
    ateliers couchés → zéro planche
    zéro planche → pas de puits → l'eau manque

Mesuré sur la carte `far` avant correction : eau 0, **0 atelier sur 4 debout,
0 planche**, 5 puits posés pour les ⌈19/3⌉ + 1 = 8 que la loi réclame, pop figée
à 19. Sur la ligne principale : eau 0, planches figées à 1, 7 puits pour 22
bouches, pop figée à 22 pendant 1 050 ticks. La bande elle-même est de 2026-11-17
et elle était juste : coucher l'industrie d'une colonie assoiffée rend des mains
aux puits. Ce qui a changé, c'est que l'atelier n'est plus un luxe — à l'âge 2
il fabrique **la monnaie de la survie** (maison, ferme, hutte, camp, puits, parc).

**La correction** (`tests/selfplay.mothballs.ts`, bande des ateliers) : la bande
repose tout, sauf dans un cas écrit noir sur blanc — la colonie ne couvre pas ses
bouches (eau des puits **ou** nourriture des fermes **ou** la réserve de
`planFoodReserve`) **et** n'a pas de quoi payer la ferme ou le puits suivant en
planches **et** a du bois en main. Là, elle garde **un** atelier debout, et elle
le *réveille* s'il est couché : « laisser un atelier » quand les quatre sont déjà
au repos n'en laissait aucun (mesuré : 0 sur 3 pendant 1 050 ticks). Un seul,
le premier par position — un second devrait sa main pour rien.

| mesure (t1500, ligne principale) | avant | après |
| --- | --- | --- |
| population | 21 | **37** |
| eau en stock | 0 | **80** |
| planches en stock | 2 | **1 534** |
| puits / fermes | 8 / 5 | **14 / 9** |
| parcs posés | 1 | 3 |

Sur la carte `far` (400 ticks) : pop 19 → **23**, 3 parcs au lieu d'un.
`Step035` atteint maintenant l'**âge 3** (pop 37, 56 bâtiments) et n'échoue plus
que sur le jalon « nourriture 75 » (61 en stock). `Step022`, `Step086` et
`Step087` passent. Suite unitaire : **337 verts / 14 rouges / 11 ignorés**
(contre 335 / 16 / 11). `tsc` 0, et le sous-ensemble rapide du banc de mutations
est vert (5/5 attrapées).

**Limites, dites franchement.** Les 7 gardes self-play restantes épinglent des
compteurs et des dates de l'ancienne ligne (par exemple `Step084` attend une pop
de **86** et lit **99** : la ligne montante dépasse désormais son plafond de
logements par les étages de maison, ce qui est un vrai défaut du banc, pas un
prix). Les 7 gardes de parc ne mesurent plus rien **pour une raison mécanique** :
leur lecteur jette tout ce qui est construit avant le tick 100 (« l'ouverture
jour 0 »), or l'ouverture se termine maintenant au tick 4 sur `far` — leurs
camps attendus aux ticks **178 et 181** n'existent plus. Il faudra leur rendre
une scène (carte plus grande ou budget de bois), pas changer leurs attentes. Le
banc complet des 71 mutations n'a pas été relancé (sous-ensemble rapide
seulement, ~2 min contre ~15).

## Pas 11 — le banc se répare lui-même (2026-12-05)

Le pas 11 ne touche ni `src/`, ni une loi du jeu, ni un plafond : il corrige les
trois défauts que le pas 10 avait mis au jour dans le **banc**, puis re-cadre
chaque garde sur un chiffre mesuré.

**1. Une priorité d'opérateurs qui faisait monter les maisons de tout le monde.**
Dans `tests/selfplay.growth.ts`, le palier `planksShort` finissait par
`state.resources.wood < … || state.resources.planks < …` sans parenthèses. Comme
`&&` lie plus fort que `||`, la clause « planches insuffisantes » sortait du test
de politique : **tous** les joueurs, `never` compris, achetaient un étage dès que
les planches manquaient. Mesuré sur la ligne de `Step084` : 14 maisons niveau 2,
capacité 99 pour un plafond de 86, pop **99**. Les parenthèses reposent la règle :
mêmes mesures, pop **86**, 86 maisons niveau 1, 30 puits, eau 240. C'était le
« dépassement de plafond » que le pas 10 avait lu comme un défaut de comptage —
le plafond comptait juste, c'est le palier qui fuyait.

**2. Une couverture exacte n'est pas une couverture.** Le correctif ci-dessus
supprime les étages gratuits et la ligne courte (l'ancien plateau de 183 parties,
`growthCap = 24`) retombe alors sur son équilibre exact : 8 puits × 3 = 24 eau
pour 24 bouches, stock 0 à chaque tick. La bande d'eau couche les quatre ateliers,
donc planches 2 et outils 0 à vie, et l'exception « planches insuffisantes » du
pas 10 ne voyait rien : elle exige une bouche **découverte** (`<`). La condition
passe à `<=` (`tests/selfplay.mothballs.ts`, commentée sur place) : à couverture
exacte il n'y a aucune marge, donc la bouche n'est pas couverte. Effet mesuré sur
la même ligne : planches **2 → 1 352**, outils **0 → 21**, eau **0 → 58**.

**3. La décision parc/camp devient une fonction.** `planOrder` (dans
`tests/selfplay.growth.ts`) sort le hissage du `flatMap` du noyau : il rend
l'ordre des chantiers d'un tick, avec `"parkHoist"` juste devant `industry`. La
décision se pin désormais sur un **état construit** (un camp, un second payable,
pollution 30) au lieu d'une partie entière.

| mesure | avant le pas 11 | après |
| --- | --- | --- |
| `Step084` population / plafond | 99 / 86 | **86 / 86** |
| ligne courte : planches / outils | 2 / 0 | **1 352 / 21** |
| suite unitaire | 337 verts / 14 rouges / 11 ignorés | **353 / 0 / 11** (364) |
| `tsc --noEmit --noUnusedLocals --noUnusedParameters` | 0 | **0** |
| `eslint .` | 0 | **0** |
| banc des 71 mutations | non relancé (pas 10) | **66 attrapées · 4 survivants attendus · 0 trou** |

**Les gardes re-cadrées, et ce qu'elles disent maintenant.**

- **Parc (7 rouges → verts).** Le lecteur jetait tout avant le tick 100 ; il ne
  jette plus que le tick 0 (la colonie de départ), parce que l'ouverture de pierre
  pose ses deux camps aux ticks **1 et 4** et ses parcs aux ticks **35 et 74**.
  `park-before-camp` gagne un pin unitaire du hissage, et sa garde d'intégration
  pin le fait mesuré qui a remplacé l'ancien : sur `far`, le second camp part au
  tick 4 **en bois**, alors que la porte du parc exige de l'argent (`money > 200`)
  et n'ouvre qu'à l'âge 2 — les deux priorités produisent la **même trace**. Ce
  n'est pas une assertion affaiblie, c'est une fenêtre qui n'existe plus.
  `park-distinct` pin le repli : le camp a pris `(13,4)` et le premier parc
  `(12,5)`, donc `12,4` n'a plus de voisin libre et `distinct` finit exactement
  sur les cellules de `first` (les tests purs de préférence restent verts).
- **`Step085`** : bandes re-datées — réveil des ateliers **1 429** ticks (dernier
  au plafond), repos des puits **3** fois (dernier t110), bande de pollution
  **176** (dernier t1474).
- **`Step107` / `Step108` / `Step113` / `Step115`** : les postures ne se séparent
  plus sur cette ligne. `managed` et `shipped` lisent **0.704** tous les deux (le
  prix du réveil n'est plus l'eau, identique à 3.42, mais l'usure : outils 20
  contre 29) ; `foodFirst` et `shipped` lisent **0.704** tous les deux ;
  `layered` et `urgency` lisent la même note sur les trois plateaux (0.738 /
  0.738 / 0.427) ; le joueur enseigné de `Step113` gagne toujours (0.547 contre
  0.493) et prend l'âge 3, mais **personne** n'atteint le dernier étage dans
  cette fenêtre. Les gardes pin l'égalité et le disent : le jour où une séquence
  redevient un levier, elles tombent et la mesure se refait.

**Le banc complet a tourné** (1 938,6 s). Le premier passage a lu `M5` en
survivant et `M13` en « suite cassée » : `M13` est un **timeout de charge** (seul,
il est attrapé en 94,5 s), et `M5` était un **vrai trou** — aucune garde ne
regardait un bois impair, donc un atelier de plus pouvait fabriquer des planches
avec du bois absent. `tests/transformation.test.ts` observe désormais la borne
`floor(wood / 2)` sur deux ateliers staffés à la main (3 bois = 1 lot, 5 = 2) ;
relancé seul, `M5` est **attrapé** (24,6 s). Bilan : 66 attrapées, 4 survivants
attendus (`M9`, `M12`, `B2`, `E1`, marqués équivalents), 0 trou.

**Limite, dite franchement.** Quatre gardes de posture pinent désormais des
**égalités**. C'est le résultat mesuré, pas un confort : depuis l'ouverture de
pierre, les cinq groupes de croissance sont satisfaits en quelques ticks, donc
l'ordre ne décide plus rien. Si le propriétaire veut que l'ordre redevienne un
levier, c'est une question de conception (une contrainte de main, un prix, une
scène plus longue), pas une ligne de banc.
