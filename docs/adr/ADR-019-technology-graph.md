# ADR-019 — Graphe technologique et déblocages de capacité

## Status

Proposed — le principe est validé par D6 (technologies = inventions
concrètes) ; le modèle de données et la durée de recherche restent à arbitrer.

## Context

Le catalogue livré compte huit technologies, chacune avec **un seul effet
additif** lu par `techLevel()` (`farmFood`, `quarryStone`, `workshopCommerce`,
`logisticsRadius`). C'est suffisant pour trois âges, mais pas pour douze : il
faut des prérequis, des inventions qui débloquent des bâtiments et des
recettes, et des technologies qui ne soient pas des pourcentages.

Le Step140 a mesuré que les technologies livrées ne disent pas ce qu'elles
font (T12) et que l'âge 2 ne contient que trois achats.

## Decision

Remplacer le catalogue plat par un **graphe typé** :

```ts
interface TechDefinition {
  id: TechId;
  age: number;
  prerequisites: TechId[];
  materialCost?: Partial<Record<ResourceId, number>>;
  moneyCost: number;
  durationTicks: number;
  requiresBuilding?: BuildingType;
  unlocks: TechUnlock[];
}
```

- `TechUnlock` est une union discriminée : bâtiment, recette, ressource,
  politique, capacité, modificateur.
- L'effet principal est un **déblocage** ; un modificateur numérique n'est
  admis qu'en secondaire.
- Les huit identifiants livrés sont conservés et reçoivent des alias si leur
  place change.
- La recherche peut être **instantanée** (âges 1–3, comme aujourd'hui) ou
  **projet à durée** avec bâtiment de savoir (âges 4+). Ce second point est
  une **proposition** : il transforme la recherche en activité économique.
- Le graphe doit être acyclique et validé au chargement du contenu.

## Consequences

- Le contenu devient plus volumineux mais lisible et testable.
- L'UI peut afficher prérequis, effet, durée et bâtiment requis (T12).
- Une technologie peut être refusée avec une raison (« prérequis manquant »,
  « bâtiment requis »), jamais silencieusement.
- Les sauvegardes conservent leurs technologies ; l'âge minimum peut changer
  sans retirer l'effet.
- Un projet à durée ajoute un état (`research`) à persister et une phase au
  tick.

## Alternatives Considered

- **Garder le catalogue plat et ajouter des entrées** : rejeté, car les
  prérequis et les déblocages deviennent des `if` épars.
- **Arbre strictement linéaire** : rejeté (D1, D6 : plusieurs chemins).
- **Recherche uniquement instantanée** : acceptable pour les âges 1–3, mais ne
  justifie pas les bibliothèques et universités ; le dossier recommande la
  durée à partir de l'âge 4.
- **Points de recherche abstraits** : rejetés, car ils ajoutent une ressource
  sans usage concret et éloignent la recherche de l'économie.
