# Step157 — Corrections de la vérification du lot B (2026-12-07)

**Statut : CORRECTIONS LIVRÉES — un défaut de copie réparé, deux e2e rouges
réparés, un flake d'onboarding découvert et réparé ; aucune règle de jeu n'a
bougé.** Le lot C (bilan de fin d'âge) est livré dans `Step158-age-bilan.md` ;
le lot D (décision owner) reste ouvert.

## 1. Le pluriel du message de personnel

`workforceAlerts` groupait déjà les postes par type, mais rendait le
`displayName` singulier devant le compte : deux ateliers vacants lisaient
`2 Workshop`. Le catalogue porte maintenant `displayNamePlural` pour les dix
bâtiments (`Quarry` → `Quarries`, `Colony Center` → `Colony Centers`), et la
ligne choisit la forme selon le compte. Le tri reste sur le nom singulier, donc
les égalités ne se réordonnent pas.

Message mesuré avec deux ateliers et un puits vacants (population 1, la ferme
prend la seule main) :

> `Workplaces: 2 Workshops · 1 Well without a worker — 3 hands short (a house
> adds one; a mothballed staffed post frees one)`

Le cas à un poste est inchangé (`1 Well ... 1 hand short`). Aucun autre
consommateur ne lit le nouveau champ ; TypeScript force tout bâtiment futur à
fournir sa forme plurielle.

## 2. Le e2e simulation (rouge systématique)

**Cause mesurée.** La fixture ouvre l'âge 2 (`s.age = 2`) mais ne créditait que
bois et pierre. À cet âge, la ferme, le puits et le parc sont facturés en
planches (`PLANKS_AT_AGE_2`), et l'ouverture D2 en livre **zéro**
(`D2_PLANKS = 0`) : la première ferme était refusée, `built.ok` valait faux.

**Correctif.** `s.resources.planks = 200` dans la fixture, à côté du bois.
Aucune assertion n'a été touchée. Mesure : le spec passe **6/6** en
`--repeat-each=3` (les deux tests, trois runs).

## 3. Le e2e accessibilité (rouge intermittent, 7/10)

**Cause mesurée.** Le test capturait `first` dès que la ligne du grenier
apparaissait. Le réservoir d'eau atteint son plafond quelques ticks plus tard :
`Water storage full` est un **nouveau kind**, donc l'annonceur se réveille à
juste titre, et le taux du grenier est passé de `2/tick` à `1/tick`. La mesure
(8×) donne : grenier seul au tick 4, puis `Granary: 1/tick ... · Water storage
full` à partir du tick 11, les deux kinds restant stables ensuite.

Le test comparait aussi le panneau visuel à l'annonceur : les deux surfaces
n'ont pas les mêmes séparateurs, donc la comparaison « changeait » sans qu'un
chiffre ait bougé.

**Correctif.** Attendre l'ensemble complet des kinds avant de capturer, puis
comparer le panneau visuel **à lui-même** : le taux du grenier oscille entre
`2/tick` et `1/tick` alors que kind et sévérité restent stables. L'annonceur
doit rester silencieux. Mesure : `e2e/accessibility.spec.ts` **30/30** en
`--repeat-each=10` (les trois tests), contre 23/30 avant.

## 4. Le flake d'onboarding (découvert pendant la vérification)

La suite complète a rendu **19/20** une fois, avec
`onboarding.spec.ts:115` : la population retombait à 10 dans la fenêtre de
20 ticks. Cause : la fenêtre démarrait après des polls qui laissaient tourner
le jeu à 8×, et à onze bouches le grenier est négatif ; sous charge, le stock
s'épuisait avant la fin de la fenêtre. Mesure : **1 échec sur 10** en
répétition.

**Correctif.** L'admission du onzième colon est gelée (`waitForFunction` sur
`population === 11`, puis pause) ; la fenêtre de 20 ticks repart de ce tick
exact. Les assertions de population, de pression d'eau, de pollution et de
nourriture sont inchangées. Mesure : **10/10** après correction.

## 5. Mesures du lot

- Suite unitaire : **360 passés / 11 ignorés** (48 fichiers passent, 8 sont
  ignorés), soit +1 test de régression sur le pluriel.
- `tsc --noEmit` : 0. `eslint .` : 0.
- `audit-vacuity` : **0 finding** (65 fichiers, 389 déclarations).
- `probe-mutations --fast` : **5/5 attrapées, 0 survivante**.
- `check-scenarios` : **9/9** (les trois parcours restent HEALTHY à t37, t143,
  t193).
- e2e complet : **20/20 en 1,3 min** au second run ; le premier a rendu 19/20
  à cause du flake d'onboarding ci-dessus, désormais mesuré 10/10.

## 6. Limites

- Aucune capture d'écran : le pluriel est vérifié par le message exact et les
  tests, pas revu à l'œil.
- Le champ `displayNamePlural` élargit le contrat du catalogue ; les dix
  bâtiments sont remplis, et l'audit d'exports reste à 0 orphelin.
- Aucun playtest humain : on ne sait toujours pas si le joueur lit la ligne ni
  si « a mothballed staffed post » est compris.
- Le e2e onboarding reste sensible au temps réel par construction (il joue à
  8×) ; la correction supprime la course mesurée, pas toute dépendance à la
  charge de la machine.

## 7. Suites proposées

1. ~~**Lot C** — bilan de fin d'âge : colons gardés, technologies, nourriture,
   tick, au moment où la porte s'ouvre.~~ **LIVRÉ 2026-12-07 (Step158)** :
   bandeau alimenté par `ageStartPopulation` (v26), testé en unitaire et en
   e2e ; aucune règle de jeu n'a bougé.
2. **Lot D** — décision owner : deuxième voie réelle (maison niveau 2 utile ou
   hiver plus coûteux), mesurée avant/après.
3. Traduction générale de l'interface (P3), le bandeau objectif restant la
   seule surface française.
