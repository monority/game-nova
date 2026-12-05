# ADR-017 — Progression historique en douze âges

## Status

Accepted — **décision propriétaire** (Step141, D11, 2026-12-03). La mise en
œuvre est **proposée**, non commencée. Le build livré reste à trois âges.

## Context

Le build livré a trois âges (*Founding*, *Expansion*, *Prosperity*), huit
technologies et sept ressources. Le Step140 a mesuré que l'âge 2 livré n'ajoute
aucun bâtiment, aucune ressource et aucun système, et que l'âge 4 est accepté
par le domaine sans jalon ni nom. La cible du produit est une progression
historique étendue, dans l'esprit d'Empire Earth, sans devenir un RTS.

Le propriétaire a validé D6 (progression historique complète), D10 (centre
évolutif) et D11 (10 à 12 âges, départ à l'âge de pierre). Le dossier Step141
propose douze âges et des portes multi-dimensionnelles.

## Decision

NOVA cible **douze âges historiques** :

1. Pierre, 2. Néolithique, 3. Bronze, 4. Fer, 5. Antiquité classique,
6. Haut Moyen Âge, 7. Moyen Âge central, 8. Renaissance, 9. Lumières,
10. Industrie, 11. Moderne, 12. Information.

Chaque âge apporte au moins une rupture technologique et une transformation
économique. Le passage d'un âge à l'autre est **déclenché par le joueur** et
conditionné par des **capacités** (technologie, bâtiment, population, stock),
jamais par un compteur abstrait ou un minuteur. L'âge 12 est terminal.

Le centre évolue en **six paliers fonctionnels** couvrant les douze âges, et
non en douze reskins.

## Consequences

- Les données doivent porter 12 définitions d'âge, leurs portes et leurs
  déblocages ; `AGE_MILESTONES` (record 1–3) est remplacé à terme.
- `advanceAge` doit être borné à l'âge 12 (correction T8 du Step140).
- Les sauvegardes doivent migrer sans perte : l'âge reste, les technologies
  restent, les nouveaux champs prennent des défauts.
- Les lignes de référence et le bench doivent être rejoués par âge.
- Le contrat `docs/game/00` et `07` doit être aligné par une note datée, pas
  réécrit silencieusement.
- Le volume de contenu impose des vagues livrables ; aucun âge ne peut être
  « vide » comme l'âge 2 mesuré.

## Alternatives Considered

- **Rester à 3 âges et approfondir** : rejeté par D11.
- **8–10 âges** (vision historique antérieure) : compatible, mais le
  propriétaire a retenu 10–12 ; douze est proposé pour couvrir les ruptures.
- **Progression automatique par date ou par tick** : rejeté (P4, D1 : le
  joueur déclenche).
- **Portes uniquement technologiques** : rejeté, car cela reproduit le défaut
  mesuré (l'âge s'achète avec de l'argent).
