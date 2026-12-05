# Step142 — Plan proposé : fermer les arbitrages, geler les contrats (phase 0 → A)

Statut : **PLAN PROPOSÉ — NON AUTORISÉ**. Ce document ne décide rien à la place
du propriétaire et ne touche à aucun code. Il note le Step141, propose l'ordre
de la suite et liste ce que le propriétaire doit trancher pour qu'elle démarre.

Date : 2026-12-03. Branche `main`, HEAD `7fbddad`. Aucune modification de `src/`,
`tests/`, `tools/`, `e2e/`, `package.json` ni `pnpm-lock.yaml` n'est incluse ici.

---

## 1. Note du Step141

### 1.1 Ce qui est acquis

Le livrable A–L existe, il est complet et il est honnête : 12 documents,
6 ADR, un rapport de mission de 17 sections. Chaque affirmation importante
porte une étiquette (**FAIT**, **DÉCISION VALIDÉE**, **PROPOSITION**,
**HYPOTHÈSE**, **À ARBITRER**) et le dossier ne présente jamais une cible comme
livrée. Les onze arbitrages D1–D11 sont traduits système par système, et le
build à trois âges n'a pas été touché (`git diff --stat -- src tests tools e2e
package.json` vide au moment de la livraison).

### 1.2 Notation

| Critère | Poids | Note /20 | Points | Justification |
| --- | --- | --- | --- | --- |
| Couverture du brief (A–L) | 3 | 18 | 2,70 | les douze livrables sont présents et distincts, sans document fourre-tout |
| Étiquetage de fiabilité | 3 | 19 | 2,85 | FAIT / DÉCISION / PROPOSITION tenus jusqu'aux tableaux de chiffres |
| Cohérence interne | 3 | 15 | 2,25 | comptages et identifiants vérifiés **à la main**, sans outil ; les corrections de la revue prouvent que des erreurs existaient |
| Preuves et traçabilité | 2 | 17 | 1,70 | chaque FAIT cite un fichier ; les mesures Step140 sont reprises, pas re-mesurées (assumé et écrit) |
| Actionnabilité | 3 | 16 | 2,40 | phases A–I avec critères de sortie ; mais une phase = plusieurs mois de contenu |
| Risque et non-régression | 3 | 15 | 2,25 | garde-fous explicites (3 âges intacts, aucune migration en phase A) ; les ADR-018…022 restent `Proposed` alors que la phase A en dépend |
| Sobriété documentaire | 1 | 11 | 0,55 | 4 097 lignes : aucun propriétaire ne relit ça ; il manque une fiche de décision d'une page |
| Cadrage des points ouverts | 2 | 17 | 1,70 | douze questions numérotées, chacune avec une recommandation et son coût |
| **Total** | **20** | — | **16,4 / 20** | **B+ — livrable, utilisable, à consolider avant la première ligne de code** |

### 1.3 Les trois faiblesses qui coûtent réellement

1. **Les comptages ne sont pas outillés.** « 80 technologies », « 46
   ressources », « 39 recettes », « ~70 bâtiments » sont exacts au moment de la
   revue, mais rien dans le dépôt ne les empêche de diverger dès la première
   vague d'implémentation. C'est le seul défaut qui s'aggrave tout seul.
2. **Cinq ADR sur six sont `Proposed`.** La phase A suppose un registre de
   ressources (`ADR-018`) et un graphe technologique (`ADR-019`) acceptés. Si
   le propriétaire valide la phase A sans valider ces ADR, le code portera des
   décisions non ratifiées.
3. **Le volume masque la décision.** Le dossier explique très bien *pourquoi*
   douze âges, mais un arbitrage comme « latch food30 » est enfoui dans un
   document de 240 lignes. Il faut une fiche de douze lignes à cocher.

### 1.4 Ce que la note ne dit pas

Aucun test, aucun build, aucun navigateur n'a été lancé au Step141 : c'est une
étape documentaire, et le dossier ne revendique aucune vérification visuelle.
La note porte donc sur la conception, pas sur un comportement observé.

---

## 2. Pourquoi la prochaine étape n'est pas « coder les âges »

La roadmap du dossier place **phase 0** avant la phase A, et l'état du code lui
donne raison :

| Constat (FAIT, HEAD `7fbddad`) | Conséquence |
| --- | --- |
| `applyAdvanceAge` ne vérifie que `canAdvanceAge` (`src/domain/simulation/commands.ts`) | passé l'âge 3, `AGE_MILESTONES[4]` est absent : `canAdvanceAge` renvoie `false`, mais l'âge 3 satisfait ses propres jalons et **l'âge 4 reste atteignable**, sans nom ni jalon (constat T8 du Step140, toujours vrai) |
| `AGE_NAMES` ne connaît que 1–3 (`src/content/progression.ts`) | un âge 4 s'affiche sans identité ; aucune borne terminale n'est exprimée |
| `MilestoneDimension` = population / buildings / housing / treasury / techs / stock | les portes du dossier ajoutent `tech` (identifiant précis), `capacity` et `foodReached` : le type doit être étendu, pas contourné |
| `requiredAge` existe dans `BuildingDefinition` mais n'est jamais renseigné | la phase A peut livrer la borne d'âge sans toucher au contenu |
| `SAVE_VERSION = 24`, migrable depuis 13 | la phase A **ne doit pas** changer la version : aucun état nouveau n'est nécessaire |

Autrement dit : la première ligne de code utile est une **borne** et un
**évaluateur de portes**, pas un âge. Et elle exige d'avoir tranché les
questions qui déterminent la forme des données.

### 2.1 Le défaut T8, mesuré par l'agent qui joue (2026-12-03)

Le constat n'est plus une lecture de code : il est reproduit sur le vrai
pipeline de tick, à travers `applyCommand`, avec les scénarios livrés.

```bash
# 1. la ligne livrée jusqu'à l'âge 3
node tools/agent/run.mjs --script tools/agent/scenarios/age3.jsonl
# 2. la même ligne, puis une transition de plus
{ cat tools/agent/scenarios/age3.jsonl; \
  printf '%s\n' '{"cmd":"do","command":{"kind":"advanceAge"}}' \
               '{"cmd":"tick","n":1}' '{"cmd":"assess"}'; } \
  | node tools/agent/run.mjs
```

Résultat (extrait, sortie réelle) :

| Tick | Lecture de l'agent |
| --- | --- |
| `t=1140` | `age2 Age of Expansion` · `milestones pending: none · canAdvanceAge=true` |
| `t=1141` | `age3 Age of Prosperity` après `advanceAge` · `milestones pending: none · canAdvanceAge=true` |
| `t=1142` | **`age4 Age 4`** · `verdict=HEALTHY` · `milestones pending: none · canAdvanceAge=false` |

Trois faits en découlent :

1. **L'âge 4 est atteignable, nommé « Age 4 »**, sans jalon, sans contenu et
   sans que l'agent signale d'anomalie. Le joueur entre dans un âge vide et le
   verdict reste `HEALTHY` : rien ne l'avertit. C'est T8, confirmé.
2. **La borne n'existe pas, elle est fortuite.** `canAdvanceAge` renvoie
   `false` à l'âge 4 seulement parce que `AGE_MILESTONES[4]` est absent ;
   ajouter un seul âge au contenu rouvrirait la porte sans que personne ne
   l'ait décidé. C'est exactement ce que la tâche 2.4 doit rendre explicite
   (`noNextAge`).
Le détail des cinq lignes jouées (passive, croissance, progression, expansion,
technologies) et de leurs mesures est dans
[`Step142-agent-long-run.md`](Step142-agent-long-run.md). Les **huit lignes
suivantes** (ateliers à l'arrêt, démolitions, famine forcée, événements en
rafale, chaîne pierre/outils, sauvegarde-reprise, 8 000 ticks, retrait des
parcs) et le **bilan transversal des quatorze sessions** sont dans
[`Step142-agent-sessions-bilan.md`](Step142-agent-sessions-bilan.md).

3. **La référence de non-régression du Step140 a bougé.** Le README de
   l'agent annonce encore « age 2 completed at t=780, no milestone pending,
   34 buildings, money 932 ». Mesuré aujourd'hui, à `t=780` l'âge 2 a
   **`food60 40/60` en attente** et `canAdvanceAge=false` ; l'âge 2 ne se
   termine qu'à **`t=900`** (pop 22/22, 51 bâtiments, money 571,
   `milestones pending: none`). La ligne « connue » des cinq résidences
   refusées en `insufficientPlanks` a également disparu : la ligne finit à
   pop 22, sans refus, `EXIT=0`. **La référence acceptée pour le lot 2 est
   donc `t=900`, pas `t=780`** ; consigner l'ancienne valeur dans un test
   ferait échouer une mesure correcte.

---

## 3. Les douze arbitrages à fermer (fiche à cocher)

Chaque ligne porte une recommandation. Le propriétaire peut valider en bloc,
ligne par ligne, ou refuser une recommandation en indiquant l'alternative.

| # | Question | Recommandation | Coût si refusée tardivement |
| --- | --- | --- | --- |
| 1 | Formule de capacité (D2) | admission si réserve de nourriture ≥ 10 ticks de consommation **et** eau couverte **et** logement libre ; une baisse de capacité **suspend** l'admission sans expulser | refonte de `population.ts` et de son test après la phase A |
| 2 | Recherche instantanée ou projet | instantanée pour les âges 1–3 (comportement actuel conservé), projet à durée à partir de l'âge 4 (bibliothèque, puis université) | le format `TechDefinition` change (champ durée, état de recherche) |
| 3 | Recettes par lot ou par tick | **par lot** (entrées/sorties entières, durée en ticks) ; le tick ne fait qu'avancer les lots en cours | deuxième moteur de production à écrire puis jeter |
| 4 | Identifiants technologiques | conserver les huit livrés, les re-sloter, ajouter les nouveaux ; table d'alias pour les sauvegardes | migration d'identifiants non testée, sauvegardes v24 ambiguës |
| 5 | Électricité | **flux** (capacité de puissance), aucune ressource stockable | un stock d'électricité à équilibrer dans chaque recette |
| 6 | Besoins en biens et services | à partir de l'**âge 5**, pas l'âge 3 | surcharge de l'ouverture, ré-équilibrage des trois âges livrés |
| 7 | Marchés | prix **par marché**, 3 marchés au palier 2, 6 au palier 3 | `MarketState` global puis réécrit par marché |
| 8 | Jalon food30 (D3) | latch « armé par le manque » : armé au premier `food < 30`, validé au premier retour ≥ 30 | jalon offert au boot, ou dotation initiale changée (contenu) |
| 9 | Centre | amélioration **manuelle** au coût affiché, jamais automatique à l'âge | couplage âge/centre, impossible à défaire sans migration |
| 10 | Grands bâtiments | plusieurs postes par bâtiment à partir de l'âge 5 | modèle `1 colon = 1 poste` figé dans la sauvegarde |
| 11 | Vagues de livraison | système par système pour les fondations, âge par âge pour le contenu | plan de livraison irréaliste |
| 12 | Contrat `docs/game/00` et `07` | conserver la note datée du Step141 ; réécrire le contrat au moment de la vague 1 seulement | contrat et code qui divergent pendant des mois |

**Sortie attendue.** Douze lignes cochées, datées, et les ADR-018 à ADR-022
passées en `Accepted` (ou refusées avec la raison). C'est tout le lot 1.

---

## 4. Découpage proposé du Step142

Deux lots, séparés par une autorisation explicite. Le lot 1 est documentaire ;
le lot 2 est la plus petite tranche de code qui rend la cible vérifiable.

### Lot 1 — Décisions et gel des identités (documentaire)

| Tâche | Livrable |
| --- | --- |
| 1.1 | tableau §3 rempli et daté dans ce document (ou dans un `Step142-arbitrages.md` si le propriétaire préfère un document dédié) |
| 1.2 | ADR-018…022 : statut mis à jour, avec la décision et son alternative rejetée |
| 1.3 | **gel des identifiants** : liste canonique des `ResourceId`, `TechId`, `BuildingType` et `AgeId` dans `10-technical-architecture.md`, marquée FIGÉE à la date de validation |
| 1.4 | fiche de décision d'une page (`docs/design/civilization/DECISIONS.md`) : les douze lignes, la date, l'effet, le document de référence |
| 1.5 *(option)* | `tools/testing/check-design-counts.mjs` : vérifie que les comptages du dossier correspondent aux tables qu'il contient (12 âges, 80 technos, 46 ressources, 39 recettes, IDs uniques, IDs référencés existants). Aucune dépendance, lecture seule. À autoriser ou refuser explicitement |

**Critère de sortie.** Aucune question du §3 sans réponse datée ; les
identifiants sont figés ; aucune modification hors `docs/` (et `tools/` si 1.5).

### Lot 2 — Phase A minimale (code, après autorisation)

Périmètre volontairement étroit : **les âges 1–3 restent identiques**.

| Tâche | Fichier | Contenu |
| --- | --- | --- |
| 2.1 | `src/content/ages.ts` *(nouveau)* | `AgeDefinition` pour les 12 âges : `id`, `name`, `gates[]`, `next`. Les 9 âges non livrés sont **inactifs** (aucun contenu ne les référence) |
| 2.2 | `src/content/ages.ts` | conditions typées : `tech`, `building`, `population`, `stock`, `housing`, `capacity`, `foodReached` — un type, pas encore d'UI |
| 2.3 | `src/domain/progression/age-gates.ts` *(nouveau)* | évaluateur pur : `evaluateAgeGates(state): GateStatus[]` avec exigence / actuel / reste ; lecture du seul état canonique, aucun calcul parallèle |
| 2.4 | `src/domain/simulation/commands.ts` | borne terminale : `advanceAge` refuse si l'âge suivant n'a pas de définition (**correction T8**), raison explicite `noNextAge` |
| 2.5 | `src/content/progression.ts` | `AGE_NAMES` complété pour les douze âges ; les jalons 1–3 **inchangés** |
| 2.6 | tests | un test par famille de porte ; un test « âge 12 terminal, refus explicite » ; un test « les jalons 1–3 sont inchangés » (comparaison à la table actuelle) |

**Ce que le lot 2 ne fait pas.** Aucune ressource nouvelle, aucun bâtiment
nouveau, aucune recette, aucun changement de `SAVE_VERSION`, aucun changement
de `SHIPPED_TUNING`, aucune modification du panneau au-delà de l'affichage des
portes existantes, aucun âge rendu jouable au-delà de 3.

**Critère d'acceptation.**

1. Les trois âges livrés se terminent exactement comme avant : la ligne
   `tools/agent/scenarios/age3.jsonl` donne toujours **âge 2 complet à
   `t=900`**, transition à l'âge 3 à **`t=1141`**, et les mêmes chiffres à
   `t=1140` (pop 22/22, 51 bâtiments, money 811, `milestones pending: none`).
   Ces valeurs sont mesurées au 2026-12-03 et remplacent le `t=780` du README
   de l'agent, périmé.
2. `advanceAge` depuis l'âge 3 renvoie `{ ok: false, reason: "noNextAge" }` et
   l'état ne bouge pas.
3. Chaque porte de chaque âge est évaluable sans exception ; un âge sans
   définition est refusé, pas silencieusement ignoré. Contrôle direct : la
   commande du §2.1, rejouée, doit répondre `noNextAge` à `t=1141` et laisser
   l'état à `age3`.
4. `SAVE_VERSION` reste 24 ; une sauvegarde existante se charge sans migration.

---

## 5. Séquence de travail recommandée

```text
S0  Le propriétaire coche les 12 lignes (§3)            — décision, pas de code
S1  ADR + gel des identifiants + fiche DECISIONS.md     — lot 1
S2  AgeDefinition 12 âges + évaluateur de portes        — lot 2, aucune UI
S3  Borne advanceAge + tests de non-régression          — lot 2
S4  Mesure : âge 2 atteignable au même tick, 0 test cassé — sortie du Step142
```

S1 peut être livré seul si le propriétaire veut d'abord relire. S2 sans S1 est
un piège : les identifiants non figés rendent les portes fausses.

---

## 6. Vérifications prévues (à exécuter, pas à revendiquer)

`pnpm` est indisponible dans cet environnement (`libatomic.so.1`) ; les
commandes passent par `node` :

| Contrôle | Commande |
| --- | --- |
| typage | `node node_modules/typescript/bin/tsc --noEmit` |
| tests ciblés | `node node_modules/vitest/vitest.mjs run tests/population.test.ts tests/progression.test.ts` |
| suite complète | `node node_modules/vitest/vitest.mjs run` |
| audit de vacuité | `node tools/testing/audit-vacuity.mjs` |
| scénarios | `node tools/agent/check-scenarios.mjs` |
| mutations rapides | `node tools/testing/probe-mutations.mjs --fast` |
| non-régression d'ouverture | harnais Step140 (`tools/agent/play.ts`), même protocole, même graine |
| build | `node node_modules/typescript/bin/tsc -p tsconfig.build.json && node node_modules/vite/bin/vite.js build` |

Toute affirmation de résultat devra citer la commande et sa sortie. Un test
lancé avant la dernière modification ne compte pas.

---

## 7. Risques et parades

| Risque | Impact | Parade |
| --- | --- | --- |
| Décisions prises « en gros » | les portes sont fausses dès la phase B | douze lignes cochées une par une, chacune datée |
| Identifiants non figés | alias, migration, dette | gel explicite en S1, avant tout code |
| Le lot 2 dérive vers « livrer l'âge 4 » | régression du build | critère 1 : même tick d'âge 2 qu'avant ; aucun contenu d'âge 4 |
| Latch food30 refusé | D3 non respecté au boot | décision explicite ; à défaut, baisse de la dotation (contenu) |
| Comptages du dossier non outillés | divergence silencieuse | option 1.5 |
| Volume de contenu (12 âges) | plusieurs années | vagues, aucune date promise |

---

## 8. Ce que ce plan ne fait pas

- Il ne tranche aucun des douze arbitrages.
- Il ne modifie aucun fichier de code, de test, d'outil ou de dépendance.
- Il ne crée aucun contenu de jeu et ne rend aucun âge jouable.
- Il ne planifie ni date, ni engagement de durée.

**RESULT.** Note du Step141 : **16,4 / 20 (B+)** — livrable complet et honnête,
pénalisé par des comptages non outillés, cinq ADR encore `Proposed` et un volume
qui masque les décisions. Prochaine étape proposée : **Step142, lot 1**
(fermeture des douze arbitrages, gel des identifiants, fiche de décision d'une
page) puis **lot 2** (phase A minimale : `AgeDefinition`, évaluateur de portes,
borne terminale `advanceAge`, aucun contenu nouveau, `SAVE_VERSION` inchangée).
