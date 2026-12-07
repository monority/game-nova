# Step158 — Bilan de fin d'âge (2026-12-07)

**Statut : LIVRÉ — le lot C est exécuté. Un fait de domaine ajouté, une ligne
de bandeau, aucune règle de jeu n'a bougé.** Le contrat de session promettait
que le joueur atteint l'âge suivant « avec tous ses colons de départ » et rien
ne le lisait ; la porte ouverte affiche désormais le bilan de l'âge qui vient de
se terminer, et le contrat de session est exécutable sur cette clause.

## 1. Le manque mesuré

`docs/game/12-SESSION-CONTRACT.md` §1 dit :

> The player wins the session by reaching Age 2 with every colonist they
> started with.

La vérification existante (`tests/session-contract.test.ts`) assertait que la
porte ouvre au tick 37 avec **au moins** 14 colons, 2 technologies et 100
nourritures. « Au moins 14 » implique que les dix colons de départ vivent
encore, mais **aucune surface ne le disait au joueur**, et le domaine ne
conservait pas la population de début d'âge : rien ne permettait de lire un
bilan « 10/10 ».

## 2. Le fait de domaine

`GameState.ageStartPopulation` (Step158, lot C) : la population au moment où
l'âge courant a commencé.

- **au démarrage** : la colonie composée par l'ouverture (10 pour le plateau
  livré, 0 pour `?empty=1`) ;
- **au passage d'âge** (`applyAdvanceAge`) : la colonie qui a franchi la porte ;
- **persisté (v26)** ; une sauvegarde antérieure qui n'a jamais écrit cette
  base est lue avec *sa propre population sauvegardée* — le fichier ne peut pas
  inventer une perte qu'il n'a pas enregistrée.

C'est un fait, pas une valeur dérivée : il décrit un état passé de la colonie,
comme `waterCrisisTicks` décrit un état passé de la crise hydrique. Aucun
système de jeu ne le lit ; seul le bilan l'affiche.

## 3. La ligne de bilan

`bilanCopy` vit dans `src/app/ui/copy/objective.ts` (S1 : aucune phrase joueur
hors de `ui/copy/`) et s'affiche sous la ligne de porte du bandeau objectif.
Elle n'apparaît **que lorsque la porte est ouverte**, c'est-à-dire au moment où
l'âge est terminé et où ses chiffres sont encore ceux que le joueur vient de
jouer ; le passage d'âge l'efface, et le dernier âge n'a pas de porte.

Texte mesuré (cas de `tests/objective-copy.test.ts`, le tick et le stock de la
ligne du contrat) :

> `Bilan de l'âge 1 — tick 37 · 10/10 colons gardés · 2 technologies · 100 nourritures`

Règles de la copie, toutes épinglées :

- « colons gardés » lit `min(population, ageStartPopulation)` sur la base de
  l'âge : une perte s'écrit `8/10 colons gardés`, elle n'est pas noyée dans le
  total ;
- une base à 0 (ouverture vide, sauvegarde rechargée sans base) compte ce
  qu'elle a (`2 colons`) au lieu d'un `0/0` qui se lirait comme une perte ;
- le pluriel français ne s'applique qu'au-dessus de 1 (`1 technologie`,
  `0 technologie`) ;
- porte fermée ou âge final : `null`, la ligne est masquée et vidée.

## 4. Mesures du lot

- Suite unitaire : **363 passés / 11 ignorés** (48 fichiers verts, 8 ignorés),
  soit +3 tests (deux sur la copie du bilan, un sur la base persistée).
- `tsc --noEmit` : 0. `eslint .` : 0.
- `audit-vacuity` : **0 finding** (65 fichiers, 392 déclarations).
- `probe-mutations --fast` : **5/5 attrapées, 0 survivante** (157,9 s).
- `check-scenarios` : **9/9** — les trois parcours restent HEALTHY à t37
  (âge 1, pop 14/14, 109 nourritures), t143 (âge 2) et t193 (âge 3).
- `e2e/progression.spec.ts` : **1/1 en 11,5 s**, avec le bilan affiché à la
  porte (`Bilan de l'âge 1`, `10/10 colons gardés`), vérifié qu'il ne déborde
  pas la colonne (`scrollWidth <= clientWidth`) et qu'il disparaît après le
  passage d'âge.
- e2e complet : **20/20 en 1,3 min**.
- Captures (`tools/dev/capture-bilan.mjs`, 1440×900, dpr 2) : la porte de
  l'âge 1 rejouée par l'interface, photographiée à l'ouverture. Mesuré :
  bandeau **362 px de large**, `scrollWidth - clientWidth = 0`, hauteur
  **114,7 px** dont **33,7 px apportés par le bilan** (29,7 px = deux lignes
  de 14,85 px) ; bilan masqué, le bandeau retombe à 81,0 px. La capture après
  le passage montre le bandeau de l'âge 2 sans bilan.

| Bandeau à la porte ouverte | Après le passage à l'âge 2 |
| --- | --- |
| ![Bilan de l'âge 1](assets/Step158-objective-bilan.png) | ![Bandeau de l'âge 2](assets/Step158-door-age2.png) |

Vue complète du plateau à la porte ouverte :
[Step158-door-age1.png](assets/Step158-door-age1.png).

## 5. Limites

- La capture a été revue à l'œil (2026-12-07) : le bilan tient sur deux lignes
  dans le bandeau, sans débordement ni troncature, et disparaît au passage
  d'âge. Non couvert : le rendu à 1024 px de large et les polices système
  autres que celles du conteneur de test.
- Aucun playtest humain : on ne sait pas si le joueur comprend « colons
  gardés » ni s'il lit le bilan avant de cliquer sur « passer ».
- Une sauvegarde v25 rechargée en cours d'âge prend sa population sauvegardée
  comme base : le bilan ne peut pas revendiquer une perte antérieure au
  chargement. C'est le défaut documenté dans le lecteur, pas une mesure.
- Le bilan disparaît au passage d'âge, par choix (« au moment où la porte
  s'ouvre ») : rien ne conserve le bilan de l'âge précédent.
- Le bandeau reste la seule surface française ; le reste de l'interface est
  toujours anglais (P3).

## 6. Suites proposées

1. **Lot D** — décision owner : deuxième voie réelle (maison niveau 2 utile ou
   hiver plus coûteux), mesurée avant/après.
2. Traduction générale de l'interface (P3), le bandeau objectif restant la
   seule surface française.
3. Un bilan conservé après le passage d'âge, si le propriétaire veut que
   l'âge suivant montre ce que le précédent a coûté.
