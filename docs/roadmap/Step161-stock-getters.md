# Step161 — Le joueur qui lit le stock (2026-12-07)

**Statut : MESURÉ — un fichier de `tests/` et deux bancs modifiés, aucune règle de
jeu.** Step160 laissait une hypothèse ouverte : la famine de l'âge 3 n'est
peut-être pas le prix du jeu, mais la conséquence d'un joueur qui couche la
chaîne bois sur un écart de **débit** alors que son problème est un manque de
**stock**. Ce pas nomme cette posture, l'implémente dans le joueur scripté
(`getters: "stock"`), l'expose aux deux bancs (`--getters`) et la compare à la
posture livrée. Rien de `src/` ne bouge : le correctif est celui du joueur, pas
du jeu.

## 1. Critères, écrits avant la mesure

| # | Critère | Verdict |
| --- | --- | --- |
| a | Famine : 0 mort sur t70–130, aux **deux** postures compétentes, et 0 tick à 0 nourriture | **OUI** — 0 mort, 0 tick à 0, minimum 18 |
| b | Aucune famine plus tôt, mêmes jalons d'âge et mêmes portes | **OUI** pour les jalons (portes identiques au chiffre près) — **NON** pour la taille finale : 43 colons au lieu de 49 (§4) |
| c | Le joueur livré et la porte t37 ne bougent pas | **OUI** — la passe `SHIPPED_TUNING` du bilan est identique ligne pour ligne ; `SHIPPED_TUNING` n'est pas modifié |

Le critère (b) était le piège : il ne dit pas « le correctif est gratuit », il
demande de nommer le prix s'il y en a un. Il y en a un, et il est chiffré plus
bas. Aucune assertion de test n'a été touchée, et la règle n'a pas été
réajustée après la mesure pour faire tomber le prix.

## 2. La règle

`GovernorTuning.getters` gagne une troisième valeur ; `shipped` et `managed`
gardent leur sens exact, donc toutes les mesures antérieures restent
comparables.

```ts
getters: "shipped" | "managed" | "stock";
```

Dans `tests/selfplay.mothballs.ts` (`tailBands`), la bande de la chaîne bois
lit désormais le stock pour la posture `stock` :

```ts
const structuralGap = foodProductionPerTick(state) < state.population;
// `stock` : le grenier, pas le débit.
const stockGap = state.resources.food <= 0;
const restNow =
  tuning.getters === "shipped"
    ? thin
    : tuning.getters === "managed"
      ? thin && structuralGap
      : thin && stockGap;
```

Autrement dit : la chaîne dort **seulement quand le grenier est vide**, où les
mains appartiennent aux fermes ; tant qu'il reste de la nourriture à dépenser,
les bûcherons travaillent. C'est la lecture littérale de l'hypothèse de Step160
(§5.3), pas une règle intermédiaire choisie après coup.

## 3. La famine, avant et après

`node tools/testing/ai-famine.mjs --pass all` (600 ticks, fenêtre 70–130,
`SHIPPED_WORLD_CONFIG`) :

| Posture | Morts | Ticks à 0 food | Food min | Eau min | Fin |
| --- | --- | --- | --- | --- | --- |
| `managed` (livrée) | **3** (t100, t101, t105) | 7 | 0 | 0 | pop 49/49 · âge 3 |
| `managed` (layered) | **3** (mêmes ticks) | 7 | 0 | 0 | pop 48/48 · âge 3 |
| `stock` (BEST_MEASURED) | **0** | 0 | **18** | 0 | pop 43/43 · âge 3 |
| `stock` (layered) | **0** | 0 | **18** | 0 | pop 43/43 · âge 3 |

Les jalons d'âge sont identiques dans les deux postures : **âge 2 à t38, âge 3
à t59**. Les 93 ticks à 0 eau de `stock` ne tuent personne, comme dans la
variante `small-growth` de Step160 : un stock d'eau nul à couverture exacte
n'est pas une soif.

## 4. Le mécanisme, lu tick par tick

Le correctif ne paie pas la première facture — il achète le bois qui paiera la
suivante. À **t80**, la facture tombe impayée dans les deux postures
(`outils 0/20`) :

| t80 | `managed` | `stock` |
| --- | --- | --- |
| pop / food à l'entrée | 37 / 60 | 35 / 63 |
| postes au repos | 20 (3 fermes, 11 puits) | 20 (5 fermes, 11 puits) |
| récolte du tick | 21 | 11 |

Puis les chemins divergent :

- **`stock`** sort de la facture avec du bois en caisse (5–7 unités, 2 planches
  dès t79) ; les outils reviennent : **4 à t83, 6 à t84, 20 à t92, 24 à t95**. À
  **t100**, la deuxième facture trouve **4 outils** : elle repose 20 postes mais
  **aucune ferme**, la récolte tient à 36 pour 36 bouches, le grenier descend à
  **18 à t101** puis repart (22 à t102, 41 récoltés). Aucune bouche non nourrie.
- **`managed`** sort de t80 sans bois (coupe 1/tick) et reste à **0 outil**
  jusqu'à t99. À **t100**, la facture ne trouve rien : **18 postes au repos,
  dont 7 fermes et 11 puits** → récolte **1**, **4 bouches servies sur 37** →
  une morte (la loi prend un colon par tick non nourri). t101 et t105 sont le
  même bord.

C'est exactement la chaîne causale que Step160 avait nommée sans la mesurer :
le stock de bois, pas la saison, pas la famine « de l'âge 3 ».

## 5. Le prix

Les portes sont identiques dans les deux postures (`--getters` ne change pas la
trajectoire d'âge) :

```text
  porte de l'âge 1: t37 · colonie 20 (base 10) · 2 technos · 101 nourritures
  porte de l'âge 2: t58 · colonie 22 (base 20) · 5 technos · 69 nourritures
```

Ce qui change est le plafond de croissance, mesuré au bilan
(`node tools/testing/ai-bilan.mjs`), à 600 ticks puis à 12 000 :

| | `managed` (600) | `stock` (600) | `managed` (12 000) | `stock` (12 000) |
| --- | --- | --- | --- | --- |
| Morts | 3 | **0** | 3 | **0** |
| Food min | 0 | **18** | 0 | **18** |
| Ticks à 0 food | 7 | **0** | 7 | **0** |
| Fin | pop 49/49 · 63 bâts · 8 technos | pop 43/43 · 57 bâts · 8 technos | 49/49 · 63 | 43/43 · 57 |

L'écart se referme à **43/43** dès t225 et ne bouge plus : la colonie `stock`
n'est pas malade, elle est **stable plus petite**. Là où il naît est lisible :
t150 donne 39/40 contre 37/38, et t300 donne **food 105** contre **22** — le
camp éveillé retire des mains aux fermes, la marge alimentaire est plus mince,
l'admission s'arrête plus tôt. Six colons et six bâtiments au horizon, en
échange de trois vies et de sept ticks de famine.

## 6. Ce que ça dit du jeu

1. **L'hypothèse est vraie, et elle est suffisante.** Aucune ligne de `src/`
   n'a besoin de bouger pour que la famine disparaisse : il suffit que le
   joueur lise sa réserve plutôt que son débit. La famine n'est donc pas une
   punition inévitable de l'âge 3, c'est une **erreur de lecture** à portée de
   main — ce qui déplace la question du propriétaire : faut-il punir ce
   joueur-là, ou l'aider à lire ?
2. **Le prix est un vrai arbitrage, pas un bug.** `stock` échange de la
   population contre de la survie. Si le propriétaire veut les deux, le levier
   n'est pas le joueur mais la **pression** : c'est ce que Step160 §5.2 nomme
   (facture partielle, postes de survie prioritaires), et c'est une décision de
   règle.
3. **La facture reste le déclencheur.** Même `stock` prend la facture de t80 de
   plein fouet (20 postes au repos). Ce qui a changé est la **profondeur** de la
   deuxième : 4 outils au lieu de 0. Un joueur qui lit sa facture (et non son
   grenier) ferait peut-être mieux — non mesuré, et hors du périmètre de ce pas.
4. **L'eau n'est toujours pas en cause** dans ce cas, malgré 93 ticks à zéro.

## 7. Limites

- **Une graine, un plateau** (`SHIPPED_WORLD_CONFIG`), comme Step159/160. Les
  trois cartes du banc de gouvernance n'ont pas été rejouées.
- **Un joueur scripté**, pas un humain : `stock` est une règle de banc
  (`tests/`), pas une règle du jeu, et `SHIPPED_TUNING` ne la porte pas.
- **Le mécanisme du prix est nommé par la marge alimentaire** (t300 : 105
  contre 22), pas prouvé par une trace de trésorerie : aucun des deux bancs ne
  lit l'argent. Le « six colons » est mesuré ; son enchaînement exact
  (admission, maisons, planches) est une lecture cohérente, pas un tick par
  tick.
- **`--getters` change le joueur, pas la partie** : `--variant` reste le
  contrefactuel d'état, et les deux drapeaux se composent.
- **Pas de `src/` touché** : ni e2e, ni sonde de mutations ne sont concernés.
  La suite unitaire est relancée parce que `tests/` a bougé, et le contrat de
  session reste la preuve que la porte livrée n'a pas changé.

## 8. Reproduction

Mesuré le 2026-12-07, sur `SHIPPED_WORLD_CONFIG` (plateau livré). Deux
exécutions `--json` donnent le même SHA-256
(`59a217cb…02a035`), donc le banc est déterministe.

```bash
node tools/testing/ai-famine.mjs --pass all                    # 3 morts, food min 0
node tools/testing/ai-famine.mjs --pass all --getters stock    # 0 mort, food min 18
node tools/testing/ai-bilan.mjs --ticks 600
node tools/testing/ai-bilan.mjs --ticks 600 --getters stock
node tools/testing/ai-bilan.mjs --ticks 12000 --getters stock
```

Sortie de référence (fenêtre, posture `stock`) :

```text
Meilleur joueur mesuré (BEST_MEASURED) — variante base — getters stock — 600 ticks
  âges : âge 2 à t38 · âge 3 à t59
  pertes (0) : aucune
  ticks à 0 food : 0 · à 0 eau : 93 · minimums food 18 / eau 0 · fin âge 3, pop 43/43
```
