# 11 — Roadmap de développement proposée

Statut : **PROPOSITION**. Aucune phase n'est commencée. Ce document décrit
l'ordre de travail, les dépendances et les critères d'acceptation. Il ne
planifie ni dates, ni engagements : le rythme dépend des mesures.

## 1. Principe de découpage

Le découpage suit les **dépendances réelles**, pas l'ordre de lecture du
dossier :

1. **Fondations** : identifiants, registres, sauvegarde, déterminisme.
2. **Contenu historique** : âges, technologies, ressources, bâtiments.
3. **Systèmes transverses** : économie, commerce, main-d'œuvre, jalons.
4. **Intégration** : contenu + systèmes, équilibrage, validation.

Une phase ne commence pas avant que ses fondations soient livrées et testées.
Aucune phase ne livre « tous les âges » : chaque vague est un incrément
jouable.

## 2. Vue d'ensemble

```text
Phase 0  Arbitrages et alignement documentaire
   │
Phase A  Chronologie et définitions d'âges
   │
   ├── Phase B  Modèle technologique et inventions
   │        │
   │        ├── Phase C  Ressources et chaînes
   │        │        ├── Phase D  Bâtiments et centre
   │        │        ├── Phase E  Économie et commerce
   │        │        └── Phase F  Main-d'œuvre et besoins
   │        │
   │        └── Phase G  Jalons et progression guidée
   │
Phase H  Intégration progressive et équilibrage
   │
Phase I  Validation globale et tests de progression
```

## 3. Phase 0 — Arbitrages et alignement (préalable)

**Objectif.** Fermer les questions laissées ouvertes par D2, D5, D8 et le
présent dossier avant d'écrire du code.

**Livrables.**

- Formule de capacité d'admission (D2) : capacité soutenable, réserves,
  stabilité, baisse après admission.
- Modèle de recherche : instantané ou projet à durée.
- Décision sur les recettes par lot vs par tick.
- Décision sur les identifiants historiques (conservation/alias).
- Mise à jour datée de `docs/game/07-PROGRESSION.md` et
  `docs/game/08-RESOURCES.md` pour pointer vers la cible Step141, sans
  réécrire le contrat livré.
- Validation des ADR-017 à ADR-022 (statut Accepted/Proposed).

**Critère de sortie.** Aucune question bloquante pour la phase A. Les décisions
sont datées et séparées des propositions.

## 4. Phase A — Chronologie et définitions d'âges

**Objectif.** Transformer la chronologie en données (`AgeDefinition`) sans
encore changer le gameplay.

**Travaux.**

- `src/content/ages.ts` : 12 définitions, portes, objectifs doux, paliers de
  centre et de marché.
- Évaluation des portes depuis l'état canonique (module
  `domain/progression/ages.ts`).
- Affichage du panneau : exigence / actuel / reste.
- Borne `advanceAge` à l'âge 12 (correction T8).
- Tests : chaque âge a des portes évaluables ; un âge sans définition est
  refusé.

**Critère d'acceptation.**

- Les 3 âges livrés restent jouables avec leurs jalons actuels (aucune
  régression).
- Le panneau affiche les nouvelles portes pour les âges 1–3.
- Aucune migration de sauvegarde n'est encore nécessaire.

**Risque.** Confondre « définir les âges » et « livrer les âges ». La phase A
ne livre que les âges 1–3 ; les autres sont des données inactives.

## 5. Phase B — Modèle technologique et inventions

**Objectif.** Passer d'un catalogue plat à un graphe typé, sans perdre les
effets existants.

**Travaux.**

- `TechDefinition` étendu : prérequis, matériaux, durée, déblocages.
- Table d'alias des 8 identifiants livrés.
- Validation des prérequis à la recherche (refus explicite).
- Affichage : effet, prérequis, durée, bâtiment requis.
- Tests : graphe acyclique, chaque techno a un déblocage, les 8 effets
  existants restent identiques.

**Critère.**

- Les 8 technologies livrées fonctionnent comme avant.
- Le nouveau graphe est lisible et sans cycle.
- Aucune technologie n'est achetable hors de son âge.

## 6. Phase C — Ressources et chaînes

**Objectif.** Introduire les ressources et les recettes par vagues, en
commençant par la chaîne de référence.

**Travaux.**

- `ResourceStock` étendu, clés nouvelles à 0, migration v25.
- `RecipeDefinition` et moteur de recettes (lot, entiers, états).
- Vague 1 : bois → planches → outils (chaîne existante, généralisée).
- Vague 2 : argile → poterie/briques ; laine → tissu ; cuivre + étain →
  bronze.
- Vague 3 : grain → farine → pain ; sel → conserves ; fer → acier.
- Vague 4 : chimie, engrais, machines, électronique, recyclage.
- Tests : conservation, pas de recette sans usage, pas d'intrant négatif.

**Critère.**

- La chaîne de référence est identique ou meilleure qu'aujourd'hui (mesure).
- Aucune ressource n'est produite sans bâtiment ni consommée sans usage.
- La migration v24 → v25 ne perd rien.

**Risque.** La vague 2 introduit dix ressources d'un coup. La phase doit les
étager dans l'âge (doc 04 §4.1).

## 7. Phase D — Bâtiments et centre

**Objectif.** Rendre les bâtiments dépendants de l'âge et de la technologie,
et faire évoluer le centre.

**Travaux.**

- `requiredAge` et `requiredTechs` renseignés et validés à la pose.
- Nouveaux bâtiments par vague, avec coûts, recettes, secteurs.
- Paliers du centre (6), coût et effet.
- Reconvertion/amélioration d'un bâtiment ancien (au moins une par âge).
- Tests : bâtiment refusé hors âge, centre sans perte de capacité, upgrade
  conservé.

**Critère.**

- Chaque âge a au moins un bâtiment signature.
- Aucun bâtiment n'est un doublon d'un autre.
- L'ouverture livrée reste identique tant que les nouveaux bâtiments sont
  inactifs.

## 8. Phase E — Économie et commerce

**Objectif.** Introduire le marché par paliers, sans casser l'économie
existante.

**Travaux.**

- `MarketState` canonique, prix en centi-pièces.
- Palier 0 (troc) : aucun changement de règle, textes seulement.
- Palier 1 (marché local) : prix fixes, stocks, ventes/achats.
- Palier 2 (régional) : offre/demande, transport, 3 marchés.
- Palier 3 (connecté) : banque, information, 6 marchés.
- Palier 4 (global) : temps réel, conteneurs.
- Tests : bornes de prix, déterminisme, pas d'arbitrage infini, performance.

**Critère.**

- Le marché ne crée aucune ressource.
- Chaque prix affiche sa raison et sa tendance.
- Le tick reste sous le budget de performance.
- Le commerce de présence est soit conservé explicitement, soit retiré avec
  une décision datée.

## 9. Phase F — Main-d'œuvre et besoins

**Objectif.** Remplacer l'affectation gloutonne par une affectation par
besoin, stable et explicable (D5).

**Travaux.**

- Demande par secteur (survie, intrants, services, commerce, recherche).
- Plafond au besoin, réserve de survie.
- Hystérésis et verrous (10 ticks, urgence immédiate).
- Raisons par poste (`need-met`, `no-input`, etc.).
- Panneau : besoin, excédent, bras libres.
- Lien avec D2 : capacité de main-d'œuvre pour l'admission.
- Tests : 1 000 ticks sans oscillation, famine interdite par priorité.

**Critère.**

- Aucune famine causée par l'affectation.
- Moins de 5 réaffectations par secteur sur 1 000 ticks stables.
- Chaque poste vide a une raison affichée.
- Les lignes de référence ne régressent pas (bench 183 parties).

**Risque.** Changement d'équilibre : le bench est obligatoire avant de toucher
`SHIPPED_TUNING`.

## 10. Phase G — Jalons et progression guidée

**Objectif.** Livrer les portes multi-dimensionnelles, le panneau et le latch
food30.

**Travaux.**

- Conditions typées (`tech`, `building`, `population`, `stock`, `capacity`,
  `foodReached`).
- Panneau : portes, objectifs doux, indicateurs.
- Bouton d'avance avec refus explicite.
- Latch food30 (armé par le manque, D3).
- Avertissement de capacité D2 (sans blocage de construction).
- Tests : chaque porte atteignable, aucun âge > 12, aucun âge offert au boot.

**Critère.**

- Un joueur peut nommer ce qui lui manque.
- Aucune construction n'est bloquée par un jalon.
- L'âge 2 n'est plus atteignable en 51 ticks par un simple achat de technos
  (mesure de non-régression du Step140).

## 11. Phase H — Intégration et équilibrage

**Objectif.** Faire coexister tous les systèmes sur les âges 1–6, puis 7–12.

**Travaux.**

- Vagues de contenu : 1–3 (conservé), 4–6, 7–9, 10–12.
- Calibrage des coûts, rendements, populations, seuils.
- Lignes de référence par âge.
- Bench self-play (183 parties ou équivalent) avant tout changement de tuning.
- Mesure de performance à 200 bâtiments.
- Tests de sauvegarde et de rejeu.

**Critère.**

- Chaque âge est atteignable sur au moins une ligne de référence.
- Aucune ressource, recette ou bâtiment n'est inutilisé.
- Aucune régression mesurée sur les trois âges livrés.
- Le tick reste sous 2 ms à 200 bâtiments.

## 12. Phase I — Validation globale

**Objectif.** Prouver que la progression est cohérente, déterministe et
maintenable.

**Travaux.**

- Scénarios 1–12 du brief (démarrage, survie, expansion, invention,
  infrastructure, chaîne, commerce, spécialisation, passage d'âge, pénurie,
  récupération, plusieurs âges).
- Tests de rejeu et de migration.
- Revue de lisibilité (test humain).
- Documentation finale et ADR.

**Critère.**

- Les 12 scénarios passent ou sont documentés comme impossibles avec justification.
- Aucun état de blocage muet.
- Aucune sauvegarde cassée.
- Le dossier et le code disent la même chose.

## 13. Ordre recommandé des vagues de contenu

| Vague | Âges | Contenu | Pourquoi |
| --- | --- | --- | --- |
| 1 | 1–3 | chaîne de référence, marché local, jalons | conserve le build, prouve les fondations |
| 2 | 4–6 | fer, routes, antiquité, manoir | première extension historique |
| 3 | 7–9 | université, banque, science, vapeur | bascule savoir/industrie |
| 4 | 10–12 | rail, électricité, pétrole, numérique | masse et réseaux |

Chaque vague est **jouable et mesurable** avant la suivante. Aucune vague ne
commence sans que la précédente ait ses tests et ses mesures.

## 14. Ce qui peut être parallélisé

- B et C peuvent avancer ensemble si les identifiants sont figés.
- E et F peuvent avancer ensemble si la demande est partagée.
- G peut avancer dès que B et D ont leurs conditions.
- H ne peut pas être parallélisée avec E/F : elle mesure leur interaction.

## 15. Ce qui ne doit pas être fait

- Tout développer simultanément.
- Livrer un âge sans contenu signature.
- Changer les prix et les rendements sans bench.
- Ajouter une ressource sans usage.
- Migrer une sauvegarde sans test.
- Optimiser sans mesure.
- Écrire un second moteur de production ou de commerce.

## 16. Risques de planning

| Risque | Impact | Parade |
| --- | --- | --- |
| Volume de contenu | 12 âges très longs | vagues, contenu réutilisable |
| Dérive de scope | ajout de systèmes hors D1–D11 | test de décision, refus documenté |
| Équilibrage | âges infaisables | lignes de référence par âge |
| Sauvegardes | joueurs bloqués | migration testée, aucune perte |
| Performance | tick lent | budget, mesure, pas d'optimisation prématurée |
| Lisibilité | UI surchargée | vues par catégorie, raisons, filtres |
| Historique | incohérences | identités, pas dates |

## 17. Points à arbitrer

- **Q1.** Les vagues doivent-elles être livrées **âge par âge** ou **système
  par système** ? Le dossier recommande système par système pour les
  fondations, puis âge par âge pour le contenu.
- **Q2.** Faut-il un **mode sandbox** qui désactive les portes et les objectifs
  doux ? Le dossier recommande oui, sans désactiver la simulation.
- **Q3.** Faut-il un **bench multi-âges** dédié (au-delà du self-play actuel) ?
  Le dossier recommande oui, avec des lignes de référence par âge.
- **Q4.** Le contenu des âges 10–12 doit-il être livré avant validation des
  âges 1–6 ? Le dossier recommande non : les fondations d'abord.
