# 09 — Progression guidée et jalons

Statut : **PROPOSITION**, contrainte par **D1 (progression guidée, validée)**,
**D3 (jalon alimentaire ponctuel, validée)** et **D2 (avertissement de capacité,
validée)**. Le build livré a trois âges et des jalons tous requis (FAIT) ; la
cible en propose douze, avec des portes multi-dimensionnelles.

## 1. Principes

1. **Les jalons structurent, ils ne scriptent pas.** Le joueur choisit l'ordre,
   la méthode et le moment ; les jalons disent ce qui manque, pas quoi faire.
2. **Tous les jalons d'un âge sont requis pour avancer.** Un âge n'est pas une
   liste de quêtes facultatives ; c'est un seuil de capacité.
3. **La transition est déclenchée par le joueur.** Aucun passage automatique,
   aucun minuteur (P4).
4. **Chaque jalon lit un fait canonique.** Technologie, bâtiment, population,
   stock, capacité, marché. Pas d'XP, pas de score caché.
5. **Chaque jalon est explicable.** Le panneau montre l'exigence, la valeur
   actuelle et ce qui reste.
6. **Aucun jalon ne bloque une construction.** Le joueur construit ce qu'il
   veut ; c'est l'admission et la progression qui attendent (D2).

## 2. Les cinq familles d'objectifs

| Famille | Exemple | Rôle |
| --- | --- | --- |
| Survie | food 30, eau couverte, population logée | garantir que la colonie tient |
| Économique | trésorerie positive, marché actif, réserve | garantir que la colonie dure |
| Technologique | technologies et inventions | garantir la capacité |
| Structurel | bâtiments, routes, centre | garantir l'organisation |
| Historique | capacité signature de l'âge | garantir le franchissement |

Un âge combine au moins **trois familles** ; aucun âge ne se réduit à une seule
(pas de « 3 technologies et c'est fini »).

## 3. Distinguer trois objets

| Objet | Bloque l'âge ? | Rôle | Exemple |
| --- | --- | --- | --- |
| `GATE` | **oui** | condition de passage | `agriculture` + 8 bâtiments + pop 12 + food 30 |
| `OBJECTIF` | non | guide, suggestion, découverte | « construire un second puits » |
| `INDICATEUR` | non | information permanente | « couverture eau 91 % » |

Le panneau ne mélange pas les trois : les portes sont en haut, les objectifs
sont une liste douce, les indicateurs sont des jauges.

## 4. Les portes d'âge

Les valeurs sont **provisoires** ; la structure (technologie + bâtiment +
population + capacité) est la décision.

| Âge | Technologie | Bâtiment | Population | Capacité / stock | Objectif doux |
| --- | --- | --- | --- | --- | --- |
| 1 → 2 | `agriculture` | 8 bâtiments | 12 | food 30 (ponctuel, D3) | 2 fermes, 1 enclos |
| 2 → 3 | `bronzeWorking` | mine de surface | 18 | cuivre 10 + étain 10 | 1 marché, 1 archive |
| 3 → 4 | `ironWorking` | atelier de bronze | 24 | 12 bâtiments, pierre 50 | 1 route pavée |
| 4 → 5 | `lawCode` | tribunal | 30 | 20 routes, 200 pièces | 1 aqueduc en projet |
| 5 → 6 | `villaEconomy` | bibliothèque | 36 | food 100 | 1 aqueduc |
| 6 → 7 | `threeFieldRotation` | manoir | 42 | food 120, 20 livres | 1 guilde |
| 7 → 8 | `printing` | université | 48 | 20 livres | 1 banque |
| 8 → 9 | `scientificMethod` | académie | 54 | 50 livres | 1 observatoire |
| 9 → 10 | `steamPower` | manufacture | 60 | charbon 50, 1 000 pièces | 1 laboratoire |
| 10 → 11 | `electrification` | gare | 68 | acier 100, capacité électrique 50 | 1 usine |
| 11 → 12 | `computing` | hôpital moderne | 75 | électronique 50, capacité électrique 100 | 1 aéroport |
| 12 | — | — | — | âge terminal | — |

**Lecture.** Chaque porte mêle une **capacité** (technologie), une
**infrastructure** (bâtiment), une **population** (échelle) et un **stock**
(preuve que ça tourne). Aucune ne s'achète avec de l'argent seul.

## 5. Le jalon alimentaire (D3)

**Décision validée.** Le jalon est validé dès que le stock atteint
**ponctuellement 30 unités**. Aucune obligation de le maintenir plusieurs
ticks.

**Problème mesuré (Step140).** L'ouverture livrée démarre à 60 unités : le
jalon est donc coché par la dotation, puis perdu vers t=41–50 par la seule
conservation, et jamais regagné passivement. Il gate pourtant l'âge 1.

**Proposition de réconciliation.** Conserver exactement la règle D3 (un seul
instant, aucune durée), mais armer le jalon **la première fois que le stock
passe sous 30** puis le valider **au premier retour à 30 ou plus**. C'est
toujours un jalon ponctuel — aucune stabilité, aucun entretien — mais il ne
peut plus être offert par la dotation initiale.

```text
food30:
  armed    ← food < 30          (une seule fois)
  complete ← armed ET food >= 30
```

**À ARBITRER.** Si le propriétaire refuse tout état mémorisé, la seule autre
option est de baisser la dotation initiale sous 30 (changement de contenu), ou
d'accepter que le jalon soit gratuit au boot. Le dossier recommande le latch
« armé par le manque », qui respecte D3 à la lettre.

**Ce que D3 interdit.** Transformer le jalon en « rester ≥ 30 pendant N
ticks ». Le dossier ne le propose pas.

## 6. Les objectifs doux

Ils ne bloquent rien. Ils servent à :

- introduire une mécanique (premier grenier, premier marché) ;
- montrer une possibilité ouverte (aqueduc, université) ;
- encourager une chaîne (poterie, tissu) ;
- signaler une faiblesse (réserve d'eau, pollution).

Ils sont **contextuels**, jamais une liste de tâches permanente. Exemple :

> **Objectif — Sécuriser l'eau**
> Votre couverture est de 91 %. Un second puits la porterait à 100 %.
> *Facultatif.*

Un objectif qui n'apprend rien est supprimé.

## 7. Le panneau de progression

### 7.1 Contenu

```text
Âge 3 — Âge du Bronze
Prochain âge : Âge du Fer

PORTES
  ✔ bronzeWorking        (recherchée)
  ✔ atelier de bronze    (1)
  ○ population 24        (21 / 24)
  ○ 12 bâtiments         (10 / 12)
  ○ pierre 50            (32 / 50)

OBJECTIFS FACULTATIFS
  ○ marché local         (débloque le commerce)
  ○ route pavée          (relie le second quartier)

INDICATEURS
  nourriture 64 (5,3 ticks)   eau 92 %   emploi 21/24   net +3/tick
```

### 7.2 Règles d'affichage

1. **Une porte = exigence, valeur actuelle, reste.** Jamais un simple voyant.
2. **Aucune porte verte par défaut.** Une porte sans donnée est « inconnue »,
   pas « accomplie ».
3. **Le bouton d'avance est désactivé** tant que toutes les portes ne sont pas
   vertes, avec la liste de ce qui manque.
4. **Le clic affiche ce qui change** : nouveaux bâtiments, technologies,
   ressources, palier du centre.
5. **Aucune animation de récompense** qui masquerait l'information.
6. **Aucun compte à rebours** : la progression est une capacité, pas un timer.

## 8. Le passage d'âge

```text
1. Le joueur clique « Entrer dans l'âge du Fer ».
2. Le jeu vérifie toutes les portes.
3. Si une porte manque : refus explicite, liste des manques.
4. Si tout est vert :
   a. l'âge est incrémenté (jamais au-delà de 12) ;
   b. le centre peut être amélioré (coût payé) ;
   c. les technologies de l'âge deviennent disponibles ;
   d. les bâtiments de l'âge deviennent plaçables ;
   e. le marché passe au palier suivant ;
   f. le journal consigne l'âge et la date du tick.
5. Aucun retour en arrière (pas de « désavancer »).
```

**Règle de borne.** `advanceAge` refuse un âge sans définition (correction T8
du Step140). L'âge 12 est terminal : aucun bouton.

## 9. Ce qui doit être vrai à chaque âge

| Test | Critère |
| --- | --- |
| Accessibilité | toutes les portes sont atteignables avec les ressources de l'âge |
| Lisibilité | le panneau nomme chaque manque sans ouvrir l'inspecteur |
| Liberté | au moins deux ordres de réalisation possibles |
| Non-régression | aucune porte ne dépend d'un bâtiment impossible à payer |
| Déterminisme | l'évaluation ne lit que l'état canonique |
| Récupération | une colonie en crise peut encore atteindre la porte suivante |

## 10. Cas particuliers

### 10.1 Colonie en crise

Une famine ou une crise hydrique ne doit pas rendre la porte suivante
**définitivement** inatteignable. Les portes de population baissent si la
population baisse ; les portes de stock se regagnent. Aucune porte ne consomme
une ressource de façon irréversible.

### 10.2 Sauvegarde en cours d'âge

Un joueur qui charge une sauvegarde en âge 5 doit retrouver ses portes, ses
objectifs et ses indicateurs. Les latches (food30) sont persistés ; les
objectifs doux sont recalculés.

### 10.3 Vieille sauvegarde (3 âges)

Une sauvegarde v24 en âge 3 doit rester jouable. La migration propose de la
placer en âge 3 de la nouvelle grille, avec les portes de l'âge 3 ; les
technologies existantes comptent ; aucun contenu n'est perdu. Les détails sont
dans `10-technical-architecture.md`.

## 11. Information et alertes

| Situation | Alerte | Niveau |
| --- | --- | --- |
| Capacité d'accueil insuffisante | « Admission suspendue : nourriture 9/10 » | info |
| Logements vacants | « 2 logements libres, admission suspendue » | info |
| Porte proche | « Il manque 3 pierres pour l'âge du Fer » | info |
| Porte bloquée | « Aucune ferme : la nourriture ne peut pas atteindre 30 » | warning |
| Crise | famine, eau, pollution | critical |

Une alerte de porte ne doit **jamais** fire en permanence : elle apparaît
quand le manque est actionnable, pas dès l'ouverture.

## 12. Critères d'acceptation

1. Chaque âge a au moins trois familles de portes.
2. Chaque porte est atteignable sur au moins une ligne de référence.
3. Le panneau affiche exigence / actuel / reste pour chaque porte.
4. Aucun âge ne s'ouvre sans le clic du joueur.
5. Aucun âge au-delà de 12 n'est accepté.
6. Le jalon food30 respecte D3 (ponctuel) et n'est pas offert au boot.
7. Aucune construction n'est bloquée par un jalon.
8. Un joueur peut nommer ce qui lui manque sans ouvrir l'inspecteur.

## 13. Points à arbitrer

- **Q1.** Le latch « food30 armé par le manque » est-il acceptable, ou faut-il
  baisser la dotation initiale ? Le dossier recommande le latch.
- **Q2.** Les objectifs doux doivent-ils être **désactivables** (mode sandbox
  pur) ? Le dossier recommande oui, sans impact sur les portes.
- **Q3.** Les portes doivent-elles inclure une **condition de marché** (âge 5+)
  pour forcer la découverte du commerce ? Le dossier recommande non : le
  commerce reste une capacité, pas une obligation.
- **Q4.** Faut-il un **écran de transition** (résumé des nouveautés) ou une
  simple notification ? Le dossier recommande un résumé court, informatif, sans
  cinématique.
