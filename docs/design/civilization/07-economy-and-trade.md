# 07 — Économie et commerce simulé

Statut : **PROPOSITION**, contrainte par **D7 (économie progressive, validée)**
et **D8 (commerce simulé comme cible, validée)**. Le build livré a une économie
de taxes, commerce de présence et entretien (FAIT) ; il n'a **aucun marché**
depuis le Step065. La cible est une simulation par paliers.

## 1. Les trois couches

| Couche | Contenu | Source de vérité |
| --- | --- | --- |
| Physique | ressources, production, consommation, stocks, transport | `GameState` |
| Marché | offre, demande, prix, stocks de marché, échanges | `MarketState` |
| Finances publiques | taxes, dépenses, entretien, recherche, dette | `GameState.money` + flux |

**Règle.** Le marché ne crée aucune ressource : il déplace des biens produits
ou importés. La monnaie ne crée aucune ressource : elle paie du travail, des
matériaux et des services déjà produits.

## 2. Économie progressive par âge

| Âge | Sources de revenu | Dépenses | Décision économique |
| --- | --- | --- | --- |
| 1 | troc, vente de surplus | entretien, construction | survivre sans monnaie |
| 2 | troc, poterie/tissu | entretien, grenier | premier surplus |
| 3 | marché local, artisanat | marché, archive, bronze | premier prix |
| 4 | taxe monétaire, routes | monnaie, tribunal, moulin | investir ou thésauriser |
| 5 | commerce régional, services | aqueduc, bibliothèque, port | infrastructures vs commerce |
| 6 | rente domaniale, foires | manoir, guildes, défense | domaine vs ville |
| 7 | banque, imprimerie, foires | université, banque, halle | crédit et savoir |
| 8 | banque, manufactures, art | académie, hôpital, machines | science vs rendement |
| 9 | manufactures, colonial | vapeur, laboratoire, bourse | énergie et capital |
| 10 | rail, usine, acier | gare, usine, égouts | massifier ou Soigner |
| 11 | industrie, services, pétrole | réseau, santé, transport | énergie et qualité de vie |
| 12 | marché global, données | données, automatisation, recyclage | croissance vs circularité |

**Lecture.** Chaque âge ajoute **une source** et **un puits** ; aucun âge ne
demande de gérer toutes les sources précédentes d'un coup. C'est D7 appliqué à
la trésorerie.

## 3. Revenus

| Revenu | Formule (proposition) | Âge | Lisibilité |
| --- | --- | --- | --- |
| Taxe de base | 1 pièce/colon/tick | 1 | population × 1 |
| Taxe de qualité | +1/pièce par niveau de maison au-dessus de 1 | 4 | niveau visible |
| Commerce local | marge sur les ventes au marché | 3 | prix affiché |
| Services | recette des thermes, cliniques, universités | 5 | fréquentation |
| Rente domaniale | part de la production du manoir | 6 | surface exploitée |
| Crédit | intérêts des prêts (banque) | 7 | taux affiché |
| Export | vente à un marché extérieur | 5 | prix + transport |
| Tourisme/culture | prestige des bâtiments culturels | 8 | visiteurs |

**Règle.** Aucun revenu n'est « gratuit » : chaque ligne a une cause
canonique, un taux et une surface d'information. Pas de bonus caché.

## 4. Dépenses

| Dépense | Formule (proposition) | Période | Lisibilité |
| --- | --- | --- | --- |
| Entretien | 1 pièce/bâtiment opérationnel/tick | chaque tick | liste par bâtiment |
| Construction | coût en pièces + matériaux | à la pose | étiquette + plan |
| Recherche | coût en pièces + matériaux | à l'achat/projet | panneau techno |
| Import | prix du marché + transport | à l'achat | devis complet |
| Entretien d'infrastructure | routes, aqueduc, égouts | par tick ou par 20 ticks | ligne dédiée |
| Salaire public | services (médecins, professeurs) | par tick | bâtiment |
| Dette | intérêts | par tick | banque |

**Décision de conception.** L'entretien reste **par bâtiment opérationnel**,
comme le build (FAIT), et non par surface ou par habitant. Une usine coûte plus
qu'une cabane parce qu'elle est un bâtiment, pas parce qu'un coefficient
invisible s'applique.

## 5. Le marché : cinq paliers (0 à 4)

Le commerce ne doit pas fonctionner comme un marché développé à l'âge de la
pierre. Cinq paliers suffisent (0 à 4).

### Palier 0 — Troc local (âges 1–2)

- Pas de bâtiment de marché.
- Prix **fixes de référence**, pas de variation.
- Échanges limités au surplus et aux besoins locaux.
- Le commerce de présence du build peut subsister comme fiction : un atelier
  connecté rapporte un petit revenu, sans marché.

**Décision.** Ce palier est **transitoire** (D8). Il ne doit pas être présenté
comme la cible.

### Palier 1 — Marché local (âges 3–4)

- Bâtiment `market`, puis `marketHall`.
- Prix de référence fixes, stocks limités.
- Le joueur vend son surplus, achète ce qui manque.
- Aucun transport entre marchés : le marché est local.

### Palier 2 — Marchés régionaux (âges 5–7)

- Plusieurs marchés (3 à 5) avec des **prix différents**.
- Offre et demande locales ; le prix évolue.
- Transport nécessaire : capacité, distance, route.
- Première spécialisation régionale.

### Palier 3 — Marchés connectés (âges 8–10)

- Banque, crédit, assurance, bourse.
- Information de prix à distance (télégraphe).
- Arbitrage possible, mais coût de transport et risque.
- Crises locales propagées par les routes.

### Palier 4 — Marché global (âges 11–12)

- Prix en temps réel (téléphone, Internet).
- Portée mondiale, conteneurs, avions.
- Spécialisation fine, dépendances stratégiques.
- Chocs globaux (énergie, denrées).

## 6. Modèle de prix

### 6.1 État d'un marché

```text
MarketState
  id
  goods: Record<ResourceId, {
    stock        quantité disponible
    price        prix courant en centi-pièces (entier)
    reference    prix de référence (entier)
    lastDemand   demande observée au dernier calcul
    lastSupply   offre observée au dernier calcul
    updatedTick  dernier tick de calcul
  }>
  connected    marchés reliés (routes / port)
```

### 6.2 Calcul (proposition)

Toutes les `MARKET_INTERVAL = 5` ticks, pour chaque bien :

```text
demand  = besoins population + intrants bâtiments + offres d'achat
supply  = production locale + stock offert + importations
pressure = clamp((demand − supply) / max(1, demand + supply), −1, 1)
delta    = round(price × elasticity × pressure / 10)
price'   = clamp(price + delta, reference / 2, reference × 2)
```

- `elasticity` dépend de la classe du bien : 1 pour les denrées vitales,
  2 pour les biens manufacturés, 3 pour les luxes.
- Prix en **centi-pièces** (entier) pour éviter les flottants.
- Aucun aléatoire : le prix est une fonction déterministe de l'état.
- Le prix est **borné** à ×0,5–×2 de la référence : pas d'hyperinflation.

### 6.3 Demande

| Source | Calcul |
| --- | --- |
| Population | besoin par colon × population, modulé par la satisfaction |
| Bâtiments | entrées des recettes actives, lues sur les stocks |
| Construction | matériaux des chantiers en cours |
| Export | commandes des marchés connectés |
| Réserve stratégique | seuil de sécurité par ressource |

### 6.4 Offre

| Source | Calcul |
| --- | --- |
| Production locale | sorties des recettes du tick |
| Stock du joueur | quantité offerte à la vente |
| Importation | achat sur un marché connecté |
| Recyclage | matières récupérées (âge 12) |

### 6.5 Transport

- Chaque échange entre marchés exige une **capacité de transport** :
  charrette, navire, train, camion, avion.
- La capacité est une **somme de bâtiments et de technologies**, pas un agent.
- Le coût dépend de la distance, du poids et du mode.
- Sans capacité suffisante, l'échange est **refusé avec la raison** (« capacité
  de transport insuffisante », « aucune route »), jamais silencieux.

**Formule indicative.**

```text
coût = distance × poids × tarif_mode × (1 + congestion)
capacité_requise = poids × (1 + marge)
```

### 6.6 Arbitrage et spécialisation

Un joueur peut acheter bas sur un marché et revendre haut sur un autre. Pour
que ce soit une décision et non une boucle infinie :

1. le transport coûte ;
2. le stock du marché est limité ;
3. le prix réagit à l'achat (il monte) et à la vente (il baisse) ;
4. les biens périssables se dégradent ;
5. le marché ne peut pas acheter au-delà de sa trésorerie.

## 7. Ce que le joueur voit

Pour chaque bien :

```text
Grain            prix 12,4 ↑   (réf. 10)   stock 240   demande 18/tick
Contexte : récolte faible dans la région Nord, transport 3,2 pièces/unité
```

L'écran de commerce doit montrer :

- le **prix courant**, la **référence**, la **tendance** et la **raison** ;
- le **stock** du marché et le **stock** du joueur ;
- la **demande** et l'**offre** observées ;
- le **coût total** d'une transaction, transport inclus ;
- la **conséquence** prévue sur le prix (petite/moyenne/forte).

Un prix qui bouge sans raison affichée est un défaut de conception (P1).

## 8. Économie et autres systèmes

| Système | Interaction | Risque |
| --- | --- | --- |
| Production | le marché écoule les sorties, fournit les intrants | pénurie si le marché absorbe tout |
| Population | la satisfaction module la demande | demande qui s'effondre en crise |
| Main-d'œuvre | les bâtiments commerciaux consomment des bras | marché sans personnel |
| Technologie | débloque marchés, transport, information | marché trop tôt |
| Environnement | pollution et saisonnalité affectent l'offre | choc non expliqué |
| Jalons | certains exigent un marché ou un volume | jalon bloqué par le marché |

## 9. Performance et déterminisme

- **Complexité.** 45 biens × 6 marchés × 1 calcul tous les 5 ticks = 54
  évaluations de prix par tick en moyenne. Négligeable devant le tick actuel
  (0,156 ms mesuré à 136 bâtiments, FAIT Step103).
- **Déterminisme.** Aucun flottant dans l'état ; itération ordonnée des biens
  et des marchés ; pas d'aléatoire.
- **Sauvegarde.** `MarketState` est canonique (prix, stocks, dernier tick). La
  demande et l'offre sont **dérivées** et ne sont pas sauvegardées.
- **Mesure.** Avant toute optimisation, mesurer le tick avec 6 marchés et 45
  biens ; ne pas ajouter de cache sans preuve.

## 10. Risques

1. **Marché illisible.** Un prix qui varie sans explication est pire qu'un prix
   fixe. La raison et la tendance sont obligatoires.
2. **Arbitrage infini.** Sans coût de transport, le joueur achète bas et vend
   haut à l'infini. Les bornes et le transport sont la parade.
3. **Sur-simulation.** Un marché par village avec 45 biens est inutile. Le
   dossier recommande 3 à 6 marchés, pas un par bâtiment.
4. **Déséquilibre du début.** Le commerce ne doit pas remplacer la production :
   il déplace, il ne crée pas.
5. **Compatibilité.** Le marché actuel n'existe plus ; le nouveau est une
   mécanique neuve, pas une réparation. Il doit être livré par paliers.

## 11. Points à arbitrer

- **Q1.** Faut-il **conserver** le commerce de présence à l'âge 1–2, ou le
  supprimer au profit du troc ? Le dossier recommande de le conserver comme
  fiction transitoire, avec un texte explicite.
- **Q2.** Combien de marchés régionaux ? Le dossier recommande 3 au début, 6 au
  maximum, pour rester lisible.
- **Q3.** Les prix doivent-ils être **globaux** (un prix par bien) ou **par
  marché** ? Le dossier recommande par marché, sinon il n'y a pas de commerce.
- **Q4.** Faut-il des **agents marchands** (PNJ) ou une capacité agrégée ? Le
  dossier recommande agrégée (ADR-003) : pas d'agents.
- **Q5.** Le crédit et la dette doivent-ils exister dès l'âge 7 ou attendre
  l'âge 9 ? Le dossier recommande l'âge 7 (banque), avec un taux simple.
