# 08 — Gestion automatique de la main-d'œuvre

Statut : **PROPOSITION**, contrainte par **D5 (validée)** : affectation
automatique selon les besoins réels, priorités nourriture → eau → secondaire,
sans surproduction inutile. Le build livré a une affectation gloutonne
ferme → puits → reste, un colon par poste (FAIT, `src/domain/jobs/jobs.ts`).

## 1. Ce que le build fait aujourd'hui (FAIT)

| Règle | Comportement | Limite mesurée (Step140) |
| --- | --- | --- |
| Un colon = un poste | `jobCapacity = 1` | aucun bras libre à toute population |
| Ordre | fermes, puis puits, puis le reste par cellule | les postes excédentaires capturent les bras |
| Atelier conditionnel | pas de bras sans bois pour son lot | évite l'atelier qui bloque le camp |
| Réserve hydrique | puits prioritaires en crise | latching, stable depuis Step082b |
| Sur-effectif | non plafonné au besoin | +1 puits à pop 10 = 0 eau de plus |
| Explication | `no-workers` / `no-input` par poste | pas de vue agrégée du besoin |

Le défaut n'est pas l'ordre : c'est l'**absence de plafond au besoin** et
l'**absence de lecture agrégée**. D5 demande de corriger les deux.

## 2. Les secteurs

Chaque bâtiment appartient à un **secteur** ; chaque secteur a une **demande**
calculée depuis l'état canonique.

| Secteur | Bâtiments | Demande | Priorité de base |
| --- | --- | --- | --- |
| `survivalFood` | ferme, cueillette, pêche | nourrir la population + réserve | 0 |
| `survivalWater` | puits, aqueduc | abreuver la population | 0 |
| `enabler` | camp, carrière, mine, moulin | fournir l'intrant critique d'une chaîne active | 1 |
| `transformation` | atelier, four, fonderie, usine | transformer les stocks disponibles | 2 |
| `construction` | chantiers (si modélisés) | construire les bâtiments planifiés | 3 |
| `services` | clinique, hôpital, école, thermes | couvrir la population | 4 |
| `commerce` | marché, comptoir, port, banque | écouler les surplus, acheter les manques | 5 |
| `research` | archive, bibliothèque, université | faire avancer un projet | 5 |
| `culture` | chapelle, parc, atelier d'art | satisfaction, prestige | 6 |

**Décision.** La priorité de base est un **ordre de classe**, pas un poids
arithmétique. Un besoin vital passe toujours avant un besoin secondaire, même
si le second est plus « rentable ».

## 3. Calcul de la demande

### 3.1 Survie

```text
besoinNourriture = ceil((population × conso + perte) / rendementParFerme)
besoinEau        = ceil(population / rendementParPuits)
```

- `rendementParFerme` inclut les technologies (`cropRotation`, `irrigation`,
  `winterWheat`) et la saison (récolte réduite en saison maigre).
- `perte` applique la conservation alimentaire (3 %/tick) et la réserve cible
  (5 ticks, doctrine Step068) : on ne vise pas l'égalité, on vise une réserve.
- `besoinEau` est borné par `waterWorkerReserve` en crise (règle livrée).

**Plafond D5.** Les postes de survie au-delà du besoin **ne reçoivent pas de
bras** : ils restent construits, actifs et non staffés **volontairement**. Ils
peuvent être réactivés si la population augmente ou si la production baisse.
C'est le changement d'équilibre que D5 autorise.

### 3.2 Intrants critiques

Un bâtiment de transformation n'est staffé que si :

1. ses entrées sont disponibles (stock ou production du tick) ;
2. sa sortie a un **débouché** (stock bas, demande, construction, commerce).

Sinon il est `no-input` ou `no-demand`, et son bras va ailleurs.

### 3.3 Services, commerce, recherche

- **Services** : un poste par bâtiment, si la couverture de la population est
  inférieure à la cible (par exemple 1 clinicien pour 30 habitants).
- **Commerce** : un poste par bâtiment commercial, si le volume à écouler
  dépasse ce qu'un poste peut traiter.
- **Recherche** : un poste par bâtiment de savoir, **uniquement** si un projet
  est actif.

### 3.4 Construction

Le build actuel construit en 2 ticks sans travailleur. Le dossier **ne propose
pas** d'ajouter des ouvriers de chantier : ce serait une mécanique nouvelle
sans preuve. La construction reste automatique, payée en matériaux et en
pièces.

## 4. Algorithme d'affectation

L'algorithme est **déterministe**, **sans aléatoire**, exécuté en fin de tick
(comme aujourd'hui), et lit l'état canonique.

```text
1. Calculer la demande de chaque secteur (entier).
2. Réserver la crise hydrique (règle livrée, priorité absolue).
3. Pour chaque classe de priorité 0 → 6 :
     a. ordonner les postes par (déficit décroissant, secteur, y, x, id)
     b. affecter un bras par poste tant qu'il reste des bras
     c. plafonner la survie au besoin (D5)
4. Laisser les bras restants inoccupés (réserve visible).
5. Écrire `staffed` et les raisons de rejet sur chaque poste.
```

**Règles de départage.** Jamais l'ordre d'insertion d'un objet : toujours
`y`, puis `x`, puis `id`, comme le build (P2).

## 5. Stabilité et anti-oscillation

Le risque mesuré du build est l'oscillation d'affectation (réserve hydrique
armée/désarmée, Step082a : 126 affectations en 200 ticks). Le nouveau système
doit être stable par construction.

### 5.1 Hystérésis

| Paramètre | Valeur proposée | Effet |
| --- | --- | --- |
| `ENTER_DEFICIT` | 1,00 | un secteur entre en demande quand il manque au moins un poste |
| `EXIT_DEFICIT` | 0,85 | il ne rend un bras que si le besoin tombe sous 85 % |
| `HOLD_TICKS` | 10 | un changement non urgent doit persister 10 ticks |
| `EMERGENCY` | famine, eau | changement immédiat, sans attente |

### 5.2 Verrou d'affectation

Chaque poste garde son affectation tant que :

- son secteur n'est pas en deficit au-delà de `EXIT_DEFICIT` ;
- aucun secteur de priorité supérieure n'est en deficit au-delà de
  `ENTER_DEFICIT` depuis `HOLD_TICKS` ;
- le bâtiment n'est pas mis au repos ou détruit.

**Conséquence.** Un poste stable ne bouge pas à chaque tick. Le joueur voit
une affectation qui change quand la situation change, pas un clignotement.

### 5.3 Critère d'acceptation

Sur une partie de 1 000 ticks, avec une colonie stable :

- **moins de 5 réaffectations** par secteur ;
- aucune oscillation sur 20 ticks consécutifs ;
- aucune famine causée par une réaffectation ;
- aucune production arrêtée alors que les intrants et les bras existaient.

Ces critères seront mesurés par un test dédié (phase F).

## 6. Explication au joueur

Chaque poste non staffé porte **une raison** :

| Code | Texte joueur | Sens |
| --- | --- | --- |
| `no-workers` | « Aucun travailleur libre » | tous les bras sont pris |
| `need-met` | « Besoin couvert » | poste excédentaire, volontairement vide (D5) |
| `no-input` | « Matière première insuffisante » | entrées absentes |
| `no-demand` | « Débouché saturé » | sortie déjà stockée |
| `lower-priority` | « Priorité inférieure » | un besoin vital passe avant |
| `reserved` | « Réservé à l'eau » | réserve hydrique |
| `mothballed` | « Mis au repos » | choix du joueur |
| `no-road` | « Aucun accès routier » | règle de staffing |

Le panneau de main-d'œuvre affiche, en plus de `workforce n/total` :

- le **besoin** par secteur (`fermes 6 / besoin 5`, `puits 6 / besoin 5`) ;
- les **postes excédentaires** et leur raison ;
- les **bras libres** et pourquoi ils le sont ;
- les **réaffectations récentes** (facultatif, pour le diagnostic).

C'est la correction de T1/T2 du Step140, intégrée à la conception.

## 7. Interaction avec D2 (admission)

D2 exige que l'admission dépende de la capacité réelle en nourriture, eau et
**main-d'œuvre**. Le dossier propose la lecture suivante :

```text
capacitéMainOeuvre = nombre de postes productifs que la colonie peut
                     réellement staffer sans dégrader un besoin vital
```

Un colon supplémentaire n'est admis que si :

1. `foodSustainablePopulation(production, grenier) >= population + 1` ;
2. `waterProduction >= population + 1` ;
3. `capacitéMainOeuvre >= population + 1` (un poste productif ou une réserve
   documentée).

**Conséquence.** Une maison construite sans ferme ni puits ne produit pas de
colon : elle attend. C'est exactement la décision D2 (« construction et
admission sont deux mécanismes distincts »).

**À ARBITRER.** La formule exacte de `capacitéMainOeuvre` (postes productifs,
réserve de sécurité, tolérance d'inactivité) reste ouverte. Le dossier
recommande de compter les postes **productifs** (survie + intrants critiques +
services couverts), pas les postes vides.

## 8. Interaction avec les autres systèmes

| Système | Interaction | Risque |
| --- | --- | --- |
| Production | l'affectation décide qui produit | un mauvais ordre arrête une chaîne |
| Économie | les bâtiments commerciaux consomment des bras | marché sans personnel |
| Technologies | changent les rendements et les besoins | recalcul des seuils |
| Saisons | réduisent la récolte | demande de fermes plus élevée |
| Pollution | peut fermer l'admission, pas le travail | croissance stoppée |
| D2 | l'admission dépend des bras | croissance trop lente si trop stricte |

## 9. Déterminisme et performance

- **Déterminisme.** Aucun aléatoire ; ordre total sur les postes ; calculs
  entiers ; l'état d'affectation est dérivé (sauf verrous d'hystérésis, à
  persister).
- **Performance.** Le calcul est O(nombre de postes) par tick, comme
  aujourd'hui. 100 bâtiments = 100 itérations ; négligeable.
- **Sauvegarde.** `staffed` reste dérivé ; les verrous (`allocationHold`)
  doivent être persistés pour ne pas réinitialiser l'hystérésis au chargement.

## 10. Risques

1. **Trop d'automatisation.** Le joueur ne comprend plus pourquoi un poste est
   vide. La réponse est la raison par poste, pas un réglage manuel.
2. **Trop de stabilité.** Un verrou trop long empêche de réagir à une crise.
   L'urgence doit toujours court-circuiter l'attente.
3. **Famine par priorité.** Si les services prennent des bras avant la
   nourriture, la colonie meurt. L'ordre de classe doit être absolu.
4. **Fausse capacité.** Compter les postes vides comme capacité de
   main-d'œuvre ferait croître la population sans travail. Le calcul doit lire
   les postes **productifs**.
5. **Compatibilité.** Le build a un ordre et des tests ; le nouveau système doit
   reproduire les cas existants avant de les remplacer.

## 11. Points à arbitrer

- **Q1.** La survie doit-elle être plafonnée au **besoin strict** ou au besoin
  + réserve ? Le dossier recommande besoin + réserve (5 ticks).
- **Q2.** Les services doivent-ils passer avant les intrants critiques ? Le
  dossier recommande non : nourrir et produire d'abord, soigner ensuite.
- **Q3.** Combien de ticks de verrouillage (`HOLD_TICKS`) ? Le dossier
  recommande 10, à mesurer.
- **Q4.** Faut-il une **priorité joueur** par secteur (curseur) ou seulement
  des mises au repos ? Le dossier recommande les mises au repos + une doctrine
  globale, pas un curseur par secteur.
- **Q5.** Les grands bâtiments doivent-ils avoir plusieurs postes (2–4) ?
  Le dossier recommande oui à partir de l'âge 5, avec la même allocation.
