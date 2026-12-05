# 03 — Arbre technologique et inventions

Statut : **PROPOSITION**, contrainte par **D6 (validée)** : les technologies
débloquent des inventions concrètes et des possibilités de gameplay ; pas de
« +5 % » comme raison d'achat. Le graphe ci-dessous est la cible. Le build
livré garde ses huit technologies (FAIT) jusqu'à migration.

## 1. Règles d'une technologie

Une technologie est une **recherche** ; une invention est son **résultat
concret**. Une entrée est refusée si elle ne répond pas à ces six questions :

1. Quelle **possibilité nouvelle** ouvre-t-elle ?
2. Quel **bâtiment**, **recette**, **ressource** ou **politique** débloque-t-elle ?
3. Quels **prérequis** technologiques et matériels la rendent crédible ?
4. Quel **coût** et quelle **durée** paie le joueur ?
5. Quelles **technologies suivantes** dépendent d'elle ?
6. Quel **effet observable** le joueur peut-il constater ?

Un effet purement numérique est admis **seulement** s'il est secondaire et si
l'invention principale est un déblocage. Exemple : `irrigation` débloque la
ferme irriguée (bâtiment) **et** ajoute +1 au rendement de la ferme ; le
bâtiment est la raison d'achat.

### 1.1 Types d'effet (proposition d'implémentation)

| Type | Sens | Exemple |
| --- | --- | --- |
| `unlockBuilding` | rend un bâtiment plaçable | `bronzeWorking` → atelier de bronze |
| `unlockRecipe` | ajoute une recette à un bâtiment | `pottery` → argile → poterie |
| `unlockResource` | rend une ressource extractible/achetable | `steel` → acier |
| `unlockPolicy` | ajoute une politique ou un réglage | `lawCode` → justice |
| `unlockCapacity` | augmente une capacité (stock, transport, recherche) | `writing` → archive |
| `modifier` | ajuste un rendement existant, toujours secondaire | `irrigation` → +1 food/ferme |

### 1.2 Coût, durée et prérequis matériels

- **Coût** : en pièces (`money`), jamais en « points de recherche » abstraits.
- **Durée** : en ticks. Les âges 1–3 sont des découvertes **immédiates**
  (durée 0), comme le build actuel ; à partir de l'âge 4, une recherche est un
  **projet** qui exige un bâtiment de savoir et dure N ticks. C'est une
  **PROPOSITION** à arbitrer : elle transforme la recherche en activité
  économique et justifie bibliothèques, universités et académies.
- **Matériel** : certains prérequis consomment un stock (étain, charbon,
  livres). Ils matérialisent l'invention et créent un débouché aux chaînes.
- **Bâtiment de savoir** : à partir de l'âge 4, une recherche d'une durée
  supérieure à 0 exige une archive, une bibliothèque, une université ou une
  académie (selon l'âge). Les âges 1–3 restent des découvertes immédiates.

## 2. Graphe de dépendances (spine)

```text
ÂGE 1  knapping ─┬─ fire ─┬─ foraging ── cordage
                 ├─ wellDigging
                 ├─ shelter
                 └─ agriculture ◀── fire + foraging + cordage
                          │
ÂGE 2  animalHusbandry ◀──┘   cropRotation ◀── agriculture
       masonry ◀── knapping    irrigation ◀── agriculture
       weaving ◀── animalHusbandry + cordage
       pottery ◀── fire
       bronzeWorking ◀── pottery + masonry + (cuivre + étain)
                          │
ÂGE 3  wheel ◀── masonry ──┬─ wheelbarrow
       plough ◀── animalHusbandry + bronzeWorking
       writing ◀── pottery + bronzeWorking ──┬─ surveying
       calendar ◀── writing + agriculture
       ironWorking ◀── bronzeWorking + (minerai de fer)
                          │
ÂGE 4  currency ◀── writing ──┬─ tradeRoutes
       cobbledRoads ◀── wheel + surveying
       waterMill ◀── wheel + ironWorking
       deepMining ◀── ironWorking + masonry
       lawCode ◀── writing + currency
                          │
ÂGE 5  aqueduct ◀── masonry + lawCode
       concrete ◀── masonry + limestone
       library ◀── writing + lawCode
       medicine ◀── library
       longDistanceTrade ◀── currency + roads
       glassmaking ◀── pottery + concrete
       villaEconomy ◀── lawCode + agriculture
                          │
ÂGE 6  heavyPlough ◀── plough + ironWorking
       threeFieldRotation ◀── heavyPlough + cropRotation
       horseCollar ◀── animalHusbandry + heavyPlough
       guilds ◀── currency + lawCode
       stoneKeep ◀── masonry + lawCode
       winterWheat ◀── threeFieldRotation
       salting ◀── pottery + animalHusbandry
                          │
ÂGE 7  windmill ◀── heavyPlough + masonry
       university ◀── library + guilds
       banking ◀── guilds + currency
       paper ◀── guilds + writing
       printing ◀── paper + university
       cartography ◀── longDistanceTrade + windmill
       gothicArchitecture ◀── masonry + stoneKeep
                          │
ÂGE 8  scientificMethod ◀── university + printing
       astronomy ◀── cartography + scientificMethod
       anatomy ◀── medicine + university
       mechanics ◀── windmill + scientificMethod
       doubleEntryBookkeeping ◀── banking + printing
       patronage ◀── university + gothicArchitecture
                          │
ÂGE 9  steamPower ◀── mechanics + scientificMethod
       chemistry ◀── scientificMethod + anatomy
       economics ◀── doubleEntryBookkeeping + scientificMethod
       manufactures ◀── guilds + mechanics
       colonialTrade ◀── cartography + banking + economics
       publicHealth ◀── anatomy + chemistry
                          │
ÂGE 10 coalPower ◀── steamPower + deepMining
       steel ◀── ironWorking + coalPower
       railways ◀── steamPower + roads + economics
       factorySystem ◀── manufactures + coalPower
       sanitation ◀── publicHealth + chemistry
       telegraph ◀── economics + coalPower
       electrification ◀── coalPower + steel + telegraph
                          │
ÂGE 11 combustionEngine ◀── steel + chemistry + railways
       massProduction ◀── factorySystem + electrification
       aviation ◀── combustionEngine + telegraph
       modernMedicine ◀── sanitation + chemistry
       telecommunications ◀── telegraph + electrification
       fertilizers ◀── chemistry + coalPower
       computing ◀── electrification + telecommunications
                          │
ÂGE 12 automation ◀── computing + massProduction
       internet ◀── computing + telecommunications
       biotechnology ◀── modernMedicine + chemistry + computing
       renewableEnergy ◀── electrification + chemistry
       logisticsNetworks ◀── internet + aviation + automation
       circularEconomy ◀── renewableEnergy + biotechnology
```

**Lecture.** Le graphe n'est pas un arbre : `agriculture` alimente quatre
branches (élevage, assolement, irrigation, villa), `writing` ouvre
l'administration puis la loi, et `scientificMethod` est le nœud qui bascule la
recherche vers la science quantitative. Les dépendances multiples sont
volontaires ; un chemin unique serait un couloir.

## 3. Catalogue par âge

Convention de coût : pièces, sauf mention. « Durée 0 » = achat immédiat
(découverte). Les prérequis matériels entre parenthèses sont **consommés**.

### Âge 1 — `stone`

| ID | Technologie → invention | Prérequis | Coût | Durée | Débloque | Effet de gameplay |
| --- | --- | --- | --- | --- | --- | --- |
| `knapping` | Taille du silex → outils tranchants | — | 20 | 0 | carrière de surface, atelier de taille | extraire pierre et bois sans dépendre du centre |
| `fire` | Maîtrise du feu → foyer | `knapping` | 25 | 0 | foyer, cuisson | conserve mieux la nourriture ; ouvre la poterie (A2) |
| `foraging` | Cueillette organisée → cabane de cueillette | — | 20 | 0 | cabane de cueillette, cabane de pêche | première production alimentaire hors centre |
| `wellDigging` | Puits → eau de proximité | `knapping` | 30 | 0 | puits | l'eau cesse d'être un stock initial |
| `shelter` | Abri → habitat semi-permanent | `knapping` | 25 | 0 | résidence | première capacité d'accueil |
| `cordage` | Cordage → filets et liens | `foraging` | 30 | 0 | pêche renforcée, pont de bois | relie les rives, augmente la portée de pêche |
| `agriculture` | Agriculture → champ cultivé | `fire`, `foraging`, `cordage` | 50 | 0 | ferme, grenier | **porte l'âge 2** : flux alimentaire renouvelable |

### Âge 2 — `neolithic`

| ID | Technologie → invention | Prérequis | Coût | Durée | Débloque | Effet de gameplay |
| --- | --- | --- | --- | --- | --- | --- |
| `animalHusbandry` | Élevage → enclos | `agriculture` | 70 | 0 | enclos, laine, cuir, lait | première production non végétale |
| `pottery` | Poterie → four et jarres | `fire` | 60 | 0 | four de potier, poterie, stockage + | conserve les aliments et augmente la capacité |
| `weaving` | Tissage → métier à tisser | `animalHusbandry`, `cordage` | 80 | 0 | métier à tisser, tissu | première chaîne textile |
| `masonry` | Maçonnerie → pierre taillée | `knapping` | 90 | 0 | murs de pierre, entrepôt, carrière améliorée | bâtiments durables ; débloque le bronze |
| `cropRotation` | Assolement simple → jachère cultivée | `agriculture` | 100 | 0 | rotation des champs | +1 nourriture/ferme et **soutient la fertilité** (pas d'épuisement) |
| `irrigation` | Irrigation → rigole et canal | `agriculture` | 110 | 0 | ferme irriguée | rend les terres sèches cultivables ; +1 nourriture/ferme |
| `bronzeWorking` | Bronze → alliage et outils | `pottery`, `masonry`, cuivre 10 + étain 10 consommés | 140 | 0 | atelier de bronze, hache, soc | **porte l'âge 3** : outils plus durs, nouveaux bâtiments |

### Âge 3 — `bronze`

| ID | Technologie → invention | Prérequis | Coût | Durée | Débloque | Effet de gameplay |
| --- | --- | --- | --- | --- | --- | --- |
| `wheel` | Roue → charrette | `masonry`, `bronzeWorking` | 140 | 0 | charronnerie, dépôt de charrettes | +capacité de transport (pas seulement un rayon) |
| `wheelbarrow` | Brouette → manutention | `wheel` | 120 | 0 | rayon logistique élargi | réduit le coût de distance des chantiers |
| `plough` | Charrue à soc → labour profond | `animalHusbandry`, `bronzeWorking` | 150 | 0 | ferme labourée, bœufs | ouvre les sols lourds ; +1 nourriture/ferme |
| `writing` | Écriture → tablette et scribe | `pottery`, `bronzeWorking` | 160 | 0 | archive, scribe | comptabilité : la taxe et les stocks deviennent lisibles |
| `surveying` | Arpentage → plan cadastral | `writing`, `wheel` | 170 | 0 | routes empierrées, quartiers | permet de planifier et de tracer des routes |
| `calendar` | Calendrier → saisons prévues | `writing`, `agriculture` | 150 | 0 | prévision saisonnière | annonce la saison maigre au lieu de la subir |
| `ironWorking` | Fer → forge et outils | `bronzeWorking`, minerai de fer 10 consommé | 200 | 0 | fonderie, fer | **porte l'âge 4** : outils et bâtiments plus résistants |

### Âge 4 — `iron`

| ID | Technologie → invention | Prérequis | Coût | Durée | Débloque | Effet de gameplay |
| --- | --- | --- | --- | --- | --- | --- |
| `currency` | Monnaie → pièce frappée | `writing` | 180 | 10 | hôtel de la monnaie, marché | la taxe devient une recette ; les prix sont comparables |
| `tradeRoutes` | Routes commerciales → convoi régulier | `currency`, `surveying` | 200 | 15 | comptoir, convoi | relie deux marchés ; première spécialisation |
| `cobbledRoads` | Routes pavées → voie carrossable | `surveying`, `masonry` | 220 | 20 | route pavée | +capacité et +vitesse logistique |
| `waterMill` | Moulin à eau → meunerie | `wheel`, `ironWorking` | 240 | 20 | moulin à eau, farine | libère de la main-d'œuvre agricole |
| `deepMining` | Mines profondes → galerie étayée | `ironWorking`, `masonry` | 230 | 20 | mine profonde | accès aux gisements profonds ; +1 pierre/carrière |
| `lawCode` | Loi écrite → tribunal | `writing`, `currency` | 260 | 25 | tribunal, magistrat | **porte l'âge 5** : justice, ordre, administration |

### Âge 5 — `classical`

| ID | Technologie → invention | Prérequis | Coût | Durée | Débloque | Effet de gameplay |
| --- | --- | --- | --- | --- | --- | --- |
| `aqueduct` | Aqueduc → eau courante | `masonry`, `lawCode` | 280 | 25 | aqueduc, thermes | l'eau ne dépend plus d'un puits par quartier |
| `concrete` | Béton → voûte et port | `masonry`, calcaire 20 consommé | 280 | 25 | béton, port, grands bâtiments | bâtiments de masse, moins de pierre par surface |
| `library` | Bibliothèque → savoir public | `writing`, `lawCode` | 300 | 30 | bibliothèque | **recherche** : les projets deviennent possibles |
| `medicine` | Médecine → clinique | `library` | 300 | 30 | clinique, remèdes | réduit la mortalité et soutient la croissance |
| `longDistanceTrade` | Commerce lointain → caravane maritime | `currency`, `cobbledRoads` | 320 | 30 | comptoir, port | ouvre les marchés régionaux |
| `glassmaking` | Verre → vitre et fiole | `pottery`, `concrete` | 260 | 20 | verrerie, verre | conservation, santé, échange |
| `villaEconomy` | Économie domaniale → villa | `lawCode`, `agriculture` | 300 | 30 | villa | **porte l'âge 6** : grande exploitation agricole |

### Âge 6 — `earlyMedieval`

| ID | Technologie → invention | Prérequis | Coût | Durée | Débloque | Effet de gameplay |
| --- | --- | --- | --- | --- | --- | --- |
| `heavyPlough` | Charrue lourde → labour des sols lourds | `plough`, `ironWorking` | 360 | 35 | ferme domaniale | ouvre de nouvelles terres ; +1 nourriture/ferme |
| `threeFieldRotation` | Assolement triennal → rotation | `heavyPlough`, `cropRotation` | 400 | 40 | assolement, jachère productive | **porte l'âge 7** : fertilité et rendement durables |
| `horseCollar` | Collier d'épaule → traction animale | `animalHusbandry`, `heavyPlough` | 380 | 35 | écurie, charrette à cheval | +capacité de transport terrestre |
| `guilds` | Guildes → corps de métier | `currency`, `lawCode` | 380 | 35 | halle de guilde | spécialisation, qualité, prix de niche |
| `stoneKeep` | Donjon → défense et administration | `masonry`, `lawCode` | 400 | 40 | donjon, tour de guet | protège les stocks et stabilise l'ordre |
| `winterWheat` | Blé d'hiver → récolte hors saison | `threeFieldRotation` | 420 | 40 | culture d'hiver | réduit la saison maigre (rendement hors saison) |
| `salting` | Salaison → conserve | `pottery`, `animalHusbandry` | 360 | 30 | salaison, conserve | transforme la nourriture périssable en stock long |

### Âge 7 — `highMedieval`

| ID | Technologie → invention | Prérequis | Coût | Durée | Débloque | Effet de gameplay |
| --- | --- | --- | --- | --- | --- | --- |
| `windmill` | Moulin à vent → énergie locale | `heavyPlough`, `masonry` | 460 | 40 | moulin à vent, scierie | travail mécanique sans cours d'eau |
| `university` | Université → enseignement | `library`, `guilds` | 480 | 45 | université | recherche plus rapide et plusieurs projets |
| `banking` | Banque → crédit | `guilds`, `currency` | 460 | 40 | banque | investir avant la vente ; frais financiers |
| `paper` | Papier → support bon marché | `guilds`, `writing` | 440 | 35 | papeterie, papier | livres moins chers, savoir diffusé |
| `printing` | Imprimerie → presse | `paper`, `university` | 520 | 50 | imprimerie, livres | **porte l'âge 8** : diffusion du savoir |
| `cartography` | Cartographie → portulan | `longDistanceTrade`, `windmill` | 480 | 40 | port, expédition | ouvre les routes lointaines et les marchés |
| `gothicArchitecture` | Architecture gothique → voûte | `masonry`, `stoneKeep` | 460 | 40 | cathédrale, grands édifices | culture et prestige ; débloque la Renaissance |

### Âge 8 — `renaissance`

| ID | Technologie → invention | Prérequis | Coût | Durée | Débloque | Effet de gameplay |
| --- | --- | --- | --- | --- | --- | --- |
| `scientificMethod` | Méthode scientifique → protocole | `university`, `printing` | 560 | 45 | académie | **porte l'âge 9** : recherche expérimentale |
| `astronomy` | Astronomie → observation | `cartography`, `scientificMethod` | 560 | 45 | observatoire | calendrier précis, navigation |
| `anatomy` | Anatomie → dissection | `medicine`, `university` | 540 | 40 | hôpital, chirurgie | santé et croissance |
| `mechanics` | Mécanique → machine | `windmill`, `scientificMethod` | 560 | 45 | atelier mécanique, pompe | automatise une partie du travail |
| `doubleEntryBookkeeping` | Partie double → comptabilité | `banking`, `printing` | 540 | 40 | comptabilité, bourse | prix, crédit et marges lisibles |
| `patronage` | Mécénat → atelier d'art | `university`, `gothicArchitecture` | 520 | 40 | atelier d'art, culture | besoin de culture ; prestige commercial |

### Âge 9 — `enlightenment`

| ID | Technologie → invention | Prérequis | Coût | Durée | Débloque | Effet de gameplay |
| --- | --- | --- | --- | --- | --- | --- |
| `steamPower` | Vapeur → machine et pompe | `mechanics`, `scientificMethod`, fer 50 consommé | 680 | 50 | pompe à vapeur, manufacture | **porte l'âge 10** : énergie hors force animale |
| `chemistry` | Chimie → laboratoire | `scientificMethod`, `anatomy` | 620 | 45 | laboratoire, produits chimiques | engrais, remèdes, matières nouvelles |
| `economics` | Économie politique → bourse | `doubleEntryBookkeeping`, `scientificMethod` | 620 | 45 | bourse, assurance | prix, crédit, assurance, spécialisation |
| `manufactures` | Manufacture → division du travail | `guilds`, `mechanics` | 640 | 45 | manufacture | production en série artisanale |
| `colonialTrade` | Commerce colonial → compagnie | `cartography`, `banking`, `economics` | 660 | 50 | comptoir colonial, épices, sucre | biens nouveaux, risques et dépendances |
| `publicHealth` | Santé publique → hygiène | `anatomy`, `chemistry` | 640 | 45 | égouts, dispensaire | réduit les épidémies, soutient la croissance |

### Âge 10 — `industrial`

| ID | Technologie → invention | Prérequis | Coût | Durée | Débloque | Effet de gameplay |
| --- | --- | --- | --- | --- | --- | --- |
| `coalPower` | Charbon → mine et chaudière | `steamPower`, `deepMining` | 720 | 50 | mine de charbon, chaudière | énergie abondante, pollution |
| `steel` | Acier → convertisseur | `ironWorking`, `coalPower` | 740 | 50 | aciérie, acier | matériau de structure et de machine |
| `railways` | Chemin de fer → locomotive | `steamPower`, `cobbledRoads`, `economics` | 780 | 55 | gare, rail | transport de masse, marchés nationaux |
| `factorySystem` | Usine → chaîne de montage | `manufactures`, `coalPower` | 740 | 50 | usine | production de masse, besoins urbains |
| `sanitation` | Assainissement → réseau | `publicHealth`, `chemistry` | 720 | 50 | égouts, traitement de l'eau | santé urbaine, croissance |
| `telegraph` | Télégraphe → information rapide | `economics`, `electricity?` → `coalPower` | 760 | 50 | bureau télégraphique | prix connus à distance, commerce plus sûr |
| `electrification` | Électricité → réseau | `coalPower`, `steel`, `telegraph` | 820 | 60 | centrale, éclairage | **porte l'âge 11** : énergie distribuée |

### Âge 11 — `modern`

| ID | Technologie → invention | Prérequis | Coût | Durée | Débloque | Effet de gameplay |
| --- | --- | --- | --- | --- | --- | --- |
| `combustionEngine` | Moteur à combustion → automobile | `steel`, `chemistry`, `railways`, acier 20 consommé | 840 | 55 | puits de pétrole, raffinerie, dépôt | transport routier, logistique flexible |
| `massProduction` | Production de masse → chaîne | `factorySystem`, `electrification` | 860 | 55 | usine modernisée, biens de consommation | volume, standardisation, chômage possible |
| `aviation` | Aviation → avion | `combustionEngine`, `telegraph` | 880 | 60 | aéroport | commerce rapide et lointain |
| `modernMedicine` | Médecine moderne → antibiotiques | `sanitation`, `chemistry` | 820 | 50 | hôpital moderne | mortalité réduite, croissance |
| `telecommunications` | Télécommunications → téléphone | `telegraph`, `electrification` | 860 | 55 | central téléphonique | marchés interconnectés |
| `fertilizers` | Engrais azotés → synthèse | `chemistry`, `coalPower` | 840 | 55 | usine d'engrais | rendement agricole majeur, dépendance énergétique |
| `computing` | Ordinateur → calculateur | `electrification`, `telecommunications` | 900 | 60 | centre de calcul | **porte l'âge 12** : automatisation |

### Âge 12 — `information`

| ID | Technologie → invention | Prérequis | Coût | Durée | Débloque | Effet de gameplay |
| --- | --- | --- | --- | --- | --- | --- |
| `automation` | Automatisation → robot | `computing`, `massProduction`, électronique 20 consommée | 940 | 60 | usine automatisée | moins de bras pour plus de volume |
| `internet` | Internet → réseau mondial | `computing`, `telecommunications` | 960 | 60 | centre de données, réseau | prix et marchés en temps réel |
| `biotechnology` | Biotechnologie → génie génétique | `modernMedicine`, `chemistry`, `computing` | 960 | 60 | laboratoire de biotechnologie | santé, alimentation, matériaux |
| `renewableEnergy` | Énergies renouvelables → parc | `electrification`, `chemistry` | 940 | 60 | parc renouvelable | énergie peu polluante, coût d'installation |
| `logisticsNetworks` | Logistique globale → conteneur | `internet`, `aviation`, `automation` | 980 | 65 | port à conteneurs | capacité commerciale mondiale |
| `circularEconomy` | Économie circulaire → recyclage | `renewableEnergy`, `biotechnology` | 1000 | 70 | usine de recyclage | réduit les déchets, dépend des flux |

## 4. Compatibilité avec les technologies livrées

Les huit identifiants livrés sont **conservés** pour ne pas casser les
sauvegardes ni les tests. Leur âge et leur place changent ; leur effet survit.

| ID livré | Âge livré | Âge cible | Traitement |
| --- | --- | --- | --- |
| `cropRotation` | 1 | 2 | conservé, devient l'assolement simple |
| `masonry` | 1 | 2 | conservé |
| `tradeRoutes` | 1 | 4 | conservé, requiert `currency` |
| `irrigation` | 2 | 2 | conservé |
| `deepMining` | 2 | 4 | conservé, requiert `ironWorking` |
| `wheelbarrow` | 2 | 3 | conservé, requiert `wheel` |
| `cobbledRoads` | 3 | 4 | conservé |
| `winterWheat` | 3 | 6 | conservé, requiert `threeFieldRotation` |
| `wellShafts` | hors catalogue | hors catalogue | reste un prototype mesurable, non vendu (décision D1 du 2026-11-19) |

**Règle de migration (PROPOSITION).** Une sauvegarde qui possède déjà une
technologie en conserve l'effet, même si son âge minimum augmente ; le joueur
ne perd rien. Les nouvelles parties la voient à son nouvel âge. Aucun
identifiant n'est renommé sans alias.

## 5. Équilibrage de la recherche

### 5.1 Ce qui doit être vrai à chaque âge

- **Accessible** : au moins une technologie de l'âge est payable avec la
  trésorerie et les matériaux que l'âge produit.
- **Utile immédiatement** : chaque technologie débloque quelque chose que le
  joueur peut construire ou faire dans l'âge.
- **Pas de cul-de-sac** : aucune technologie n'est requise par une seule autre
  technologie sans usage propre.
- **Spécialisation possible** : à partir de l'âge 5, le joueur ne peut pas tout
  rechercher avant de progresser ; il choisit un axe (agricole, industriel,
  commercial, savant) et assume un retard ailleurs.

### 5.2 Le budget de recherche (provisoire)

| Âge | Technologies | Coût total indicatif | Revenu attendu | Lecture |
| --- | --- | --- | --- | --- |
| 1 | 7 | 200 | troc + premières ventes | tout est accessible, choix d'ordre |
| 2 | 7 | 650 | marché local | premières impasses de trésorerie |
| 3 | 7 | 1 100 | marché + artisanat | il faut choisir un axe |
| 4 | 6 | 1 330 | monnaie + routes | la recherche concurrence les bâtiments |
| 5 | 7 | 2 040 | commerce régional | bibliothèque nécessaire |
| 6 | 7 | 2 700 | domaines + foires | la recherche devient lente |
| 7 | 7 | 3 360 | banque + imprimerie | le savoir se diffuse |
| 8 | 6 | 3 280 | banque + manufactures | spécialisation scientifique |
| 9 | 6 | 3 860 | manufactures + colonial | capital et énergie |
| 10 | 7 | 5 280 | rail + usine | investissement lourd |
| 11 | 7 | 6 000 | industrie + services | massification |
| 12 | 6 | 5 780 | marché global | automatisation |

Ces montants sont des **ordres de grandeur de conception**, pas des mesures.
Ils devront être validés par le bench et les lignes de référence (phase H).

## 6. Points à arbitrer

- **Q1.** La recherche doit-elle rester un achat instantané (comme le build)
  ou devenir un projet à durée avec bâtiment de savoir ? Le dossier recommande
  le projet à partir de l'âge 4, mais c'est une mécanique nouvelle.
- **Q2.** Les prérequis matériels doivent-ils être **consommés** ou seulement
  **possédés** ? Le dossier recommande consommés pour créer des débouchés.
- **Q3.** Les technologies doivent-elles être **toutes** accessibles à terme
  (contrat §5) ou faut-il des exclusivités définitives ? Le dossier recommande
  aucune exclusive : la spécialisation vient du temps, pas d'un verrou.
- **Q4.** Faut-il un plafond de technologies par âge (pour éviter le
  « tout rechercher ») ? Le dossier recommande la pression économique, pas un
  plafond arbitraire.
- **Q5.** Le remappage des huit identifiants existants est-il accepté, ou
  faut-il créer de nouveaux identifiants et garder les anciens en alias
  lecture seule ?
