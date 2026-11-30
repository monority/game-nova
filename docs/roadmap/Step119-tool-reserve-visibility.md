# Step119 — La réserve d'outils devient compréhensible et pilotable (pas C du plan)

Statut : livré, validé, **non commité**. Aucune règle de simulation, aucun rendement, aucun prix,
aucun seuil, aucune constante, aucune sauvegarde ne bouge. Le travail est de la **lecture** : deux
faits nouveaux dans les requêtes d'affichage, deux lignes conditionnelles dans le panneau, une phrase
de conséquence dans l'alerte existante.
Date : 27 novembre 2026.
Voir : `PLAN-corrections-2026-11-27.md` (pas C), `Step118-camp-cap-measurement.md` (la mesure qui a
rendu le blocage visible), `Step116-honest-mark.md` (le barème), `Step093`/`Step094` (la facture
affichée et son alerte), `docs/rebalance/v0.1/decisions/D7-tools-wear.md` (la loi).

---

## 1. État initial

### Git

- Branche `main`, HEAD `e59dbb5`.
- Déjà modifiés avant cette étape : `docs/STATE.md`, `docs/roadmap/README.md`, `eslint.config.js`,
  `src/app/boot.ts`, `tests/learn-governor.test.ts`, `tests/selfplay.governor.ts`,
  `tests/selfplay.objectives.ts`, `tests/selfplay.test.ts`, `tools/agent/README.md`,
  `tools/agent/play.ts`.
- Non suivis avant cette étape : `docs/audits/PROJECT-AUDIT-2026-11-27.md`,
  `docs/roadmap/PLAN-corrections-2026-11-27.md`, `docs/roadmap/Step116-honest-mark.md`,
  `docs/roadmap/Step117-bench-shipped-world.md`, `docs/roadmap/Step118-camp-cap-measurement.md`,
  `src/content/world.ts`, `tools/dev/`.
- Rien n'a été réinitialisé, supprimé, reformaté ni commité.

### Ce que le joueur voyait

Step093 avait déjà publié la facture sous `Tools` :

```text
Tools                    14
  next bill    22 in 17 ticks · 8 short
```

L'alerte de Step094 parle dans le dernier quart de l'intervalle :
`Tools: 8 short of the bill in 5 ticks`.

C'était juste, et incomplet : le joueur savait **combien** il manquait, jamais **ce qui se passe**
quand il manque. Aucune surface ne disait non plus que les maisons de niveau 3 prennent des outils
sur le même stock, ni que la « réserve » n'est pas une réserve.

## 2. Fonctionnement réel de la facture D7

Les neuf questions de l'inspection, répondues sur le code livré.

1. **Quelle quantité est demandée ?** Un outil par poste de travail **actif, staffé, et dont le
   métier a une capacité** (`jobCapacity > 0`). Une maison, un entrepôt, un parc ne paient pas.
2. **Comment est-elle calculée ?** `toolReserveTarget(state)` (`src/domain/building/tools.ts`)
   compte exactement ces postes. C'est la même fonction qui donne la **taille** de la facture et la
   **cible** que les ateliers remplissent avant de faire des planches.
3. **Quand est-elle prélevée ?** Dans `maintainWorkplaces`, au début du tick, seulement si
   `state.tick % WEAR_INTERVAL_TICKS === 0` (20) **et** à partir de l'âge 3 (`wearActive`).
4. **Et s'il n'y a pas assez d'outils ?** Le prélèvement est unitaire : `deductTools` rend 0 quand le
   stock est vide, le poste est inscrit dans `state.restingWorkplaces` et compte comme impayé. Les
   suivants sont essayés dans l'ordre canonique (y, x, id) et se reposent aussi.
5. **Quels postes se reposent ?** Les **derniers construits** (ordre canonique, le plus grand y/x/id
   en dernier) : les premiers postes servis sont les plus anciens/les plus haut dans la carte.
6. **Les postes vitaux sont-ils concernés ?** **Oui.** Fermes et puits paient comme les autres ;
   `workingFarms`, `waterProductionPerTick`, l'extraction et les ateliers lisent tous
   `isRestingForTools`, donc un puits impayé perd son tick et l'eau baisse. C'est exactement la
   mécanique que Step118 a observée à `campCap ≥ 2`.
7. **Possédés / réservés / disponibles ?** Le jeu n'a **que** le stock. Il n'existe aucune
   réservation : `resources.tools` est entièrement dépensable par une construction, une amélioration
   de maison ou la facture, dans l'ordre où les phases tournent. Le mot « réserve » du code
   (`toolReserveTarget`) désigne une **cible de production** — les ateliers fabriquent des outils
   jusqu'à une facture d'avance, puis basculent sur les planches — pas un verrou.
8. **Le joueur peut-il anticiper ?** Oui pour la facture d'ateliers (taille, échéance, déficit,
   alerte au dernier quart). Non pour l'**effet**, ni pour la part des maisons.
9. **L'affichage correspond-il à la simulation ?** Oui pour `toolBill` (= `toolReserveTarget`),
   `toolBillTicksAway` (= `ticksUntilToolBill`) et `toolBillShort` (= `max(0, facture − stock)`).
   La nouvelle valeur `residenceToolBill` vient de `housesOwingUpkeep` ×
   `RESIDENCE_UPKEEP_TOOLS_PER_HOUSE` : mêmes objets que `payResidenceUpkeep`.

## 3. Calcul de la réserve

`toolReserveTarget` = nombre de postes actifs, staffés, à capacité > 0, **un outil chacun**, et zéro
tant que la loi est éteinte (drapeau `wearEnabled` ou âge < 3). Ce même nombre est :

- la taille de la facture qui va tomber (`maintainWorkplaces` filtre de la même façon) ;
- la cible que les ateliers remplissent avant les planches (`producePlanks`) : chaque lot d'atelier
  rend `TOOLS_PER_WORKSHOP_BATCH` = 4 outils, plafonné par le manque, donc le stock peut dépasser la
  cible de 3 au plus.

Deux autres dépenses existent, hors facture d'ateliers :

- **amélioration d'une maison au niveau 3** : 2 outils, prélevés par la commande
  (`applyUpgradeResidence`) ;
- **entretien du niveau 3** (`payResidenceUpkeep`, Step112) : 1 outil **et** 2 pierres par maison
  tous les 20 ticks, prélevés **après** la facture des ateliers (le travail avant le confort), et
  dont le manque n'a aujourd'hui **aucune conséquence** (décision E du plan, non tranchée).

## 4. Conséquences d'une facture impayée

Une seule, et elle est déjà dans la loi : le poste **perd son tick**. Il reste actif et staffé, il
n'est ni détruit ni dégradé ; il ne produit simplement rien ce tick-là (ni bois, ni pierre, ni eau,
ni nourriture, ni planches). Le repos est recalculé à chaque tick et jamais sauvegardé.

Conséquence arithmétique utile : la facture prend un outil par poste, donc **le déficit en outils et
le nombre de postes au repos sont le même entier**. C'est ce que l'interface affiche désormais, et
`tests/wear.test.ts` le vérifie sur un tick réel (le stock est vidé juste avant la facture, puis le
nombre de postes en repos est comparé au déficit annoncé).

## 5. Problèmes de compréhension identifiés

| # | Constat | Preuve |
|---|---|---|
| P1 | `8 short` nomme une quantité, pas un effet. Rien à l'écran ne dit qu'un outil manquant coûte un tick à un poste. | `statsPanel.ts` (Step093) + `alerts/tools.ts` (Step094) |
| P2 | Aucune vue agrégée des postes au repos : `restingWorkplaces` n'était lu par aucune requête, seulement par l'inspecteur d'un bâtiment (`Outils épuisés`). Une baisse de récolte n'avait donc pas de cause lisible. | `grep restingWorkplaces src/` avant l'étape |
| P3 | La facture des maisons (1 outil/maison/20 ticks) n'apparaissait nulle part : « couvert » pour les ateliers pouvait cacher des maisons impayées. | `residence.ts` / `tick.ts` |
| P4 | Le mot « réserve » fait croire à une protection. Les docs disent « les ateliers remplissent la réserve », et le joueur peut la dépenser entièrement en construisant. | `transformation.ts` |
| P5 | À 1024 × 640, le panneau `#stats` demande 719 px pour 404–500 px visibles (audit F) : tout ce qui suit `next bill` est sous la ligne de coupe. | `PROJECT-AUDIT-2026-11-27.md` §F |

## 6. Modifications apportées

### Requêtes (lecture seule)

- `src/application/queries/stats.ts`
  - `residenceToolBill` : outils que les maisons de niveau 3 prendront à **leur** facture, sur la
    même horloge de 20 ticks. Taille de la prochaine facture, pas « due ce tick » : la ligne ne
    clignote pas. Commentaire qui dit pourquoi elle n'est **pas** fondue dans `toolBill` (deux
    paiements distincts, conséquence inexistante côté maisons).
  - Commentaire sur `toolBillShort` : c'est aussi le nombre de postes qui se reposent, par la loi
    (un outil par poste), et c'est épinglé par un test — ce n'est pas une seconde estimation.

### Interface

- `src/app/ui/statsPanel.ts`
  - `  if unpaid` — `10 posts rest for 1 tick`, **seulement quand le déficit est réel** (danger).
    Une colonie approvisionnée ne paie pas la ligne.
  - `  house bill` — `1 tool, same tick`, seulement s'il existe des maisons de niveau 3. Rouge
    seulement si le **même** stock ne peut pas payer les deux factures.
  - `title` sur la ligne `Tools` : « 1 tool per staffed workplace every 20 ticks. Nothing is set
    aside: buildings and house upgrades spend the same stock. One workshop batch makes 4 tools. »
    C'est la seule phrase qui pouvait dire P4 sans ajouter une ligne permanente.

### Alerte

- `src/application/queries/alerts/tools.ts` : la même alerte (dernier quart, silence sinon), plus la
  conséquence : `Tools: 10 short of the bill in 4 ticks — 10 posts rest for 1 tick`.

### Ce qui n'a **pas** été fait, volontairement

- Pas de rubrique « outils disponibles » : `stock − facture` serait une fiction, puisque rien n'est
  réservé et que la simulation n'interdit aucune dépense. Le stock **est** le disponible.
- Pas de « dernière facture prélevée » : le prélèvement et le repos sont transitoires par conception
  (aucun état sauvegardé). Un reçu demanderait un compteur nouveau — donc une règle d'état — et
  c'est une question ouverte, pas une ligne d'affichage.
- Pas de total « ateliers + maisons » : les deux factures ne sont pas payées dans la même passe, et
  un total laisserait croire que le manque est réparti.
- Aucune modification de `toolReserveTarget`, de la périodicité, des conditions de repos, des
  priorités, de `campCap`, de `SHIPPED_TUNING`, des prix, des rendements, des sauvegardes.

## 7. Preuves UX

Navigateur réel (Chromium headless, UI livrée, `vite` sur `:5274`), colonie d'âge 3 forcée à
`tools = 0`, `wood = 0`, une maison de niveau 3, mesurée au dernier quart de l'intervalle.

Valeurs lues dans le DOM (identiques aux trois tailles) :

```text
Tools                    0
  next bill    10 in 3 ticks · 10 short
  if unpaid    10 posts rest for 1 tick
  house bill   1 tool, same tick
```

- `window.__nova.stats()` au même instant : `toolBill 10`, `toolBillShort 10`,
  `residenceToolBill 1` — les lignes lisent la requête, pas une copie.
- Hauteur de chaque ligne : **18 px**, une seule ligne, aucune valeur repliée sous son libellé
  (le défaut Step075 n'est pas réintroduit).
- Alerte mesurée : `Tools: 10 short of the bill in 3 ticks — 10 posts rest for 1 tick`, **2 lignes
  (36 px)** là où l'ancienne copie tenait sur **1 ligne (18 px)**. Coût : +18 px, uniquement dans
  les 5 ticks qui précèdent une facture impayée.
- Captures : `playtest/artifacts/agent/step119-tools-1280x800.png`,
  `step119-tools-1024x640.png`, `step119-tools-1920x1080.png`.
- Aucune erreur console ni exception de page aux trois tailles.

### Ce que la mesure dit du 1024 × 640 (défaut P5, non corrigé ici)

À 1024 × 640, `#stats` a **404 px visibles pour 849 px de contenu** : les quatre lignes d'outils
sont sous la ligne de coupe (elles l'étaient déjà pour `next bill` dans l'audit, et l'alerte allongée
décale la coupe d'une ligne). L'alerte, elle, est en **tête** de panneau (décision Step094) et reste
visible : le déficit et sa conséquence y sont lisibles à cette taille. La correction du panneau
lui-même (hauteur, sections, `@media`) est un travail de mise en page, pas de cette étape.

## 8. Tests et validations

Tests ajoutés ou mis à jour :

- `tests/wear.test.ts`
  - `states the bill's size and the gap at every stock level (Step119)` : stock 0 / sous la facture /
    exactement la facture / au-dessus ; et le nombre de postes staffés qui change la taille.
  - `rests exactly the posts the gap announced (Step119)` : sur un tick réel, le nombre de postes
    dans `restingWorkplaces` est **égal** au déficit annoncé (la phrase de l'interface est vraie).
  - les deux assertions d'alerte portent la nouvelle copie.
- `tests/residence-levels.test.ts`
  - `publishes the houses' tool bill apart from the workplaces' (Step119)` : la taille est publiée
    hors du tick de facture, vaut 0 sans maison de niveau 3 et 0 pour une maison au repos.

Commandes exécutées ce jour :

| Commande | Résultat |
|---|---|
| `./node_modules/.bin/tsc --noEmit` | OK |
| `./node_modules/.bin/eslint .` | 0 constat |
| `node node_modules/vitest/vitest.mjs run` | **274 passés / 6 ignorés**, 44 fichiers, 11,2 s |
| `node tools/agent/check-scenarios.mjs` | **9/9**, 8,1 s (fins 614 / 574 / 812 inchangées) |
| `node tools/testing/audit-vacuity.mjs` | 52 fichiers / **296 déclarations** / 0 constat |
| `node tools/testing/probe-mutations.mjs --fast` | **5/5 attrapées**, 0 survivante (66,2 s) |
| `node node_modules/vite/bin/vite.js build` | OK, `index` **97,92 kB** (gzip 31,57) |
| navigateur réel, 1280×800 / 1024×640 / 1920×1080 | lignes à 18 px, 0 erreur console |

Les 271 tests de Step118 deviennent 274 : trois tests ajoutés, aucune assertion supprimée ni
affaiblie.

## 9. Règles de simulation volontairement inchangées

`git diff` ne touche **aucun** fichier de `src/domain/`. Restent identiques, et sont relus par les
tests existants :

- la taille de la facture (`toolReserveTarget`, 1 outil/poste), son intervalle (20), son âge de
  départ (3) et son ordre (y, x, id) ;
- la règle de repos (un tick perdu, recalculé chaque tick, jamais sauvegardé) et les conditions de
  réactivation ;
- le rendement des ateliers (4 outils par lot, 2 planches par lot), la politique « réserve d'abord,
  planches ensuite » ;
- les rendements du bois, de la pierre, de l'eau et de la nourriture ; les prix, les taxes,
  l'entretien, la périodicité D7, les priorités de main-d'œuvre, `campCap`, `SHIPPED_TUNING`, les
  seuils de progression et les sauvegardes ;
- `payResidenceUpkeep` continue d'être appelé et son retour continue d'être ignoré : la décision E
  reste au propriétaire.

## 10. Questions restant ouvertes pour Step120

1. **Le pas C du plan n'est pas terminé.** Le plan ne demande pas seulement d'afficher la réserve :
   il demande que le **gouvernor** la lise et traite la fabrication d'outils comme une priorité du
   cœur fixe. Step119 rend la loi lisible ; la mesure du pas C (postes impayés, couverture d'eau aux
   ticks de facture, outils en fin de partie) reste à faire.
2. **Décision E (propriétaire)** : que coûte une facture de maison impayée ? Tant qu'elle est sans
   conséquence, la ligne `house bill` peut être rouge sans que rien n'arrive — c'est dit dans le
   code, pas encore expliqué au joueur.
3. **Un reçu de facture** (combien prélevé, combien de postes au repos) demanderait de mesurer le
   tick : deux champs dans `TickFlows`, ou un état sauvegardé. À trancher avant d'ajouter une ligne.
4. **Langue et vocabulaire** : les libellés d'activité sont en français (`Outils épuisés`), les
   lignes du panneau en anglais, et Step119 introduit « post » pour « poste de travail ». Une passe
   de vocabulaire unique (audit §F) reste à faire.
5. **Mise en page 1024 × 640** : le panneau demande 849 px pour 404 px visibles. Une étape de mise
   en page (sections repliables ou `@media`) vaut plus que deux lignes de plus.
6. **Après C**, re-mesurer `campCap` (recommandation de Step118 : garder 1 en attendant).
