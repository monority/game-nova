# Step155 — L'objectif à l'écran (2026-12-06)

**Statut : LOT A LIVRÉ — le bandeau d'objectif, la promesse et le premier pas
sont affichés au boot ; aucune règle de jeu n'a bougé.** Le lot B (alerte de
personnel) est livré dans `Step156-workforce-alert.md`, le lot C (bilan de fin
d'âge) dans `Step158-age-bilan.md` ; le lot D (décision owner : large/tall ou
hiver qui mord) reste ouvert.

Ce pas répond au constat du plan de l'âge 1 : le moteur est jouable — la porte
s'ouvre au tick 37 sur le plateau livré — mais l'écran de départ ne dit pas au
joueur ce qu'il doit faire. Le panneau de progression listait les jalons, et
c'était tout.

## 1. Ce qui est affiché

Nouveau panneau `#objective`, centré en haut du plateau, visible dans les deux
vues (joueur et cockpit). Il porte trois choses :

- **la promesse de l'âge** — « Tiens ta colonie jusqu'à l'Âge de l'Expansion. » ;
- **le premier pas mesuré** — « une ferme, puis repose deux huttes — la main
  libérée ouvre le camp de bûcherons » (la recette de
  `tools/agent/scenarios/balanced.jsonl`) ;
- **l'état de la porte** — « Porte de l'âge 2 · encore 4 jalons. », puis
  « Porte ouverte — passe à l'âge 2. », ou « Âge final » à l'âge 3.

Les quatre lignes de jalons ne sont **pas** dupliquées dans le bandeau : le
panneau `#progression` les affiche déjà, reste visible dans les deux vues et
porte les boutons de recherche et d'avance. Une porte, un registre ; le bandeau
dit à quoi l'âge sert.

Les phrases vivent dans `src/app/ui/copy/objective.ts` (S1) ; le panneau
`src/app/ui/objectivePanel.ts` ne construit que des nœuds. La langue est le
français retenu par Q2 du contrat de session, exécuté ici sur le seul objectif :
le reste de l'interface parle encore anglais, et sa traduction est le lot P3.

## 2. Mesures

- Suite unitaire : **358 passés / 11 ignorés** (`vitest run`).
- `tsc --noEmit` : 0. `eslint .` : 0. `structure` : 6/6 (budget de 300 lignes,
  indépendance des panneaux, ratchet de copie resté à **117**, exports
  orphelins à 0). `check-scenarios` : **9/9**, porte de l'âge 1 à **t=37**.
- **e2e `progression.spec.ts` : 1/1 vert en 9,6 s**, âge 1 → 2 → 3 par l'UI
  réelle, avec deux assertions nouvelles sur le bandeau (promesse, porte fermée
  puis ouverte).
- **e2e complet : 18/20**. Les deux rouges sont **antérieurs au pas** et
  reproduits à HEAD sans ces changements (stash mesuré) :
  `accessibility.spec.ts` « alert announcements fire on kind changes » attend
  un annonceur figé alors qu'une deuxième alerte (réservoir d'eau plein) apparaît
  dans la même fenêtre ; `simulation.spec.ts` « parks keep air clean » construit
  des fermes et des puits à l'âge 2 **en bois** alors que `PLANKS_AT_AGE_2` les
  fait payer en planches. Ils ne sont pas réparés ici.
- Capture de contrôle (1280×720, boot) : bandeau lisible, 340 px de large, sans
  collision avec `#player` (gauche) ni `#inspection` (droite) ; couleurs
  mesurées au navigateur — texte `rgb(216, 222, 233)`, muted `rgb(138, 147, 163)`.

## 3. Le test e2e qui était rouge

`e2e/progression.spec.ts` avait été re-pinqué sur la nouvelle porte sans être
réexécuté. Lancé, il échouait à l'âge 1 : l'échauffement à 8× court au-delà des
deux ticks de construction et la colonie mange le grenier injecté (mesuré :
**45 nourritures au tick 19**, la porte en demande 100). Le fixture est
maintenant réalimenté **après** la pause, puis exactement un tick à 1× est
exécuté pour repeindre les panneaux. L'assertion de la porte n'a pas été
touchée : il faut toujours 14 habitants, 24 bâtiments, 100 nourritures et deux
technologies.

Le même défaut existait à l'âge 2 : l'attente de croissance à 8× laissait la
colonie à **0 nourriture et 12/15 habitants** au moment de lire la porte. Cette
attente passe à 1× (l'admission est d'un colon par tick ; à 8× l'attente dépasse
le stock qu'elle mesure).

## 4. Limites

- Le panneau DOM n'a pas de test unitaire (vitest tourne en `node`, sans jsdom) ;
  les phrases sont testées dans `tests/objective-copy.test.ts`, et le rendu réel
  est vérifié par l'e2e et la capture.
- L'interface reste majoritairement anglaise : le bandeau français au-dessus
  d'un panneau anglais est un état intermédiaire assumé.
- Aucun playtest humain n'a eu lieu ; la durée de session (37 ticks ≈ 18 s de
  simulation) ne dit rien du temps de lecture.

## 5. Suites proposées

1. ~~**Lot B** — alerte nommée quand un poste opérationnel n'a pas d'ouvrier,
   avec le remède (« une ferme libère une main »).~~ **LIVRÉ 2026-12-07
   (Step156)** : la ligne nomme le poste et les deux leviers (une maison ajoute
   une main, un poste pourvu mis au repos en libère une), en `info` pour ne pas
   changer le verdict de la colonie.
2. ~~**Lot C** — bilan de fin d'âge : colons gardés (le contrat promet « tous
   ses colons de départ » mais rien ne le lit), technos, nourriture, tick.~~
   **LIVRÉ 2026-12-07 (Step158)** : quand la porte s'ouvre, le bandeau affiche
   `Bilan de l'âge 1 — tick 37 · 10/10 colons gardés · 2 technologies · 100
   nourritures`, lu sur une base de population de début d'âge persistée (v26).
3. **Lot D** — décision owner : une deuxième voie réelle (maison niveau 2 utile
   ou hiver qui coûte davantage), avec mesure avant/après.
