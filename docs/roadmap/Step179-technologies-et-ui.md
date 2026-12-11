# Step179 — Les technologies deviennent un choix visible (et l'écran redevient lisible)

**Statut : LES SIX LOTS LIVRÉS le 2026-12-11.**
Le déblocage livré n'est pas la Carrière mais l'**Entrepôt** : la carrière avait
été mesurée d'abord, et elle cassait les lignes de référence (Step114 : les
deux variantes d'ordre, à égalité exacte, divergeaient de 0.004). L'entrepôt ne
parle qu'à l'âge 2, où Maçonnerie est déjà achetée ; les scénarios rendent des
chiffres identiques (journey-age3 t=208, money 13 048).
Mesure 1280×720 : onglet Âge 164 px à l'âge 3, onglet Technologies 230 px de
contenu (281 px de panneau) à l'âge 2, aucun défilement ; unité 472, e2e 21/21.
**Après L5–L6** : onglet Âge 188 px à l'âge 1 et 199 px aux âges 2–3, onglet
Technologies 279 px à l'âge 2, panneau joueur 291 px (328 avant) — toujours
aucun défilement ; unité 478, e2e 22/22.
Propriétaire, 2026-12-11 : « les technologies sont là pour faire avancer dans les
âges, et les âges débloquent des nouvelles technologies. À l'âge 1, il faudrait
déjà pouvoir débloquer des technologies. Les technologies permettent de
débloquer des bâtiments et des améliorations, ou des chemins de production […]
Il faudrait créer un panel pour ça. Il faudrait aussi clean l'UI un peu. »

Le plan livrable est découpé en six lots. Chaque lot se termine par le pipeline
complet (voir §8) et par une mesure, jamais par une impression.

---

## 1. Ce qui existe déjà (vérifié dans le code)

| Brique | Fichier | État |
|---|---|---|
| Catalogue des 8 technologies livrées (2 âge 1, 4 âge 2, 2 âge 3) | `src/content/techs.ts` | `id`, `displayName`, `cost`, `woodCost`, `age`, `effect`, `shipped` |
| Effets additifs (+1 par techno de même effet) | `domain/progression/progression.ts` `techLevel()` | lus par production, extraction, économie, logistique |
| Achat d'une techno (âge, argent ou bois, une seule fois) | `domain/simulation/commands.ts` `applyResearchTech` | refuse aussi `shipped: false` |
| Portes d'âge | `content/progression.ts` `AGE_MILESTONES` | la dimension `techs` **existe déjà** dans le domaine, aucun âge ne l'utilise |
| Liste des recherches | `app/session.ts` `refreshDoors` → `ProgressionInfo` | filtre `age <= state.age`, donc **toutes** les technos des âges passés restent affichées |
| Dessin du panneau | `app/ui/progressionPanel.ts` | titre, jalons, « Recherché : … », boutons nom + prix, bouton d'âge |
| Verrou de palette | `app/ui/shared/palette.ts` + `shared/costLabel.ts` | un seul verrou, **l'âge** (`requiredAge`), libellé « Âge N » |
| Refus de placement | `domain/building/placement.ts` | `ageLocked`, puis le sol, puis le coût |

**Le manque n'est pas « il n'y a pas de technologies »** : c'est que rien ne dit
ce qu'elles font, ni ce qu'elles ouvrent, et qu'elles sont noyées dans le
panneau de l'âge.

## 2. Diagnostic UI (captures 1280×720 du 2026-12-10)

1. **Le panneau de droite fait trois métiers** : où j'en suis (jalons), ce que
   j'achète (recherche), ce que je fais ensuite (porte). À l'âge 3, il contient
   **8 boutons de recherche** (toutes les technos non achetées depuis l'âge 1)
   et défile ; le bouton de porte sort de la zone visible.
2. **Une recherche n'a pas de contenu lisible** : nom + prix, rien d'autre. Le
   joueur achète « Maçonnerie — 10 bois » sans savoir ce qu'il gagne.
3. **Les technos des âges passés polluent l'âge courant** : à l'âge 3, deux
   boutons à 10 bois côtoient deux boutons à 800 et 1 200 $. Ce n'est pas la
   même décision et ça se lit comme la même liste.
4. **Le panneau de gauche est un mur de zéros** : « 0 / 0 occupés » sans poste,
   « 60 / 0 » sans couchage, « 0 / 600 » de nourriture. Trois lignes qui ne
   disent rien occupent la place de ce qui compte.
5. **La barre du bas est chargée** : 9 cartes de construction, 3 boutons de
   session, 3 d'outils, 5 de vitesse, **9 calques** et une action destructrice
   (« Effacer la colonie sauvegardée ») en clair, à côté de « Charger ».
6. Ce qui est **bien** et qu'on ne touche pas : le bandeau de ressources, les
   cartes de construction (glyphe + nom + prix en icônes), la ligne d'objectif.

Hauteurs mesurées : colonne de droite ≈ 240 px de large ; `#progression` est
plafonné à 62 % de la colonne ; à l'âge 2 le contenu tient (350 px / 352 px),
à l'âge 3 il défile déjà. **Aucune marge pour un quatrième panneau.**

## 3. Le modèle cible

Trois maillons, un seul sens de lecture :

```
ÂGE  ──ouvre──▶  TECHNOLOGIES  ──ouvrent──▶  BÂTIMENTS / AMÉLIORATIONS  ──▶  CHIFFRES
 ▲                                                      │
 └──────────────── la techno compte pour la porte ◀─────┘
```

Deux paiements possibles pour une techno, tous les deux **explicites à
l'écran** :

- **une amélioration** : l'effet additif qui existe déjà (`+1 nourriture par
  ferme`) — il suffit de le dire ;
- **un déblocage** : un bâtiment dont la définition porte `requiresTech` ; sa
  carte reste visible dans la palette, verrouillée au nom de la techno.

Une techno **n'enferme jamais** une voie : elle ouvre, elle ne ferme pas
(doctrine `docs/game/07-PROGRESSION.md` §7). Pas d'arbre, pas de prérequis en
chaîne, pas de techno qui en annule une autre.

## 4. Le panneau : deux onglets, pas un quatrième panneau

`#progression` garde son identifiant et sa place. Il reçoit une barre d'onglets :

```
┌──────────────────────────────┐
│ [ Âge ] [ Technologies · 2 ] │   ← onglets, le compteur = technos payables
├──────────────────────────────┤
│ (contenu de l'onglet actif)  │
└──────────────────────────────┘
```

### Onglet « Âge » (par défaut)

- titre de l'âge ;
- les jalons et leurs barres (existant) ;
- la porte : bouton « Passer à l'âge N », ou « Âge final », ou le bilan ;
- **rien d'autre**. Hauteur visée : ≤ 200 px à l'âge 3 → aucun défilement.

### Onglet « Technologies »

- titre de section « Technologies de cet âge » ;
- une ligne par techno **de l'âge courant** (2 à l'âge 1, 4 à l'âge 2, 2 à
  l'âge 3) :

```
Rotation des cultures                     10 🪵
+1 nourriture par ferme
```

```
Maçonnerie                                10 🪵
+1 pierre par carrière · Débloque : Entrepôt
```

- prix en icône (bûche) à l'âge 1, en `N$` ensuite — même langage que le reste ;
- **prix vert** quand la techno est payable maintenant, rouge sinon (même
  règle que les cartes de bâtiment), mis à jour sur place, sans reconstruire ;
- clic = achat immédiat (comportement actuel, `applyResearchTech`) ;
- sous la liste, une ligne repliée **« Âges précédents (N) »** qui contient les
  technos non achetées des âges passés ; rien quand N = 0 ;
- sous elle, **« Acquises (N) »** repliée : les noms, une ligne. Remplace la
  ligne « Recherché : aucune » actuelle, qui ne dit rien d'utile à l'âge 1 ;
- état vide (tout est acheté) : « Toutes les technologies de cet âge sont
  acquises. » — pas de liste vide muette.

Le compteur de l'onglet (2) est le nombre de technos de l'âge courant payables
avec le stock actuel. Il disparaît quand il vaut 0 : un badge permanent ne
signale plus rien.

### Détails d'implémentation

- Onglets = vrais `<button>` dans un `role="tablist"`, corps en `role="tabpanel"`,
  `aria-selected` ; un onglet inactif est `hidden` (donc hors du flux et hors
  des lecteurs d'écran). Aucune nouvelle dépendance.
- L'onglet actif est un état **de session UI**, pas de sauvegarde : on rouvre
  toujours sur « Âge ». Changer d'âge ne change pas d'onglet.
- Le `structure` memo de `refreshDoors` doit inclure l'âge, les ids de jalons,
  les ids des technos des deux groupes et la porte ; **pas** le stock. La
  disponibilité financière se met à jour en place (`data-affordable`).
- `ProgressionInfo` devient :
  `{ age, ageName, milestones, canAdvance, finalAge, techsNow, techsPast,
     researchedTechs }` où `TechView = { id, displayName, cost, woodCost,
     affordable, effectLine, unlocks: string[] }`.
- Découpe pour tenir les ratchets (fichier ≤ 300 lignes, fonction ≤ 60) :
  - `app/ui/progressionPanel.ts` : coquille, onglets, `update()` ;
  - `app/ui/progression/ageTab.ts` : jalons + porte ;
  - `app/ui/progression/techTab.ts` : liste, groupes repliés, états vides ;
  - `app/ui/copy/techs.ts` : **tous** les mots (titres, ligne d'effet, ligne
    « Débloque », états vides) — le ratchet de copie interdit un littéral
    joueur de 30 caractères hors de `ui/copy/`.

## 5. Table des technologies et de leurs paiements

| Techno | Âge | Prix | Amélioration (dite à l'écran) | Débloque |
|---|---|---|---|---|
| Rotation des cultures | 1 | 10 bois | +1 nourriture par ferme | — |
| Maçonnerie | 1 | 10 bois | +1 pierre par carrière | **Entrepôt** (âge 2) |
| Routes commerciales | 2 | 150 $ | +1 commerce par atelier relié | — |
| Irrigation | 2 | 150 $ | +1 nourriture par ferme (cumule) | — |
| Mines profondes | 2 | 150 $ | +1 pierre par carrière (cumule) | — |
| Brouette | 2 | 150 $ | +1 case de rayon logistique | — |
| Routes pavées | 3 | 800 $ | +1 case de rayon logistique (cumule) | — |
| Blé d'hiver | 3 | 1 200 $ | +1 nourriture par ferme (cumule) | — |

`wellShafts` reste `shipped: false` : **jamais** dans la liste, jamais achetable
(le filtre existe déjà, on le garde et on le teste).

**Pourquoi une seule ligne « Débloque » ?** Le catalogue livré compte dix
bâtiments et huit sont nécessaires dès l'ouverture (centre, maison, hutte,
ferme, puits, camp, atelier, entrepôt). La carrière est le seul bâtiment dont
l'absence à l'âge 1 ne bloque **aucune** chaîne de survie : la pierre n'est
dépensée qu'à l'âge 2 (entrepôt, 8 pierres). C'est donc le seul déblocage
honnête qu'on puisse livrer sans inventer de contenu.

**Série suivante (hors de ce lot, décidée après mesure)** : un ou deux
bâtiments neufs à l'âge 2 pour donner un vrai choix de « chemin de production »
(ex. un bâtiment qui transforme la pierre, un marché qui vend). Chacun demande
son glyphe, son prix, ses tests et son rendu : ce n'est pas un lot d'UI.

## 6. Plomberie des déblocages

### Contenu

`BuildingDefinition.requiresTech?: string` (id de techno). Une chaîne simple,
aucun import de `techs.ts` dans `buildings.ts` → pas de cycle. Premier porteur :
`warehouse: { requiresTech: "masonry" }` (en plus de son `requiredAge: 2`).
La carrière avait été essayée : verrouillée à l'âge 1, elle déplaçait
l'économie mesurée (Step114/Step085). L'entrepôt est le premier bâtiment lourd,
payé en pierre taillée, et Maçonnerie est déjà la 2ᵉ techno de l'âge 1 — le
verrou est donc visible pour qui l'a sautée, transparent pour qui l'a payée.

### Loi de placement

Nouveau refus `techLocked` dans `PlacementValidation`, avec la techno
manquante pour pouvoir la nommer. Ordre des refus : **type → centre déjà posé →
âge → techno → sol → coût**. L'âge d'abord, parce qu'une techno d'un âge futur
doit se lire comme « âge », pas comme « techno ».

`refusalLine` reste la table unique : nouvelle ligne
`techLocked: "ce bâtiment demande une technologie"`, enrichie à l'appel par le
nom (`ce bâtiment demande Maçonnerie`). `tests/refusals.test.ts` scanne les
codes : la ligne est obligatoire, pas optionnelle.

### Palette

Le verrou n'est plus un âge mais **une raison** :

```ts
interface PaletteLock { type: BuildingType; label: string; title: string }
```

- âge → `label: "Âge 2"`, `title: "Débloqué à l'âge 2"` (inchangé) ;
- techno → `label: "Maçonnerie"`, `title: "Débloquée par Maçonnerie"`.

`session.refreshPalette` remplit **une seule** liste de verrous (âge d'abord,
sinon techno), et `palette`/`costLabel` reçoivent ce couple au lieu de
`lockAge: number`. La mémoïsation de peinture inclut le libellé du verrou
(sinon une carte changerait de verrou sans se repeindre).

Une carte verrouillée par techno **reste visible** (comme une carte verrouillée
par âge) : c'est elle qui apprend qu'il existe une recherche à faire.

### Rien à migrer

`parseSave` ne revalide pas les bâtiments existants ; une partie qui contient
déjà une carrière la garde, même sans Maçonnerie. Aucun champ ajouté à l'état,
aucune version de sauvegarde à changer.

## 7. Les technologies comptent pour la porte

La dimension `techs` existe déjà dans `evaluateMilestones` : c'est une ligne de
contenu, pas de la loi.

| Âge | Jalons actuels | Ajout proposé |
|---|---|---|
| 1 | pop 20 · satisfaction 70 tenue 30 ticks | **1 technologie** |
| 2 | pop 50 · satisfaction 85 tenue 60 ticks | **2 technologies** |
| 3 | pop 20 · grenier 75 · 30 bâtiments · 20 couchages | aucun (âge final) |

Raisons : l'âge 1 a exactement deux technos, en acheter **une** est un choix
(culture ou pierre) pour 10 bois, pas une corvée ; l'âge 2 en propose quatre à
150 $, en acheter **deux** donne enfin un emploi à l'argent avant la porte.

**Condition de livraison** : mesure self-play **avant/après** avec
`tools/testing/ai-age1.mjs` (porte t41, 66 bois au compteur aujourd'hui) et les
scénarios `journey-age3` / D2. Si la porte glisse de plus de ~10 ticks, on
réduit le seuil (1 techno à l'âge 1 seulement) — on ne relâche aucune assertion
existante et on re-date les pins **avec leur cause**.

Le commentaire obsolète de `AGE_MILESTONES[3]` (« all five are already required
by Age 2 ») et celui de `docs/game/07-PROGRESSION.md` §10 sont corrigés dans le
même lot.

## 8. Nettoyage de l'UI (lecture, pas décoration)

Règle : **une ligne = une information qui existe**. On ne cache pas un problème,
on ne montre pas un zéro qui n'a pas de sens.

### 8.1 Panneau de gauche

- `Population 60 / 0` → quand la capacité est nulle, n'afficher que `60`
  (l'infobulle explique déjà « colons / couchages »).
- `Ouvriers 0 / 0 occupés` → ligne masquée quand la colonie n'a **aucun poste**.
- `Nourriture 0 / 600` reste : c'est un stock réel avec une capacité réelle.
- `Air` n'apparaît qu'à partir de l'âge où il compte (règle déjà dans
  `needs.ts` : air à l'âge 2) — vérifier que la ligne suit, sinon la brancher.
- L'aide « Place ton Centre… » : une seule zone, et rien quand le Centre est
  debout (à revérifier sur une partie réelle, la capture de diagnostic n'est
  pas concluante).

### 8.2 Barre du bas

- Les **9 calques** passent derrière un seul bouton « Calques » qui déplie la
  rangée au clic (état UI, pas de sauvegarde). Un calque actif reste signalé sur
  le bouton fermé (point coloré + nom).
- « Effacer la colonie sauvegardée » rejoint un groupe discret (menu ou
  confirmation), **jamais** à côté de « Charger ».
- Session / Outils / Vitesse : ordre conservé, un seul en-tête chacun.

### 8.3 Ce qu'on ne fait pas

- Pas de refonte du rendu du plateau, ni des couleurs, ni de la typographie.
- Pas de nouveau panneau flottant : la carte au centre reste dégagée.
- Pas de tutoriel pas-à-pas : l'objectif et l'onglet Technologies suffisent.

## 9. Les lots (ordre de livraison)

Chaque lot est autonome, testable et commit-able seul. Le pipeline complet de
§10 s'applique à chacun.

### L1 — Onglets Âge / Technologies *(aucune règle touchée)*

Fichiers : `progressionPanel.ts`, `progression/ageTab.ts`,
`progression/techTab.ts`, `copy/techs.ts`, `copy/progression.ts`, `nova.css`,
`session.ts` (forme de `ProgressionInfo`), specs e2e/unit concernées.

Critères :
- âge 3 à 1280×720 : l'onglet Âge n'a **aucun** défilement interne ;
- l'onglet Technologies n'affiche que les technos de l'âge courant ;
- le compteur de badge suit le stock, sans reconstruction du DOM ;
- `#progression` et les `data-action="research-<id>"` sont conservés (les e2e
  cliquent dessus).

### L2 — La techno dit ce qu'elle fait

Fichiers : `copy/techs.ts`, `progression/techTab.ts`, `session.ts`
(`effectLine`, `unlocks`), nouveau `tests/tech-copy.test.ts`.

- Les lignes d'effet sont **dérivées** : le test construit un état avec la
  techno et mesure le delta réel de la loi (`foodPerFarmTick`, `stonePerQuarry`,
  `commercePerWorkshop`, `freeRadius`), puis vérifie que le texte contient ce
  delta. Même méthode que `tests/building-copy.test.ts` : un rééquilibrage fait
  suivre le texte, une valeur recopiée échoue.
- « Débloque : X » est dérivé de `BUILDING_DEFINITIONS` (index inverse), pas
  écrit à la main.

### L3 — `requiresTech` dans la loi et la palette *(aucun contenu verrouillé)*

Fichiers : `content/buildings.ts` (champ), `domain/building/placement.ts`,
`copy/refusals.ts`, `ui.ts`, `controlsPanel.ts`, `shared/palette.ts`,
`shared/costLabel.ts`, `copy/buildings.ts`, `session.ts`, tests.

Critères :
- une techno absente refuse `techLocked` **avant** le coût et **après** l'âge ;
- une techno présente place normalement ;
- la palette affiche « Maçonnerie » et l'infobulle « Débloquée par Maçonnerie » ;
- placement d'un entrepôt sans Maçonnerie : refusé ; un entrepôt déjà posé
  reste là (testé : `tests/tech-lock.test.ts`).

### L4 — Contenu : Maçonnerie ouvre l'entrepôt *(mesuré)*

Fichier : `content/buildings.ts` (`warehouse.requiresTech = "masonry"`), plus
les harnais qui posaient un entrepôt sans recherche (selfplays, `logistics`,
`storage`, `food-reserve`, `buildings`, `measure-scale`) : ils reçoivent la
techno par `grantTech()` quand elle n'est pas leur sujet.

- Mesure du premier essai (carrière verrouillée à l'âge 1) : Step114 cassait
  l'égalité exacte des deux variantes d'ordre (0.616 contre 0.620) et Step085
  déplaçait ses bandes. Le verrou a donc été re-ciblé, pas l'assertion.
- Mesure de l'entrepôt : selfplay Step114 rend **les chiffres du pin**
  (mirror 0.620 = 0.620, far 0.620 = 0.620, base 0.620 > 0.563, moyenne 0.620
  contre 0.601) ; scénarios **9/9 identiques** (age3 t=208, money 13 048).
- Le gouverneur ne paie plus de route pour une carte que la loi refusera :
  `stockAllowsPlacement` lit `requiresTech`.

### L5 — Les portes lisent les technos *(livré, mesuré)*

Fichier : `content/progression.ts` (+ `tests/progression.test.ts`,
`tests/selfplay.test.ts`, e2e `progression`, doc `07-PROGRESSION.md` §10).

- Jalons ajoutés : `tech1` (1 technologie) à l'âge 1, `tech2` (2 technologies)
  à l'âge 2. La dimension `techs` existait déjà dans `evaluateMilestones`.
- Mesure avant/après au banc `ai-age1` : la porte reste **t41**, 29 habitants,
  66 bois — le gouverneur achète sa première techno vers t18 (le bois redescend
  de 8 à 5) sans retarder la population ni la bande tenue. Aucun pin déplacé,
  pas de repli nécessaire.
- Scénarios **9/9 identiques** (age2 t=143 / 7 866 $, age3 t=208 / 13 048 $),
  bancs **5/5** (table session-IA : porte t30 pour les trois postures).
- Assertions re-ciblées, jamais relâchées : la liste exacte des jalons inclut
  les deux lignes neuves, et deux cas prouvent qu'une technologie **manquante**
  ferme la porte alors que tout le reste est tenu.

### L6 — Lecture : panneau de gauche et barre du bas *(livré, mesuré)*

Fichiers : `shared/player/view.ts` + `render.ts`, `shared/facts.ts`,
`shared/controls/overlays.ts`, `controlsPanel.ts`, `copy/controls.ts`,
`nova.css`, `application/queries/stats*` (champ `age`), e2e `player-view` /
`interaction` / `accessibility`.

- `Population 5` sans lit (plus de `5 / 0`) ; la ligne « Ouvriers » disparaît
  quand la colonie n'a **aucun** poste et revient avec le premier ; `Air`
  n'apparaît qu'à partir de `AIR_NEED_AGE` (âge 2), lu sur la loi des besoins.
- Les 9 calques vivent derrière un bouton **« Calques »** qui déplie la rangée
  au-dessus du dock et, fermé, nomme le calque actif (`Calques · Emploi`) —
  état d'interface, pas de sauvegarde ; `aria-expanded` suit.
- L'effacement de sauvegarde est au bout de la rangée, séparé par un trait et
  par l'espace, jamais à côté de « Charger » (sa confirmation en deux clics est
  inchangée).
- Mesure 1280×720 : panneau joueur **291 px** contre 328 avant (les deux lignes
  retirées), sans défilement ; liste des calques 624 × 41 px, cliquable.
- Deux défauts attrapés à la capture, pas au raisonnement : `hidden` perdait
  contre `display: flex` sur les lignes du panneau (règle
  `#player .nova-row[hidden]`), et un gabarit de copie de 30+ caractères dans
  `overlays.ts` cassait le ratchet (`[Calques, nom].join(" · ")`).

## 10. Vérification (à chaque lot)

```bash
npx tsc --noEmit
npx eslint .
npx vitest run
pnpm run test:audit
pnpm run build
pnpm run test:scenarios   # L4, L5 seulement
LD_LIBRARY_PATH=$HOME/.local/pwlibs/usr/lib/x86_64-linux-gnu:$HOME/.local/lib \
  node node_modules/@playwright/test/cli.js test
```

Le pipeline e2e reste **21/21** hors flake connu (`accessibility › alert
announcements`, timing, passe seul). Toute régression est corrigée, jamais
sautée ni assouplie.

## 11. Risques et pièges connus

| Risque | Parade |
|---|---|
| Ratchet de copie (littéraux ≥ 30 car. hors `ui/copy/`) | tous les mots dans `copy/techs.ts` |
| Ratchet de taille (300 lignes / 60 lignes) | découpe §4 dès L1, pas après |
| Exports morts | n'exporter que ce qui est lu, test à jour |
| e2e cassés par la nouvelle structure | conserver `#progression` et `data-action` |
| Pins selfplay/scénarios qui bougent (L4, L5) | re-mesurer, re-dater, cause écrite ; jamais relâcher |
| `wellShafts` réapparaît | filtre `shipped` existant + un cas de test |
| Une techno devenue payable ne repeint pas | `data-affordable` mis à jour en place, test unitaire du view-model |
| Le panneau Âge se remet à défiler | `scrollTop = 0` conservé, mesure à l'âge 3 en critère de L1 |

## 12. Décisions à valider par le propriétaire

1. **Onglets** dans le panneau existant (recommandé) ou vrai quatrième panneau
   flottant (coûte de la carte au centre) ?
2. ~~Maçonnerie → Carrière~~ — **tranché par la mesure : Maçonnerie → Entrepôt.**
3. ~~1 techno dans la porte de l'âge 1, 2 dans celle de l'âge 2~~ — **livré et
   mesuré : la porte de l'âge 1 reste à t41 ; pas de repli nécessaire.**

---

## 13. Comment tester le jeu en trois minutes (après L1–L2)

1. « Village vide » → poser le Centre au centre de la carte.
2. Poser un camp de bûcherons (gratuit) à côté des arbres, puis une maison.
3. Onglet **Technologies** : acheter « Rotation des cultures » (10 bois) ;
   lire la ligne d'effet ; vérifier le badge du prix passer au vert.
4. Onglet **Âge** : constater « 1 technologie » tenue, puis les jalons.
5. À l'âge 2, vérifier que les quatre technos apparaissent et que les deux de
   l'âge 1 sont repliées sous « Âges précédents ».
