# Step114 — Rendre le gouvernor intelligent (l'ordre se calcule, il ne se récite plus)

Statut : implémenté, mesuré, tests verts. **Aucune règle de jeu, aucun prix, aucune cible,
aucun poids ne bouge.** Seuls le joueur scripté des tests, le banc et une garde neuve changent.
Date : 26 novembre 2026.
Voir : `Step113-teach-the-governor.md` (le budget livré et le joueur élu),
`Step108-governor-build-order.md` (les trois ordres écrits),
`Step107-governor-objectives.md` (le barème), et — pour la suite du point 2 ci-dessous —
`Step115-reference-order.md` (les mêmes manques rangés selon The Crust et Kingdoms Reborn).

## 1. La demande, en une phrase

> « il faut rendre le gouverneur intelligent »

Jusqu'ici le gouvernor était **compétent mais bête d'une manière précise** : il portait un
ordre de construction écrit une fois pour toutes. `foodFirst` dit « les fermes avant les
lits » à tous les ticks, y compris quand tout le monde est logé et que le grenier déborde ;
`industryFirst` dit l'inverse au tick 2 400 comme au tick 1. Aucun des trois ordres ne regarde
ce qui manque **maintenant**.

Rendre le joueur intelligent, ici, veut donc dire une chose mesurable : **l'ordre des
chantiers se recalcule à chaque tick à partir des manques réels de la colonie.** Ce n'est pas
un solveur, pas d'aléatoire, pas d'apprentissage : c'est le même joueur, avec des yeux.

## 2. Ce qui a changé

| Élément | Fichier | Avant | Après |
|---|---|---|---|
| un ordre calculé | `tests/selfplay.governor.ts` | — | `urgencyOrder(state)` : les cinq groupes classés par manque |
| un quatrième ordre nommé | `tests/selfplay.governor.ts` | `shipped`, `foodFirst`, `industryFirst` | + **`urgency`** (`BuildOrder`) |
| le joueur intelligent, nommé | `tests/selfplay.governor.ts` | — | `ADAPTIVE_TUNING`, `ADAPTIVE_RESIDENCE` |
| les trois cartes du banc | `tests/selfplay.governor.ts` | dupliquées dans le banc | `BENCH_MAPS`, partagées avec la garde |
| le banc essaie l'ordre calculé | `tests/learn-governor.test.ts` | 36 postures | 36 écrites **+ 12 calculées** = **180 parties** |
| garde neuve | `tests/selfplay.test.ts` | — | l'ordre calculé bat l'ordre écrit là où il compte |

## 3. Comment il calcule (en mots simples)

Chaque groupe de croissance reçoit un **manque** entre 0 (rien ne manque) et 1 (il n'y a
rien), et le joueur construit le plus gros manque d'abord :

- **ferme** : les ticks de nourriture contre la cible de réserve (`planFoodReserve`), et le
  nombre de fermes que le plan demande — le pire des deux ;
- **puits** : les puits que le rendement nominal demande, ou les ticks d'eau contre deux —
  le pire des deux ;
- **logement** : les habitants sans lit ;
- **industrie** : le plus mauvais des trois stocks de la chaîne (bois, planches, outils)
  contre un par habitant — une colonie avec une carrière pleine et pas de camp n'est pas
  « riche en industrie », elle manque de bois ;
- **parc** : la pollution au-dessus de 60, là où la bande d'air commence à reposer les
  producteurs.

Un groupe qui n'a besoin de rien reste derrière, dans l'ordre livré. L'ordre ne change donc
**jamais la liste**, seulement la priorité du tick.

## 4. Le classement mesuré (180 parties, 2 400 ticks, 3 cartes)

`LEARN_GOVERNOR=1 node node_modules/vitest/vitest.mjs run tests/learn-governor.test.ts` (~200 s) :

| Rang | Mark moyen (pire carte) | Posture |
|---|---|---|
| **1** | **0,833** (0,826 sur `base`) | `ws:shipped get:managed houses:prefer order:`**`urgency`** |
| 2 | 0,833 | idem avec `ws:managed` (égalité) |
| 3 | 0,814 (0,798) | `houses:depth order:urgency` |
| 5 | 0,804 (0,792) | `houses:prefer order:foodFirst` — **le gagnant de Step113** |
| 49 | 0,379 — dernière | le joueur livré, sous les cibles strictes de Step109 |

Les cibles strictes de Step109 disent la même chose, plus nettement : **0,785** (rang 1) pour
l'ordre calculé, **0,761** (rang 5) pour l'ordre écrit, 0,379 pour le joueur livré.

Par carte, ordre écrit → ordre calculé (mêmes trois interrupteurs, même `houses:prefer`) :

| Carte | Écrit (`foodFirst`) | Calculé (`urgency`) |
|---|---|---|
| `base` | 0,826 | 0,826 |
| `mirror` | 0,795 | **0,841** |
| `far` | 0,792 | **0,832** |

C'est la lecture honnête du pas : sur la carte d'origine, **rien ne change**. Le gain
(+0,046 et +0,040) vient des deux cartes où l'ordre écrit se trompe — il paie des fermes que
la réserve n'a pas encore demandées pendant qu'un autre manque attend. Le joueur intelligent
n'est donc pas un meilleur joueur partout : c'est un joueur **moins fragile aux cartes**.

Le joueur calculé finit avec pop 67 / 62 / 60 et **57 / 54 / 51 lits au dernier palier**
(cible 18). Ce qu'il rate encore est le même qu'à Step113 : `feed` 1,8/5 et `tools` lus à
zéro par la facture D7 — des questions de doctrine, pas de joueur.

## 5. Ce que la garde tient

`works its build order out every tick (Step114 guard)`, sur les trois mêmes cartes :
`base 0,826→0,826 · mirror 0,795→0,841 · far 0,792→0,832`. Elle exige « au moins aussi bon
sur `base`, strictement meilleur sur les deux variantes », et vérifie que l'ordre calculé est
toujours une **permutation** des cinq groupes (un groupe oublié serait un autre joueur) et
que le manque le plus criant passe bien devant : grenier vide → ferme d'abord, citerne vide →
puits d'abord.

Elle ne touche pas `SHIPPED_TUNING`, ne re-enregistre aucun pin, et ne propose rien pour le
jeu : `src/` ne lit jamais ce joueur.

## 6. Validation

- `node node_modules/vitest/vitest.mjs run` : **270 passés, 6 ignorés** (44 fichiers) — +1
  garde (Step114).
- `./node_modules/.bin/tsc --noEmit` : OK. `./node_modules/.bin/eslint .` : OK.
- `node tools/testing/audit-vacuity.mjs` : 52 fichiers, 292 déclarations, **0 constat**.
- Banc : `LEARN_GOVERNOR=1 … tests/learn-governor.test.ts` — 180 parties, 200 s, classement
  ci-dessus.

## 7. Ouvert, pour le propriétaire

1. **Adopter le joueur calculé** (`ordering: "urgency"`) comme référence du banc. Même
   remarque qu'à Step113 : c'est une ligne, mais elle re-enregistre les pins qui décrivent le
   joueur livré (Step085, et le 0,804 de Step113).
2. **Rendre le calcul plus fin** : aujourd'hui les cinq manques ont le même poids, un lit et
   un tick d'eau pèsent pareil. Des poids par groupe seraient un réglage de plus — donc une
   décision, pas une évidence mesurée.
3. **Les deux manques connus** restent hors harnais : `feed` 5 ticks (grenier ou doctrine
   saisonnière) et `tools` lu sur un stock qui oscille avec la facture D7.
