# 06 — Bâtiments et évolution du centre

Statut : **PROPOSITION**, contrainte par **D9 (industrie évolutive)**,
**D10 (centre évolutif)** et **D4 (coûts affichés)**. Le build livré a **neuf**
types de bâtiments (FAIT) ; la cible en propose environ 70, dont les neuf
existants conservés.

## 1. Règles d'un bâtiment

Un bâtiment est admis si :

1. il a une **fonction identifiable** qu'aucun autre bâtiment ne remplit déjà ;
2. il consomme ou produit quelque chose de **comptable** ;
3. il a un **âge**, une **technologie** et un **coût** lisibles ;
4. il crée une **décision** (placement, entretien, intrant, main-d'œuvre) ;
5. il peut **évoluer** ou être **reconverti** plutôt que remplacé.

Un bâtiment purement décoratif est refusé. Un bâtiment qui ne fait que dupliquer
un existant avec un chiffre plus grand est une **amélioration**, pas un nouveau
type.

## 2. Catégories

| Catégorie | Bâtiments |
| --- | --- |
| Survie | centre, puits, cabane de cueillette, cabane de pêche, grenier |
| Résidentiel | résidence (3 niveaux) |
| Agricole | ferme, ferme irriguée, enclos, écurie, verger |
| Extraction | camp de bûcherons, carrière, carrière d'argile, mine, puits de pétrole |
| Artisanal | atelier, four, métier à tisser, tannerie, boulangerie, moulin |
| Industriel | fonderie, aciérie, usine, manufacture, usine automatisée |
| Commercial | marché, halle, comptoir, port, banque, bourse |
| Administratif | archive, tribunal, hôtel de ville, manoir, donjon |
| Transport | charronnerie, entrepôt, route, pont, gare, dépôt, aéroport, port |
| Services | bibliothèque, clinique, hôpital, université, académie, thermes |
| Culture | chapelle, parc, place, atelier d'art |
| Énergie | moulin à eau, moulin à vent, centrale, parc renouvelable |

## 3. Catalogue par âge

Notation des coûts : `$` pièces, `pl` planches, `st` pierre, `br` briques,
`ce` béton, `ste` acier, `el` électronique, `to` outils. Les montants sont
**provisoires**. `B` = emplacements de travail.

### Âge 1 — `stone` (9 bâtiments, dont 7 livrés)

| ID | Nom | Fonction | Techno | Coût | B | Produit / consomme | Évolution |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `colonyCenter` | Campement | ancre, stockage, filet alimentaire | — | — | 0 | food 1/tick | village (A3) |
| `residence` | Abri | logement 1–3 | `shelter` | 1pl | 0 | — | niveaux 2–3 |
| `well` | Puits | eau | `wellDigging` | $25 | 1 | eau 2/tick | aqueduc (A5) |
| `lumberCamp` | Camp de bûcherons | bois | `knapping` | 1pl | 1 | bois 2/tick | camp mécanisé (A10) |
| `quarry` | Carrière | pierre | `knapping` | 4pl | 1 | pierre 2/tick | mine profonde (A4) |
| `workshop` | Atelier | planches, outils | `knapping` | 2pl + 1 eau | 1 | 2 bois → 2 planches | manufacture (A9) |
| `park` | Clairière | pollution, culture | `shelter` | $25 | 0 | −2 pollution | place publique (A5) |
| `forageHut` | Cabane de cueillette | nourriture | `foraging` | 1pl | 1 | food 2/tick | ferme (A2) |
| `fishingHut` | Cabane de pêche | poisson | `cordage` | 1pl + 1 eau | 1 | fish 2/tick | port (A5) |

**Faits de continuité.** Les sept premiers sont les bâtiments livrés
(FAIT, `src/content/buildings.ts`) ; leurs coûts actuels sont conservés dans
la première colonne. `forageHut` et `fishingHut` sont les deux ajouts de
l'âge 1, nécessaires pour que la survie ne dépende pas du seul centre.

### Âge 2 — `neolithic` (7 ajouts)

| ID | Nom | Fonction | Techno | Coût | B | Produit / consomme | Évolution |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `farm` | Ferme | céréales | `agriculture` | 1pl | 1 | grain 2/tick | ferme irriguée (A2) |
| `granary` | Grenier | stockage alimentaire | `agriculture` | 2pl + 2st | 0 | +capacité | entrepôt (A4) |
| `animalPen` | Enclos | lait, laine, cuir | `animalHusbandry` | 2pl | 1 | 1 grain → 2 lait + 1 cuir | écurie (A6) |
| `kiln` | Four | poterie, briques, chaux | `pottery` | 2pl + 2st | 1 | 2 argile + 1 bois → poterie | four industriel (A10) |
| `loom` | Métier à tisser | tissu | `weaving` | 2pl | 1 | 2 laine → 1 tissu | manufacture textile (A9) |
| `clayPit` | Carrière d'argile | argile | `pottery` | 1pl | 1 | argile 2/tick | briqueterie (A3) |
| `mine` | Mine de surface | cuivre, étain, fer, charbon selon gisement | `bronzeWorking` | 2pl + 2st | 2 | minerai 2/tick | mine profonde (A4) |

### Âge 3 — `bronze` (5 ajouts)

| ID | Nom | Fonction | Techno | Coût | B | Produit / consomme | Évolution |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `bronzeWorkshop` | Atelier de bronze | bronze, outils | `bronzeWorking` | 2pl + 2st | 1 | 2 cuivre + 1 étain → 1 bronze | forge (A4) |
| `market` | Marché | échange local | `writing` | $50 + 2pl | 0 | prix local | halle (A7) |
| `archive` | Archive | administration, recherche | `writing` | $80 + 2pl | 1 | +capacité de recherche | bibliothèque (A5) |
| `wheelwright` | Charronnerie | transport | `wheel` | 2pl + 1 bronze | 1 | +capacité logistique | dépôt (A11) |
| `tannery` | Tannerie | cuir | `animalHusbandry` | 2pl + 1st | 1 | 2 peaux + 1 sel → cuir | industrie du cuir (A10) |

### Âge 4 — `iron` (6 ajouts)

| ID | Nom | Fonction | Techno | Coût | B | Produit / consomme | Évolution |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `ironworks` | Fonderie | fer | `ironWorking` | 4pl + 4st | 1 | 2 minerai + 1 charbon → fer | aciérie (A10) |
| `mint` | Hôtel de la monnaie | monnaie, taxe | `currency` | $200 + 4st | 0 | +recette de taxe | banque (A7) |
| `waterMill` | Moulin à eau | farine, énergie | `waterMill` | 4pl + 4st | 1 | 2 grain → 2 farine | moulin à vent (A7) |
| `courthouse` | Tribunal | ordre, administration | `lawCode` | $250 + 4st | 1 | +portée administrative | hôtel de ville (A7) |
| `warehouse` | Entrepôt | stockage | `masonry` | 2pl + 8st | 0 | +capacité | entrepôt moderne (A10) |
| `bridge` | Pont | franchissement | `cobbledRoads` | 2pl + 4st | 0 | relie deux rives | pont métallique (A10) |

### Âge 5 — `classical` (6 ajouts)

| ID | Nom | Fonction | Techno | Coût | B | Produit / consomme | Évolution |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `aqueduct` | Aqueduc | eau de masse | `aqueduct` | 6st + 2pl | 1 | eau +10/tick, portée + | réseau moderne (A11) |
| `bathhouse` | Thermes | santé, culture | `medicine` | $150 + 4st | 2 | +satisfaction, −maladie | hôpital (A8) |
| `library` | Bibliothèque | recherche | `library` | $200 + 4pl + 2st | 2 | +projet de recherche | université (A7) |
| `clinic` | Clinique | santé | `medicine` | $120 + 2pl | 1 | −mortalité | hôpital (A8) |
| `tradePost` | Comptoir | commerce régional | `longDistanceTrade` | $150 + 2pl | 1 | +capacité d'échange | port (A5) |
| `harbor` | Port | commerce maritime | `longDistanceTrade` | $300 + 6pl | 2 | +capacité, +portée | port à conteneurs (A12) |

### Âge 6 — `earlyMedieval` (6 ajouts)

| ID | Nom | Fonction | Techno | Coût | B | Produit / consomme | Évolution |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `manor` | Manoir | domaine, rente | `threeFieldRotation` | $250 + 4pl + 4st | 2 | +rente, +stock | villa (A6) |
| `villa` | Villa | grande exploitation | `villaEconomy` | $400 + 6pl + 6st | 2 | +rendement agricole | domaine moderne (A9) |
| `guildhall` | Halle de guilde | spécialisation | `guilds` | $300 + 4pl + 4st | 2 | +qualité, +prix | bourse (A9) |
| `chapel` | Chapelle | culture, ordre | `stoneKeep` | $200 + 4st | 1 | +satisfaction | cathédrale (A7) |
| `saltingHouse` | Salaison | conserves | `salting` | 2pl + 2st | 1 | viande + sel → conserves | usine alimentaire (A10) |
| `keep` | Donjon | ordre, protection des stocks | `stoneKeep` | $300 + 6st | 1 | +ordre, +stock protégé | citadelle (A10) |

### Âge 7 — `highMedieval` (5 ajouts)

| ID | Nom | Fonction | Techno | Coût | B | Produit / consomme | Évolution |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `windmill` | Moulin à vent | farine, sciage | `windmill` | 4pl + 4st | 1 | 2 grain → 2 farine | moulin moderne (A10) |
| `university` | Université | recherche, éducation | `university` | $500 + 6pl + 6st | 3 | +projets, +livres | académie (A8) |
| `bank` | Banque | crédit | `banking` | $400 + 4st | 2 | +crédit, +change | bourse (A9) |
| `printingHouse` | Imprimerie | livres | `printing` | $350 + 4pl + 2st | 2 | papier + cuir → livres | presse industrielle (A10) |
| `marketHall` | Halle de marché | commerce | `guilds` | $300 + 4pl + 4st | 1 | +volume, +prix | bourse (A9) |

### Âge 8 — `renaissance` (5 ajouts)

| ID | Nom | Fonction | Techno | Coût | B | Produit / consomme | Évolution |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `academy` | Académie | recherche expérimentale | `scientificMethod` | $600 + 6pl + 6st | 3 | +projets, +science | laboratoire (A9) |
| `observatory` | Observatoire | calendrier, navigation | `astronomy` | $500 + 4pl + 4st | 1 | +prévision, +cartographie | observatoire moderne (A11) |
| `hospital` | Hôpital | santé | `anatomy` | $500 + 6pl + 4st | 2 | −mortalité, +croissance | hôpital moderne (A11) |
| `machineShop` | Atelier mécanique | machines | `mechanics` | $450 + 6pl + 4st | 2 | acier + outils → machines | usine (A10) |
| `atelier` | Atelier d'art | culture, luxe | `patronage` | $400 + 4pl + 4st | 1 | verre + tissu + bronze → biens de luxe | manufacture d'art (A10) |

### Âge 9 — `enlightenment` (4 ajouts)

| ID | Nom | Fonction | Techno | Coût | B | Produit / consomme | Évolution |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `steamPump` | Pompe à vapeur | mine, eau | `steamPower` | $700 + 8st + 4to | 2 | +profondeur, +drainage | centrale (A10) |
| `laboratory` | Laboratoire | chimie | `chemistry` | $600 + 6pl + 4st | 2 | charbon + sel → chimie | usine chimique (A10) |
| `manufactory` | Manufacture | production en série | `manufactures` | $800 + 8pl + 4st | 4 | +volume, +main-d'œuvre | usine (A10) |
| `exchange` | Bourse | prix, crédit, change | `economics` | $700 + 4st | 2 | +information, +crédit | bourse moderne (A11) |

### Âge 10 — `industrial` (7 ajouts)

| ID | Nom | Fonction | Techno | Coût | B | Produit / consomme | Évolution |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `coalMine` | Mine de charbon | charbon | `coalPower` | $700 + 6pl + 6ste | 2 | charbon 2/tick | mine modernisée (A11) |
| `steelworks` | Aciérie | acier | `steel` | $1 000 + 8ste | 3 | 2 fer + 2 charbon → acier | aciérie moderne (A11) |
| `railwayStation` | Gare | transport de masse | `railways` | $1 200 + 10ste + 8st | 3 | +capacité, +portée | gare moderne (A11) |
| `factory` | Usine | biens de masse | `factorySystem` | $1 000 + 8ste + 4ce | 4 | +volume, +pollution | usine automatisée (A12) |
| `sewer` | Égout | santé publique | `sanitation` | $800 + 6ce | 1 | −maladie, +croissance | station d'épuration (A11) |
| `telegraphOffice` | Bureau télégraphique | information | `telegraph` | $500 + 4ste | 1 | +information de marché | central téléphonique (A11) |
| `powerPlant` | Centrale | électricité | `electrification` | $1 000 + 8ste + 4ce | 3 | 2 charbon → 4 électricité | centrale moderne (A11) |

### Âge 11 — `modern` (6 ajouts)

| ID | Nom | Fonction | Techno | Coût | B | Produit / consomme | Évolution |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `oilWell` | Puits de pétrole | pétrole | `combustionEngine` | $900 + 6ste | 2 | pétrole 2/tick | plateforme (A12) |
| `refinery` | Raffinerie | chimie, carburant | `combustionEngine` | $1 200 + 8ste | 3 | pétrole → chimie | bioraffinerie (A12) |
| `truckDepot` | Dépôt de camions | logistique | `combustionEngine` | $700 + 6ste + 4ce | 2 | +capacité routière | logistique globale (A12) |
| `airport` | Aéroport | commerce rapide | `aviation` | $1 500 + 10ste + 8ce | 3 | +portée, +vitesse | hub global (A12) |
| `telephoneExchange` | Central téléphonique | information | `telecommunications` | $800 + 6ste | 1 | +prix en temps réel | réseau (A12) |
| `modernHospital` | Hôpital moderne | santé de masse | `modernMedicine` | $1 000 + 8ce + 4el | 4 | −mortalité, +productivité | biotech (A12) |

### Âge 12 — `information` (5 ajouts)

| ID | Nom | Fonction | Techno | Coût | B | Produit / consomme | Évolution |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `dataCenter` | Centre de données | calcul, marché | `computing` | $1 600 + 8el + 4ce | 2 | +information, +recherche | réseau intelligent |
| `automatedFactory` | Usine automatisée | production | `automation` | $1 800 + 10ste + 6el | 2 | volume, −bras | usine circulaire |
| `containerPort` | Port à conteneurs | commerce global | `logisticsNetworks` | $2 000 + 12ste + 8ce | 4 | +capacité mondiale | hub logistique |
| `biotechLab` | Laboratoire de biotechnologie | santé, alimentation | `biotechnology` | $1 600 + 6el + 4ce | 3 | +rendement, +santé | — |
| `recyclingPlant` | Usine de recyclage | matières | `circularEconomy` | $1 200 + 6el + 4ce | 2 | déchets → matières | — |

**Note.** `renewableFarm` (parc renouvelable) est une **amélioration** de la
centrale, pas un bâtiment neuf : il produit de l'électricité sans charbon, au
prix d'une surface et d'un investissement. Cette décision évite un doublon.

## 4. Évolution du centre (D10)

Le centre n'est pas douze reskins. Il a **six paliers fonctionnels** qui
couvrent les douze âges.

| Palier | Âges | Nom | Apparence | Fonction | Capacités | Techno / coût | Effet colonie |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 1–2 | `camp` | campement de peaux et bois | survie | stockage 80/40, filet food 1, ancre de pose | — | aucune administration |
| 2 | 3–4 | `village` | huttes, palissade, place | organisation | +archive, +place de marché, stockage +50 % | `writing` + 4pl + 4st | taxe, registre, premier marché |
| 3 | 5–6 | `civitas` | pierre, colonnades, forum | administration | +tribunal, +bibliothèque, portée +2 | `lawCode` + 8st | justice, recherche, eau de quartier |
| 4 | 7–8 | `commune` | hôtel de ville, beffroi | savoir et échange | +université, +banque, +1 projet | `university` + 6pl + 8st | crédit, éducation, culture |
| 5 | 9–10 | `industrialCity` | briques, verrière, gare | industrie et réseau | +bourse, +télégraphe, +énergie | `steamPower` + 10ste | marché national, énergie |
| 6 | 11–12 | `network` | centre de commandement | intégration | +données, +logistique, +automatisation | `computing` + 8el | marché global, services |

**Règles.**

1. **Une évolution par palier**, payée en matériaux et débloquée par une
   technologie ; le centre ne « monte » pas tout seul.
2. **Aucune capacité perdue** : un palier ajoute, il ne remplace pas.
3. **Le centre reste unique** : pas de second centre, pas de colonie multiple
   (hors périmètre).
4. **La fonction de stockage** du centre reste un filet, jamais la capacité
   principale : les entrepôts et greniers portent le stockage.
5. **La fonction alimentaire** du centre reste un filet anti-softlock (1/tick),
   jamais une production suffisante.

## 5. Relations avec les jalons

| Palier du centre | Jalon associé | Lecture |
| --- | --- | --- |
| `camp` | âge 1 : food 30, pop 12 | le campement nourrit et abrite |
| `village` | âge 2 : bronze, marché | le village organise |
| `civitas` | âge 4 : loi, aqueduc | la cité administre |
| `commune` | âge 7 : université, imprimerie | la commune apprend |
| `industrialCity` | âge 10 : rail, acier | la ville produit |
| `network` | âge 12 : informatique | la civilisation coordonne |

Le centre est donc un **indicateur visuel de progression** : le joueur voit son
âge dans le bâtiment qu'il habite.

## 6. Ce qui est refusé

| Bâtiment candidat | Refus | Raison |
| --- | --- | --- |
| « Ferme II » avec +50 % | non | c'est une amélioration, pas un bâtiment |
| « Marché II » sans nouvelle règle | non | doublon ; la halle ajoute une fonction (volume) |
| « Caserne » / « Mur » | hors périmètre | la guerre n'est pas simulée |
| « Palais » décoratif | non | aucune fonction comptable |
| « Banque II » | non | la bourse ajoute le crédit et le change |
| « Merveille » unique | non | hors modèle ; le prestige passe par la culture |

## 7. Points à arbitrer

- **Q1.** Les bâtiments doivent-ils avoir **plusieurs emplacements de travail**
  (2–4) dès l'âge 5, ou rester à 1 comme aujourd'hui ? Le dossier recommande
  plusieurs emplacements pour les grands bâtiments, avec un allocateur qui
  gère la capacité.
- **Q2.** Le centre doit-il être **améliorable manuellement** (recommandé) ou
  automatiquement à l'âge ? Le dossier recommande manuel, pour laisser le
  choix et éviter un déclenchement implicite.
- **Q3.** Faut-il des **routes de niveaux** (terre, pavée, rail) ou une seule
  route améliorable ? Le dossier recommande des niveaux, car le transport est
  une capacité clé de D8.
- **Q4.** Les bâtiments anciens doivent-ils être **reconvertibles** (ferme →
  étable, atelier → musée) ? Le dossier recommande au moins une reconversion
  par âge pour éviter la démolition systématique.
