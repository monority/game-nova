# Step116 — Le barème dit la vérité (pas A du plan de correction)

Statut : implémenté, mesuré, tests verts. **Aucune règle de jeu, aucun prix, aucune cible, aucun
poids de barème ne bouge.** Seuls le joueur scripté des tests, le barème des tests et deux gardes
changent.
Date : 27 novembre 2026.
Voir : `PLAN-corrections-2026-11-27.md` (le plan, pas A), `Step115-reference-order.md` (l'ordre élu),
`Step114-smart-governor.md` (l'ordre calculé), `Step107-governor-objectives.md` (le barème d'origine),
`Step112-material-taxes.md` (l'entretien laissé sans conséquence, pas E du plan).

---

## 1. La demande

L'observation du gouvernor a produit sept incohérences, et le plan les a rangées en deux familles :
celles qui vivent dans le jeu (pas E et F, décisions du propriétaire) et celles qui vivent dans le
banc (pas A à D). Le pas A est le premier des quatre, et il passe en tête pour une raison précise :
**tant que la note ment, on ne peut pas mesurer les correctifs.**

Deux défauts, la même portée — ce que le banc dit d'une colonie :

1. la ligne `industry` comptait les bâtiments **actifs** (`b.active`) ;
2. la note était lue sur l'état final, c'est-à-dire sur un **tick de facture**.

## 2. Ce que ça donnait, chiffré

Sur la meilleure posture du banc (`ws:shipped get:managed houses:prefer order:layered`, carte `base`,
2 400 ticks) :

- `industry` lisait **6/6** alors que **un atelier sur quatre** avait un ouvrier : trois bâtiments
  éteints payaient exactement comme une industrie qui tourne ;
- `tools` lisait **3/8** sur l'état final, mais **24** au tick d'avant : 2 400 % 20 = 0, donc la note
  tombait à l'instant où la facture D7 venait d'être prélevée, c'est-à-dire au seul tick sur vingt
  où la colonie est la plus pauvre.

## 3. Ce que le pas change

| Fichier | Changement |
|---|---|
| `tests/selfplay.objectives.ts` | `industry` compte `b.active && b.staffed` — la lecture que `toolReserveTarget` (`src/domain/building/tools.ts`) facture déjà. `active` reste dans la conjonction : un bâtiment en veille peut porter un `staffed` périmé un tick. |
| `tests/selfplay.governor.ts` | `playGame` renvoie `markState` : l'état cloné au **dernier tick avant une facture** (`markTick = tickBudget - 1`, reculé d'un tick s'il tombe sur l'horloge `WEAR_INTERVAL_TICKS`). Un clone par partie, aucun état nouveau, `WEAR_INTERVAL_TICKS` importé de `src/` au lieu d'un 20 écrit. |
| `tests/learn-governor.test.ts` | les deux notes (mi-parcours et finale) lisent `markState` ; le mi-parcours passe à `MID_TICKS - 1` par la même règle. |
| `tests/selfplay.test.ts` | quatre gardes lisent `markState` ; deux d'entre eux voient leur affirmation changer (§5). |

Rien dans `src/`. `SHIPPED_TUNING` est figé, les pins Step085/106/107/113/114 conservent leurs
chiffres, et aucune posture nouvelle n'est un défaut.

## 4. Mesure 1 — les deux défauts, séparément

Même partie (`base`, posture écrite `foodFirst`, 2 400 ticks), les quatre combinaisons. Les deux
effets sont additifs, parce que chaque ligne est bornée indépendamment :

| Défaut | Note | Écart |
|---|---|---|
| statu quo (bill, active) | **0,826** | — |
| instant corrigé seul (preBill, active) | 0,892 | **+0,066** (la ligne `tools` passe de 3/8 à 24/8) |
| définition corrigée seule (bill, staffed) | 0,796 | **−0,030** (6/6 → 3/6) |
| les deux (preBill, staffed) | **0,862** | +0,036 |

C'est la réponse à la question du plan (« lequel des deux déplace quoi ») : l'instant valait
**+0,066**, la définition **−0,030**, et ils ne se compensent pas par hasard — l'un récompense une
réserve d'outils que la colonie tenait vraiment, l'autre retire une industrie qu'elle ne faisait pas
tourner.

## 5. Mesure 2 — le classement re-mesuré (183 parties)

Mêmes cartes, mêmes 60 postures, même horizon :

| Rang | Posture | Moyenne | base · mirror · far |
|---|---|---|---|
| 1 | `ws:shipped get:managed houses:prefer order:layered` | **0,886** | 0,862 · 0,913 · 0,883 |
| 3 | la meilleure `urgency` | 0,857 | 0,852 · 0,865 · 0,854 |
| 9 | la meilleure posture écrite (`foodFirst`) | 0,837 | — |
| 61 | le joueur livré | **0,513** | — |

Sous les cibles strictes de Step109, le classement est identique : `layered` **0,842** (rang 1),
`urgency` 0,813, le joueur livré 0,374 (dernier). Le classement ne bouge donc pas — il **s'écarte** :
`layered` passe de +0,034 à **+0,029** sur `urgency` et de +0,063 à **+0,049** sur la meilleure
posture écrite, et la meilleure posture gagne 0,060 de note absolue.

Ce que la note corrigée dit maintenant de la meilleure colonie (`base`) :
`feed 2,0/5` (−0,108, la plus grosse perte), `industry 3/6` (−0,030), `drink 2,4/2`, `ladder 57/18`,
`tools 40/8`. Les deux manques nommés sont exactement les pas B, C et D du plan.

## 6. Les deux gardes qui ont cassé, et pourquoi c'est la bonne nouvelle

Une correction d'instrument qui ne casse aucune garde ne prouve rien. Deux ont cassé.

**Garde Step107** (« le joueur qui gère son industrie marque plus haut que le joueur livré »). Elle
passait avec **0,006** de marge, sur la ligne `industry` qui donnait 6/6 aux deux joueurs. Re-mesurée
honnêtement : **0,738 contre 0,750** — la posture ne gagne plus la note. Ce qu'elle fait vraiment,
et que la garde affirme désormais : elle **réveille la chaîne** (`tools` 30 contre 24, et 15 contre 3
au tick de facture) et **paie en eau** (`drink` 1,17 contre 2,75 ticks). Un atelier qui tourne, c'est
de l'eau que la colonie ne stocke pas. La garde pinçait un hasard d'arrondi ; elle pinçe maintenant
un arbitrage.

**Garde Step114** (« l'ordre calculé est au moins aussi bon sur `base` et strictement meilleur sur
les deux variantes »). Sur `base`, l'ordre calculé est maintenant **0,010 derrière** l'ordre écrit
(0,852 contre 0,862) : l'ancienne égalité à 0,826 était aplatie par la ligne `industry`. Ce qui
survit, et que la garde affirme : **la moyenne des trois cartes** (0,857 contre 0,837) et les deux
cartes que l'ordre écrit n'a pas été écrites pour (`mirror` 0,832 → 0,865, `far` 0,818 → 0,854).
`base` est **imprimé, pas affirmé**, avec le chiffre dans le commentaire.

Aucune garde n'a été supprimée ; aucune n'a été affaiblie sur une ligne qui pouvait rester vraie.
Les numéros de Step107, Step114 et Step115 dans les commentaires sont conservés **comme leur
record**, et les chiffres de Step116 sont écrits à côté.

## 7. Ce que ce pas ne fait pas

- Il ne corrige **aucune** des incohérences 1 à 5 de l'observation : l'entretien impayé (pas E), le
  prix du palier (pas F), la chaîne à un seul camp (pas B), la réserve d'outils (pas C), les marges
  (pas D) sont intacts. La note les voit mieux, elle ne les répare pas.
- Il ne touche ni `src/`, ni une cible, ni un poids, ni `SHIPPED_TUNING`.
- Il ne tranche pas la question de la décision 2 du plan (faut-il **coûter** le gaspillage ?). La
  note corrigée ne paie toujours rien pour 67 lits visant 18 ni pour 18 fermes produisant 76 pour
  67 besoins ; c'est une ligne à ajouter, et c'est une décision.
- Le harnais de diagnostic (`tests/tmp-step116-diagnose.test.ts`) a été supprimé après usage.

## 8. Validation exécutée

```text
./node_modules/.bin/tsc --noEmit                                   → 0 erreur
./node_modules/.bin/eslint tests                                   → 0 constat
node node_modules/vitest/vitest.mjs run                            → 271 passés / 6 ignorés, 44 fichiers
LEARN_GOVERNOR=1 node node_modules/vitest/vitest.mjs run tests/learn-governor.test.ts
                                                                   → 183 parties, classement ci-dessus
```

## 9. Résultat

La note du banc est maintenant celle qu'un joueur lirait : elle compte les postes qui tournent et
elle juge la colonie sur sa réserve, pas sur l'instant où on la lui prend. Le classement ne change
pas de vainqueur, il s'écarte — et deux gardes qui tenaient à un arrondi disent maintenant ce que
leurs postures font réellement. Le prochain pas du plan est **B** (la chaîne a de quoi tourner),
parce que la note corrigée place `industry 3/6` parmi les deux plus gros manques du vainqueur.
