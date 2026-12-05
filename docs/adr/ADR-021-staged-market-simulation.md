# ADR-021 — Simulation commerciale par paliers

## Status

Proposed — la **cible** est validée par D8 (commerce simulé complet), mais le
modèle de prix, le nombre de marchés et le calendrier restent à arbitrer.

## Context

Le build livré n'a plus de marché depuis le Step065. Le commerce actuel est un
plancher de présence par atelier connecté (`COMMERCE_PER_CONNECTED_WORKSHOP_PER_TICK = 2`),
indépendant du staffing et de la production. Le Step140 a mesuré que ce
plancher porte l'ouverture (+4/tick avec deux ateliers vides) et que le seul
terme couplé est +1 par planche produite.

Le propriétaire a validé D8 : la cible est une simulation commerciale complète
(offre, demande, prix dynamiques, stocks, marchés, échanges, spécialisations),
compréhensible et lisible. Le système de présence peut servir de mécanisme
transitoire.

## Decision

Introduire le commerce en **cinq paliers (0 à 4)**, alignés sur les âges :

| Palier | Âges | Mécanisme |
| --- | --- | --- |
| 0 | 1–2 | troc local, prix fixes, aucun marché |
| 1 | 3–4 | marché local, prix fixes, stocks limités |
| 2 | 5–7 | marchés régionaux, offre/demande, transport |
| 3 | 8–10 | banque, crédit, information, marchés connectés |
| 4 | 11–12 | marché global, prix en temps réel, conteneurs |

Modèle de prix : état canonique par marché et par bien, prix en
**centi-pièces**, mise à jour tous les **5 ticks**, pression offre/demande
bornée, prix borné à ×0,5–×2 de la référence. Aucun aléatoire, aucun agent
marchand : la capacité de transport est agrégée.

L'état (`MarketState`) est persisté ; la demande et l'offre sont dérivées.

## Consequences

- Le commerce ne crée aucune ressource : il déplace des biens produits.
- Chaque prix doit afficher sa référence, sa tendance et sa raison.
- Le transport est une capacité (routes, ports, trains, camions, avions), pas
  un agent.
- Le marché est inerte avant l'âge 3 : les lignes de référence des âges 1–2 ne
  changent pas.
- La performance doit rester négligeable (45 biens × 6 marchés / 5 ticks) et
  être mesurée.
- Le commerce de présence doit être soit conservé explicitement comme fiction,
  soit retiré par une décision datée.

## Alternatives Considered

- **Prix global unique** : rejeté, car il supprime la spécialisation et le
  transport.
- **Marché dès l'âge de pierre** : rejeté (D7, D8 : complexité progressive).
- **Agents marchands (PNJ)** : rejeté (ADR-003, population et logistique
  agrégées).
- **Prix flottants avec aléatoire** : rejeté (P2, déterminisme).
- **Marché simulé par script d'offre/demande externe** : rejeté, car il crée
  une seconde source de vérité.
