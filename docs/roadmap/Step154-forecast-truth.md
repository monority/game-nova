# Step154 — La prévision dit la vérité (2026-12-05)

**Statut : LIVRÉ pour les lots 1 et 5 ; lots 2, 3, 4, 6, 7 et 8 NON COMMENCÉS.**

Ce pas répond à l'audit du 2026-12-05 : la conservation d'hiver était appliquée à
5 % par le tick et annoncée à 3 % par toutes les prévisions ; et le bouton
« Advance to Age 4 » ouvrait un âge sans contenu.

## 1. Une seule loi de taux (lot 1)

`foodSpoilageRate(tick)` est désormais la seule source du taux, et
`leanSeasonSpoilageRate()` la seule source du taux d'hiver. Les lisent :

- le tick (`applyFoodSpoilage`, `foodTicksRemaining`, `foodTicksToCap`,
  `projectFoodTick`) ;
- la doctrine de réserve (`planFoodReserve`, `forecastFoodReserve`,
  `foodSustainablePopulation`) ;
- l'horizon de saison maigre (`forecastLeanSeason`) ;
- l'alerte de spoilage (`foodSpoilageAlert`, qui reçoit maintenant l'état).

La doctrine de réserve garde **volontairement** le taux de base pour dimensionner
les fermes. Mesuré : la dimensionner sur le taux d'hiver faisait bouger la cible
d'une ferme toutes les quinze ticks, le gouverneur déplaçait des mains des puits
vers les champs, et une ligne qui atteignait pop 20 plafonnait à **18** avec un
grenier plus plein. Un plan est une doctrine annuelle ; l'hiver est chiffré par
`forecastLeanSeason`, qui lit son propre taux.

## 2. L'hiver n'a pas été adouci, il a été rendu visible

La surcharge a été essayée à **1 point** (hiver 4 %) en application de la règle
« l'hiver ne doit pas être trop punitif ». Mesure : la même ligne self-play
plafonne à **pop 18** au lieu de 20, parce qu'un hiver plus doux laisse la
colonie grandir au-delà de ses puits et que la crise hydrique reprend les deux
habitants que le grenier avait épargnés. Le chiffre est revenu à 2 points (hiver
5 %), et le commentaire de `conservation.ts` garde la mesure.

Le coût n'a donc pas bougé : il était déjà appliqué, il était simplement caché.
Le joueur voit maintenant 5 % en hiver, l'alerte le dit, et l'horizon de saison
annonce le manque (cas mesuré pop 10 / stock 50 : **33** unités, plus 23).

## 3. Dernier âge (lot 5)

- `maxAge()` est dérivé de `AGE_MILESTONES` (3 aujourd'hui).
- `applyAdvanceAge` refuse avec `maxAgeReached` ; `canAdvanceAge` est faux au
  dernier âge ; le panneau affiche « Final age » au lieu d'un bouton.
- Au chargement, un âge supérieur au maximum est **ramené** au maximum : une
  build qui offrait le bouton a pu sauvegarder à l'âge 4, et cet âge n'a rien à
  perdre. Pas de bump de `SAVE_VERSION`.

## 4. Copie et commentaires corrigés (partie du lot 7)

- `details.ts` : puits **+3 eau/tick** (le rendement est 3 depuis Step153 pas 9).
- `palette.ts` : le libellé de route suit l'âge (« Road (free) » avant l'âge 3).
- `environment.ts` : l'émission n'est **pas** conditionnée au staffing (Step083).
- `tick.ts` : regrowth ralenti en hiver, **2 bois → 2 planches**.
- `production.ts` : ferme 3/tick, puits base 3.
- `buildings.ts` : l'échelle des maisons est chiffrée sur les prix réels.
- `save-sections.ts` / `save-migrations.ts` : usure à partir de l'âge 3, version
  courante v25.

## 5. Mesures

| vérification | résultat |
| --- | --- |
| `tsc --noEmit` | 0 |
| `eslint .` | 0 |
| `vitest run` | **355 passés / 11 ignorés** (47 fichiers, 8 ignorés) |
| `audit-vacuity` | 0 finding (384 déclarations) |
| `check-scenarios` | **5/9**, inchangé (les journeys décrivent encore l'ancienne économie) |

## 6. Ce qui n'est pas fait, et pourquoi

- **Lot 2 (contenu des âges 1 et 2)** : non commencé. Les propositions
  (Agriculture payée en bois, `tradeRoutes` déplacée à l'âge 2, deux techs sur
  trois pour la porte) demandent une campagne de re-mesure du banc self-play.
- **Lot 3 (planches à l'âge 2)** : essayé puis **annulé**. Retirer le puits et la
  hutte du balayage des planches déplaçait dix gardes self-play (pop 20 → 18,
  eau 20 → 14) : le changement est réel mais doit être mesuré avec la passe de
  l'âge 2, pas embarqué dans un correctif de prévision.
- **Lot 4 (entretien)** : règle écrite (insatisfaction puis départ), non
  implémentée — le niveau 3 des maisons exige l'âge 3, que le propriétaire a
  renvoyé à la passe « fin ».
- **Lot 6 (scénarios)** : non commencé ; `check-scenarios` reste à 5/9.
- **`STATE.md`** : toujours en retard (lot 8).
