# Step160 — Diagnostiquer la famine de l'âge 3 (2026-12-07)

**Statut : MESURÉ — banc en lecture seule, aucune règle de jeu modifiée.**
Le banc `ai-bilan` a relevé trois morts aux ticks 100, 101 et 105 chez les deux
postures compétentes, nourriture et eau à zéro. Ce pas ouvre la fenêtre
t70–130 et lit, tick par tick, ce que le tick lui-même a déplacé. Il ne tranche
aucune option : il nomme les causes et chiffre les contrefactuels. Aucun
fichier de `src/` n'est touché.

## 1. Le banc

```bash
node tools/testing/ai-famine.mjs                                  # BEST_MEASURED, t70–130
node tools/testing/ai-famine.mjs --pass all                       # + LAYERED
node tools/testing/ai-famine.mjs --variant no-wear                # contrefactuel usure
node tools/testing/ai-famine.mjs --variant small-growth           # contrefactuel taille
node tools/testing/ai-famine.mjs --from 76 --to 108 --json        # fenêtre + JSON
```

`tools/testing/ai-famine.mjs` charge `ai-famine.ts` par le loader SSR de Vite,
le même motif que `ai-bilan` : les sources TypeScript et l'alias `@/` sont lus
sans build. Le banc ne réimplémente rien :

- la partie est jouée par `playGame` sur `SHIPPED_WORLD_CONFIG`, `stopEarly:
  false`, `housingCap: 24`, `growthCap: 48` (les réglages du bilan de fin
  d'âge) ;
- les flux du tick (récolte, repas servis, perte de conservation, gaspillage,
  coupe de bois, planches, outils) sont le relevé du moteur lui-même
  (`TickFlows`, `stepTicks(state, 1, flows)`) — pas un recalcul ;
- les lectures du tick suivant (fermes et huttes qui travailleront, récolte
  prévue, stock, facture, postes au repos) viennent des fonctions du jeu
  (`workingFarms`, `foodProductionForTick`, `toolReserveTarget`,
  `ticksUntilToolBill`, `state.restingWorkplaces`) ;
- les morts sont lues sur la baisse de population, et la famine se prouve par
  `flows.foodConsumed < bouches` — le nombre servi, pas une déduction.

Deux exécutions `--json` donnent un JSON identique (`diff` vide).

## 2. Chronologie mesurée

BEST_MEASURED, variante `base`. Les colonnes « récolte / repas / gâté » sont les
flux du tick ; « fermes » et « postes au repos » sont les lectures du tick.

| Tick | Pop | Food | Eau (pression) | Récolte | Repas | Gâté | Fermes | Facture | Repos (fermes/puits) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 38 | — | — | — | — | — | — | — | — | **âge 2** |
| 59 | — | — | — | — | — | — | — | — | **âge 3** |
| 70 | 29 | 78 | 29 | 36 | 28 | 3 | 7 | 0 / 20 | 0 |
| 77 | 35 | 86 | 41 | 36 | 34 | 3 | 7 | 10 / 20 | 0 |
| 79 | 37 | 79 | 36 | 36 | 36 | 4 | 7 | 6 / 20 | 0 |
| **80** | 37 | **60** | **0** | **21** | 37 | 3 | 4 | 0 / 20 | **16 (3/11)** |
| 81 | 37 | 56 | 0 | 36 | 37 | 3 | 7 | 0 / 18 | 0 |
| 99 | 37 | 3 | 0 | 36 | 37 | 2 | 7 | 0 / 18 | 0 |
| **100** | 36 | **0** | 0 (4) | **1** | **4** | 0 | **0** | 0 / 18 | **18 (7/11)** |
| **101** | 35 | 0 | 0 (4) | 36 | 35 | 1 | 7 | 0 / 18 | 0 |
| **105** | 34 | 0 | 0 (4) | 36 | 34 | 2 | 7 | 4 / 21 | 0 |
| 120 | 34 | 3 | 0 | 36 | 34 | 1 | 8 | 0 / 22 | 0 |
| 132 | 34 | 69 | 0 | 49 | 34 | 3 | 8×6 | 24 / 22 | 0 |
| 600 | 49 | 158 | 27 | — | — | — | — | — | fin âge 3 |

Trois faits portent tout le reste :

1. **La facture de t80 couche 16 postes**, dont **les 11 puits et 3 fermes** :
   la récolte tombe à 21 et l'eau de 36 à 0 dans le même tick. C'est la
   première facture impayable ; celle de t100 ne trouvera plus un seul outil.
   Le stock n'est pas vide par hasard : **l'échelle des maisons le dépense
   aussi**. Une montée au niveau 3 coûte 2 outils et une maison de niveau 3 en
   paie 1 à la même horloge de 20 ticks. Mesuré : 3 maisons niveau 3 à t74,
   **8 à t80**, et le stock passe de 10 (t77) à 0 (t80). Les postes sont
   servis avant les maisons (`maintainWorkplaces` puis `payResidenceUpkeep`) :
   à t120 la facture des postes est payée avec 24 outils, et l'entretien des
   maisons vide le reste.
2. **De t81 à t99, la colonie est structurellement à −3/−4 par tick** : 36
   récoltés, 37 mangés, 1 à 4 gâtés. Le grenier passe de 56 (t81) à 3 (t99).
   La famine était donc déjà écrite ; la facture de t100 n'en choisit que le
   tick.
3. **À t100, les 18 postes de la colonie (7 fermes + 11 puits) sont tous au
   repos, faute d'un seul outil.** La récolte du tick est le filet du centre
   (1), 4 bouches sont servies sur 37. La loi de famine retire **un** colon
   par tick non nourri (`STARVATION_LOSS_PER_TICK = 1`), quel que soit le
   déficit : 33 non nourries, une morte.

Les morts de t101 et t105 ne sont pas une deuxième crise : elles sont le même
bord, atteint avec le grenier à zéro. À t101 le tick récolte 36, en gâte 1,
sert 35 repas pour 36 bouches → une morte. À t105, l'hiver commence et ne
change rien (voir H3).

## 3. Les quatre hypothèses

| # | Hypothèse | Verdict | Preuve |
| --- | --- | --- | --- |
| H1 | La facture d'outils de t100 | **Confirmée, comme déclencheur** | 18/18 postes au repos, récolte 1 au lieu de 36, la seule journée à 33 non nourries. Sans usure : zéro mort. |
| H2 | Grenier vidé par la croissance (production ≈ population) | **Confirmée, comme cause de fond** | 36 récoltés pour 37 bouches, plus 1 à 4 gâtés : le grenier perd 3 à 4 par tick pendant dix-huit ticks avant la facture. La date du zéro est arithmétique, pas due à la facture. |
| H3 | Bord d'hiver (t105) | **Infirmée** | L'hiver ne parque **aucune** ferme : `needed = 7`, `spare = 0` — la loi de réserve n'a rien à garer quand la colonie est à l'équilibre exact. Récolte 36 à t104, 36 à t105, 36 jusqu'à t131. |
| H4 | Staffing, mise en veille, sol épuisé | **Partiellement : la chaîne du bois** | Le sol est intact (0 hutte, 1 250 unités à portée) et les fermes sont staffées. En revanche la coupe de bois tombe à **0 dès t78** (un `+1` occasionnel quand le camp se réveille) : bois 1–3, planches 1, donc aucun lot d'outils. |

**H4, le maillon exact.** Dès que la récolte passe sous les bouches
(`foodProductionPerTick < population`), la règle du joueur `getters: "managed"`
couche le camp de bûcheronnage (« reposer la chaîne seulement sur un manque
structurel »). Le grenier étant aussi sous le plancher de triage, le camp reste
au repos : coupe 0 (un `+1` les ticks où il se réveille), planches 1–2, et
**aucun lot de 2 bois** à transformer. La facture devient alors impayable par
construction, à chaque échéance. **C'est une règle du banc, pas une loi du
jeu** : le joueur livré (`SHIPPED_TUNING`) ne quitte jamais l'âge 2 et ne
rencontre donc jamais la facture.

## 4. Contrefactuels

Même graine, même plateau, même posture, une seule chose retirée à la fois :
`wearEnabled = false` dès t1, ou un plafond de **12 maisons** (le cap compte des
maisons, pas des lits : 36 lits au dernier palier).

| Variante | Morts | Pop fin | Food min | Eau min | t100 : récolte / repas / repos |
| --- | --- | --- | --- | --- | --- |
| `base` | **3** (t100, t101, t105) | 49/49 | **0** | 0 | 1 / 4 / 18 (7 fermes, 11 puits) |
| `no-wear` | **0** | 96/96 | 31 | 6 | 46 / 36 / 0 |
| `small-growth` | **0** | 36/36 | 25 | 0 | 41 / 36 / 3 (0 ferme, 3 puits) |
| `both` | **0** | 24/24 | 31 | 6 | — |

Les deux leviers suffisent **séparément** à supprimer les morts, et pour deux
raisons différentes :

- sans usure, la colonie garde sa chaîne et construit 9 fermes : 46 récoltés
  pour 36 bouches à t100, 157 nourritures en grenier, et elle finit à 96/96 —
  le plafond du banc, pas une loi ;
- avec une colonie plus petite, la facture reste payable (3 puits au repos à
  t100, aucune ferme) : 127 nourritures en grenier, 41 récoltés pour 36
  bouches, 36/36 à la fin.

La variante `small-growth` affiche **496 ticks à 0 eau** sans une seule mort :
un stock d'eau à zéro n'est pas une soif. À t100 la pression est de 0/100 dans
cette variante et de **4/100** aux trois morts de `base` — les puits servent
presque tout le monde, le stock vit à zéro parce que la couverture est exacte.
C'est la lecture que Step153 a déjà écrite (`water 0` à l'équilibre), et elle
interdit de compter les 132 ticks à zéro de `base` comme une crise hydrique.

## 5. Ce que la mesure dit du jeu

Ce pas ne tranche pas ; il met les options en face de leurs chiffres.

1. **Ne rien changer, et considérer la famine comme le prix de l'âge 3.**
   La facture est lisible (panneau Step119 : taille, échéance, postes au
   repos), la famine est graduelle (une morte par tick), et le joueur livré
   n'y est jamais exposé. Le coût mesuré : à t100, stock à zéro, les 18 postes
   d'une colonie de 37 bouches s'arrêtent **en même temps**, et la récolte du
   tick tombe à 1. Ce n'est pas « un tick perdu », c'est le tick entier.
2. **Rendre la facture partielle plutôt que totale.** Aujourd'hui le service
   est canonique (y, x, id) et un stock nul ne paie personne. Une règle
   « les postes de survie passent devant » (ferme, puits) ou « au plus la
   moitié des postes au repos » changerait la forme de la punition, pas son
   existence. Rien n'est implémenté ; c'est une décision de règle.
3. **Corriger le joueur, pas le jeu.** La cause immédiate est la règle
   `getters: "managed"` : elle couche le camp sur un manque de **production**
   alors que le manque réel est un manque de **stock**. Un joueur qui garde le
   camp éveillé tant que la réserve n'est pas vide aurait du bois, donc des
   outils, donc une facture payable — **hypothèse non mesurée ici** (elle
   demanderait de changer la règle du joueur, donc `tests/`, pas `src/`).
4. **L'hiver n'a rien à voir et n'a pas besoin d'être adouci.** À l'équilibre
   exact, la loi de réserve ne parque aucune ferme : la saison ne peut pas
   aggraver une famine qui n'a pas de marge à couper. Toute correction portée
   sur l'hiver serait sans effet mesuré sur ce cas.
5. **L'échelle des maisons et la facture se disputent le même stock.** Une
   montée au niveau 3 coûte 2 outils, l'entretien 1 par maison et par facture,
   et les deux tombent sur la même horloge. Un joueur qui monte huit maisons
   avant la première facture arrive à zéro outil avec des postes encore à
   payer. C'est un arbitrage réel (des lits contre la survie), pas un bug ; il
   mérite d'être nommé si le propriétaire touche au prix des outils.

## 6. Limites

- Une seule graine et un seul plateau (`SHIPPED_WORLD_CONFIG`), comme le bilan
  du lot C. Les trois cartes du banc de gouvernance n'ont pas été rejouées.
- `prochain` (récolte prévue du tick suivant) est la lecture du panneau sur le
  staff du tick écoulé ; elle est donnée pour situer, jamais pour prouver. La
  preuve de famine est `flows.foodConsumed`, le flux du moteur.
- Le contrefactuel `no-wear` éteint un drapeau d'état (`wearEnabled`) en cours
  de partie ; c'est le seul levier disponible sans toucher `src/`, et il est
  nommé comme contrefactuel dans le banc, pas comme une variante du jeu.
- Le banc ne dit pas si la famine est « juste » : il dit qu'elle est la
  conséquence exacte d'un stock de bois à zéro au premier impayé, dans une
  colonie qui avait déjà perdu sa marge alimentaire.

## 7. Vérifications

- `node tools/testing/ai-famine.mjs --pass all --json` exécuté deux fois :
  sorties identiques.
- `./node_modules/.bin/tsc --noEmit` : 0 erreur.
- `./node_modules/.bin/eslint tools/testing/ai-famine.ts tools/testing/ai-famine.mjs` :
  0 erreur.
- `git status --short` : seuls les fichiers du banc et ce rapport sont ajoutés ;
  aucun diff dans `src/`, `tests/` ou les scénarios.
