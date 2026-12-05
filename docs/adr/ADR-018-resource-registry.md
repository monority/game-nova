# ADR-018 — Registre de ressources typé

## Status

Proposed — choix technique du Step141, non validé par le propriétaire.

## Context

`ResourceStock` est aujourd'hui un objet plat à sept clés (`food`, `water`,
`money`, `wood`, `stone`, `planks`, `tools`), et chaque ressource a ses
fonctions `addX` / `deductX`. La cible historique introduit une quarantaine de
ressources par âge. Copier le motif « une fonction par ressource » produirait
des centaines de fonctions et des oublis.

Le contrat exige des identifiants stables, un état sérialisable, la
déterminisme et une migration sans perte.

## Decision

Introduire un **registre de ressources** déclaratif dans
`src/content/resources.ts` :

```ts
export const RESOURCE_DEFINITIONS = {
  food:  { name: "Food",  category: "food",  age: 1, storage: "perishable" },
  grain: { name: "Grain", category: "food",  age: 2, storage: "perishable" },
  // ...
} as const;

export type ResourceId = keyof typeof RESOURCE_DEFINITIONS;
export type ResourceStock = { [K in ResourceId]: number };
```

- Les sept clés existantes sont conservées.
- Les nouvelles clés sont ajoutées avec `0` à la migration.
- L'électricité n'est pas une ressource stockée : c'est une capacité calculée
  (`powerCapacity`, `powerDemand`).
- Les opérations génériques (`addResource`, `deductResource`) remplacent
  progressivement les fonctions par ressource, sans big-bang.
- Chaque ressource déclare catégorie, âge, stockage, usages et valeur de
  référence commerciale.

## Consequences

- Une seule source pour les identifiants et les catégories.
- L'UI peut générer les vues par catégorie sans liste codée en dur.
- La sauvegarde grossit d'environ 40 clés ; la migration doit être testée.
- Les fonctions existantes restent tant que les appelants n'ont pas migré.
- Un identifiant renommé exige un alias de lecture, jamais une suppression.

## Alternatives Considered

- **Un `Record<string, number>` non typé** : rejeté, car il perd la sécurité de
  compilation et autorise les fautes de frappe silencieuses.
- **Une classe `Resource` avec comportement** : rejetée (abstraction
  prématurée, sérialisation plus complexe).
- **Garder les fonctions par ressource** : rejeté pour 40 ressources
  (duplication, oublis).
- **Ressources en tableaux indexés** : rejeté, car les sauvegardes et les
  journaux deviennent illisibles.
