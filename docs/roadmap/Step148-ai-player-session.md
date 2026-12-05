# Step148 — La session jouée par le joueur IA

Statut : **MESURÉ, AUCUNE RÈGLE TOUCHÉE, BANC OPT-IN**. Date : 2026-12-04.
Portée : le joueur scripté du dépôt (`tests/selfplay.governor.ts`) confronté au
contrat de session (`docs/game/12-SESSION-CONTRACT.md`, P0/C1) sur le plateau
livré. Aucun fichier de `src/` modifié.

---

## 1. La question

Le contrat mesure qu'un joueur **optimal** ouvre la porte de l'Âge 2 en
**50 ticks** en achetant trois technologies (150 $), sans construire. Un joueur
humain mettra plus longtemps — mais on n'en sait rien. Le joueur IA, lui, existe
et se mesure : **que fait-il de cette session ?**

## 2. Méthode

`MEASURE_SESSION_AI=1 node node_modules/vitest/vitest.mjs run tests/measure-session-ai.test.ts`

- Plateau : `SHIPPED_WORLD_CONFIG` (24×24, les gisements du jeu), pas une carte
  de banc.
- Trois postures nommées : `SHIPPED_TUNING` (+ `never`), `BEST_MEASURED_TUNING`
  (+ `prefer`), `ADAPTIVE_TUNING` (+ `prefer`).
- 600 ticks, un échantillon par tick : premier achat, porte ouverte, première
  construction, perte de colon, état à la porte, état final.
- Le banc **imprime** le tableau et **asserte** quatre invariants (aucune perte,
  porte ouverte, 24 bâtiments et 3 technos à la porte, planches intactes) plus
  l'égalité du tick de porte entre postures.

## 3. Mesure

| Posture | 1er achat | Porte | 1re constr. | pop | argent | bât. | planches | pollution | perte | fin t=600 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| shipped | t270 | **t321** | t323 (résidence) | 10 | 355 $ | 24 | 12 | 62 | 0 | âge 2 · pop 24 · 56 bât. · 417 $ |
| best measured | t270 | **t321** | t323 (résidence) | 10 | 355 $ | 24 | 12 | 62 | 0 | âge 3 (t380) · pop 66 · 89 bât. · 6 644 $ |
| adaptive | t270 | **t321** | t323 (résidence) | 10 | 355 $ | 24 | 12 | 62 | 0 | âge 3 (t365) · pop 67 · 90 bât. · 8 083 $ |

Trajectoire commune avant la porte : pop 10, **0 construction, 0 techno**,
argent 231 $ à t100 et 361 $ à t300. La porte s'ouvre à t321 avec
**69 nourriture, 30 eau, 12 planches, 24 bâtiments** — la colonie du jour 0,
intacte.

## 4. Constats

### F1 — FAIT : la session de l'IA dure 321 ticks, dont 270 à ne rien faire

`playGame` entre en **banking** dès pop 10 tant que moins de trois technos sont
achetées et que la trésorerie est sous **400 $** : aucun bâtiment, aucune
recherche, aucun parc. Les trois postures sortent donc du banking au même tick
(**t270**), achètent la troisième techno et ouvrent la porte à **t321**.
**84 % de la session est de l'accumulation d'argent** ; les 51 ticks restants
sont trois achats.

À 1× (2 ticks/s), 321 ticks = **2 min 41 s** de simulation. C'est **6,4×** le
minimum du contrat (50 ticks) et 2,7× la borne haute (120).

### F2 — FAIT : « la recherche seule » est confirmée par l'IA

À la porte : **24 bâtiments** (exactement le jour 0), **12 planches**, 69
nourriture. La première construction de toute la partie est une **résidence au
tick 323**, soit **après** la transition. Le contrat n'est donc pas une
idéalisation théorique : le joueur qui joue le mieux dans ce dépôt ne bâtit rien
pour ouvrir l'Âge 2.

### F3 — FAIT : les trois postures sont identiques jusqu'à t321

`shipped`, `best measured` et `adaptive` ne diffèrent qu'**après** la porte.
Le tick de session est décidé par la règle de trésorerie du harnais, pas par le
jeu ni par la posture de croissance. Un banc qui voudrait mesurer « la session
d'un joueur compétent » doit donc paramétrer ce seuil : il ne l'est pas
aujourd'hui.

### F4 — FAIT : la transition est instantanée

`playGame` appelle `advanceAge` dans le tick même où `canAdvanceAge` devient
vrai (`ready@321` puis `age2@321`). Il n'y a aucun temps de lecture, aucune
hésitation, donc **le « joueur » ne vit pas la fin de session** que P2 doit
mettre à l'écran.

### F5 — FAIT (hors session) : après la porte, le joueur « compétent » finit en déficit

À t=600, `best measured` et `adaptive` sont en **âge 3** (t380 / t365) avec
66–67 colons, mais leurs alertes disent `Food: -18/tick` (stock 77 → 5 ticks) et
`Food: -21/tick` (stock 105 → 6 ticks). Le joueur qui « joue bien » selon le
Mark construit un boom qui aborde la famine à l'horizon 600. Ce n'est pas le
sujet de la session (et la carte 24×24 casse le placement des camps après la
porte, cf. §5), mais c'est le résultat de la seule IA disponible.

## 5. Limites

- **Aucune posture de session** : le seuil de banking (400 $) n'est pas un
  paramètre de `GovernorTuning`. Mesurer « un joueur IA qui joue la session »
  demanderait un changement du harnais — non fait, non décidé.
- **Après t=321, la carte 24×24 n'est pas un plateau de banc** : les camps et la
  carrière du gouverneur n'ont pas de route adjacente (constat déjà écrit dans
  `tests/measure-residence-ladder.test.ts`), donc la croissance post-porte n'est
  pas une affirmation produit. Avant la porte, rien n'est construit : les
  chiffres de session ne sont pas affectés.
- **Pollution 62 à la porte** : c'est la doctrine du parc du harnais (il
  l'éteint sous 40, le rallume au-dessus de 60), pas une règle du jeu ; la
  qualité reste à 38, au-dessus du seuil d'admission (25), et aucun colon n'est
  perdu.
- Aucun joueur humain, aucun e2e, aucun commit.

## 6. Lecture

Le contrat est **exact** et la session n'est **pas jouée**. Pour l'IA, la
première session est une file d'attente de trésorerie de 270 ticks suivie de
trois clics ; pour un humain, elle est plus courte encore (50 ticks) si l'on
optimise, ou arbitrairement longue si l'on explore. Les deux lectures disent la
même chose : **le jeu n'offre rien à faire entre t0 et t270** que regarder
l'argent monter.

Deux suites possibles, aucune engagée :

1. **P1/P2** peut rendre cette attente lisible (objectif, compte à rebours de
   l'hiver, coût de la prochaine techno) sans changer une règle — c'est le lot
   déjà planifié.
2. Une **posture de session** dans le harnais (seuil de banking paramétrable)
   dirait ce qu'un joueur IA ferait s'il visait la porte, pas le Mark à 1 500
   ticks. C'est une décision de banc, pas de jeu.

## 7. Rejouer

```bash
MEASURE_SESSION_AI=1 node node_modules/vitest/vitest.mjs run tests/measure-session-ai.test.ts
```

Validation : banc **2/2** avec la variable, suite par défaut **344 passed /
8 skipped** (52 fichiers), `tsc` et `eslint` propres.

### Lire

- Le banc : [tests/measure-session-ai.test.ts](http://localhost:8000/tests/measure-session-ai.test.ts)
- Le contrat : [docs/game/12-SESSION-CONTRACT.md](http://localhost:8000/docs/game/12-SESSION-CONTRACT.md)
- Le contrat exécutable : [tests/session-contract.test.ts](http://localhost:8000/tests/session-contract.test.ts)
- L'audit dont ceci prolonge la mesure : [Step147](http://localhost:8000/docs/roadmap/Step147-review-p0-r0.md)
