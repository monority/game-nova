# Step144 — Interface joueur lisible (plan 10/10)

Statut : **EXÉCUTÉ (2026-12-03)**. Branche `main`, HEAD `7fbddad`. Ce plan
remplace le « mode bêta » du 2026-12-03 : masquer des lignes du cockpit n'est
pas une interface joueur, c'est le cockpit avec des trous. Les mesures du §5
sont celles du code livré.

Pipeline P0 → P6 de l'owner. Chaque section dit son statut :
**FAIT** (mesuré), **DÉCISION VALIDÉE** (D1–D11 uniquement), **PROPOSITION**
(non validée), **HYPOTHÈSE**, **À ARBITRER**.

---

## P0 — MESURER (FAIT, 2026-12-03)

Mesure dans Chromium (`tools/tmp-measure.mjs`, 1280×720, colonie jour-0,
`?beta=1`, jeu en pause au tick 3) :

| Fait mesuré | Valeur |
| --- | --- |
| Lignes visibles dans la vue bêta | **19** (18 masquées) |
| Hauteur du contenu / hauteur utile du panneau | **497 px / 452 px** → **ça défile encore** |
| Largeur du panneau | 232 px (dont 20 px de padding) |
| Boutons dans la barre du bas | **29** |
| Dont réglages de simulation exposés au joueur | `Events: off`, `Frequency: normal` |

Doublons et bruit constatés à la lecture de l'écran :

| Ligne affichée | Problème joueur |
| --- | --- |
| `Tick 3` | le tick est un compteur interne ; la saison porte déjà le temps |
| `Pollution 0 · net +0/tick` **et** `Env quality 100` | deux lignes pour un seul fait (l'air) |
| `Food 48 / 180` **et** prévision `Food +11/-10 per tick · stock 48 · net -1` | le stock est écrit deux fois, la ligne de production est une formule de simulation |
| `Water 30 / 80` **et** prévision `Water +10/-10 per tick · stock 30 · net +0` | idem |
| `reserve 2.2 / 5 ticks · thin` | deux décimales et le mot de la doctrine interne (`thin`) |
| `lean season in 42 ticks · 22 food` | le fait est utile, la formulation est un raccourci de développeur |
| `idle 2 Workshop` | utile, mais la cause est dans le survol |
| 8 boutons de calques + 2 réglages d'événements + 2 scénarios | la barre du bas expose des outils de test au même niveau que les commandes de jeu |

**Verdict P0** : la vue bêta est une **soustraction** du cockpit, pas une
interface. Elle garde 19 lignes, défile, écrit deux fois le même stock et
expose les réglages qui n'appartiennent pas au joueur.

---

## P1 — ÉTIQUETER (FAIT)

Chaque information actuellement visible est classée par la question du joueur
à laquelle elle répond. Une ligne sans question est du **cockpit**.

Les six questions du joueur (PROPOSITION, c'est le contrat de l'écran) :

1. **Quel moment ?** — saison, temps restant.
2. **Les gens vont-ils bien ?** — population, logements, postes occupés.
3. **Manger / boire / respirer ?** — vivres, eau, air, et ce qui arrive.
4. **Puis-je construire ?** — bois, pierre, planches, outils.
5. **L'argent monte-t-il ?** — trésorerie, net par tick.
6. **Qu'est-ce qui ne va pas, maintenant ?** — alertes.

| Information mesurée | Question | Verdict |
| --- | --- | --- |
| Saison + ticks restants | 1 | **GARDER**, en en-tête, sans le tick brut |
| `Tick` | — | **RETIRER** (cockpit) |
| Population / lits | 2 | **GARDER**, détail « housing full » seulement quand c'est vrai |
| Workforce `staffed` | 2 | **GARDER** la formulation `N / M staffed` (déjà connue du joueur) |
| `idle N Building` | 2 | **GARDER**, détail coloré, cause exhaustive en survol |
| `spare` | 2 | **FUSIONNER** dans le détail des postes (pas de ligne à part) |
| Food stock / capacité | 3 | **GARDER** |
| `reserve` en ticks + `thin` | 3 | **FUSIONNER** en une phrase : « runs out in N ticks · reserve thin » |
| `lean season` | 3 | **GARDER**, reformulé « Lean season · in N ticks · X food short » |
| Water stock / capacité | 3 | **GARDER** |
| `coverage` | 3 | **FUSIONNER** : détail « N colonists thirsty » si < 100 %, sinon rien |
| `pressure`, `full in` | 3 | **RETIRER** (cockpit ; l'alerte porte le danger) |
| Pollution (stock + net) + Env quality | 3 | **FUSIONNER** en une ligne `Air 100 / 100` + détail (foul/worsening/blocked) |
| `emitted/tick`, `absorbed/tick`, `admission block` | — | **RETIRER** (cockpit) |
| Wood, Stone, Planks | 4 | **GARDER**, en grille 2 colonnes |
| Tools | 4 | **GARDER** (le joueur les dépense : maisons, ateliers) — la bêta les avait retirés à tort |
| `next bill`, `if unpaid`, `house bill` | — | **RETIRER** (cockpit) |
| Money | 5 | **GARDER** |
| `Net money/tick` | 5 | **FUSIONNER** en détail `+1 / tick` sous Money |
| Revenue / taxes / commerce / Maintenance / people / water bill | — | **RETIRER** (cockpit, survol de Money) |
| Prévisions par ressource (4-6 lignes) | 3 | **RETIRER** la liste ; ses deux chiffres utiles (épuisement, remplissage) passent en détail des lignes Food/Water |
| Alertes | 6 | **GARDER** en tête |
| Bandeau de départ vide | 6 | **GARDER** |
| `Events: off` / `Frequency` | — | **RETIRER** de la vue joueur (outil de test, pas une commande de jeu) |

Ce qui **reste** de la doctrine : les alertes, la réserve annoncée, le poste
vacant nommé, la saison maigre annoncée. Ce qui **part** : les compteurs, les
sous-totaux, les débits, les échéances internes et les formules.

---

## P2 — PLUS PETIT (PROPOSITION, implémentée ici)

**Un écran joueur dédié, pas un filtre du cockpit.**

- Nouveau panneau `#player`, 220 px, même colonne gauche, même chrome visuel.
- Quatre sections seulement : `People`, `Survival`, `Materials`, `Money`.
- Une ligne = un fait ; un détail gris d'une ligne **seulement quand il change
  une décision** (logement plein, poste vide, épuisement, soif, air qui se
  dégrade, net négatif).
- Valeurs dans l'unité du joueur : `10 / 10`, `48 / 180`, `+1 / tick`,
  `in 42 ticks`. Aucune décimale, aucun `per tick` de formule.
- Le détail exhaustif (causes des postes, ventilation des taxes) passe en
  **survol**, jamais à l'écran par défaut.
- Le cockpit complet reste à **un clic** (`Show all numbers`) et à l'adresse
  `?view=full`. Le choix est mémorisé (`localStorage["nova-view-mode"]`).
- La vue joueur devient le **défaut** : c'est l'interface du jeu. Le cockpit
  est un outil de diagnostic.
- Barre du bas en vue joueur : les réglages d'événements sont masqués ; la
  palette, les routes, la vitesse, la sauvegarde, les calques et les scénarios
  restent.

Structure livrée :

```
Spring · 12 ticks left
[alertes]
PEOPLE
  Population   10 / 10
  Workers      10 / 12 staffed
SURVIVAL
  Food         48 / 180
  Lean season  in 42 ticks
  Water        30 / 80
  Air          100 / 100
MATERIALS
  Wood 0    Planks 12
  Stone 0   Tools 0
MONEY
  Money        103
[Show all numbers]
```

**Décision de défaut** : la vue joueur est le défaut. Cela change la surface
par défaut des e2e existants ; les assertions ne sont pas supprimées, elles
sont **rejouées dans `?view=full`** quand elles testent le cockpit (§P4).

---

## P3 — GARDE (PROPOSITION, implémentée ici)

Invariants tenus par construction et par test :

| Invariant | Garde |
| --- | --- |
| La vue joueur ne contient **que** les faits étiquetés « garder / fusionner » | panneau construit à partir d'une liste blanche ; aucun accès au DOM du cockpit |
| Aucune ligne du cockpit ne peut « fuir » | `#stats` et `#player` sont deux panneaux frères, pas un filtrage CSS |
| La vue joueur ne défile pas à 1280×720 | e2e : `scrollHeight <= clientHeight + 1` |
| La formulation `N / M staffed` reste présente | e2e + `tests/staffing.test.ts` (inchangé) |
| Le cockpit reste complet et accessible | e2e : bascule, `?view=full`, mémorisation |
| Un clic suffit dans les deux sens | e2e `player-view.spec.ts` |
| Les alertes restent en tête et annoncées | `accessibility.spec.ts` rejoué en `?view=full` + panneau joueur |
| Aucune règle de simulation touchée | diff limité à `src/app/ui*`, `src/styles/nova.css`, e2e, docs |

---

## P4 — DIFF (PROPOSITION)

| Fichier | Changement |
| --- | --- |
| `src/app/ui/playerPanel.ts` | **nouveau** : l'écran joueur (4 sections, détails conditionnels, alertes, bandeau) |
| `src/app/ui/viewMode.ts` | **nouveau** : `player`/`full`, URL (`?view=`, compatibilité `?beta=`), mémorisation |
| `src/app/ui/statsPanel.ts` | retrait du mode bêta et du taggage `data-tier` ; bouton `Player view` en tête |
| `src/app/ui/controlsPanel.ts` | `setViewMode()` : masque la ligne d'événements en vue joueur |
| `src/app/ui.ts` | assemble les deux panneaux, bascule, routage des mises à jour |
| `src/styles/nova.css` | styles `#player`, grille matériaux, détails, retrait de la règle bêta |
| `e2e/player-view.spec.ts` | **nouveau** garde de la vue joueur (remplace `beta-view.spec.ts`) |
| `e2e/{smoke,settings,accessibility,interaction,performance,simulation}.spec.ts` | les tests de cockpit ouvrent `?view=full` ; assertions inchangées |
| `docs/player/index.html` | décrit la vue joueur et le bouton `Show all numbers` |
| `docs/roadmap/Step144-player-interface-plan.md` | ce plan + §5 mesuré |

Aucune modification de `src/domain/**`, `src/application/**`, des sauvegardes
ou de la version de save.

---

## P5 — REMESURER (FAIT, 2026-12-03, `?view` par défaut, colonie jour-0)

| Mesure | Avant (vue bêta) | Cible | Après |
| --- | --- | --- | --- |
| Faits visibles | 19 lignes | ≤ 12 | **11** (7 lignes + 4 cellules matériaux) |
| Défilement à 1280×720 | oui (497/452) | non | **non** (450/450, contenu entier) |
| Boutons visibles en bas | 29 | 27 (événements masqués) | **27** |
| Doublons de stock | 2 (food, water) | 0 | **0** (1 occurrence de `48 / 180`, 1 de `30 / 80`) |
| Lignes de cockpit dans la vue joueur | 0 (filtrées en CSS) | 0 (absentes du DOM) | **0** (panneau séparé, liste blanche) |
| Panneau | 232 px | ≤ 242 px | **242 px** (220 + padding/bordure) |
| Largeur `#stats` | 210 px | 220 px | **220 px** |

Faits affichés mesurés : `Population 10 / 10`, `Workers 10 / 12 staffed`,
`Food 48 / 180`, `Lean season in 42 ticks`, `Water 30 / 80`, `Air 100 / 100`,
`Money 103` + `Wood 0`, `Stone 0`, `Planks 12`, `Tools 0`.

Détails conditionnels mesurés : `housing full — no new colonists`,
`2 Workshop`, `reserve thin`, `22 food stored`, `clean`, `+1 / tick`.

Vérifications : `e2e/player-view.spec.ts` 2/2 ; `smoke` + `settings` +
`accessibility` + `onboarding` + `progression` 8/8 ; `interaction` +
`performance` + `simulation` 10/10 ; `vitest` **334 passed / 6 skipped** ;
`tsc --noEmit` et `eslint` propres.

---

## P6 — DOCUMENTER

- **FAIT** : §0–P1 mesurés ; §5 remesuré sur le code livré ; `docs/player/index.html`
  décrit la vue joueur, ses six lignes et le bouton `Show all numbers`.
- **DÉCISION VALIDÉE** : aucune nouvelle ; D1–D11 inchangées.
- **PROPOSITION** : la structure à six questions et le défaut « vue joueur ».
- **À ARBITRER** : le sort des réglages d'événements et du scénario « Empty
  board » (masqués / conservés en cockpit uniquement), et l'ajout ultérieur
  d'un accès direct au cockpit depuis l'inspection.
