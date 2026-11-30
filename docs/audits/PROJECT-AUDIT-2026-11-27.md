# NOVA — Audit global du produit (2026-11-27)

**Portée :** tout le dépôt tel qu'il est — architecture, game design, boucle de jeu, économie,
UX/UI, accessibilité, QA, documentation, vérité de l'état annoncé.
**Statut :** audit seul. **Aucune règle, aucun prix, aucune cible, aucun test, aucun fichier du jeu
n'a été modifié.** Les seules traces sont des artefacts de mesure dans `playtest/` (ignoré par Git)
et ce rapport.

État du dépôt au moment de l'audit : `main` @ `e59dbb5`, `SAVE_VERSION = 24`,
`271 passés / 6 ignorés` sur 44 fichiers, arbre de travail avec le pas A/Step116 encore non commité.

Chaque chiffre ci-dessous a été **mesuré sur cette machine pour cet audit** ; aucun n'est recopié de
`docs/STATE.md`. Quand une affirmation est une lecture de code ou une hypothèse, elle le dit.

---

## A. Synthèse

| Dimension | Note | Ce sur quoi elle repose |
|---|---|---|
| Architecture | **A−** | 5 couches, aucune dépendance `domain → app/application/renderer`, `three` confiné au renderer |
| Qualité / CI | **A−** | `tsc` et `eslint` propres, 271 tests, vacuité 0 constat, 5/5 mutations détectées, 18 parcours navigateur verts |
| Économie | **C** | un revenu qui ne dépend pas du travail des ateliers, un entretien qui ne mord pas, une trésorerie qui ne s'épuise jamais |
| Boucle de jeu | **B−** | ouverture lisible et mesurée, milieu de partie outillé (gouvernor), mais fin de partie sans objet |
| UX / UI | **C+** | panneaux lisibles à 1280×800, chevauchement et coupe à 1024×640, aucun responsive, colonie minuscule |
| Accessibilité | **D+** | 0 `role`, 0 `aria-label`, 0 `tabIndex` dans `src/` ; carte injouable sans souris |
| Documentation | **B** | `docs/` versionné, mais `STATE.md` contredit le code sur la persistance et l'arbre de travail |
| Vérité de l'instrument | **C** | le harnais joue une carte à 50 pierres alors que le jeu livré en donne 720 |

Le produit est **solide là où il est mesuré** (build, tests, déterminisme, architecture) et
**faible là où il ne l'est pas** : ce que le jeu *fait* de son temps et de son argent.

---

## B. Architecture et structure

- Séparation en 5 couches tenue : `domain` ne connaît ni l'application, ni l'UI, ni le renderer.
  `three` n'est importé que par 3 fichiers, tous dans `renderer/`.
- `src/` reste compact (55 fichiers). Les points lourds sont les mêmes que lors de l'audit du
  17/11 : `parseSave`, `boot`, `attachInput`, et les trois fabriques de panneaux.
- Un seul point de couplage nouveau : `tick.ts:127` appelle `payResidenceUpkeep(state)` **sans lire
  son retour**, alors que la fonction calcule précisément le nombre de maisons non servies
  (`residence.ts:103-118`). L'information existe et meurt sur place.
- Aucun `as`, aucun `@ts-ignore`, aucun `console.log` ajouté par les derniers pas : la discipline
  du dépôt tient.

---

## C. Game design et progression

- La chaîne des âges est franchie par des jalons mesurables, sauf au sommet :
  `canAdvanceAge` (`progression.ts:86`) teste `milestones.length > 0 && every(done)`. Un âge sans
  jalon se franchit donc **toujours** : l'âge 4 est atteignable sans rien remplir.
- La maison est bien la colonne vertébrale (`RESIDENCE_LEVELS`, 1 → 2 → 3 lits payés en pierre puis
  outils), et le pas D7 (outils) crée une pression réelle sur l'industrie.
- Mais l'entretien du palier 3 n'a **aucune conséquence** : mesuré sur la ligne du gouvernor,
  **1 864 factures sur 1 864 impayées** sans que rien ne change. Le joueur paie une taxe
  facultative.
- La loi de survie domine tout le reste : `FOOD_PER_FARM_PER_TICK = 2`,
  `WATER_PER_WELL_PER_TICK = 2`, `jobCapacity = 1`. Un colon = une main pour se nourrir et
  s'abreuver : sans technologies de rendement, une colonie a **zéro** main pour l'industrie.
  Ce n'est pas un bug, c'est le contrat implicite du jeu — et il n'est écrit nulle part pour le
  joueur.

---

## D. Boucle de jeu / gameplay

Mesure de référence, partie livrée au tick 300 : **pop 10/10, argent 400, net +1/tick, nourriture
22, bois 0, planches 12, main-d'œuvre 10/12, verdict `HEALTHY`**.

- L'ouverture est stable et lisible, mais **le bois reste à 0** : le Centre ne prélève que sur un
  gisement adjacent (`extractAdjacent`) et l'ancre est posée dans le coin bas-droite
  (`state.ts:163`), loin des gisements. La seule source de bois du départ est le premier camp de
  bûcheronnage, et rien dans l'interface ne le dit.
- L'atelier non staffé continue de payer : `commercePerTick` (`economy.ts:118`) verse
  `COMMERCE_PER_CONNECTED_WORKSHOP_PER_TICK` par atelier **connecté**, que l'atelier travaille ou
  non. Mesuré : revenu 14 (10 taxes + 4 commerce) − entretien 13 = **+1/tick avec 2 ateliers vides** ;
  sans eux, **−1**. Le joueur apprend que poser un bâtiment rapporte.
- Le milieu de partie est outillé : le gouvernor joue, se mesure et progresse (`layered` **0,886**
  de moyenne sur 183 parties : base 0,862 · mirror 0,913 · far 0,883). Le joueur livré, lui, est
  **0,513**, dernier de 61 postures.
- La fin de partie n'a pas d'objet : la trésorerie monte sans dépense possible, la population bute
  sur le plafond, et aucune condition de victoire, de défaite ou de retraite n'existe (D4/D5 ouverts).

---

## E. Économie (mesures)

| Poste | Valeur mesurée (t=300, partie livrée) |
|---|---|
| Taxes | 10 / tick (1 par habitant) |
| Commerce | 4 / tick (2 ateliers connectés × 2) |
| Entretien | 13 / tick |
| **Net** | **+1 / tick** |
| Ateliers staffés | 0 sur 2 |
| Trésorerie | 400 et croissante |

Trois défauts structurels, déjà nommés dans le plan de correction et confirmés ici :

1. **Le commerce ne dépend pas du travail** (A2) : 2 par atelier connecté, indépendamment du
   staffing. Il n'existe qu'un bonus mineur par planche produite
   (`COMMERCE_PER_PLANK_PRODUCED_PER_TICK`), qui ne compense pas la base.
2. **L'entretien des maisons ne mord pas** (A1) : le retour de `payResidenceUpkeep` est jeté.
3. **L'argent ne s'épuise jamais** (A3) : les charges sont fixes et petites devant des revenus qui
   croissent avec le bâti, pas avec l'effort. C'est la racine du « +1 avec deux ateliers vides ».

---

## F. UX / UI et lisibilité

Mesures de mise en page (`playtest/audit-2026-11-27/layout.json`, captures associées) :

| Fenêtre | Constat |
|---|---|
| 1920×1080 | tout tient, colonie toujours petite |
| 1366×768 | panneaux serrés, pas de chevauchement |
| 1280×800 | lisible, barre du bas sur 3 rangs |
| **1024×640** | `#progression` **chevauche `#controls` de 262 × 56 px** ; les contrôles prennent **29,7 %** de la hauteur ; `#stats` demande **719 px** de contenu pour **404–500 px** visibles (coupe après « next bill ») |

- **Aucune règle `@media`** dans `src/styles/nova.css` : la mise en page est une seule colonne
  absolue, valable pour une seule taille d'écran.
- **La colonie est cadrée en entier, donc minuscule** : environ 17 % de la largeur utile à
  1280×800, dans le coin bas-droite. Le plateau domine, le sujet du jeu est un détail.
- **Le jargon fuit** : la ligne d'ateliers inactifs affiche « 2 Workshop · 1 Lumber camp »
  (`statsPanel.ts:150`) — un nom au pluriel invariable et une langue qui n'est pas celle du joueur.
- **La projection économique ment un peu** : la ligne Commerce est calculée sur
  `plankThroughput(state)` (débit théorique), pas sur le débit du tick ; elle peut donc annoncer un
  revenu que le tick suivant ne paie pas. Écart non chiffré — hypothèse à confirmer par mesure.
- **Les alertes occupent le haut du panneau** et repoussent les chiffres utiles hors de l'écran à
  petite hauteur.

---

## G. Accessibilité et internationalisation

- `grep` sur `src/` : **0** `role=`, **0** `aria-label`, **0** `tabIndex`. Seule exception héritée :
  une région `aria-live="polite"` et un anneau de focus testé sur les `<button>` natifs.
- La carte est un canvas : aucune navigation clavier, aucune cellule focalisable, aucune description
  textuelle de la grille. Un joueur au lecteur d'écran peut manipuler les panneaux et **ne peut pas
  jouer**.
- `<html lang="en">`, titre `NOVA` seul : ni description, ni favicon, ni couleur de thème
  (`index.html`). L'aperçu de lien est vide, et la langue déclarée est l'anglais alors que le
  propriétaire travaille en français.

---

## H. Qualité : tests, harnais, CI

Tout a été exécuté ce jour, dans cet ordre :

| Commande | Résultat |
|---|---|
| `tsc --noEmit` | OK |
| `eslint .` | 0 constat |
| `vitest run` | **271 passés / 6 ignorés**, 44 fichiers, **11,5 s** |
| `audit-vacuity` | 52 fichiers / 293 déclarations / **0 constat** |
| `check-scenarios` | **9/9** |
| `probe-mutations --fast` | **5/5 détectées** (97 s) |
| `tsc -p tsconfig.build.json` + `vite build` | OK — app **97,07 kB** (31,28 gz) + `three` 470,93 kB (118,76 gz), 3,86 s |
| `playwright test` | **18 passés**, 2,5 min |
| `observe.mjs` | PASS — canvas 1280×800, 688 draw calls, 0 erreur console |

**Le trou est dans la couverture du harnais, pas dans les tests.** `tools/agent/play.ts:49` déclare
`stoneDeposits: [{ x: 7, y: 18, amount: 50 }]`, alors que `src/app/boot.ts:81-85` livre trois
gisements de 240 (720 au total). Le harnais de référence joue donc une carte que le joueur n'a
jamais, et `check-scenarios` passe quand même : **rien dans le vert actuel ne prouve que le jeu
livré est mesuré**. C'est le constat A4, et il invalidait la moitié des conclusions d'équilibrage
avant le pas A.

Note d'exécution : `pnpm` global est cassé dans ce conteneur (`libatomic.so.1`) ; les commandes
ci-dessus ont été lancées via `./node_modules/.bin/*` et `node node_modules/vitest/vitest.mjs run`.

---

## I. Documentation et vérité de l'état

- `docs/` est versionné depuis le 20/11 : c'est un progrès réel par rapport au risque « tout sur un
  seul disque » de l'audit précédent.
- **`docs/STATE.md:95` annonce `SAVE_VERSION = 22`** alors que `save-format.ts:19` dit **24**.
- **`docs/STATE.md` décrit l'arbre de travail comme `CLEAN` après `b923b1c`**, alors que le pas A
  (Step116) est encore non commité et que plus de vingt commits locaux ne sont pas poussés.
- La ligne « HEAD » annonce `4b5052a` ; le dépôt est sur `e59dbb5`, un commit de documentation —
  l'écart est bénin mais la ligne n'est pas auto-vérifiée.
- `docs/roadmap/PLAN-corrections-2026-11-27.md` et `docs/roadmap/Step116-honest-mark.md` existent
  et décrivent le bon état ; c'est `STATE.md` qui retarde.
- Sauvegarde : validation stricte (types, bornes, collisions, invariants de construction) mais
  **les gisements d'une sauvegarde ne sont pas recoupés avec les graines de la carte**, et
  **aucun plafond d'âge** n'est vérifié. Un fichier édité peut donc charger un monde qui n'a jamais
  existé.

---

## J. Constats, par priorité

### P1 — à trancher avant tout le reste

| # | Constat | Preuve |
|---|---|---|
| **A1** | L'entretien du palier 3 est débité mais son impayé est ignoré : **1 864 / 1 864 factures sans effet** | `tick.ts:127` jette le retour de `payResidenceUpkeep` (`residence.ts:103-118`) |
| **A2** | Un atelier vide rapporte quand même : **+1/tick avec 2 ateliers non staffés**, −1 sans eux | `economy.ts:118-132` (base par atelier connecté) |
| **A3** | L'argent n'a pas de sortie : trésorerie 400 et croissante, aucune fin de partie, aucune dépense de masse | Mesure t=300 + absence de condition D4/D5 |
| **A4** | Le harnais joue une carte à 50 pierres, le jeu livré en donne 720 | `tools/agent/play.ts:49` contre `src/app/boot.ts:81-85` |

### P2 — dette visible du joueur

| # | Constat | Preuve |
|---|---|---|
| **A5** | L'âge 4 est atteignable sans remplir de jalon | `progression.ts:86` (`milestones.length > 0`) |
| **A6** | `#progression` chevauche `#controls` de 262 × 56 px à 1024×640 ; `#stats` coupé | sonde `layout.mjs`, `nova.css:86,104` |
| **A7** | Aucune règle `@media` : un seul écran supporté | `grep -c "@media" nova.css` → 0 |
| **A8** | Colonie cadrée en entier, ~17 % de la largeur, dans le coin bas-droite | captures 1280×800 / 1024×640 ; ancre `state.ts:163` |
| **A9** | Bois du Centre à 0 : le Centre ne prélève que sur un gisement adjacent, posé en coin | t=300 bois 0 ; `extraction.ts:85`, `extractAdjacent` |
| **A10** | Jargon et nombres nus : « 2 Workshop · 1 Lumber camp », pas d'unité de temps | `statsPanel.ts:150` |
| **A11** | Interface entièrement en anglais, `<html lang="en">`, joueur francophone | `index.html`, tous les libellés |
| **A12** | Accessibilité partielle : carte injouable au clavier, 0 `role`/`aria-label`/`tabIndex` | `grep` sur `src/` |

### P3 — réel, petit, bon marché

| # | Constat | Preuve |
|---|---|---|
| **A13** | Documentation contradictoire sur la persistance et l'état du dépôt | `STATE.md:95` (v22 vs 24), ligne « Working tree » |
| **A14** | `STATE.md` en retard sur le pas A : Step116 non commité, HEAD annoncé ≠ réel | `STATE.md:29` ; `git log` → `e59dbb5` |
| **A15** | Page sans métadonnées : titre seul, pas de description, pas de favicon, pas de couleur de thème | `index.html` |
| **A16** | Sauvegarde : gisements non recoupés aux graines, aucun plafond d'âge | `save.ts`, `save-format.ts:19` |
| **A17** | Paiement partiel de l'entretien sans débit partiel ni trace (le manque est silencieux, même quand il est calculé) | `residence.ts:103-118` |
| **A18** | Projection du commerce calculée sur un débit théorique (`plankThroughput`) et non sur le tick réel | `stats.ts:169` — **hypothèse**, écart non chiffré |

---

## K. Décisions à rouvrir (propriétaire)

1. **`industry` staffé ou staffé + productif ?** (barème du harnais ; le pas A a retenu
   `active && staffed`).
2. **Le barème doit-il coûter le gaspillage ?** (pas B/C/D du plan).
3. **Que fait une maison impayée ?** — E0 rien (aujourd'hui), **E1 la maison perd un rang**
   (recommandation), E2 la maison s'éteint, E3 un colon part.
4. **Prix du palier F** : il ne veut rien dire avant la décision 3.
5. **A2** : le commerce doit-il dépendre du travail (staffing, ou planches effectivement produites),
   et de combien ? Trois options chiffrables : base 2 → 0 avec bonus planche renforcé ; base 1 ;
   base 2 mais seulement si l'atelier est staffé.
6. **A3** : l'argent doit-il servir à quelque chose (grands travaux, impôts, entretien croissant) ou
   la partie doit-elle se terminer (victoire, retraite, score) ?

---

## L. Feuille de route recommandée

1. **Réparer l'instrument** — A4 (une ligne dans `tools/agent/play.ts`, carte du jeu livré) + A14
   (`STATE.md` remis à jour). Rien ne sert de mesurer l'équilibrage sur une carte inventée.
2. **Faire mordre l'économie** — A2 puis A1. C'est le chantier E du plan ; il rend l'argent et
   l'entretien signifiants avant tout réglage de prix.
3. **Donner un objet à la fin** — A3, avec les décisions 6 ci-dessus. Le gouvernor a déjà mesuré ce
   qui manque ; il manque la règle.
4. **Mise en page** — A6/A7/A8 : une règle `@media` pour 1024×640, un cadrage de caméra qui suit la
   colonie, un panneau stats défilable.
5. **Lisibilité, langue, accessibilité** — A10/A11/A12 : unités et accords, une langue décidée,
   navigation clavier de la carte ou description textuelle.
6. **Garde-fous de sauvegarde et métadonnées** — A16/A15 : recoupement gisements/graines, plafond
   d'âge, tête de page complète.

Ordre recommandé : **1 → 2 → 4 → 3 → 5 → 6**. Les chantiers 1 et 4 sont des heures ; 2 et 3 sont des
décisions avant d'être du code.

---

## M. Limites de cet audit

- Aucune mesure de couverture de code n'existe dans le projet : « quelle ligne n'est jamais
  exécutée » reste sans réponse ; la table de mutations en tient lieu.
- A4 invalide **par construction** toute conclusion d'équilibrage tirée du harnais sur la carte
  `base` avant le pas A ; les chiffres de self-play cités ici décrivent le harnais, pas le jeu livré.
- A18 est une lecture de code, non un écart mesuré.
- Les captures et la sonde ont été prises une seule fois par taille d'écran ; le chevauchement
  A6 est reproductible en 1024×640 mais n'a pas été testé en dessous.
- `observe.mjs` a échoué une fois (`window.__nova` absent sur le port 5288) puis réussi sur le port
  5290 : instabilité transitoire du banc, non concluante.

---

*Rapport écrit le 27 novembre 2026 à partir de l'audit livré en conversation le même jour.
Aucun fichier de `src/`, `tests/`, `docs/roadmap/` ni `docs/STATE.md` n'a été touché pour le
produire.*
