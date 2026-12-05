# 02 — Chronologie historique et identités des âges

Statut : **PROPOSITION** de chronologie, contrainte par **D11 (validée)** :
10 à 12 âges, départ à l'âge de la pierre, progression historique crédible.
Douze âges sont proposés. Les noms, le nombre exact et les dates restent
**À ARBITRER** ; les portes, elles, sont conçues pour être capability-based.

## 1. Méthode

Une période historique n'est pas une condition de jeu. La chronologie mélange
trois choses qu'il faut distinguer :

| Notion | Rôle dans NOVA |
| --- | --- |
| **Période historique** | ancrage crédible, vocabulaire, ambiance visuelle |
| **Rupture technologique** | ce qui change réellement les possibilités |
| **Transformation sociale/économique** | ce qui change l'organisation de la colonie |

Un âge est retenu s'il apporte **au moins une rupture technologique et une
transformation économique**. Une simple période sans rupture (par exemple
« Bas Moyen Âge » séparé de « Haut Moyen Âge ») n'est pas un âge : c'est une
subdivision, et elle est refusée.

**FAIT de départ.** Le build livré a trois âges (*Founding*, *Expansion*,
*Prosperity*) et huit technologies. La cible ci-dessous propose douze âges ;
elle ne décrit pas l'état actuel et n'autorise aucune migration immédiate.

## 2. Vue d'ensemble

| # | ID | Nom | Ancrage | Identité en une phrase | Rupture majeure |
| --- | --- | --- | --- | --- | --- |
| 1 | `stone` | Âge de la Pierre | Paléolithique/mésolithique | Survivre en cueillant et en chassant | outils, feu, campement |
| 2 | `neolithic` | Âge Néolithique | ~9000–3000 av. J.-C. | Se poser et produire sa nourriture | agriculture, élevage, poterie |
| 3 | `bronze` | Âge du Bronze | ~3000–1200 av. J.-C. | Organiser la cité et le métal | bronze, roue, écriture |
| 4 | `iron` | Âge du Fer | ~1200–500 av. J.-C. | Relier et administrer | fer, routes, monnaie, loi |
| 5 | `classical` | Antiquité classique | ~500 av. J.-C.–500 apr. J.-C. | Construire grand et loin | aqueduc, béton, bibliothèque |
| 6 | `earlyMedieval` | Haut Moyen Âge | ~500–1000 | Tenir et défricher | manoir, charrue lourde, moulin |
| 7 | `highMedieval` | Moyen Âge central | ~1000–1450 | Apprendre et échanger | université, banque, imprimerie |
| 8 | `renaissance` | Renaissance | ~1450–1600 | Comprendre et représenter | méthode scientifique, anatomie |
| 9 | `enlightenment` | Lumières | ~1600–1750 | Mesurer et produire | vapeur, chimie, manufacture |
| 10 | `industrial` | Ère industrielle | ~1750–1900 | Massifier | charbon, acier, rail, usine |
| 11 | `modern` | Ère moderne | ~1900–1970 | Intégrer et soigner | électricité, pétrole, santé |
| 12 | `information` | Ère de l'information | ~1970–aujourd'hui | Automatiser et connecter | informatique, réseaux, automation |

**Justification du découpage.** Il suit les ruptures qui changent la
production, pas les dynasties : sédentarisation, métallurgie, organisation
écrite, infrastructure de masse, féodalité agraire, savoir institutionnel,
science quantitative, énergie fossile, réseaux électriques puis numériques.
Chaque âge a une **ressource ou une capacité signature** qui n'existe pas
avant.

## 3. Fiches détaillées

Chaque fiche suit les quinze points demandés par le brief. Les coûts, seuils et
rendements sont **provisoires** (voir §5). Les technologies citées sont
détaillées dans `03-technology-tree.md`.

---

### Âge 1 — `stone` — Âge de la Pierre

1. **Nom.** Âge de la Pierre.
2. **Période / identité.** Paléolithique et mésolithique ; bandes de
   chasseurs-cueilleurs, abri saisonnier, feu.
3. **Niveau de développement.** Campement de 10 à 15 personnes ; pas de
   production agricole ; stockage minimal ; survie dépendante du territoire.
4. **Technologies caractéristiques.** Taille du silex, maîtrise du feu,
   cueillette organisée, cordage, creusement de puits, abri, **agriculture**
   (technologie de sortie).
5. **Inventions majeures.** Outils de pierre, feu contrôlé, récipients,
   premiers puits, premiers abris semi-permanents.
6. **Nouveaux bâtiments.** Centre-campement, abri (`residence`), puits,
   cabane de cueillette, cabane de pêche, camp de bûcherons, carrière de
   surface, atelier de taille, clairière (`park`), fosse de stockage.
7. **Nouvelles ressources.** `wood`, `stone`, `water`, `food` (baies, gibier,
   poisson), `planks` (planches grossières), `tools` (silex), `money`
   (troc comptabilisé, pas monnaie frappée).
8. **Nouveaux métiers.** Bûcheron, tailleur de pierre, cueilleur, pêcheur,
   artisan de silex.
9. **Unités.** Aucune. NOVA ne simule pas d'unités ; la population reste
   agrégée (ADR-004). Les « expéditions » sont hors périmètre.
10. **Chaînes.** Bois → planches ; silex + bois → outils ; cueillette/pêche →
    nourriture consommable.
11. **Économie.** Autosuffisance ; pas de marché ; la monnaie est un compte de
    troc local, pas une devise.
12. **Commerce.** Aucun marché formel. Le commerce de présence du build peut
    subsister comme fiction locale (D8 : mécanisme transitoire).
13. **Centre.** Campement : stockage de base, filet alimentaire, un emplacement
    de feu.
14. **Porte vers l'âge 2.** `agriculture` + 8 bâtiments opérationnels +
    population 12 + nourriture 30 (D3 : ponctuel).
15. **Changement concret.** Le joueur cesse de dépendre d'un stock qui s'épuise
    et commence à produire un flux alimentaire renouvelable.

---

### Âge 2 — `neolithic` — Âge Néolithique

1. **Nom.** Âge Néolithique.
2. **Période / identité.** Révolution néolithique ; sédentarisation,
   domestication, village.
3. **Niveau de développement.** Village de 12 à 18 habitants ; première
   division du travail ; stockage saisonnier.
4. **Technologies caractéristiques.** Élevage, poterie, tissage, maçonnerie
   sèche, irrigation simple, **bronzeWorking** (technologie de sortie).
5. **Inventions majeures.** Charrue à main, roue à potier, métier à tisser,
   grenier, enclos, irrigation par rigole.
6. **Nouveaux bâtiments.** Ferme, grenier, enclos d'élevage, four de potier,
   métier à tisser, mine de surface, atelier de bronze.
7. **Nouvelles ressources.** `grain`, `milk`, `hides`, `wool`, `clay`,
   `pottery`, `cloth`, `copperOre`, `tinOre`, `bronze`.
8. **Nouveaux métiers.** Agriculteur, berger, potier, tisserand, mineur de
   surface, bronzier.
9. **Unités.** Aucune ; le bétail est une ressource abstraite (`horses` plus
    tard), pas un agent.
10. **Chaînes.** Grain → farine (plus tard) ; laine → tissu ; argile → poterie ;
    cuivre + étain → bronze ; cuir → vêtements.
11. **Économie.** Première valeur ajoutée : la poterie et le tissu valent plus
    que leurs matières. Le stockage devient une décision (grenier vs maison).
12. **Commerce.** Troc local à prix fixes, pas de marché simulé. Les biens
    finis s'échangent contre des matières premières.
13. **Centre.** Village : administration naissante, stockage élargi, première
    place de marché informelle.
14. **Porte vers l'âge 3.** `bronzeWorking` + une mine de surface + population
    18 + 10 cuivre et 10 étain en stock.
15. **Changement concret.** Apparition de la **première chaîne de
    transformation non alimentaire** et d'un surplus stockable.

---

### Âge 3 — `bronze` — Âge du Bronze

1. **Nom.** Âge du Bronze.
2. **Période / identité.** Cités-États, palais, scribes, premiers empires.
3. **Niveau de développement.** Petite ville de 18 à 24 habitants ; artisanat
   spécialisé ; comptabilité.
4. **Technologies caractéristiques.** Roue, charrue, écriture, arpentage,
   **ironWorking** (technologie de sortie).
5. **Inventions majeures.** Roue et charrette, charrue à soc, écriture
   administrative, sceau, marché local.
6. **Nouveaux bâtiments.** Atelier de bronze, charronnerie, marché, archive,
   tannerie, route empierrée.
7. **Nouvelles ressources.** `salt`, `leather`, `flour` (première mouture),
   `bricks` (remplacent la pierre sèche pour les bâtiments civils).
8. **Nouveaux métiers.** Forgeron, charron, scribe, arpenteur, marchand,
   boulanger.
9. **Unités.** Aucune. Les caravanes sont une **capacité de transport**, pas
   une unité déplaçable.
10. **Chaînes.** Grain → farine → pain ; cuir → produits finis ; argile →
    briques ; métal → outils/armes (les armes restent hors simulation).
11. **Économie.** Le marché local introduit le premier prix ; l'écriture permet
    de suivre les flux. La monnaie n'est pas encore frappée.
12. **Commerce.** Marché local à prix fixes, avec stocks ; le commerce de
    présence du build devient un prix de marché lisible.
13. **Centre.** Bourg : place de marché, archive, première administration
    territoriale.
14. **Porte vers l'âge 4.** `ironWorking` + un atelier de bronze + population
    24 + 12 bâtiments opérationnels + 50 pierre.
15. **Changement concret.** Le joueur peut **organiser** : registre, marché,
    routes, et une première spécialisation artisanale.

---

### Âge 4 — `iron` — Âge du Fer

1. **Nom.** Âge du Fer.
2. **Période / identité.** Cités, routes, monnaie, lois écrites.
3. **Niveau de développement.** Ville de 24 à 30 habitants ; réseau routier ;
   administration écrite.
4. **Technologies caractéristiques.** Métallurgie du fer, monnaie, routes,
   moulin à eau, **lawCode** (technologie de sortie).
5. **Inventions majeures.** Fer forgé, monnaie frappée, route carrossable,
   moulin à eau, code de loi.
6. **Nouveaux bâtiments.** Fonderie, hôtel de la monnaie, moulin à eau,
   tribunal, entrepôt, pont.
7. **Nouvelles ressources.** `iron`, `ironOre`, `coal` (première utilisation
   artisanale), `concrete` (précurseur, mortier de chaux).
8. **Nouveaux métiers.** Forgeron du fer, monnayeur, meunier, magistrat,
   garde, transporteur.
9. **Unités.** Aucune ; la garde est un service, pas une unité.
10. **Chaînes.** Fer → outils plus durables ; grain → farine → pain ; bois →
    planches → charpente ; chaux → mortier.
11. **Économie.** La monnaie permet la taxe et le prix ; le moulin libère de la
    main-d'œuvre agricole.
12. **Commerce.** Marché local avec offre/demande simple ; premières routes
    commerciales entre marchés voisins.
13. **Centre.** Forum : tribunal, marché, monnaie, administration.
14. **Porte vers l'âge 5.** `lawCode` + un tribunal + population 30 + 20
    cellules de route + 200 pièces.
15. **Changement concret.** Le joueur **relie** ses bâtiments et transforme le
    temps agricole libéré en artisanat.

---

### Âge 5 — `classical` — Antiquité classique

1. **Nom.** Antiquité classique.
2. **Période / identité.** Monde gréco-romain ; ingénierie civile, droit,
   bibliothèques, commerce maritime.
3. **Niveau de développement.** Cité de 30 à 36 habitants ; quartiers ;
   infrastructures de masse.
4. **Technologies caractéristiques.** Aqueduc, béton, bibliothèque, commerce
   lointain, médecine, **villaEconomy** (technologie de sortie).
5. **Inventions majeures.** Aqueduc, voûte et béton, bibliothèque publique,
   navire de commerce, bains publics, chirurgie.
6. **Nouveaux bâtiments.** Aqueduc, thermes, bibliothèque, clinique, comptoir
   commercial, port.
7. **Nouvelles ressources.** `books`, `paper` (précurseur), `glass`,
   `luxuryGoods` (prestige, export).
8. **Nouveaux métiers.** Ingénieur, médecin, bibliothécaire, navigateur,
   négociant, vigneron.
9. **Unités.** Aucune ; les navires sont une capacité logistique et
   commerciale.
10. **Chaînes.** Chauvre → béton ; sable → verre ; papyrus → livres ; raisin →
    vin.
11. **Économie.** Les services deviennent un besoin (santé, culture) ; le
    commerce lointain crée des écarts de prix régionaux.
12. **Commerce.** Marchés régionaux : plusieurs places, prix différents,
    transport nécessaire. Première simulation d'offre et de demande.
13. **Centre.** Basilique civique : tribunal, bibliothèque, marché, aqueduc.
14. **Porte vers l'âge 6.** `villaEconomy` + une bibliothèque + population 36
    + 100 nourriture.
15. **Changement concret.** Le joueur **construit grand** et doit entretenir
    des infrastructures qui desservent plusieurs quartiers.

---

### Âge 6 — `earlyMedieval` — Haut Moyen Âge

1. **Nom.** Haut Moyen Âge.
2. **Période / identité.** Déclin urbain, domaines ruraux, défrichement,
   monastères.
3. **Niveau de développement.** Bourg de 36 à 42 habitants ; économie
   domaniale ; première féodalité.
4. **Technologies caractéristiques.** Charrue lourde, assolement triennal,
   collier d'épaule, guildes, **threeFieldRotation** (technologie de sortie).
5. **Inventions majeures.** Charrue à roues, collier d'épaule, moulin
   hydraulique amélioré, charrette à cheval, manoir.
6. **Nouveaux bâtiments.** Manoir, villa, halle de guilde, chapelle, donjon,
   salaison.
7. **Nouvelles ressources.** `horses` (capacité de trait), `preservedFood`
   (salaison), `wool` en quantité, `stone` taillée.
8. **Nouveaux métiers.** Intendant, meunier, charron, maçon, moine copiste,
   garde seigneuriale.
9. **Unités.** Aucune ; la chevalerie n'est pas simulée.
10. **Chaînes.** Laine → drap ; lait → fromage ; grain → farine → pain ;
    sel + viande → conserve.
11. **Économie.** Le domaine produit pour se nourrir puis pour vendre le
    surplus ; la rente remplace l'impôt urbain.
12. **Commerce.** Foires périodiques ; prix locaux ; transport lent mais
    capacité accrue par le cheval.
13. **Centre.** Château/manoir : administration domaniale, justice, stockage,
    défense.
14. **Porte vers l'âge 7.** `threeFieldRotation` + un manoir + population 42 +
    120 nourriture + 20 livres (copiés).
15. **Changement concret.** La **productivité agricole** augmente assez pour
    nourrir des spécialistes non agricoles.

---

### Âge 7 — `highMedieval` — Moyen Âge central

1. **Nom.** Moyen Âge central.
2. **Période / identité.** Expansion urbaine, universités, banques, grandes
   foires, cathédrales.
3. **Niveau de développement.** Ville de 42 à 48 habitants ; corporations ;
   crédit ; construction en pierre.
4. **Technologies caractéristiques.** Moulin à vent, université, banque,
   papier, imprimerie, cartographie, **printing** (technologie de sortie).
5. **Inventions majeures.** Moulin à vent, presse à imprimer, lettre de
    change, université, portulan.
6. **Nouveaux bâtiments.** Moulin à vent, université, banque, imprimerie,
   halle de marché.
7. **Nouvelles ressources.** `paper`, `books`, `ink` (abstrait dans `books`),
    `credit` (état économique, pas ressource stockée).
8. **Nouveaux métiers.** Imprimeur, banquier, professeur, cartographe,
    architecte, marchand de foire.
9. **Unités.** Aucune ; les convois sont une capacité.
10. **Chaînes.** Chiffons/bois → papier → livres ; métal → caractères mobiles ;
    laine → drap → vêtements.
11. **Économie.** Le crédit permet d'investir avant d'avoir vendu ; les prix
    deviennent un objet d'information.
12. **Commerce.** Foires et banques : plusieurs marchés reliés, lettres de
    change, spécialisation régionale.
13. **Centre.** Hôtel de ville : université, banque, marché couvert, archives.
14. **Porte vers l'âge 8.** `printing` + une université + population 48 +
    20 livres.
15. **Changement concret.** Le **savoir devient un stock reproductible** : les
    technologies coûtent moins de temps et se diffusent.

---

### Âge 8 — `renaissance` — Renaissance

1. **Nom.** Renaissance.
2. **Période / identité.** Humanisme, anatomie, astronomie, perspective,
   mécanique, banque moderne.
3. **Niveau de développement.** Cité de 48 à 54 habitants ; académies ;
   ateliers mécaniques.
4. **Technologies caractéristiques.** Méthode scientifique, astronomie,
   anatomie, mécanique, comptabilité en partie double, **scientificMethod**
   (technologie de sortie).
5. **Inventions majeures.** Presse améliorée, télescope, horloge mécanique,
   pompe, comptabilité en partie double, anatomie descriptive.
6. **Nouveaux bâtiments.** Académie, observatoire, hôpital, atelier mécanique,
   atelier d'art.
7. **Nouvelles ressources.** `chemicals` (précurseur), `machinery`
   (précurseur), `books` en masse.
8. **Nouveaux métiers.** Savant, astronome, médecin, ingénieur, comptable,
    artiste.
9. **Unités.** Aucune.
10. **Chaînes.** Métal + bois → machines ; plantes/minerais → remèdes ;
    coton → étoffes fines.
11. **Économie.** L'investissement dans le savoir et les instruments devient
    rentable ; les ateliers mécaniques augmentent la productivité.
12. **Commerce.** Banques et comptabilité rendent le crédit et l'assurance
    possibles ; les prix régionaux sont comparables.
13. **Centre.** Palais civique : académie, hôpital, banque, observatoire.
14. **Porte vers l'âge 9.** `scientificMethod` + une académie + population 54 +
    50 livres.
15. **Changement concret.** La **recherche devient une activité économique**
    avec ses bâtiments et ses coûts, pas un achat instantané.

---

### Âge 9 — `enlightenment` — Lumières

1. **Nom.** Lumières (début de l'époque moderne).
2. **Période / identité.** Science quantitative, manufactures, empires
   commerciaux, première vapeur.
3. **Niveau de développement.** Ville de 54 à 60 habitants ; manufactures ;
   laboratoires ; premiers réseaux de transport.
4. **Technologies caractéristiques.** Vapeur, chimie, économie politique,
   manufactures, commerce colonial, santé publique, **steamPower**
   (technologie de sortie).
5. **Inventions majeures.** Machine à vapeur, pompe de mine, thermostat,
   chimie moderne, assurance, manufacture.
6. **Nouveaux bâtiments.** Pompe à vapeur, laboratoire, manufacture, bourse.
7. **Nouvelles ressources.** `coal` en masse, `chemicals`, `cotton`
   (importé).
8. **Nouveaux métiers.** Ingénieur, chimiste, manufacturier, assureur,
   commis, contremaître.
9. **Unités.** Aucune ; les navires restent une capacité.
10. **Chaînes.** Charbon → vapeur → travail mécanique ; chimie → engrais ;
    coton → textile de masse ; betterave → sucre.
11. **Économie.** L'énergie commence à remplacer la force animale ; le capital
    devient un facteur de production.
12. **Commerce.** Marchés coloniaux : des biens nouveaux entrent, avec des
    prix et des risques ; les compagnies commerciales apparaissent.
13. **Centre.** Hôtel de ville éclairé : bourse, laboratoire, manufacture,
    administration.
14. **Porte vers l'âge 10.** `steamPower` + une manufacture + population 60 +
    50 charbon + 1 000 pièces.
15. **Changement concret.** Le joueur découvre que **l'énergie est une
    ressource** et que la production peut se faire hors de la force humaine.

---

### Âge 10 — `industrial` — Ère industrielle

1. **Nom.** Ère industrielle.
2. **Période / identité.** Charbon, vapeur, acier, chemin de fer, urbanisation,
   hygiène publique.
3. **Niveau de développement.** Ville de 60 à 68 habitants ; quartiers
   industriels ; réseaux ferroviaires ; santé publique.
4. **Technologies caractéristiques.** Charbon, acier, chemin de fer, système
   d'usine, assainissement, télégraphe, **electrification** (technologie de
   sortie).
5. **Inventions majeures.** Locomotive, convertisseur Bessemer, usine, égout,
   télégraphe, éclairage électrique.
6. **Nouveaux bâtiments.** Mine de charbon, aciérie, gare, usine, égout,
   bureau télégraphique, centrale électrique primitive.
7. **Nouvelles ressources.** `steel`, `consumerGoods`, `electricity` (flux).
8. **Nouveaux métiers.** Mineur, sidérurgiste, cheminot, ouvrier d'usine,
   ingénieur sanitaire, télégraphiste.
9. **Unités.** Aucune ; le train est une infrastructure, pas une unité
   déplaçable.
10. **Chaînes.** Charbon + fer → acier ; acier + machines → rails ; charbon →
    électricité ; usine → biens de consommation.
11. **Économie.** La productivité explose, mais la pollution et les besoins
    urbains aussi. L'économie devient cyclique (surproduction, chômage).
12. **Commerce.** Marchés nationaux intégrés par le rail et le télégraphe ;
    les prix convergent, les chocs se propagent.
13. **Centre.** Hôtel de ville industriel : gare, usine, égouts, télégraphe.
14. **Porte vers l'âge 11.** `electrification` + une gare + population 68 +
    100 acier + 50 de capacité électrique.
15. **Changement concret.** Le joueur **massifie** : une chaîne ne sert plus
    une ville mais un réseau.

---

### Âge 11 — `modern` — Ère moderne

1. **Nom.** Ère moderne (XXe siècle).
2. **Période / identité.** Pétrole, électricité, automobile, aviation, santé de
   masse, production de masse.
3. **Niveau de développement.** Métropole de 68 à 75 habitants ; banlieues ;
   réseaux ; services publics.
4. **Technologies caractéristiques.** Électrification, moteur à combustion,
   production de masse, aviation, médecine moderne, télécommunications,
   engrais, **computing** (technologie de sortie).
5. **Inventions majeures.** Réseau électrique, automobile, avion, antibiotiques,
   engrais azotés, téléphone, ordinateur.
6. **Nouveaux bâtiments.** Centrale, puits de pétrole, raffinerie, dépôt de
   camions, aéroport, central téléphonique, hôpital moderne.
7. **Nouvelles ressources.** `oil`, `fertilizer`, `electronics`,
   `electricity` en masse (flux).
8. **Nouveaux métiers.** Électricien, mécanicien, pilote, chimiste, médecin,
   opérateur, informaticien.
9. **Unités.** Aucune ; les flottes aériennes sont une capacité logistique.
10. **Chaînes.** Pétrole → carburant → transport ; électricité → froid →
    conservation ; engrais → rendement agricole ; électronique → automatisation.
11. **Économie.** Le pétrole et l'électricité deviennent des intrants
    stratégiques ; la santé et l'éducation sont des services de masse.
12. **Commerce.** Marchés internationaux ; les prix dépendent de l'énergie et
    du transport ; les chocs pétroliers sont un risque systémique.
13. **Centre.** Centre civique moderne : hôpital, université, aéroport,
    centrale, administration.
14. **Porte vers l'âge 12.** `computing` + un hôpital moderne + population 75
    + 50 électronique + 100 de capacité électrique.
15. **Changement concret.** Le joueur **intègre** des réseaux : eau, énergie,
    santé, transport, information.

---

### Âge 12 — `information` — Ère de l'information

1. **Nom.** Ère de l'information.
2. **Période / identité.** Informatique, réseaux, automatisation, marché
   global, biotechnologies, transition énergétique.
3. **Niveau de développement.** Métropole de 75 habitants et plus ; automatisation ;
   services avancés ; économie circulaire.
4. **Technologies caractéristiques.** Informatique, automatisation, Internet,
   biotechnologie, énergies renouvelables, logistique globale, **circularEconomy**
   (technologie terminale).
5. **Inventions majeures.** Ordinateur personnel, réseau mondial, robotique,
   thérapies géniques, énergie renouvelable, recyclage industriel.
6. **Nouveaux bâtiments.** Centre de données, usine automatisée, port à
   conteneurs, laboratoire de biotechnologie, usine de recyclage, parc
   d'énergies renouvelables.
7. **Nouvelles ressources.** `electronics` en masse, `consumerGoods`,
    `recycledMaterials` (nouvelle catégorie), `electricity` verte.
8. **Nouveaux métiers.** Ingénieur logiciel, roboticien, data scientist,
    biologiste, logisticien, technicien en énergies.
9. **Unités.** Aucune ; la logistique reste agrégée.
10. **Chaînes.** Sable + cuivre → électronique ; électronique + machines →
    automatisation ; déchets → matières recyclées.
11. **Économie.** L'information réduit les coûts de coordination ; le capital
    immatériel compte ; la circularité internalise les déchets.
12. **Commerce.** Marché global en temps réel ; prix connus instantanément ;
    spécialisation fine ; risques de dépendance.
13. **Centre.** Centre de commandement : données, logistique, recherche,
    administration.
14. **Porte suivante.** Aucune : âge terminal (D11 ne demande pas d'âge
    futuriste).
15. **Changement concret.** Le joueur **automatise** ce qu'il faisait à la
    main et arbitre entre croissance, énergie et circularité.

## 4. Les portes d'âge (vue consolidée)

Chaque porte combine **capacité**, **infrastructure**, **population** et
**stock**. Aucune ne dépend d'un compteur abstrait. Les valeurs sont
provisoires ; la structure est la décision.

| De → vers | Technologie | Bâtiment | Population | Stock / capacité |
| --- | --- | --- | --- | --- |
| 1 → 2 | `agriculture` | 8 bâtiments | 12 | food 30 (ponctuel, D3) |
| 2 → 3 | `bronzeWorking` | mine de surface | 18 | cuivre 10 + étain 10 |
| 3 → 4 | `ironWorking` | atelier de bronze | 24 | 12 bâtiments + pierre 50 |
| 4 → 5 | `lawCode` | tribunal | 30 | 20 routes + 200 pièces |
| 5 → 6 | `villaEconomy` | bibliothèque | 36 | food 100 |
| 6 → 7 | `threeFieldRotation` | manoir | 42 | food 120 + 20 livres |
| 7 → 8 | `printing` | université | 48 | 20 livres |
| 8 → 9 | `scientificMethod` | académie | 54 | 50 livres |
| 9 → 10 | `steamPower` | manufacture | 60 | charbon 50 + 1 000 pièces |
| 10 → 11 | `electrification` | gare | 68 | acier 100 + capacité électrique 50 |
| 11 → 12 | `computing` | hôpital moderne | 75 | électronique 50 + capacité électrique 100 |
| 12 → — | — | — | — | âge terminal |

**Lecture.** La technologie est nécessaire mais jamais suffisante : il faut
aussi l'infrastructure qui prouve la capacité, la population qui la fait
vivre, et le stock qui montre qu'elle tourne. C'est l'application de D1
(progression guidée, liberté de méthode) et du constat Step140 (les âges
livrés s'ouvrent sur un achat d'argent, pas sur une capacité).

## 5. Ce qui est provisoire

- **Les valeurs** (populations, stocks, coûts) : elles seront calibrées sur les
  lignes de référence et le bench self-play, phase par phase.
- **Les frontières historiques** : elles sont indicatives. Une civilisation
  peut atteindre le Néolithique sans agriculture intensive, ou l'Industrie
  sans chemin de fer ; les portes concrètes seront réévaluées.
- **Le nombre exact d'âges** : douze est proposé ; onze ou dix restent
  compatibles avec D11 si un âge ne justifie pas sa rupture.
- **Les âges 11–12** : ils sont conçus pour la cohérence de la cible, mais
  restent les plus éloignés du build et les plus susceptibles d'être découpés
  différemment.

## 6. Ce qui n'est pas un âge

| Candidat | Refus | Raison |
| --- | --- | --- |
| « Bas Moyen Âge » séparé | non | même rupture technique que le Moyen Âge central |
| « Âge du commerce » | non | le commerce est une capacité transversale, pas une période |
| « Âge des colonies » | non | hors périmètre (pas de multi-établissement) |
| « Âge spatial / nano » | non | aucune rupture de production simulable dans le périmètre |
| « Âge de la guerre » | non | la guerre reste secondaire et hors simulation |

## 7. Risques de la chronologie

1. **Volume.** Douze âges × 5–8 technologies × 4–6 bâtiments = un contenu
   considérable. La roadmap impose des livraisons partielles, jamais un
   « tout ou rien ».
2. **Linéarité.** Le risque est de transformer la chronologie en couloir. Les
   jalons doivent laisser plusieurs compositions possibles (agricole,
   artisanale, commerçante) à chaque âge.
3. **Trou de gameplay.** Un âge sans nouvelle contrainte (comme l'âge 2 livré,
   FAIT Step140) est un échec de conception. Chaque fiche ci-dessus nomme au
   moins une contrainte et une capacité nouvelles.
4. **Historique vs jeu.** Certaines technologies arrivent « trop tôt » ou
   « trop tard » par rapport aux dates. La règle est la crédibilité de la
   rupture, pas l'exactitude de la date.
