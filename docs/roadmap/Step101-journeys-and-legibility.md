# Step101 — Témoins, garde et lisibilité des pertes

**Dates :** 2026-11-23 (lots A–B) et 2026-11-24 (lot C) · **HEAD de mesure :**
`1799e86` · **État :** lots A, B et C exécutés et vérifiés.
**Source :** [`audits/RESOURCE-ATTRIBUTION-AUDIT-2026-11-12.md`](../audits/RESOURCE-ATTRIBUTION-AUDIT-2026-11-12.md)
§7 (F7, F8, F13) et §13 phase 0.
**Numéro :** 101 — `Step084` est déjà pris par le correctif des puits du
governor (`tests/selfplay.governor.ts`), et le dépôt va jusqu'à `Step100`.

## 1. Ce qui devait être corrigé

L'audit produisait trois natures de constats, qui ne se corrigent pas de la même
façon :

| Nature | Constats | Décision requise |
|---|---|---|
| **Véracité des instruments** — ce que le dépôt affirme est faux | F7 (les parcours livrés finissent en famine alors que leurs en-têtes annoncent `HEALTHY`), en-têtes périmés, aucune garde CI sur ces fichiers | **aucune** : c'est un défaut |
| **Lisibilité** — le jeu fait ce qu'il dit, mais le dit mal | F8, F13, F9 | goût du propriétaire, pas d'équilibrage |
| **Design** | F1–F5, F10–F12, options AT/SK | **classe C** : Q1–Q8 de l'audit §15 |

Les lots A et B ne touchaient que la première ligne : aucune constante, aucune
phase du tick, aucune loi d'allocation. Le lot C, arbitré le 24/11, touche trois
surfaces et **une seule loi** (la perte de stock ne court plus sans habitants) ;
aucune constante de production, de consommation ou de capacité n'a bougé.

## 2. Lot A — les témoins (fait)

La cause était unique et mesurée : la 6ᵉ ferme, posée en `(10,2)`, n'avait aucune
route adjacente ; la loi d'allocation la laissait non staffée, la production tombait
de 19 à 16 pour 16 bouches, et la colonie mourait de faim.

**Correction :** une cellule de route `(11,2)` explicite, avec le commentaire qui
explique pourquoi, juste avant la construction de la ferme.

La vérification a montré que `age3.jsonl` partageait le même arc (famine de t=480 à
t=780, puis récupération par les deux fermes routées) : il a reçu la même cellule.
Il portait en plus un parc en `(2,4)` **refusé en silence** — la route d'accès du
camp de bûcherons en `(3,4)` occupe la case ; l'étape est supprimée avec son
commentaire, comme le parc D2 avant elle.

**Mesuré à HEAD `1799e86`, avant / après :**

| Parcours | Avant | Après |
|---|---|---|
| `balanced` @ t=660 | `CRITICAL`, food 1 | `HEALTHY`, food 40, prod 19, eaten 16, gâté 2, réserve 5,1/5 `building`, eau 80, pollution 0, no-road 0, 614 $ |
| `age2` @ t=780 | `CRITICAL`, food 0, 3 commandes rejetées | `HEALTHY`, age 2, food 40, 574 $ (+2/tick), 37 bâtiments (20 op.), planches 598, 0 rejet ; `food60` reste à 40/60 |
| `age3` @ t=540→1141 | `CRITICAL` à 540/660/780, `TIGHT` ensuite | `HEALTHY` partout : t=900 pop 22/22 food 111 ; t=1141 age 3, 22/22, food 116 (prod 31, net +4, réserve 8,2/5 `funded`), eau 74, 812 $, 51 bâtiments (28 op.), planches 590, pollution 0, workforce 22/25, 0 rejet |

Les en-têtes des trois fichiers portent désormais un bloc daté « Re-measured
2026-11-23 (Step101, HEAD 1799e86) — supersedes the figures above » avec ces
chiffres et la raison de la cellule de route.

**Fichiers :** `tools/agent/scenarios/{balanced,age2,age3}.jsonl`.

## 3. Lot B — la garde (fait)

Réparer ne suffit pas si le même angle mort revient : `check-scenarios.mjs` jouait
six parcours **écrits dans le fichier**, jamais les `.jsonl` livrés — d'où des
semaines de famine sans CI rouge.

Le vérificateur rejoue maintenant les trois fichiers livrés (`journey-balanced`,
`journey-age2`, `journey-age3`, commentaires `#` ignorés) et n'affirme que les
**promesses durables** :

- aucune lecture `CRITICAL` en route, et un verdict final `HEALTHY` ;
- la colonie remplit son logement, garde de la nourriture et de l'eau ;
- `no-road 0` — l'affirmation qui aurait attrapé ce bug ;
- l'âge annoncé par le nom du fichier est atteint ;
- **toute commande est acceptée** : un refus doit être un choix documenté du
  fichier, jamais un silence ;
- aucun compteur non fini.

Les stocks et trésors exacts restent dans les en-têtes : un rééquilibrage légitime
les déplace, et une garde qui rougit à chaque retune finit désactivée.

**Preuve que la garde mord** (copie de `balanced` sans la route, sortie réelle) :

```
FAIL journey-balanced
     · t=660 · age1 · pop 16/16 · food 1 · money 590 · 25 steps
     ✗ no CRITICAL reading on the way (t=540, t=660)
     ✗ the journey ends HEALTHY, measured critical at t=660
     ✗ no building waits for a road (1 unconnected)
```

**Fichiers :** `tools/agent/check-scenarios.mjs`, `.github/workflows/ci.yml`
(commentaire : neuf parcours, ~7,5 s mesurées). `pnpm test:scenarios` et l'étape CI
« Scenario playtests » les ramassent sans autre changement.

## 4. Lot C — lisibilité des pertes et de l'accès (fait, décisions du 24/11)

### C1 — la perte dit sa cause (F8)

Le panneau affichait `spoiled/tick` et `lost at cap/tick` sans dire ce qui prenait
la nourriture : le joueur ne pouvait ni comprendre ni agir. Décision du
propriétaire : le dire **visuellement**, pas seulement en chiffres.

- les deux lignes nomment la cause : `spoiled by damp/tick` et
  `lost to full granary/tick` ;
- le flux d'alertes porte une ligne qui se lit comme un événement :
  `Granary: 2/tick spoils in storage (damp and rodents · 3% of stock)` ;
- elle est **info, jamais warning** : une colonie qui vit à son plafond est saine,
  et un warning ferait basculer le verdict en `critical` (même raison que la ligne
  « Food storage full », Step066).

La fiction (« damp and rodents ») est la seule ajoutée par ce pas ; le taux reste
`FOOD_SPOILAGE_RATE_PER_TICK` de `content/conservation.ts`, relu par l'alerte, donc
un changement de taux ne peut pas mentir dans le cockpit.

### C2 — pas de perte tant que personne n'est là (F13)

L'ouverture vide (`?empty=1`) donne 60 nourriture et **zéro habitant**. La loi
chargeait 3 %/tick dès t=0 : le joueur rencontrait un drain avant de rencontrer un
colon, sur un stock que personne ne gardait, et il lui en manquait pour la première
résidence.

Décision du propriétaire : aucune perte tant que les habitants ne sont pas là.
La règle est `foodSpoils(state) = state.population > 0` (`storage/spoilage.ts`),
appliquée aux trois endroits qui lisent la loi, pour qu'ils ne puissent pas
diverger :

- la phase du tick (`applyFoodSpoilage`) ;
- la projection du tick à venir (`projectFoodTick`) ;
- le compte à rebours (`foodTicksRemaining` — une colonie sans appétit n'a pas de
  compte à rebours).

La fraction reportée (`foodSpoilCarry`) n'est pas consommée : le premier arrivant ne
reçoit pas d'un coup la perte manquée. Le premier colon rallume la loi.

**Ce que ce pas ne change pas :** dans l'ouverture livrée D2, les 10 habitants sont
présents dès t=0, donc 1/tick continue de se perdre au début — c'est la règle telle
qu'énoncée. Une période de grâce sur cette ouverture (par exemple jusqu'à la
première récolte) serait une décision différente, non prise ici.

**Le trop-plein suit la même règle** (défaut relevé en jeu réel après le lot C).
Sur l'ouverture vide, le Centre de colonie remplit le grenier à 180/180 alors
qu'aucun habitant n'existe ; le plafond écrasait donc 1/tick et le panneau
affichait `lost to full granary/tick -1` — une perte annoncée sur un stock qui ne
baisse pas, dans une colonie que personne ne garde. La règle est maintenant le
prédicat unique `hasKeepers(state)` (`population > 0`), dont `foodSpoils` dérive :
la ligne du panneau (`foodLostPerTick`, `queries/stats.ts`) ne charge plus rien à
une colonie vide, tandis que la mesure du tick (`TickFlows.foodWasted`) reste
vraie — la projection et le tick continuent de s'accorder. Le premier colon
rallume les deux lignes ensemble. Verrouillé par
`charges no loss to a colony with no inhabitants` (`tests/cockpit-forecast.test.ts`).
Le plafond lui-même n'est pas touché : F6 (le vent de récolte mangé par le
plafond) attend toujours Q7, on ne change ici que ce que le panneau en dit.

### C3 — un bâtiment sans route se voit (cause racine de F7)

L'alerte `Workplaces: N without road access` existait déjà, mais il fallait lire une
phrase puis chercher le bâtiment. Décision du propriétaire : le montrer.

- `computeAccessWarnings(state)` (`renderer/overlay.ts`) renvoie les cases des
  lieux de travail **actifs, avec un poste, sans route adjacente** ;
- la règle est celle de l'assignation (`isEligibleWorkplace`, désormais exportée de
  `domain/jobs/jobs.ts`), pas une copie : le marqueur ne peut pas diverger du tick ;
- `renderer/scene/buildings.ts` dessine un point d'exclamation rouge non éclairé
  au-dessus de chaque case concernée, à tout zoom. Il n'est pas lié à un overlay :
  le défaut est visible par défaut, comme le plot de chantier ;
- les chantiers et les bâtiments au repos sont exclus : ils ne produisent pas pour
  une autre raison, déjà nommée par le cockpit.

**Fichiers :** `application/queries/alerts/food.ts`, `application/queries/analysis.ts`,
`application/queries/stats.ts`, `app/ui/statsPanel.ts`,
`domain/storage/spoilage.ts`, `domain/jobs/jobs.ts`, `renderer/overlay.ts`,
`renderer/scene/buildings.ts`.

## 5. Vérifications exécutées

| Commande | Résultat |
|---|---|
| `vitest run` | **247 passed, 1 skipped** (38 fichiers), 31,5 s |
| `tsc --noEmit` | propre |
| `eslint` sur les onze fichiers touchés | propre |
| `node tools/agent/check-scenarios.mjs` | **9/9** en 7,4 s (6 + 3 `journey-*`) |
| garde sans la route (copie) | **FAIL**, exit 1, trois symptômes nommés |
| jeu réel, ouverture vide (`vite preview` + Playwright) | t=151 · pop 0 · grenier 180/180 · `spoiled by damp/tick 0` · `lost to full granary/tick 0` · aucune alerte de perte |
| même partie, un colon | `spoiled by damp/tick -1` + `Granary: 1/tick spoils in storage (damp and rodents · 3% of stock)` ; la nourriture repart à la baisse |
| Tests ajoutés | `leaves an empty colony's granary alone` (conservation), `charges no loss to a colony with no inhabitants` (cockpit), `marks exactly the operating workplaces no road reaches` (overlay), ligne de perte dans l'ordre du flux (analysis) |

`eslint .` reste rouge sur `playtest/longrun2/session.mjs` (artefact de playtest
non versionné, hors de ce pas) — les fichiers modifiés ici passent. Ni l'E2E ni
`vitest` ne couvrent le rendu WebGL du marqueur ; sa logique de sélection est
testée, le dessin ne l'est pas.

## 6. Hors de ce pas

F1–F5, F10–F12 (attribution, distance, puits d'eau, capacité en ticks, quantum de
ferme, rations, variété, taux réductible) restent les phases 1 à 5 de l'audit §13,
gatées par Q1–Q8. F9 (registre de pertes persistant) est un champ de sauvegarde :
à grouper avec le prochain passage de `SAVE_VERSION`, pas seul. F6 (le vent de
récolte mangé par le plafond) attend Q7.
