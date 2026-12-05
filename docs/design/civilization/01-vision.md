# 01 — Vision générale

Statut : **PROPOSITION DE CONCEPTION**, adossée aux **DÉCISIONS VALIDÉES**
D1–D11 du Step141. Les principes marqués « validé » viennent du brief ; les
autres sont des propositions à valider.

## 1. La vision

NOVA devient un **jeu de gestion et de simulation de civilisation** : le joueur
commence avec une colonie primitive à l'âge de la pierre et la conduit, sur
douze âges, jusqu'à une civilisation capable de nourrir, loger, instruire,
industrialiser et commencer à échanger avec le monde.

La référence conceptuelle est **Empire Earth** : une progression historique
étendue dans laquelle chaque évolution technologique ouvre des possibilités
concrètes de gameplay. NOVA n'en reprend ni le rythme, ni le combat, ni le
contrôle d'unités : il en reprend l'**ambition de traversée historique**.

> **Phrase de positionnement.** NOVA est un city-builder déterministe où chaque
> nombre est explicable, où chaque perte est la conséquence visible d'une
> décision, et où la civilisation change réellement de nature en changeant
> d'âge.

La filiation affichée est celle du Step140 : la simulation agrégée, le tick
fixe, la lisibilité, la prévision. La nouveauté n'est pas un second jeu posé à
côté ; c'est l'**approfondissement du même jeu dans le temps**.

## 2. Les trois promesses du joueur

1. **« Je comprends ce que mon âge me permet et ce qu'il me coûte. »**
   Chaque âge apporte des bâtiments, des recettes ou des capacités nommées, et
   chaque porte d'âge est lisible avant d'être franchie.
2. **« Mon choix de développement a une identité. »**
   Deux colonies du même âge peuvent être différentes (agricole, artisanale,
   commerçante) sans qu'une voie soit objectivement supérieure.
3. **« Mon passé reste dans ma ville. »**
   Les bâtiments anciens ne deviennent pas des déchets : ils sont améliorés,
   reconvertis ou conservés, et la carte raconte l'histoire de la colonie.

## 3. Les six principes de conception

### P1 — La capacité avant le bonus (D6, validé)

Une technologie doit **ouvrir une possibilité** : un bâtiment, une recette, un
transport, une ressource, une politique, une échelle. Une technologie qui ne
fait qu'ajouter un pourcentage est refusée, sauf si elle débloque en plus une
décision (par exemple, une meilleure charrue qui rend une terre exploitable).

**Conséquence de conception.** L'arbre contient des **déblocages** ; les rares
bonus numériques sont des conséquences secondaires, jamais la raison d'achat.

### P2 — L'âge est un chapitre, pas un reskin (D11, validé)

Chaque âge doit apporter au moins :

- une **nouvelle contrainte** ou un nouveau problème ;
- une **nouvelle capacité** de production ou d'organisation ;
- une **transformation visuelle** et fonctionnelle du centre ;
- une **décision économique** qui n'existait pas avant.

Un âge qui n'apporte que des technologies est un âge faible : c'est le constat
du Step140 sur l'âge 2 livré (FAIT, §6.7 du dossier Step140).

### P3 — La progression est guidée, jamais scriptée (D1, validé)

Les jalons **structurent** la progression ; ils n'imposent ni l'ordre, ni la
méthode, ni un chemin unique. Le joueur peut :

- développer l'agriculture avant l'artisanat, ou l'inverse ;
- construire large avant de construire haut ;
- choisir une spécialisation commerciale ou une autonomie locale ;
- avancer dès que les capacités sont réunies, sans attendre un minuteur.

**Conséquence de conception.** Les portes d'âge combinent plusieurs dimensions
(technologies, bâtiments, population, capacité, stock). Aucune ne se réduit à
un compteur abstrait.

### P4 — La complexité arrive par couches (D7, D9, validé)

L'âge de la pierre ne doit pas demander de gérer trente ressources. Chaque âge
introduit un **petit nombre** de ressources et de recettes nouvelles, qui
s'ajoutent à un noyau stable. Le nombre total peut être élevé (30–80 sur toute
la partie), mais **jamais simultanément**.

**Conséquence de conception.** Une ressource qui n'a qu'un usage décoratif ou
un seul débouché sans décision est refusée.

### P5 — Le commerce est une capacité, pas un interrupteur (D8, validé)

Le commerce cible est une simulation avec offre, demande, prix, stocks,
transport et spécialisation. Il n'est pas disponible dès le premier âge : il
**se débloque et se complexifie** avec les âges. Le système de présence actuel
peut subsister comme mécanisme transitoire de début de partie, mais il n'est
pas la cible.

### P6 — L'information fait partie du système (D2, D4, validé)

Aucune règle ne doit être découverte par un refus. Avant une construction, le
joueur voit :

- les coûts (dont l'eau) ;
- les conditions ;
- l'impact prévisible sur les réserves ;
- la capacité d'accueil réelle de la colonie.

**Conséquence de conception.** Toute mécanique nouvelle arrive avec sa surface
d'information : prévision, alerte, inspecteur ou panneau. Une mécanique muette
est incomplète.

## 4. La boucle de jeu longue

```text
SURVIVRE (nourriture, eau, abri)
    ↓
STABILISER (réserves, main-d'œuvre, environnement)
    ↓
DÉCOUVRIR (technologies, inventions)
    ↓
TRANSFORMER (nouvelles chaînes, nouveaux métiers)
    ↓
ÉCHANGER (marchés, transport, spécialisation)
    ↓
GRANDIR (population, logement, services)
    ↓
FRANCHIR UN ÂGE (capacités réunies, transition choisie)
    ↓
NOUVEAUX PROBLÈMES, NOUVELLES POSSIBILITÉS
```

La boucle du Step140 (`docs/game/01-PRODUCT-VISION.md` §4) reste vraie à
l'échelle du tick. Ce qui change est sa **profondeur temporelle** : la même
boucle s'applique à l'âge, pas seulement à la minute.

### 4.1 Ce que le joueur fait à chaque âge

| Âge | Question centrale | Décision typique |
| --- | --- | --- |
| 1. Pierre | Survivre | campement, cueillette, premier abri |
| 2. Néolithique | Se poser | agriculture ou élevage, stockage, village |
| 3. Bronze | Organiser | métal, roue, écriture, marché local |
| 4. Fer | Relier | routes, monnaie, moulin, loi |
| 5. Antiquité | Construire grand | aqueduc, béton, bibliothèque, commerce lointain |
| 6. Haut Moyen Âge | Tenir | manoir, charrue lourde, guildes, défense |
| 7. Moyen Âge central | Apprendre | université, moulin à vent, banque, imprimerie |
| 8. Renaissance | Comprendre | méthode scientifique, anatomie, mécanique |
| 9. Lumières | Produire | vapeur, chimie, manufacture, économie |
| 10. Industrie | Massifier | charbon, acier, chemin de fer, usine |
| 11. Moderne | Intégrer | électricité, pétrole, santé, transport |
| 12. Information | Automatiser | informatique, réseaux, marché global |

## 5. Les relations entre les systèmes

```text
                    ┌──────────────┐
                    │  TECHNOLOGIE │
                    └──────┬───────┘
                           │ débloque
        ┌──────────────────┼──────────────────┐
        ▼                  ▼                  ▼
  ┌───────────┐     ┌────────────┐     ┌────────────┐
  │ RESSOURCES│────▶│ PRODUCTION │────▶│ BÂTIMENTS  │
  └───────────┘     └─────┬──────┘     └─────┬──────┘
        ▲                 │                  │
        │                 ▼                  ▼
        │           ┌───────────┐     ┌────────────┐
        └───────────│ MAIN-D'ŒUVRE│◀──│  POPULATION │
                    └─────┬─────┘     └─────┬──────┘
                          │                 │
                          ▼                 ▼
                    ┌───────────┐     ┌────────────┐
                    │ ÉCONOMIE  │◀───▶│  BESOINS   │
                    └─────┬─────┘     └────────────┘
                          │
                          ▼
                    ┌───────────┐
                    │  COMMERCE │
                    └─────┬─────┘
                          │
                          ▼
                    ┌───────────┐
                    │  JALONS   │──▶ ÂGE SUIVANT
                    └───────────┘
```

Trois règles de dépendance gouvernent cette carte :

1. **Aucun système ne contourne la production.** L'argent n'achète pas une
   ressource qui n'est pas produite ou importée ; le commerce déplace des
   biens réels.
2. **Aucun système ne contourne la main-d'œuvre.** Une usine sans bras ne
   produit pas ; un marché sans transport ne livre pas.
3. **Aucun système ne décide à la place du joueur.** L'automatisation exécute
   une politique ; elle ne choisit pas la politique.

## 6. Ce qui reste de NOVA

| Élément | Statut Step141 | Conséquence |
| --- | --- | --- |
| Tick fixe, simulation séparée du rendu | conservé (FAIT, ADR-001/002) | toute nouvelle phase respecte l'ordre |
| Population agrégée | conservé (FAIT, ADR-004) | pas de citoyens individuels |
| Logistique agrégée | conservé (FAIT, ADR-003) | le transport est une capacité, pas un agent |
| Prévision et alertes | étendu (PROPOSITION) | chaque nouvel âge doit être prévisible |
| 3 âges livrés | conservés jusqu'à migration (FAIT) | la cible 12 âges est un plan, pas un état |
| Petit catalogue de technologies | remplacé par un graphe (PROPOSITION) | migration des 8 identifiants existants |
| Commerce de présence | transitoire (D8) | remplacé par paliers de marché |
| Contrat « 3 âges » | à mettre à jour (À ARBITRER) | le dossier ne réécrit pas le contrat seul |

## 7. Les limites assumées

- **Périmètre.** Douze âges représentent un volume de contenu considérable. Le
  dossier décrit la cible complète ; la roadmap (§11) impose des paliers
  livrables et vérifiables.
- **Historique.** Les âges sont des **identités technologiques**, pas des
  dates. La chronologie propose des ancrages crédibles ; elle ne prétend pas à
  l'exactitude universitaire.
- **Équilibrage.** Aucun prix, rendement ou seuil de ce dossier n'est validé
  par une mesure. Ils sont **provisoires** et seront calibrés phase par phase.
- **Migration.** Le passage de 3 à 12 âges touche les sauvegardes, les
  technologies et les jalons : il est traité comme une migration versionnée,
  jamais comme un remplacement silencieux.

## 8. Critère de réussite de la conception

La conception est réussie si un développeur qui ne connaît pas NOVA peut
répondre, avec ce dossier seul, aux questions suivantes :

- d'où part la civilisation, quels âges traverse-t-elle, qu'est-ce qui
  distingue chaque âge ?
- quelles technologies existent, quelles inventions débloquent-elles, quelles
  possibilités de gameplay apparaissent ?
- quelles ressources, quels bâtiments, quelles chaînes deviennent possibles et
  à quel âge ?
- comment l'économie, le commerce et la main-d'œuvre fonctionnent-ils ?
- comment le centre évolue-t-il et comment le joueur comprend-il sa
  progression ?
- quelles conditions ouvrent l'âge suivant, et comment garantir que la
  progression reste équilibrée, déterministe et maintenable ?

Si une réponse manque, le dossier est incomplet — pas le jeu.
