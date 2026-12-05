# 04 — Catalogue des ressources

Statut : **PROPOSITION**, contrainte par **D7 (validée)** : l'économie évolue
par paliers, pas toute la complexité au début. Le build livré a **sept**
ressources (FAIT) ; la cible en propose **quarante-six** (plus l'électricité,
traitée comme un flux), introduites par âge, jamais toutes ensemble.

## 1. Règles d'admission d'une ressource

Une ressource entre dans le catalogue seulement si :

1. elle a **au moins deux usages** (consommation, transformation, construction,
   commerce) ou un usage qui crée une décision ;
2. elle est **produite** par une chaîne identifiable, pas générée par l'UI ;
3. elle est **stockable** et **comptable** (sauf l'énergie, traitée comme flux) ;
4. elle a un **âge d'apparition** et une **méthode d'obtention** ;
5. elle ne duplique pas une ressource existante sous un autre nom.

Une ressource décorative ou sans débouché est refusée. Une ressource qui ne sert
qu'à une seule recette sans choix est fusionnée avec une autre.

## 2. Catégories

| Catégorie | Rôle | Exemples |
| --- | --- | --- |
| `food` | nourrit la population | grain, poisson, viande, lait, pain |
| `raw` | extraite ou récoltée, transformée ensuite | bois, pierre, argile, minerais |
| `intermediate` | produit d'une première transformation | farine, bronze, planches, tissu |
| `finished` | bien final, consommé ou vendu | pain, poterie, outils, livres |
| `energy` | flux ou stock énergétique | charbon, pétrole, électricité (flux) |
| `strategic` | capacité rare qui structure la logistique | chevaux |
| `luxury` | bien de prestige, demande urbaine | biens de luxe |
| `recycled` | matière récupérée, boucle circulaire | matières recyclées |
| `money` | trésorerie publique, non stockable physiquement | pièces |

## 3. Catalogue

### 3.1 Survie et alimentation

| ID | Nom | Catégorie | Obtention | Âge | Bâtiments | Usages | Transformation | Commerce |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `food` | Nourriture générique | food | cueillette, pêche, chasse | 1 | cabane de cueillette, cabane de pêche | manger | — | local |
| `grain` | Céréales | food | agriculture | 2 | ferme, ferme irriguée | manger, moudre, semer | farine, pain | oui |
| `fish` | Poisson | food | pêche | 1 | cabane de pêche, port | manger, saler | conserve | oui |
| `meat` | Viande | food | élevage, chasse | 2 | enclos | manger, saler | conserve | oui |
| `milk` | Lait | food | élevage | 2 | enclos | manger, fromage (A6) | conserve | local |
| `produce` | Fruits et légumes | food | agriculture | 2 | ferme, verger | manger | conserve | oui |
| `bread` | Pain | finished | meunerie + cuisson | 3 | boulangerie | manger (satisfaction +) | — | oui |
| `preservedFood` | Conserves | finished | salaison, séchage | 6 | salaison | manger hors saison | — | oui |

**Lecture.** `food` reste la ressource agrégée du début de partie (comme
aujourd'hui) ; à partir de l'âge 2, les aliments spécifiques la remplacent
progressivement. Le besoin « Food » accepte n'importe quelle combinaison
(`docs/game/08-RESOURCES.md` §6), ce qui évite un checklist par ressource.

### 3.2 Eau, énergie et monnaie

| ID | Nom | Catégorie | Obtention | Âge | Bâtiments | Usages | Transformation | Commerce |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `water` | Eau | raw | puits, aqueduc | 1 | puits, aqueduc | boire, construction, atelier | — | non (local) |
| `coal` | Charbon | energy | mine | 4 (artisanal), 10 (masse) | mine de charbon | chauffe, acier, électricité | électricité | oui |
| `oil` | Pétrole | energy | puits de pétrole | 11 | puits de pétrole | carburant, chimie | chimie, électricité | oui |
| `electricity` | Électricité | energy (flux) | centrale, renouvelable | 10 | centrale, parc renouvelable | éclairage, machines, données | — | non (réseau) |
| `money` | Pièces | money | taxes, ventes, services | 1 | hôtel de la monnaie | construire, rechercher, importer | — | oui |

**Décision de conception.** L'électricité n'est **pas un stock** : c'est une
**capacité** (`powerCapacity`) et une **demande** (`powerDemand`), lues chaque
tick. Une centrale produit, une usine consomme ; un déficit arrête les
bâtiments non prioritaires. Cela évite une ressource stockable qui n'aurait
pas de sens physique et un stock qui grossirait sans fin.

### 3.3 Matières premières

| ID | Nom | Catégorie | Obtention | Âge | Bâtiments | Usages | Transformation | Commerce |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `wood` | Bois | raw | camp de bûcherons, centre | 1 | camp de bûcherons | planches, feu, construction | planches | oui |
| `stone` | Pierre | raw | carrière | 1 | carrière | construction, routes | briques? non, pierre taillée | oui |
| `clay` | Argile | raw | carrière d'argile | 2 | carrière d'argile | poterie, briques | poterie, briques | oui |
| `sand` | Sable | raw | sablière | 5 | sablière | verre, béton, électronique | verre | oui |
| `copperOre` | Minerai de cuivre | raw | mine | 2 | mine de surface | bronze, électricité | bronze | oui |
| `tinOre` | Minerai d'étain | raw | mine | 2 | mine de surface | bronze | bronze | oui |
| `ironOre` | Minerai de fer | raw | mine | 4 | mine de fer | fer, acier | fer | oui |
| `limestone` | Calcaire | raw | carrière | 5 | carrière de calcaire | chaux, béton, verre | chaux, béton | oui |
| `salt` | Sel | raw | marais salant, mine | 3 | marais salant | conservation, alimentation | conserve | oui |
| `wool` | Laine | raw | élevage | 2 | enclos | tissu | tissu | oui |
| `cotton` | Coton | raw | agriculture | 9 | plantation | tissu, vêtements | tissu | oui |
| `hides` | Cuir brut | raw | élevage, chasse | 2 | enclos | cuir | cuir | oui |
| `horses` | Chevaux | strategic | élevage | 6 | écurie | traction, transport | — | oui (rare) |

### 3.4 Produits intermédiaires et transformés

| ID | Nom | Catégorie | Obtention | Âge | Bâtiments | Usages | Transformation | Commerce |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `planks` | Planches | intermediate | sciage | 1 | atelier | construction, meubles | — | oui |
| `bricks` | Briques | intermediate | cuisson | 3 | four à briques | construction civile | — | oui |
| `pottery` | Poterie | finished | cuisson | 2 | four de potier | stockage, commerce, culture | — | oui |
| `bronze` | Bronze | intermediate | alliage | 2 | atelier de bronze | outils, chars, ornements | outils | oui |
| `iron` | Fer | intermediate | fonte | 4 | fonderie | outils, machines, acier | acier, machines | oui |
| `steel` | Acier | intermediate | convertisseur | 10 | aciérie | rails, machines, bâtiments | machines | oui |
| `glass` | Verre | intermediate | soufflage | 5 | verrerie | vitres, fioles, optique | — | oui |
| `concrete` | Béton | intermediate | chaux + granulats | 5 | bétonnière | bâtiments de masse, aqueduc | — | oui |
| `cloth` | Tissu | intermediate | tissage | 2 | métier à tisser | vêtements, voiles, commerce | vêtements | oui |
| `leather` | Cuir | intermediate | tannage | 3 | tannerie | vêtements, équipement | vêtements | oui |
| `flour` | Farine | intermediate | mouture | 3 | moulin | pain | pain | oui |
| `tools` | Outils | finished | forge, atelier | 1 | atelier, forge | construction, entretien, production | machines | oui |
| `paper` | Papier | intermediate | papeterie | 7 | papeterie | livres, administration | livres | oui |
| `books` | Livres | finished | impression, copie | 5 | bibliothèque, imprimerie | recherche, culture, éducation | — | oui |
| `chemicals` | Produits chimiques | intermediate | laboratoire | 9 | laboratoire | engrais, remèdes, matières | engrais | oui |
| `fertilizer` | Engrais | intermediate | synthèse | 11 | usine d'engrais | rendement agricole | — | oui |
| `machinery` | Machines | finished | atelier mécanique | 8 | atelier mécanique | usines, transport, automatisation | automatisation | oui |
| `electronics` | Électronique | finished | usine | 11 | usine d'électronique | informatique, automation, données | automatisation | oui |
| `consumerGoods` | Biens de consommation | finished | usine | 10 | usine | satisfaction, commerce | — | oui |
| `luxuryGoods` | Biens de luxe | luxury | artisanat, colonial | 5 | atelier d'art, comptoir | prestige, prix élevés | — | oui |
| `recycledMaterials` | Matières recyclées | recycled | recyclage | 12 | usine de recyclage | remplace partiellement minerais | — | oui |

## 4. Apparition par âge (charge cognitive)

| Âge | Nouvelles ressources | Total cumulé | Lecture |
| --- | --- | --- | --- |
| 1 | food, fish, water, wood, stone, planks, tools, money | 8 | 7 livrées + le poisson |
| 2 | grain, meat, produce, milk, hides, wool, clay, pottery, cloth, copperOre, tinOre, bronze | 20 | +12, trop : voir §4.1 |
| 3 | bricks, salt, leather, flour, bread | 25 | +5 |
| 4 | ironOre, iron, coal | 28 | +3 |
| 5 | sand, limestone, glass, concrete, books, luxuryGoods | 34 | +6 |
| 6 | preservedFood, horses | 36 | +2 |
| 7 | paper | 37 | +1 |
| 8 | machinery | 38 | +1 |
| 9 | cotton, chemicals | 40 | +2 |
| 10 | steel, consumerGoods | 42 | +2 |
| 11 | oil, electronics, fertilizer | 45 | +3 |
| 12 | recycledMaterials | 46 | +1 |

### 4.1 Correction de dose pour l'âge 2

Douze ressources d'un coup est trop pour un âge qui doit rester lisible. Le
dossier recommande de les **étager dans l'âge** :

- à l'entrée de l'âge : `grain`, `produce`, `clay`, `pottery` (agriculture +
  poterie) ;
- avec `animalHusbandry` : `meat`, `milk`, `hides`, `wool` ;
- avec `weaving` : `cloth` ;
- avec `bronzeWorking` : `copperOre`, `tinOre`, `bronze`.

La fiche de l'âge 2 (doc 02) liste bien ces ressources, mais le joueur ne les
voit pas toutes au même tick. C'est la traduction concrète de D7.

## 5. Besoins et satisfaction

Les besoins sont des **catégories**, pas une liste de ressources.

```text
Population
├─ Nourriture   ← food, grain, fish, meat, milk, produce, bread, preservedFood
├─ Eau          ← water
├─ Logement     ← slots de résidence
├─ Biens        ← cloth, leather, pottery, consumerGoods, luxuryGoods
├─ Services     ← santé, éducation, culture (bâtiments, pas ressources)
└─ Énergie      ← electricity (flux), coal/oil (intrants)
```

Règles proposées :

1. **Nourriture et eau** restent les seuls besoins **vital** (une privation
   retire un colon, comme aujourd'hui).
2. **Logement** gate l'admission (D2), pas la survie.
3. **Biens et services** agissent sur la **satisfaction**, donc sur la vitesse
   de croissance et la productivité, jamais sur la mort directe.
4. Une catégorie se satisfait par **n'importe quelle combinaison** de ses
   ressources ; le panneau montre la couverture, pas une liste de courses.
5. La satisfaction est progressive (bandes 90–100 / 70–89 / 50–69 / 25–49 /
   0–24, cf. `docs/game/08-RESOURCES.md` §7).

## 6. Continuité et obsolescence

| Ressource | Devient | Traitement |
| --- | --- | --- |
| `wood` | planches, chauffage, papier | reste utile à tous les âges |
| `stone` | construction, routes, béton | reste utile, concurrencé par le béton |
| `planks` | construction, meubles | reste utile |
| `tools` | entretien, machines | reste utile, remplacé partiellement par `machinery` |
| `pottery` | stockage, culture | déclin relatif, jamais inutile |
| `bronze` | outils, ornements | remplacé par le fer pour les outils, reste luxe |
| `iron` | acier | le fer reste pour la quincaillerie |
| `coal` | électricité | reste un intrant industriel |
| `horses` | logistique, prestige | déclin relatif à l'automobile, jamais nul |
| `books` | recherche | reste utile, devient numérique ? |

**Règle.** Aucune ressource ne devient « morte ». Elle peut perdre son rôle
dominant, mais garde au moins un usage (substitution, culture, luxe, export).

## 7. Stockage et pertes

| Classe | Ressources | Capacité | Perte |
| --- | --- | --- | --- |
| Vrac | grain, stone, wood, coal, clay, sand | entrepôt/grenier | aucune (sauf nourriture) |
| Périssable | food, fish, meat, milk, produce, bread | grenier | conservation 3 %/tick (règle livrée) |
| Transformé | planks, bricks, pottery, cloth | entrepôt | aucune |
| Précieux | books, luxuryGoods, electronics | entrepôt sécurisé | aucune |
| Flux | electricity | capacité de production | non stockée |
| Trésorerie | money | aucune limite | aucune |

**Décision de conception.** La perte par conservation reste **alimentaire** et
proportionnelle, comme le build (FAIT, Step067). Aucune perte nouvelle n'est
introduite sans mesure : une perte invisible est une violation de P1.

## 8. Commerce et prix

Chaque ressource a :

- une **valeur de référence** (prix de base) ;
- une **élasticité** (réaction du prix à l'offre/demande) ;
- une **classe de transport** (vrac, fragile, précieux) ;
- une **catégorie d'usage** (subsistance, industriel, luxe).

Le détail du modèle est dans `07-economy-and-trade.md`. Une ressource sans
valeur de référence ne peut pas être échangée ; toute ressource échangeable
doit avoir un prix affiché, une unité et une tendance.

## 9. Points à arbitrer

- **Q1.** Faut-il conserver `food` comme ressource agrégée à tous les âges, ou
  la dissoudre en aliments spécifiques dès l'âge 2 ? Le dossier recommande de
  la conserver comme **catégorie** et d'ajouter les aliments spécifiques comme
  sous-types échangeables.
- **Q2.** Les besoins « biens » et « services » doivent-ils exister dès l'âge 3
  ou attendre l'âge 5 ? Le dossier recommande l'âge 5 (premiers services
  urbains).
- **Q3.** L'électricité doit-elle rester un flux (recommandé) ou devenir une
  ressource stockable avec batteries (plus tard) ?
- **Q4.** Le nombre total de 46 ressources est-il tenable pour l'UI ? Le
  dossier recommande des **vues par catégorie** et un panneau de stocks
  filtrable, jamais une liste unique de 45 lignes.
