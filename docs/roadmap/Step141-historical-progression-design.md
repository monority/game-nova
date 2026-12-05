# Step141 — Conception globale de la progression historique et des systèmes de civilisation

Statut : **CONCEPTION LIVRÉE — AUCUNE IMPLÉMENTATION**. Les onze arbitrages
D1–D11 sont des **DÉCISIONS VALIDÉES** par le propriétaire. Le dossier décrit
la cible historique ; le build livré reste à trois âges.

Date : 2026-12-03. Branche `main`, HEAD au départ et à la fin :
`7fbddad docs(roadmap): record steps 116 to 128`.

Aucune règle de gameplay, aucun système de simulation, aucune sauvegarde, aucun
scénario de test, aucun réglage d'équilibrage, aucune dépendance n'a été
modifié. Aucun commit, aucun push, aucun changement de branche, aucun reset.

Dossier : [`docs/design/civilization/README.md`](../design/civilization/README.md).

## 1. État initial du dépôt

| Élément | Valeur constatée | Preuve |
| --- | --- | --- |
| Branche | `main` | `git branch --show-current` |
| HEAD | `7fbddad17d71a8c91bb173e9444c6bb897a8dcb6` | `git rev-parse HEAD` |
| Dernier commit | `docs(roadmap): record steps 116 to 128` | `git log -1` |
| Working tree initial | ` M docs/roadmap/README.md`, `?? docs/roadmap/Step140-gameplay-bilan-confrontation.md`, `?? docs/roadmap/Step140-opening-design-arbitrations.md`, `?? agy-login.html` | `git status --porcelain` |
| Version du jeu | `nova 0.1.0` | `package.json` |
| Version de sauvegarde | `SAVE_VERSION = 24`, migrable depuis 13 | `src/application/persistence/save-format.ts` |
| Roadmap | plate, s'arrête à `Step128-park-distinct-deposit.md` | `ls docs/roadmap/` |
| Step139 / commit `94cbff2` | **absents** | déjà consigné au Step140 |
| `pnpm` | indisponible dans cet environnement (`libatomic.so.1`) | connu, non retesté ici |

**Aucune supposition sur l'état du dépôt.** Les documents Step140 non commités
ont été conservés intacts ; `agy-login.html` n'a pas été touché.

## 2. Documents examinés

| Source | Usage |
| --- | --- |
| `docs/roadmap/Step140-opening-design-arbitrations.md` | D1–D11, mesures, T1–T13 |
| `docs/roadmap/Step140-gameplay-bilan-confrontation.md` | confrontation du bilan du 18/11 |
| `docs/audits/GAMEPLAY-BILAN-2026-11-18.md` | constats historiques |
| `docs/audits/PROJECT-AUDIT-2026-11-27.md` | état du projet |
| `docs/game/00-GAME-DESIGN-CONTRACT.md` | intention, piliers, contraintes |
| `docs/game/01-PRODUCT-VISION.md` | vision, boucle, économie, âges |
| `docs/game/03-DESIGN-RULES.md` | test de décision, budget de complexité |
| `docs/game/04-ARCHITECTURE.md`, `05-SIMULATION.md` | couches, phases, déterminisme |
| `docs/game/07-PROGRESSION.md`, `08-RESOURCES.md` | âges, jalons, technologies, ressources |
| `docs/STATE.md` | état daté (non utilisé comme mesure courante) |
| `docs/DATA-CONTRACTS.md`, `SAVE-FORMAT.md` | commandes, queries, versionnement |
| `docs/adr/ADR-001…007, 015, 016` | décisions d'architecture existantes |
| `docs/roadmap/README.md`, `docs/roadmap/Step0xx` | conventions et précédents |
| `src/content/*.ts` | contenu réel : bâtiments, technos, progression, monde |
| `src/domain/**` | lois : population, jobs, production, économie, tick |
| `src/application/persistence/save-format.ts` | format de sauvegarde |
| `src/app/ui/**` | surfaces d'information (lecture seule) |
| `tests/`, `tools/agent/` | harnais et garde-fous (lecture seule) |

## 3. Arbitrages Step140 intégrés

| ID | Décision validée | Traduction dans le dossier |
| --- | --- | --- |
| D1 | Progression guidée, liberté d'ordre | portes multi-dimensionnelles, objectifs doux séparés |
| D2 | Liberté de construire + avertissement + admission sur capacité | doc 08 §7, doc 09 §5 et §11 |
| D3 | Jalon alimentaire ponctuel (30) | doc 09 §5, latch proposé sans durée |
| D4 | Coût en eau conservé et affiché | doc 06 (coûts), doc 09 §11 |
| D5 | Affectation automatique par besoins réels | doc 08 complet, ADR-020 |
| D6 | Progression historique, inventions concrètes | doc 02, doc 03, ADR-019 |
| D7 | Économie progressive | doc 04 (apparition par âge), doc 07 §2 |
| D8 | Commerce simulé comme cible | doc 07 §5–6, ADR-021 |
| D9 | Industrie évolutive | doc 05, doc 06 |
| D10 | Centre évolutif | doc 06 §4 |
| D11 | 10 à 12 âges | doc 02 (douze âges), ADR-017 |

Aucune option non retenue n'est rouverte. Les points laissés ouverts par D2
(formule, réserves, stabilité, baisse après admission) sont marqués
**À ARBITRER** et non tranchés.

## 4. Documents créés

| Document | Livrable | Lignes |
| --- | --- | --- |
| `docs/design/civilization/README.md` | index A–L, vocabulaire, contraintes | 133 |
| `01-vision.md` | A — vision générale | 239 |
| `02-chronology.md` | B — chronologie des 12 âges | 522 |
| `03-technology-tree.md` | C — arbre technologique | 360 |
| `04-resources.md` | D — catalogue des ressources | 232 |
| `05-production-chains.md` | E — chaînes de production | 249 |
| `06-buildings.md` | F — bâtiments et centre | 250 |
| `07-economy-and-trade.md` | G — économie et commerce | 267 |
| `08-workforce.md` | H — main-d'œuvre | 242 |
| `09-progression-and-milestones.md` | I — progression et jalons | 240 |
| `10-technical-architecture.md` | J — architecture technique | 372 |
| `11-roadmap.md` | K — roadmap de développement | 316 |
| `docs/adr/ADR-017…022` | L — six ADR | 57–67 chacun |
| `docs/roadmap/Step141-historical-progression-design.md` | rapport de mission | ce document |

## 5. Documents modifiés

| Document | Modification |
| --- | --- |
| `docs/adr/README.md` | index des ADR-017 à ADR-022 |
| `docs/roadmap/README.md` | ligne d'index Step141 |
| `docs/game/07-PROGRESSION.md` | note datée : cible 12 âges, le document reste la description du build à 3 âges |
| `docs/game/08-RESOURCES.md` | note datée : cible commerce par paliers, rien n'est implémenté |

Aucun document existant n'a été supprimé, écrasé ou réorganisé.

## 6. Chronologie proposée

Douze âges : Pierre, Néolithique, Bronze, Fer, Antiquité classique, Haut Moyen
Âge, Moyen Âge central, Renaissance, Lumières, Industrie, Moderne, Information.
Chaque âge est défini par une **rupture de production**, pas par une date :
sédentarisation, métallurgie, organisation écrite, infrastructure de masse,
féodalité agraire, savoir institutionnel, science quantitative, énergie
fossile, réseaux électriques puis numériques.

Les portes combinent technologie + bâtiment + population + stock. Exemple :
`agriculture` + 8 bâtiments + population 12 + nourriture 30 pour l'âge 2. Les
valeurs sont provisoires ; la structure est la décision.

Détail : [`02-chronology.md`](../design/civilization/02-chronology.md).

## 7. Structure technologique proposée

80 technologies réparties sur les douze âges, avec identifiant stable, âge,
prérequis technologiques, prérequis matériels, coût, durée, invention,
déblocage et effet de gameplay. Les effets sont des **déblocages** (bâtiment,
recette, ressource, politique, capacité) ; les modificateurs numériques sont
secondaires.

Les huit identifiants livrés sont conservés (`cropRotation`, `masonry`,
`tradeRoutes`, `irrigation`, `deepMining`, `wheelbarrow`, `cobbledRoads`,
`winterWheat`) ; `wellShafts` reste hors catalogue. Le graphe est acyclique et
à dépendances multiples.

Détail : [`03-technology-tree.md`](../design/civilization/03-technology-tree.md).

## 8. Ressources et chaînes conçues

46 ressources stockables (dont les 7 livrées) plus l'électricité comme flux,
introduites par âge : 8 à l'âge 1, puis 1 à 12 par âge, jamais toutes ensemble. Catégories : alimentation, matières
premières, intermédiaires, produits finis, énergie, stratégique, luxe,
recyclage, monnaie.

Une quarantaine de recettes par lot (entrées/sorties entières, durée en ticks) :
bois → planches → outils ; argile → poterie/briques ; laine → tissu ; cuivre +
étain → bronze ; minerai + charbon → fer → acier ; grain → farine → pain ;
sel → conserves ; sable → verre ; calcaire → béton ; papier → livres ; chimie →
engrais ; acier + outils → machines ; sable + cuivre → électronique ; déchets →
matières recyclées.

Détail : [`04-resources.md`](../design/civilization/04-resources.md) et
[`05-production-chains.md`](../design/civilization/05-production-chains.md).

## 9. Architecture économique et commerciale

Trois couches : physique (production, stocks, transport), marché (offre,
demande, prix), finances publiques (taxes, dépenses, entretien). L'économie
ajoute une source et un puits par âge.

Le commerce est simulé en cinq paliers : troc (âges 1–2), marché local (3–4),
marchés régionaux (5–7), marchés connectés (8–10), marché global (11–12). Prix
en centi-pièces, mis à jour tous les 5 ticks, bornés à ×0,5–×2 de la référence,
sans aléatoire ni agent marchand. Le transport est une capacité agrégée.

Détail : [`07-economy-and-trade.md`](../design/civilization/07-economy-and-trade.md).

## 10. Architecture technique envisagée

- Registre de ressources typé (`ResourceId`, `ResourceStock` étendu).
- `BuildingDefinition` enrichi (âge, technos, secteur, recettes, upgrade).
- `TechDefinition` avec prérequis, matériaux, durée et déblocages typés.
- `AgeDefinition` + conditions de porte typées.
- `RecipeDefinition` + moteur de recettes par lot.
- `MarketState` canonique, demande/offre dérivées.
- Allocateur par secteur avec hystérésis et raisons.
- Sauvegarde v25, migration additive depuis v24, alias d'identifiants.
- Phases de tick nouvelles inertes quand leur système est absent.
- Déterminisme : entiers, ordre total, aucun aléatoire, aucune horloge murale.
- Budget : tick < 2 ms à 200 bâtiments ; mesure avant optimisation.

Détail : [`10-technical-architecture.md`](../design/civilization/10-technical-architecture.md).

## 11. Risques et dépendances

| Risque | Impact | Parade |
| --- | --- | --- |
| Volume de contenu (12 âges) | plusieurs années de travail | vagues livrables, aucune promesse de date |
| Migration de sauvegarde | parties cassées | migration additive testée, aucune perte |
| Dérive de scope | ajout hors D1–D11 | test de décision, refus documenté |
| Équilibrage | âges infaisables | lignes de référence par âge, bench |
| Lisibilité | UI surchargée | vues par catégorie, raisons, filtres |
| Performance | tick lent | budget, mesure, pas d'optimisation prématurée |
| Historique | incohérences | identités technologiques, pas dates |
| Contrat contradictoire | docs/game dit 3 âges | note datée, pas de réécriture silencieuse |

Dépendances : les ressources dépendent des identifiants ; les recettes des
ressources ; les bâtiments des technologies et des recettes ; le commerce des
ressources et du transport ; la main-d'œuvre des bâtiments ; les jalons de tous
les précédents.

## 12. Points encore à arbitrer

1. **D2** : formule exacte de capacité soutenable, réserves minimales, stabilité,
   comportement en cas de baisse de capacité après admission.
2. **Recherche** : instantanée (build) ou projet à durée avec bâtiment de
   savoir à partir de l'âge 4 ?
3. **Recettes** : par lot (recommandé) ou par tick ?
4. **Identifiants** : conserver les huit technologies en les re-slotant, ou
   créer de nouveaux identifiants avec alias ?
5. **Électricité** : flux (recommandé) ou ressource stockable ?
6. **Besoins** : biens et services dès l'âge 3 ou l'âge 5 ?
7. **Marchés** : trois au départ, six au maximum ? Prix par marché (recommandé)
   ou global ?
8. **food30** : latch « armé par le manque » (recommandé) ou dotation initiale
   sous 30 ?
9. **Centre** : amélioration manuelle (recommandé) ou automatique à l'âge ?
10. **Grands bâtiments** : plusieurs postes de travail dès l'âge 5 ?
11. **Vagues** : livraison système par système pour les fondations, puis âge
    par âge pour le contenu (recommandé) ?
12. **Alignement du contrat** : faut-il modifier `docs/game/00` et `07` pour
    dire « cible 12 âges », ou seulement ajouter une note datée ?

## 13. Décisions recommandées

1. **Valider la structure des portes** (technologie + bâtiment + population +
   stock), les valeurs restant calibrivables.
2. **Valider le registre de ressources typé** et la migration additive v25.
3. **Valider la recherche-projet à partir de l'âge 4**, avec bibliothèque puis
   université.
4. **Valider les recettes par lot** pour les transformations.
5. **Valider l'allocateur par secteur** avec hystérésis et raisons.
6. **Valider le commerce par paliers**, avec prix par marché et transport
   agrégé.
7. **Valider le latch food30** comme lecture fidèle de D3.
8. **Valider les six paliers du centre**, pas douze.
9. **Conserver les huit identifiants technologiques** et les re-sloter.
10. **Commencer par la phase 0** (arbitrages) puis la phase A (données d'âges),
    sans toucher au gameplay livré.

## 14. Roadmap proposée

| Phase | Contenu | Dépend de | Critère de sortie |
| --- | --- | --- | --- |
| 0 | arbitrages, alignement documentaire | — | aucune question bloquante |
| A | chronologie, `AgeDefinition`, panneau | 0 | âges 1–3 inchangés, portes lisibles |
| B | graphe technologique | A | 8 technos existantes intactes, graphe acyclique |
| C | ressources et recettes | B | chaîne de référence identique ou meilleure |
| D | bâtiments et centre | B, C | un bâtiment signature par âge |
| E | économie et commerce | C | marché inerte avant l'âge 3, bornes respectées |
| F | main-d'œuvre et besoins | C | 1 000 ticks sans oscillation |
| G | jalons et progression | B, D | food30 non offert au boot, aucun âge > 12 |
| H | intégration et équilibrage | A–G | chaque âge atteignable, tick < 2 ms |
| I | validation globale | H | 12 scénarios, rejeu, migration |

Aucune phase ne démarre avant ses fondations. Aucune vague de contenu ne
dépasse les âges 1–3 avant validation.

Détail : [`11-roadmap.md`](../design/civilization/11-roadmap.md).

## 15. Vérifications documentaires effectuées

| Vérification | Résultat |
| --- | --- |
| Liens relatifs du dossier | vérifiés (fichiers cibles existants) |
| Index A–L | chaque livrable pointe vers un document |
| Cohérence des âges | 12 fiches, 12 portes, IDs identiques entre docs 02, 03, 06, 09 |
| Cohérence des technologies | 80 entrées, prérequis cités existants |
| Cohérence des ressources | 46 entrées stockables (+ électricité flux), IDs cités par les recettes existants |
| Cohérence des bâtiments | 9 bâtiments livrés conservés, ajouts par âge |
| `git diff --stat -- src tests tools e2e package.json pnpm-lock.yaml` | **vide** |
| Tests applicatifs | **non lancés** — étape documentaire, aucun code modifié |
| Build | **non lancé** |
| Navigateur | **non lancé** — aucune vérification visuelle revendiquée |

## 16. État Git final

| Fichier | État |
| --- | --- |
| `docs/design/civilization/**` | **créé**, non suivi |
| `docs/adr/ADR-017…022` | **créé**, non suivi |
| `docs/adr/README.md` | **modifié** (index ADR-017…022) |
| `docs/roadmap/Step141-historical-progression-design.md` | **créé**, non suivi |
| `docs/roadmap/README.md` | **modifié** (ligne Step141) |
| `docs/game/07-PROGRESSION.md` | **modifié** (note datée, 9 lignes) |
| `docs/game/08-RESOURCES.md` | **modifié** (note datée, 7 lignes) |
| `docs/roadmap/Step140-*.md` | non suivis, **non touchés** |
| `agy-login.html` | non suivi, **non touché** |
| `src/`, `tests/`, `tools/`, `e2e/`, `package.json`, `pnpm-lock.yaml` | **inchangés** |

Aucun commit, aucun push, aucun reset, aucun changement de branche.

## 17. Confirmation

**Aucun code de gameplay n'a été modifié.** Aucun système de simulation, aucune
sauvegarde, aucun scénario de test, aucun réglage d'équilibrage, aucune
dépendance n'a été touché. Ce step est **documentaire uniquement**.

Les chiffres, coûts, rendements et seuils du dossier sont des **propositions
de conception**, pas des mesures ni des fonctionnalités livrées. Le build reste
à trois âges, huit technologies et sept ressources jusqu'à implémentation et
validation des phases suivantes.

**RESULT.** Dossier de conception complet (A–L) pour une civilisation de douze
âges : chronologie, arbre de 80 technologies, 46 ressources, une quarantaine de
chaînes, environ 70 bâtiments, six paliers de centre, économie et
commerce par paliers, allocateur de main-d'œuvre, portes d'âge, architecture
technique et roadmap en neuf phases (A–I) précédée d'une phase 0. Onze arbitrages validés intégrés ; douze
points restent explicitement à arbitrer ; aucune implémentation commencée.
