# ADR-020 — Affectation de la main-d'œuvre par les besoins

## Status

Accepted — **principe validé** par D5 (affectation automatique selon les
besoins réels, nourriture puis eau puis secondaire). L'implémentation et les
seuils sont **proposés**, non livrés.

## Context

L'affectation livrée remplit les postes dans un ordre fixe (fermes, puits,
reste) sans plafonner les postes de survie au besoin. Le Step140 a mesuré
qu'un colon égale un poste, qu'un puits supplémentaire ne produit rien et
qu'une ferme supplémentaire retire un bras au puits. La conséquence est un
sur-effectif invisible et une chaîne industrielle sans bras.

Le propriétaire a validé D5 : l'affectation est automatique, priorise la
nourriture puis l'eau puis les activités secondaires, et évite la
surproduction inutile.

## Decision

Adopter un allocateur **déterministe par demande de secteur** :

1. Calculer la demande de chaque secteur (survie, intrants, transformation,
   services, commerce, recherche, culture) depuis l'état canonique.
2. Plafonner les postes de survie au besoin (D5) ; les postes au-delà restent
   construits et **volontairement non staffés**.
3. Affecter par classe de priorité stricte : survie > intrants critiques >
   transformation > services > commerce/recherche > culture.
4. Utiliser une **hystérésis** (entrée 1,00 / sortie 0,85, maintien 10 ticks,
   urgence immédiate) pour éviter les oscillations.
5. Ordonner les postes par (`y`, `x`, `id`) : aucun aléatoire, aucun ordre
   d'insertion.
6. Écrire sur chaque poste une **raison** de non-affectation (`no-workers`,
   `need-met`, `no-input`, `lower-priority`, etc.), lue par l'UI.

Le nombre de postes par bâtiment peut dépasser 1 pour les grands bâtiments à
partir de l'âge 5, avec le même allocateur.

## Consequences

- Des bras sont libérés pour l'industrie, ce qui est un **changement
  d'équilibre** : le bench self-play est obligatoire avant livraison.
- L'UI gagne un panneau « besoin / staffé / excédent » et une raison par poste.
- L'état d'affectation reste dérivé ; seuls les verrous d'hystérésis sont
  persistés.
- La réserve hydrique existante est conservée comme priorité absolue.
- L'admission D2 peut lire une capacité de main-d'œuvre cohérente.

## Alternatives Considered

- **Statu quo + tooltips** : rejeté par D5 (le sur-effectif reste réel).
- **Priorité dynamique qui retire tout choix au joueur** : rejeté, car le
  joueur doit pouvoir mettre un bâtiment au repos.
- **Productivité variable avec moins de bras** : rejeté, nouvelle courbe et
  nouveau tuning sans preuve.
- **Réserve de travailleurs séparée** : rejeté, seconde catégorie de colons
  redondante avec le staffing.
