# ADR-022 — Migration de sauvegarde vers la progression historique

## Status

Proposed — choix technique du Step141, à valider avant la phase A.

## Context

La sauvegarde est en version 24, migrable depuis 13 (ADR-006). Elle contient
l'âge, les technologies, les ressources à sept clés, les bâtiments, les routes,
la population et l'état des systèmes. La cible ajoute :

- jusqu'à 12 âges et des portes multi-dimensionnelles ;
- une quarantaine de ressources ;
- des marchés (prix, stocks) ;
- des projets de recherche ;
- des verrous d'affectation ;
- un palier de centre et un latch alimentaire.

Une migration destructive ou un renommage silencieux casserait les parties
existantes. Le contrat exige une migration explicite et testée.

## Decision

Passer à `SAVE_VERSION = 25` avec une migration **additive** :

1. Lire la sauvegarde v24.
2. Ajouter les clés de ressources manquantes à `0`.
3. Conserver l'âge (1–3) et les technologies ; appliquer une table d'alias
   pour les identifiants déplacés.
4. Déduire le palier du centre de l'âge.
5. Initialiser les marchés au palier de l'âge, avec les prix de référence.
6. Initialiser `allocationHold` à 0 et `milestoneLatch` à `false`.
7. Ne détruire aucune ressource, aucun bâtiment, aucune technologie.
8. Écrire la version 25.

Règles :

- Un champ inconnu est conservé ou ignoré explicitement, jamais écrasé.
- Aucun identifiant existant n'est supprimé ; un renommage passe par un alias.
- La migration est couverte par un test de fixture v24 réelle.
- Une sauvegarde en âge 3 reste jouable ; elle n'est pas forcée à l'âge 12.

## Consequences

- Les anciennes parties restent jouables, avec les nouveaux systèmes à leur
  palier de départ.
- Le format grossit (ressources, marchés) ; la taille reste de l'ordre de
  quelques dizaines de Ko.
- Les tests de sauvegarde et de rejeu deviennent bloquants pour toute évolution
  du modèle.
- Les alias ajoutent une indirection limitée dans le temps ; ils peuvent être
  retirés après une version majeure, avec une nouvelle migration.

## Alternatives Considered

- **Repartir de zéro (sauvegardes invalides)** : rejeté, car le contrat promet
  la continuité et le propriétaire n'a pas autorisé la perte.
- **Migrer implicitement à la lecture** : rejeté, car deux formats coexistent
  sans version visible.
- **Conserver les anciens identifiants comme seuls identifiants** : rejeté,
  car le contenu historique a besoin de noms lisibles et stables.
- **Une migration par âge** : rejeté, car l'âge est une donnée, pas un format.
