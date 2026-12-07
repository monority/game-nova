# NOVA — Dossier de conception de la civilisation

Statut : **CONCEPTION LIVRÉE — AUCUNE IMPLÉMENTATION**. Ce dossier est le
livrable documentaire du Step141. Il transforme les onze arbitrages validés par
le propriétaire (D1–D11) en une conception de civilisation cohérente, destinée
aux phases de développement suivantes.

Il ne remplace pas le contrat produit : `docs/game/` reste la **direction de
ce qui est livré aujourd'hui** (trois âges, huit technologies, sept ressources).
Ce dossier décrit la **cible historique** validée et l'écart qui la sépare du
build. Tant qu'un système n'est pas implémenté et mesuré, il est **PROPOSITION**
ou **PLANIFIÉ**, jamais « livré ».

Date : 2026-12-03. Branche `main`, HEAD `7fbddad`. Aucun code de gameplay,
aucun test, aucun scénario, aucune sauvegarde, aucun réglage, aucune dépendance
n'a été modifié. Aucun commit, aucun push, aucun changement de branche.

## 1. Ce que le propriétaire a validé (Step141)

Les onze arbitrages du brief sont des **DÉCISIONS VALIDÉES**. Ils contraignent
toute la conception ci-dessous. Les options non retenues ne sont pas rouvertes.

| ID | Décision validée | Conséquence de conception |
| --- | --- | --- |
| D1 | Progression guidée (option C) : des jalons clairs, liberté d'ordre et de manière | les âges ont des portes multi-dimensionnelles, jamais un script |
| D2 | Croissance : liberté de construire + avertissement + admission sur capacité réelle (B) | construction et admission deviennent deux mécanismes distincts |
| D3 | Jalon alimentaire ponctuel : 30 unités atteintes suffisent (A) | aucune durée de maintien n'est exigée |
| D4 | Coût en eau conservé (A), coût et conditions affichés avant construction | l'information devient une condition de conception |
| D5 | Affectation automatique par les besoins réels (E), nourriture puis eau puis secondaire | l'allocateur est un système de premier rang, pas un détail |
| D6 | Progression historique complète, technologies = inventions concrètes | arbre technologique à effets de capacité, pas de bonus plats |
| D7 | Économie progressive (D) : ressources, transformations et métiers par âge | introduction dosée, jamais toute la complexité au début |
| D8 | Commerce simulé complet (D) comme cible, système de présence transitoire | marché par étapes, pas un marché global dès l'âge de pierre |
| D9 | Industrie évolutive (C) : artisanat → ateliers → machines → chaînes | les bâtiments industriels se débloquent par technologie |
| D10 | Centre évolutif (B) : campement → administration → civilisation | six paliers fonctionnels, pas douze reskins |
| D11 | 10 à 12 âges historiques (C), départ à l'âge de pierre | douze âges sont proposés et justifiés |

## 2. Les documents (livrables A–L)

| Livrable | Document | Contenu |
| --- | --- | --- |
| A | [01-vision.md](01-vision.md) | vision, principes, boucle, relations entre systèmes |
| B | [02-chronology.md](02-chronology.md) | les 12 âges, leurs identités et leurs transitions |
| C | [03-technology-tree.md](03-technology-tree.md) | technologies, inventions, prérequis, déblocages |
| D | [04-resources.md](04-resources.md) | catalogue des ressources et de leurs transformations |
| E | [05-production-chains.md](05-production-chains.md) | chaînes, recettes et dépendances |
| F | [06-buildings.md](06-buildings.md) | bâtiments par âge, fonctions, coûts, centre |
| G | [07-economy-and-trade.md](07-economy-and-trade.md) | économie progressive et simulation commerciale |
| H | [08-workforce.md](08-workforce.md) | affectation automatique, priorités, stabilité |
| I | [09-progression-and-milestones.md](09-progression-and-milestones.md) | jalons, portes d'âge, information joueur |
| J | [10-technical-architecture.md](10-technical-architecture.md) | modèles, dépendances, sauvegarde, déterminisme |
| K | [11-roadmap.md](11-roadmap.md) | découpage des phases suivantes et critères |
| L | [docs/adr/](../../adr/README.md) | ADR-017 à ADR-022, décisions validées et choix proposés |

Le rapport de la mission (état du dépôt, vérifications, état Git) est
[`docs/roadmap/Step141-historical-progression-design.md`](../../roadmap/Step141-historical-progression-design.md).

La suite dépend d'une seule action du propriétaire : cocher les douze lignes de
[`DECISIONS.md`](DECISIONS.md). Le plan de l'étape, avec la note du Step141 et
le découpage en deux lots, est
[`docs/roadmap/Step142-plan-phase0.md`](../../roadmap/Step142-plan-phase0.md).

## 3. Vocabulaire de fiabilité

Chaque affirmation importante porte l'une de ces étiquettes.

| Étiquette | Signification |
| --- | --- |
| **FAIT** | vérifié dans le code ou par une mesure au HEAD `7fbddad` |
| **DÉCISION VALIDÉE** | arbitrage explicitement confirmé par le propriétaire (D1–D11) |
| **PROPOSITION** | recommandation de conception, non validée |
| **HYPOTHÈSE** | élément à vérifier par une mesure ou un test |
| **À ARBITRER** | choix qui requiert une validation du propriétaire |

Une proposition n'est jamais écrite comme une décision. Une fonctionnalité
documentée n'est jamais écrite comme implémentée.

## 4. État de départ mesuré (FAIT)

| Élément | Valeur au HEAD | Preuve |
| --- | --- | --- |
| Âges livrés | 3 (`Age of Founding`, `Expansion`, `Prosperity`) | `src/content/progression.ts` |
| Jalons | 4 + 4 + 4, tous requis, transition déclenchée par le joueur | `AGE_MILESTONES` |
| Technologies | 8 livrées, 1 prototype hors catalogue (`wellShafts`) | `src/content/techs.ts` |
| Effets technologiques | 5 familles additives, lues par `techLevel()` | `src/domain/progression/progression.ts` |
| Ressources | 7 : food, water, money, wood, stone, planks, tools | `src/domain/resource/resource.ts` |
| Bâtiments | 10 types, `requiredAge` renseigné (atelier, âge 2) | `src/content/buildings.ts` |
| Chaîne de transformation | une seule : 2 bois → 1 planche (2/tick) | `src/domain/production/transformation.ts` |
| Population | agrégée, admission sur `food > 0` + eau servie + qualité d'air | `src/domain/population/population.ts` |
| Main-d'œuvre | 1 colon = 1 poste, ordre ferme → puits → reste | `src/domain/jobs/jobs.ts` |
| Commerce | plancher de présence par atelier connecté, sans marché | `src/domain/economy/economy.ts` |
| Sauvegarde | `SAVE_VERSION = 26`, migrable depuis 13 | `src/application/persistence/save-format.ts` |
| Tick | fixe, déterministe, phases ordonnées | `src/domain/simulation/tick.ts`, ADR-002 |

Les mesures du début de partie (saturation, première maison, food30, âge 2 en
51 ticks) sont dans le dossier Step140 :
[`Step140-opening-design-arbitrations.md`](../../roadmap/Step140-opening-design-arbitrations.md).
Ce dossier les reprend comme contraintes, sans les re-mesurer.

## 5. Les cinq contraintes de fer

Toute proposition de ce dossier doit les respecter. Elles viennent du contrat
produit et des ADR existants.

1. **Déterminisme** : même graine, même état initial, mêmes commandes ⇒ même
   état. Aucun aléatoire non semé, aucune itération non ordonnée sur des
   collections (ADR-002, P2).
2. **Simulation = source de vérité** : l'UI et le rendu lisent, ils ne
   calculent pas une seconde fois (ADR-001, P1).
3. **Population agrégée, logistique agrégée** : pas d'agent par citoyen, pas de
   véhicule par livraison (ADR-003, ADR-004).
4. **Une seule maison par règle** : un chiffre, un module, une surface. Aucun
   indicateur ne recalcule une loi (P5).
5. **La complexité se paie** : chaque ressource, bâtiment ou technologie doit
   répondre au test de décision (`docs/game/03-DESIGN-RULES.md` §2) et rester
   lisible (P1). Une chaîne longue n'est admise que si elle crée une décision.

## 6. Ce que ce dossier ne fait pas

- Il ne modifie aucune règle du build : le jeu livré reste à trois âges.
- Il ne fixe pas les prix, rendements et seuils définitifs : ils sont
  **provisoires** et devront être mesurés avant livraison.
- Il ne décide pas les formules laissées ouvertes par D2 (capacité soutenable,
  réserves minimales, stabilité, baisse de capacité après admission).
- Il ne crée aucune dépendance externe.
- Il ne planifie pas la guerre, la diplomatie, le multijoueur ni les factions :
  hors périmètre de D1–D11.

## 7. Ordre de lecture conseillé

1. `01-vision.md` pour l'intention et les principes.
2. `02-chronology.md` pour la colonne vertébrale historique.
3. `03-technology-tree.md` puis `04-resources.md` et `05-production-chains.md`
   pour ce que chaque âge ouvre concrètement.
4. `06-buildings.md` pour les objets posés sur la carte.
5. `07-economy-and-trade.md`, `08-workforce.md` et
   `09-progression-and-milestones.md` pour les systèmes transverses.
6. `10-technical-architecture.md` et `11-roadmap.md` pour l'exécution.
7. Les ADR pour les décisions durables et leurs alternatives.
