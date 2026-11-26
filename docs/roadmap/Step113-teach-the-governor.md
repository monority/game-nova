# Step113 — Enseigner le gouvernor et le régler (le banc joue enfin le jeu livré)

Statut : implémenté, mesuré, tests verts. **Aucune règle de jeu, aucun prix, aucune
cible, aucun poids ne bouge.** Seuls le banc du joueur scripté et une garde neuve changent.
Date : 26 novembre 2026.
Voir : `Step112-material-taxes.md` (la carte livrée à 720 pierre),
`Step111-governor-ladder-depth.md` (l'ordre `depth`),
`Step107-governor-objectives.md`, `Step108-governor-build-order.md`.

## 1. La demande, en une phrase

> « il faut bien enseigné et régler gouvernor pour qu'il joue correctement »

Le gouvernor est le **joueur scripté des tests** (`tests/selfplay.governor.ts`) : rien dans
`src/` ne l'appelle, mais c'est lui qui juge le jeu — ses mesures disent si une règle, un
prix ou une carte sont bons. S'il joue mal, tout ce qu'il mesure est faux.

La passe de jouabilité du 26/11 avait déjà nommé deux défauts du banc :

1. il classait 24 postures **sans jamais essayer `depth`**, l'ordre dont Step111 a mesuré
   qu'il est le seul à atteindre le dernier palier ;
2. il jouait **60 pierre et 60 bois** — soit un tiers de la pierre livrée (Step112 : 3 × 240)
   et trois cinquièmes de son bois (`src/app/boot.ts` : 60 + 40).

Un banc qui apprend une carte que le joueur ne joue pas ne peut pas régler le joueur.

## 2. Ce qui a changé

| Élément | Fichier | Avant | Après |
|---|---|---|---|
| budget des trois cartes du banc | `tests/learn-governor.test.ts` | 60 pierre, 60 bois | **720 pierre (3 × 240), 100 bois (60 + 40)** |
| postures de résidence essayées | `tests/learn-governor.test.ts` | `never`, `prefer` | `never`, `prefer`, **`depth`** → 36 postures + la référence = **111 parties** |
| budget livré, nommé et réutilisable | `tests/selfplay.governor.ts` | — | `SHIPPED_WOOD_DEPOSITS`, `SHIPPED_STONE_DEPOSITS`, `SHIPPED_BENCH_CONFIG` |
| le joueur que le banc a élu | `tests/selfplay.governor.ts` | — | `BEST_MEASURED_TUNING`, `BEST_MEASURED_RESIDENCE` |
| garde neuve | `tests/selfplay.test.ts` | — | le joueur élu bat le joueur livré **sur la carte livrée** |

`SELFPLAY_CONFIG` **ne bouge pas** : ses 60/60 sont la graine du 2026-10 sur laquelle tous les
pins et toutes les lignes de référence ont été enregistrés. Un banc qui prétend mesurer le jeu
livré doit le **dire** en écrasant les dépôts — c'est ce que font les trois cartes du banc et
la garde, avec les mêmes constantes exportées.

## 3. Le classement mesuré (111 parties, 2 400 ticks, 3 cartes)

`LEARN_GOVERNOR=1 node node_modules/vitest/vitest.mjs run tests/learn-governor.test.ts` (~113 s) :

| Rang | Mark moyen (pire carte) | Posture |
|---|---|---|
| **1** | **0,804** (0,792 sur `far`) | `ws:shipped get:managed houses:prefer order:foodFirst` |
| 2 | 0,804 (0,792) | idem avec `ws:managed` (égalité) |
| 3 | 0,803 (0,794) | `houses:depth order:foodFirst` |
| 5 | 0,780 (0,762) | `houses:never order:industryFirst` (le meilleur joueur « sans échelle ») |
| 25 | 0,521 (0,515) | **le joueur livré** (`SHIPPED_TUNING`, `houses:never`) |
| 37 | 0,379 — dernière | le joueur livré sous les cibles strictes de Step109 |

Le joueur livré est **dernier de 37** dès qu'on lui donne la carte du joueur. C'est le
résultat du pas : ce n'est pas le jeu qui le bat, c'est son propre règlement.

Le joueur élu sur la carte `base` : **0,826**, pop 67, âge 3, **57 lits au dernier palier**
(cible 18), places 67/24, industrie 6/6, techniques 8/5. Ce qu'il rate encore :

- **feed 1,8/5** (−0,114) — la réserve de cinq ticks ;
- **tools 0/8** (−0,060) — mesuré au tick 2 400, donc sur la facture D7 : le stock oscille
  0 ↔ 16 toutes les 20 ticks selon le tick où on regarde. La cible de 8 est tenue la moitié
  du temps et lue à zéro l'autre moitié ; c'est une faiblesse du **jalon**, pas du joueur.

## 4. Pourquoi `feed` ne se répare pas avec une posture

Mesuré à la main, carte livrée, joueur élu (série temporelle) :

- 18 fermes construites, **15 actives** (le plan de réserve en demande 15), production
  ~76/tick pour 67 bouches ;
- le plan promet **3,3 ticks** d'autonomie, le stock oscille entre **2,2 et 3,1** : la
  doctrine dimensionne les fermes sur le rendement du tick, pas sur l'année, et la saison
  maigre mange la réserve que la saison grasse a bâtie ;
- le grenier vaut 300 (18 + 2 entrepôts), la cible à pop 67 vaut **335** : elle ne rentre
  pas. Le gouvernor ne construit jamais les 2 entrepôts manquants, parce que sa règle
  regarde l'autonomie du plan (`capacityShort && autonomy < 0,8 × cible`) et que le plan,
  plafonné par le grenier, répond « ça va ».

J'ai essayé deux enseignements, mesurés, et **rejetés** :

| Essai | Effet mesuré |
|---|---|
| construire des entrepôts tant que l'autonomie du plan est sous la cible | 4 entrepôts, mais une ferme de plus par marche de grenier (rendement ~5/tick) : le plan plafonne toujours, `feed` **identique** |
| bloquer l'échelle (pierre) tant que le grenier est trop petit | perd 2 maisons (17 au lieu de 19) et 3 habitants, `feed` identique |
| garder 2 fermes de marge (`plan + 2`) | la colonie diverge : pop 44, **famine**, mark 0,427 |

Trois lectures honnêtes : le levier `feed` est dans la **doctrine de réserve** (`src/domain`,
partagé avec le cockpit) ou dans le **grenier**, pas dans une posture du harnais ; cette
colonie est sur une **lame de couteau** (deux fermes de plus ou de moins changent le régime) ;
et le gouvernor ne peut pas atteindre 5 ticks à pop 67 **sans une règle neuve**, ce qui est
un arbitrage du propriétaire, pas une ligne du banc.

## 5. Ce que le pas livre, et ce qu'il ne décide pas

Livré : le banc joue le budget livré, essaie les trois ordres d'échelle, et le joueur élu est
nommé (`BEST_MEASURED_*`) avec une garde qui prouve, sur une seule carte, qu'il fait mieux
que le joueur livré — **0,826 contre 0,531, 57 lits au dernier palier contre 0**.

Non décidé : **le gouvernor livré garde son règlement**. `SHIPPED_TUNING` reste figé pour que
les gardes Step085/106/107 continuent de décrire le joueur qu'elles ont mesuré ; adopter le
joueur élu comme référence est une décision du propriétaire, elle demande de re-enregistrer
le pin Step085 (1357 réveils d'atelier, dernier t1500) et de réécrire les commentaires qui
citent 0,552 / 0,419.

## 6. Validation

- `node node_modules/vitest/vitest.mjs run` : **269 passés, 6 ignorés** (44 fichiers) — +1
  garde (Step113).
- `./node_modules/.bin/tsc --noEmit` : OK. `./node_modules/.bin/eslint .` : OK.
- `node tools/testing/audit-vacuity.mjs` : à rejouer dans la passe.
- Banc : `LEARN_GOVERNOR=1 … tests/learn-governor.test.ts` — 111 parties, 113 s, classement
  ci-dessus ; `MEASURE_DEPTH=1` inchangé (ses cartes portaient déjà 720 pierre depuis Step112).

## 7. Ouvert, pour le propriétaire

1. **Adopter le joueur élu** (`getters: managed`, `residence: prefer`, `foodFirst`) comme
   référence du banc — une ligne, mais elle re-enregistre le pin Step085.
2. **`feed` à 5 ticks** : la cible est inatteignable à pop 67 avec le grenier actuel et une
   doctrine qui ignore la saison maigre. Trois pistes, toutes hors harnais : un entrepôt de
   plus (coût 8 pierre, déjà payé ailleurs), une doctrine qui dimensionne sur l'année, ou une
   cible qui suit la population.
3. **`tools` 8/8** : le jalon lit un stock qui oscille avec la facture D7 ; le lire comme
   « outils produits sur la fenêtre » serait une autre décision.
