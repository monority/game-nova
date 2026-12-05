# Fiche de décision — fermeture des douze arbitrages

Statut : **À ARBITRER — AUCUNE LIGNE N'EST TRANCHÉE**. Cette fiche ne décide
rien. Elle rassemble en une page les douze questions du
`docs/roadmap/Step142-plan-phase0.md` (§3), avec la recommandation de l'étape
et le document de référence. Le propriétaire coche **OUI** ou **NON** sur chaque
ligne ; une ligne cochée devient une **DÉCISION VALIDÉE** datée.

Date d'ouverture : 2026-12-03. Branche `main`, HEAD `7fbddad`.
Décisions déjà validées et non rouvertes : D1–D11 (voir `README.md` §1).

## Comment cocher

- **OUI** = la recommandation est retenue telle quelle.
- **NON** = la recommandation est refusée ; indiquer l'alternative retenue.
- Une ligne non cochée reste `À ARBITRER` et **bloque** la tâche 2.x qui en
  dépend (colonne « bloque »).

## Les douze lignes

| # | Question | Recommandation en attente de validation | Bloque | Référence |
| --- | --- | --- | --- | --- |
| 1 | Formule de capacité (D2) | ☐ OUI ☐ NON — admission si réserve ≥ 10 ticks de consommation **et** eau couverte **et** logement libre ; une baisse de capacité **suspend** l'admission sans expulser | 2.3, 2.4 | `09-progression-and-milestones.md` |
| 2 | Recherche instantanée ou projet | ☐ OUI ☐ NON — instantanée aux âges 1–3 (comportement actuel), projet à durée à partir de l'âge 4 | 2.1, 2.2 | `03-technology-tree.md` |
| 3 | Recettes par lot ou par tick | ☐ OUI ☐ NON — **par lot** (entrées/sorties entières, durée en ticks) ; le tick avance les lots en cours | 2.2 | `05-production-chains.md` |
| 4 | Identifiants technologiques | ☐ OUI ☐ NON — conserver les huit livrés, les re-sloter, ajouter les nouveaux, table d'alias pour les sauvegardes | 1.3, 2.1 | `03-technology-tree.md` |
| 5 | Électricité | ☐ OUI ☐ NON — **flux** (capacité de puissance), aucune ressource stockable | 2.2 | `04-resources.md` |
| 6 | Besoins en biens et services | ☐ OUI ☐ NON — à partir de l'**âge 5**, pas l'âge 3 | 2.1 | `07-economy-and-trade.md` |
| 7 | Marchés | ☐ OUI ☐ NON — prix **par marché** : 3 marchés au palier 2, 6 au palier 3 | 1.3 | `07-economy-and-trade.md` |
| 8 | Jalon food30 (D3) | ☐ OUI ☐ NON — latch « armé par le manque » : armé au premier `food < 30`, validé au retour ≥ 30 | 2.3 | `09-progression-and-milestones.md` |
| 9 | Centre | ☐ OUI ☐ NON — amélioration **manuelle** au coût affiché, jamais automatique à l'âge | 2.1 | `06-buildings.md` |
| 10 | Grands bâtiments | ☐ OUI ☐ NON — plusieurs postes par bâtiment à partir de l'âge 5 | 2.2 | `08-workforce.md` |
| 11 | Vagues de livraison | ☐ OUI ☐ NON — système par système pour les fondations, âge par âge pour le contenu | 2.1 | `11-roadmap.md` |
| 12 | Contrat `docs/game/00` et `07` | ☐ OUI ☐ NON — conserver la note datée du Step141 ; réécrire le contrat à la vague 1 seulement | — | `docs/game/07-PROGRESSION.md` |

## Effet d'une validation

1. Les lignes cochées **OUI** sont recopiées datées dans
   `docs/roadmap/Step142-plan-phase0.md` §3 (ou dans un
   `Step142-arbitrages.md` si un document dédié est préféré).
2. Les ADR concernés passent de `Proposed` à `Accepted` avec la décision et
   l'alternative rejetée : ADR-018 (registre de ressources), ADR-019 (graphe
   technologique), ADR-020 (allocateur par besoins, principe déjà accepté),
   ADR-021 (marché par paliers), ADR-022 (migration de sauvegarde).
3. Les identifiants (`ResourceId`, `TechId`, `BuildingType`, `AgeId`) sont
   **figés** dans `10-technical-architecture.md` à la date de validation.
4. Rien de tout cela ne touche `src/`, `tests/`, `tools/`, `e2e/`,
   `package.json` ni `pnpm-lock.yaml`.

## Ce que cette fiche n'est pas

- Ce n'est pas une validation : tant qu'une case n'est pas cochée, la
  recommandation reste une **PROPOSITION**.
- Ce n'est pas un plan de contenu : elle ne promet ni date, ni âge jouable.
- Ce n'est pas un substitut aux ADR : elle les résume et les déclenche.
