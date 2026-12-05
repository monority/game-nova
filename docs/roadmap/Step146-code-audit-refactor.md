# Step146 — Carte du code et rangement préalable

Statut : **AUDIT FAIT, R0 EXÉCUTÉ, AUCUN FICHIER DE `src/` MODIFIÉ**. Date : 2026-12-04.
Branche `main`, HEAD `7fbddad`, arbre non commité (Step143 lot 1 + Step144 +
Step145), décrit par `git status` et non par ce document.

Ce document répond à une seule question : **où le code doit-il vivre pour que
la suite soit tenable ?** Il ne remplace pas `Step145` (plan produit, côté
joueur) : `Step145` dit ce que le joueur voit, celui-ci dit dans quels fichiers
on l'écrit. Chaque affirmation porte son statut : **FAIT** (mesuré le
2026-12-04), **PROPOSITION** (non validée), **À ARBITRER**.

---

## 1. Méthode (quatre mesures, toutes rejouables)

| # | Mesure | Commande |
| --- | --- | --- |
| 1 | Taille et forme du code | `find src \( -name '*.ts' -o -name '*.css' \) -print0 \| xargs -0 wc -l \| sort -rn` |
| 2 | Sens des dépendances | `grep -rn 'from "@/app\|from "@/renderer' src/domain src/application` ; `grep -rn 'from "@/application\|from "@/app' src/renderer` |
| 3 | Exports sans consommateur | script de 20 lignes : pour chaque `export` de `src/`, compter les références dans les *autres* fichiers de `src/ tests/ e2e/` (script jetable, non commité) |
| 4 | Phrases joueur éparpillées | compter les littéraux de 30 caractères ou plus dans `src/app` + `application/queries/alerts` |

Les mesures 3 et 4 sont des **cliquets** : leur intérêt n'est pas la valeur
absolue mais le fait qu'elle ne remonte pas. Le §9 les transforme en test.

---

## 2. Inventaire mesuré (FAIT)

**11 559 lignes** de code de jeu, 83 fichiers.

| Module | Lignes | Fichiers | Rôle | Verdict |
| --- | --- | --- | --- | --- |
| `src/domain/` | 4 485 | 31 | règles pures, déterministes | **sain**, ne pas découper |
| `src/application/` | 2 187 | 18 | lectures + persistance | **sain**, une requête manque (§4 D-F) |
| `src/app/` | 2 676 | 15 | composition + interface | **4 dettes** (§4) |
| `src/renderer/` | 1 231 | 12 | présentation 3D | **sain**, un point au lot P1 |
| `src/content/` | 560 | 6 | catalogue (bâtiments, technos) | **sain** |
| `src/styles/` | 420 | 1 | jetons + classes | **sain**, à diviser au lot P2 |

20 fichiers de `src/` dépassent 200 lignes ; **9 dépassent 300** : 4 dans
`src/app/` (`statsPanel` 429, `boot` 380, `controlsPanel` 349, `playerPanel`
339), 2 dans `src/application/` (`save` 409, `queries/stats` 337), 3 dans
`src/domain/` (`reserve` 349, `jobs` 335, `state` 318).

> Mesure de 2026-12-04. Depuis, Step153 a sorti les quatre fichiers d'interface
> du plafond : `boot` 99, `controlsPanel` 220, `playerPanel` 257, `statsPanel`
> **131** — plus aucun fichier de `src/app/` ne dépasse 300 lignes (pas 6,
> 2026-12-05). Les cinq autres (2 `application`, 3 `domain`) sont inchangés.

---

## 3. Ce qui est déjà propre (et qu'il faut arrêter de vouloir réécrire)

**FAIT — la direction des dépendances est tenue, sans exception :**

- aucun fichier de `src/domain/` n'importe `@/app` ni `@/renderer` ;
- aucun fichier de `src/application/` n'importe `@/app` ni `@/renderer` ;
- aucun fichier de `src/renderer/` n'importe `@/application` ni `@/app` ;
- les constructeurs de scène sont des fonctions pures qui rendent un
  `THREE.Group`, sans renderer, sans canvas, sans caméra (`CODE-STRUCTURE` §10) ;
- `application/queries/alerts/` porte déjà **une règle par fichier** (9 fichiers),
  l'ordre déclaré en un seul endroit : c'est le modèle à imiter pour l'UI ;
- le cache de signatures (`renderer/scene/signature.ts`) et le cycle de vie
  (`scene/groups.ts`) sont isolés et testés ; ils ne sont pas de la dette.

**Conclusion de cette section** : la dette de rangement est **concentrée dans
`src/app/`**, pas diffuse. Le plan ne propose donc aucune réécriture du moteur
ni du rendu.

---

## 4. Les neuf dettes localisées (FAIT)

Chaque ligne nomme le fichier et la ligne où la dette est visible aujourd'hui.

### D-A — La copie joueur est éparpillée dans la logique

**Mesure** : 98 littéraux de 30 caractères ou plus, dans 24 fichiers ; **84 sont
concentrés dans 7 fichiers** (`playerPanel` 19, `statsPanel` 14, `boot` 13,
`controlsPanel` 11, `refusals` 10, `details` 9, `input` 8) ; le reste est
éparpillé (alertes, `main`, `kit`).
**Conséquence** : la question Q2 du plan produit (« quelle langue ? ») n'a pas
de réponse possible sans toucher 7 fichiers mêlant logique et phrases ; et la
même phrase est écrite deux fois entre l'écran joueur et le cockpit.
**Correction** : `src/app/ui/copy/` — un fichier par concept, la logique
n'écrit plus aucune phrase (règle §5).
**Tranche** : R1.

### D-B — Le rendu des alertes existe en deux copies, la détection en trois

**Mesure** : `statsPanel.ts:397` et `playerPanel.ts:317` contiennent la même
fonction `setAlerts` (~17 lignes chacune, même signature, même balisage) ;
`ui.ts:153` en ajoute une **troisième** détection de changement (`alertKind`,
qui en plus retire les chiffres pour l'annonce vocale).
**Conséquence** : changer le balisage d'une alerte demande trois éditions, et
les trois peuvent diverger silencieusement.
**Correction** : `ui/shared/alertList.ts` (un rendu, une signature) ; `ui.ts`
garde **seulement** la variante « annonce vocale sans chiffres », exportée par
le même module.
**Tranche** : R1.

### D-C — Trois widgets « libellé + valeur » à diff

**Mesure** : `kit.ts:80` `liveStatRow`, `playerPanel.ts:39` `factRow`,
`playerPanel.ts:86` `materialCell` — trois implémentations du même contrat
(écrire seulement si la valeur a changé).
**Conséquence** : trois comportements de mise à jour à maintenir ; `factRow`
gère en plus un détail et un titre, que les deux autres n'ont pas.
**Correction** : `ui/shared/liveValue.ts` — une fonction, options `detail` et
`title` optionnelles, les trois appelants l'utilisent.
**Tranche** : R1.

### D-D — Un panneau exporte des formateurs purs pour un autre panneau

**Mesure** : `playerPanel.ts:5` importe `idleLine` et `idleDetail` depuis
`statsPanel.ts`. C'est le **seul** import panneau → panneau de `src/app/ui/`.
**Conséquence** : le cockpit est devenu une bibliothèque par accident ; la
règle « un panneau ne connaît que le kit » n'est plus vraie.
**Correction** : `ui/copy/workforce.ts` (`workforceLine`, `idleLine`,
`idleDetail`) ; les deux panneaux importent la copie, jamais l'autre panneau.
**Tranche** : R1 — **EXÉCUTÉ 2026-12-05** (Step153 pas 6) : plus aucun import
panneau → panneau, la liste de dérogations de `structure.test.ts` est vide.

### D-E — `boot.ts` porte quatre responsabilités

**Mesure** (380 lignes) : `refreshStats` 100–133 (six requêtes + assemblage de
la progression), **17 callbacks de commande** 135–298 (164 lignes),
restauration des préférences **en cliquant des boutons du DOM** 305–320
(`querySelector("button[data-action='speed-…']")`), puis le câblage
entrée/boucle/diagnostics.
**Conséquence** : le fichier qui doit rester « la racine de composition » est
celui qui change à chaque fonctionnalité ; la restauration par clic couple la
persistance au balisage.
**Correction** : `app/controller/commands.ts` (une commande → un message),
`app/controller/session.ts` (save/load/reset/scénario + URL + préférences
appliquées par API, pas par clic), `app/controller/refresh.ts` (une passe de
rafraîchissement). `boot.ts` ≈ 110 lignes de câblage.
**Tranche** : R3 (après le lot produit P2, pour ne pas déplacer des callbacks
encore en train de changer).

### D-F — La progression est une requête qui n'existe pas

**Mesure** : `boot.ts:100-133` filtre les technos par âge, évalue les jalons et
compose l'objet de progression dans le composition root ; `application/queries/`
contient `stats`, `staffing`, `analysis`, `forest` — **pas** `progression`.
**Conséquence** : une règle de lisibilité (ce qui est offert au joueur) vit
dans la couche de composition ; le lot P3 (« objectif vivant ») devrait la
réécrire là où elle ne devrait pas être.
**Correction** : `application/queries/progression.ts` — `getProgressionView(state)`
rend exactement ce que le panneau affiche (âge, nom, jalons, technos offertes,
recherchées, franchissement possible).
**Tranche** : R1 (petit, testable, sans effet visuel).

### D-G — La barre du bas est un fichier à cinq métiers

**Mesure** : `controlsPanel.ts` (349 lignes) déclare 29 boutons : scénarios
(154), save/load/reset avec armement (119–152), palette avec verrous d'âge
(95), route (110), vitesses (184), 8 calques (196), 2 réglages d'événements
(205). Il possède aussi l'état de sélection et le mode route.
**Conséquence** : c'est là que le lot P2 doit construire la coquille ; le faire
dans ce fichier produirait une barre de 600 lignes.
**Correction** : `ui/shell/buildDock.ts` (palette + route + sélection),
`ui/shell/gameMenu.ts` (save/load/reset/scénarios/événements), `ui/shell/analysisDrawer.ts`
(calques + vitesses rangées avec l'analyse). **Pendant P2, pas en R1** : la
coquille décide de leur forme.
**Tranche** : P2 (§7 de `Step145`).

### D-H — 59 exports sur 434 n'ont aucun consommateur hors de leur fichier

**Mesure** (cliquet 3) : **59 / 434 = 13,6 %** des symboles exportés ne sont
référencés par aucun autre fichier, ni par les tests. Exemples vérifiés un par
un : `normalizeWorldConfig` (`world.ts`), `woodSites` / `parkSites` /
`adjacentWood` (`forest.ts`), `operationalWarehouses` (`storage.ts`),
`wearsTools` (`tools.ts`), `expectInt` (`save-guards.ts`).
**Rectification** : `Step034` avait conclu « zéro export sans consommateur »
sur 223 exports, à un autre commit. À HEAD, sur 434 exports, la conclusion ne
tient plus. Ce n'est **pas** une erreur de méthode de `Step034`, c'est un
chiffre périmé.
**Correction** : retirer `export` là où le symbole n'est pas une API de module
(≈ 40 lignes de moins à lire, zéro changement de comportement).
**Tranche** : R2 (balayage de 20 minutes, après R1 pour ne pas se battre avec
les mêmes fichiers).
**Valeur honnête** : cosmétique. C'est classé **basse priorité** et ne bloque
rien.

**Fait le 2026-12-05 — en partie, et mesuré.** Le cliquet de `structure` est
passé de **60 à 41**. Les **dix-neuf** symboles retirés sont ceux qui étaient
purement des fonctions que seul leur propre module appelait : `expectInt`
(`save-guards.ts`), `nextResidenceLevel` (`residence.ts`), `wearsTools`
(`tools.ts`), `foodSpoils`, `seasonAt`, `seasonIndexOf`, `normalizeWorldConfig`,
`operationalWarehouses`, `foodProductionForReserve`, `commerceUnlocked`,
`residenceTaxPerTick`, `isMaintenanceExempt`, `ordinaryWellStaffing`,
`adjacentWood`, `woodSites`, `parkSites`, `buildingSignature`, `roadSignature`,
`depositSignature` — plus `atMoneyAge` dans `tests/helpers.ts`, qui n'était
appelé **nulle part** (helper écrit le 2026-12-04 pour porter les fixtures à
la monnaie, remplacé depuis par un portage à la main vers l'âge 3) et a été
supprimé. Les **41 restants** sont des types et des constantes
(`BuildingDefinition`, `Deposit`, `WoodSite`, `BASE_FOOD_CAPACITY`,
`ROAD_MONEY_COST_PER_CELL`, …) : même geste, mais un balayage à part, qui ne
change rien au comportement et que le cliquet rend impossible d'oublier.
Preuve que le balayage était neutre : `tsc` (avec `--noUnusedLocals
--noUnusedParameters`) et `eslint` propres, suite inchangée à **333 verts /
18 rouges / 11 ignorés**.

### D-I — L'interface redérive une règle du domaine

**Mesure** : `ENV_QUALITY_ALERT_THRESHOLD` est lu **6 fois dans l'UI**
(`playerPanel.ts` ×4, `statsPanel.ts` ×2) pour décider « l'air est-il mauvais ».
**Conséquence** : la même règle est réimplémentée de trois façons (valeur,
classe de couleur, détail) ; changer le seuil dans le domaine ne change pas le
discours.
**Correction** : `ColonyStats` expose `airIsUnhealthy: boolean` et le seuil
n'est plus lu hors de `application/` ; l'UI choisit seulement comment l'écrire.
**Tranche** : R1 (3 lignes de requête, 6 lignes d'UI).

---

## 5. La règle de la copie (réponse structurelle à Q2)

**PROPOSITION**, une seule phrase :

> Aucune phrase destinée au joueur n'est écrite hors de `src/app/ui/copy/`.

Elle a trois conséquences concrètes :

1. changer de langue = éditer `copy/`, pas chercher dans 7 fichiers ;
2. un test peut compter les phrases restées dehors (cliquet §9) ;
3. un panneau se relit comme du code (quoi afficher) et `copy/` comme du texte
   (comment le dire) — c'est exactement la séparation que demande
   `docs/game/09-UI-UX.md` sans la nommer.

**Ce que la règle ne fait pas** : elle ne choisit pas la langue. Q2 reste une
décision produit (français / anglais), mais elle devient **une décision d'un
fichier** au lieu d'une refonte.

---

## 6. La cible de rangement (PROPOSITION)

Aucun fichier existant n'est renommé, aucun dossier existant n'est déplacé : le
rangement **ajoute** des dossiers et **retire** des responsabilités aux fichiers
trop gros. C'est la condition pour que les 6 specs e2e et les 334 tests restent
vrais pendant l'opération.

```text
src/app/                          aujourd'hui 2 676 l. / 15 fichiers
├── main.ts                       12   inchangé
├── boot.ts                     ~110   composition root : construit, câble, s'arrête
├── loop.ts                       60   inchangé
├── diagnostics.ts                40   inchangé (outil de dev)
├── input.ts                    ~200   pointeur + clavier (copie sortie)
├── controller/                      ← nouveau, sorti de boot.ts (R3)
│   ├── commands.ts             ~150   une commande → applyCommand → message joueur
│   ├── session.ts              ~120   save/load/reset/scénario + URL + préférences
│   └── refresh.ts               ~60   une passe de rafraîchissement : queries → Ui
└── ui/
    ├── ui.ts                   ~200   façade : assemble, bascule de vue, statut, infobulle
    ├── kit.ts                    80   usines DOM pures (panel, row, button, header)
    ├── viewMode.ts               45   inchangé
    ├── statsPanel.ts            ~260   cockpit : rendu (table des lignes extraite)
    ├── cockpitRows.ts           ~120   ← nouveau (R1) : quelles lignes, dans quel ordre
    ├── playerPanel.ts           ~230   écran joueur : rendu
    ├── inspectionPanel.ts        188   inchangé
    ├── progressionPanel.ts       115   absorbé par l'objectif au lot P3
    ├── shared/                      ← nouveau (R1), le dédoublonnage mesuré
    │   ├── liveValue.ts           ~55   libellé + valeur + détail + titre (1 au lieu de 3)
    │   ├── alertList.ts           ~50   rendu d'alertes + annonce (1 au lieu de 2 + 1)
    │   └── note.ts                ~25   note persistante (1 au lieu de 2)
    ├── copy/                        ← nouveau (R1), seule maison des phrases
    │   ├── format.ts              ~50   ressources, ticks, argent, pourcentage
    │   ├── workforce.ts           ~65   workforceLine · idleLine · idleDetail (sortis de statsPanel)
    │   ├── buildings.ts           ~55   BUILDING_DETAIL + lignes de niveau (ex-details.ts)
    │   ├── inspection.ts          ~90   describeCell · pollution · logistique (sortis de input.ts)
    │   └── refusals.ts            ~65   table des refus (ex-refusals.ts)
    └── shell/                       ← lot P2, coquille de jeu (pas du rangement)
        ├── shell.ts              ~140   squelette : bandeau, dock, objectif, menu, tiroir
        ├── resourceStrip.ts       ~90   6 chiffres + saison
        ├── objectivePanel.ts      ~80   le contrat de session
        ├── buildDock.ts          ~130   catégories, coûts, refus expliqués
        ├── gameMenu.ts           ~140   save/load/scénarios/événements/calques
        └── analysisDrawer.ts      ~80   tiroir d'analyse (calques + cockpit)
```

**Budget de fichier** (vérifiable, §9) : `src/app/**` ≤ **300 lignes**, hors
`statsPanel.ts` qui descend à 260 par l'extraction de `cockpitRows.ts`. Aucun
fichier de `src/domain/` n'est touché.

**Ce que la cible évite** : un `utils.ts`, un `labels.ts` de 300 lignes, un
`shell.ts` qui sait tout faire, et un dossier `components/` vide de sens.

---

## 7. Les tranches de rangement (R0 → R3)

Règle commune à toutes : **comportement identique, tests inchangés, aucune
assertion supprimée, une tranche = un commit logique** (quand les commits
seront autorisés). Une tranche ne se glisse jamais au milieu d'un lot produit :
un `git bisect` doit toujours tomber sur un lot `P` quand le comportement
change.

### R0 — Poser la garde avant de rangement (½ session) — **EXÉCUTÉ 2026-12-04**

**Gestes** : écrire `tests/structure.test.ts` (§9) ; corriger
`docs/CODE-STRUCTURE.md` pour qu'il décrive **ce dépôt** (aujourd'hui il décrit
une arborescence « recommandée » avec `src/rendering/`, `src/ui/components/`,
`src/main.tsx`, qui n'existe pas) ; mettre `docs/STATE.md` à jour (HEAD, v24).
**Aucune ligne de `src/` touchée.** La garde doit passer au vert sur le code
actuel : c'est la preuve que les 4 assertions décrivent bien ce qui est tenu.
**Critère de sortie** : `vitest` vert, le nouveau test échoue si l'on ajoute
un import interdit (vérifié en le provoquant puis en l'annulant).

**Exécution (2026-12-04) — quatre écarts entre ce paragraphe et le fichier
livré, chacun pour une raison mesurée :**

1. **Six assertions, pas cinq** : la direction des dépendances est séparée en
   deux cas (monter depuis `domain`/`application`, et monter depuis
   `renderer`), parce qu'un échec doit nommer la couche fautive.
2. **L'assertion 3 est un cliquet, pas un plafond absolu** : quatre fichiers de
   `src/app` dépassent déjà 300 lignes aujourd'hui (`statsPanel` 429, `boot`
   380, `controlsPanel` 349, `playerPanel` 339). Un plafond dur aurait été rouge
   au premier lancement, donc la garde porte un plafond **par fichier** qui ne
   peut que descendre, et 300 pour tout fichier nouveau.
3. **L'assertion 5 mesure `src/app` seulement (129 littéraux au compteur d'origine, 126 après la correction C3 de `Step147`)** : les phrases
   des alertes vivent dans `application/queries/alerts/` par conception (une
   règle par fichier) et n'ont pas à déménager ; les inclure aurait fait peser
   la garde sur un dossier que R1 ne déplace pas.
4. **L'assertion 5 mesure 60, pas 59** : le chiffre du §4 D-H vient d'un script
   jetable ; la garde compte avec sa propre expression, et c'est son chiffre qui
   fait foi. Elle imprime la liste des orphelins pour que R2 sache quoi retirer.

Deux violations **connues et nommées** étaient épinglées par l'assertion 2 au
lieu d'être tolérées en silence (`controlsPanel` → `../details.js`, `playerPanel`
→ `./statsPanel.js`) : le test compare l'ensemble **exact**, donc une troisième
violation échoue, et R1 devait vider la liste. **Depuis Step153 pas 6 elle est
vide** et l'assertion la garde ainsi. Le fichier lit ses sources par
`import.meta.glob` (Vite) et non par `node:fs` : le dépôt ne porte pas
`@types/node`, et ajouter une dépendance pour une garde de 200 lignes aurait
été payer plus cher que le problème.

### R1 — Dédoublonner l'UI et sortir la copie (1 session)

**Gestes** : `ui/shared/{liveValue,alertList,note}.ts` ; `ui/copy/{format,workforce,buildings,inspection,refusals}.ts` ;
`ui/cockpitRows.ts` ; `application/queries/progression.ts` ;
`ColonyStats.airIsUnhealthy`.
**Ce qui ne change pas** : aucun libellé visible (les phrases sont déplacées,
pas réécrites), aucune `data-action`, aucun id de panneau, aucune règle.
**Critère de sortie** : captures 1440×900 identiques avant/après (diff pixel
sous le seuil de bruit) ; `statsPanel` et `playerPanel` ≤ 260 lignes ;
`grep -rn "from \"./statsPanel" src/app/ui` → 0 ; le cliquet de copie passe.

### R2 — Retirer les exports sans consommateur (20 minutes, facultatif)

**Gestes** : D-H, symbole par symbole, en relançant `tsc` après chaque lot.
**Critère de sortie** : 59 → 0 au cliquet 3, `tsc`/`eslint`/`vitest` verts.
**Si le temps manque, cette tranche est la première à sauter** : elle ne change
rien pour le joueur.

### R3 — Sortir la composition du root (1 session, après P2)

**Gestes** : D-E. `boot.ts` garde l'état, le renderer, l'UI, la boucle, les
diagnostics ; les commandes, la session et le rafraîchissement partent dans
`controller/`.
**Critère de sortie** : `boot.ts` ≤ 130 lignes ; les 17 callbacks existent
toujours (mêmes `data-action`), mais chacun fait ≤ 12 lignes ; la restauration
des préférences ne clique plus de bouton ; e2e `settings`, `smoke`,
`player-view`, `simulation` verts sans modification.

---

## 8. Le contrat e2e : ce qu'on ne renomme jamais

**FAIT** — les specs dépendent de 16 valeurs `data-action` et de 3 sélecteurs
d'id. Ce sont des **interfaces publiques** du projet :

| Sélecteur | Occurrences e2e | Ne jamais |
| --- | --- | --- |
| `data-action="advance-age"` | 5 | renommer |
| `data-action="save"` / `"load"` | 4 / 4 | renommer, ou déplacer dans un sous-DOM non cherchable |
| `data-action="overlay-food"` | 3 | renommer |
| `data-action="events-toggle"` | 3 | renommer |
| `data-action="speed-4x"` (et sœurs) | 2 | changer le format `speed-<id>` |
| `data-action="reactivate-building"` / `deactivate-building` | 2 / 2 | renommer |
| `data-action="view-player"` / `"view-full"` | 1 / 1 | renommer |
| `#stats` | 15 | retirer l'id |
| `#player` | 5 | retirer l'id |
| `#ui` | 1 | retirer l'id |

Le menu ⚙ de P2 **déplace** save/load/scénarios : les boutons gardent leur
`data-action` et restent dans le document (le menu est un conteneur caché, pas
un contenu créé à la demande). Sinon 9 occurrences e2e cassent.

---

## 9. La garde de structure (le livrable durable)

Un fichier, `tests/structure.test.ts`, **écrit le 2026-12-04** (aucun
navigateur, aucun rendu : il lit les sources par `import.meta.glob`), six
assertions :

1. **Sens des dépendances, sens montant** : `src/domain/**` et
   `src/application/**` n'importent ni `@/app` ni `@/renderer`.
2. **Sens des dépendances, sens rendu** : `src/renderer/**` n'importe ni
   `@/application` ni `@/app`.
3. **Pas de panneau → panneau** : dans `src/app/ui/*.ts`, les seuls imports
   relatifs autorisés sont `./kit.js`, `./viewMode.js`, `./shared/*`,
   `./copy/*`. (`ui.ts` est la façade et assemble ; elle est exemptée.)
   Deux violations existantes sont épinglées nommément jusqu'à R1.
4. **Budget** : aucun fichier de `src/app/**` au-dessus de 300 lignes, sauf les
   quatre fichiers déjà plus gros, dont la taille mesurée devient un **plafond
   qui ne peut que descendre**.
5. **Cliquet de copie** : littéraux de 30 caractères ou plus hors
   `src/app/ui/copy/**` et `src/app/diagnostics.ts` ≤ **126** (mesure du
   2026-12-04 après C3 : commentaires retirés, listes de classes CSS exclues) ;
   seuil stocké dans le test, qu'on ne fait que baisser.
6. **Cliquet d'exports** : exports sans consommateur ≤ **60**.

Ces six assertions coûtent ~200 lignes et remplacent une revue humaine
hebdomadaire. Elles ne testent **aucun** comportement de jeu : c'est
volontaire, un test de structure qui juge le jeu ment sur les deux plans.

**Limites honnêtes, dont deux vérifiées le 2026-12-04** (Step147 §2), et deux
trous fermés depuis (Step147 C2/C3) :

- ~~l'assertion 3 ne regarde que les specifiers relatifs~~ — **corrigé** : un
  alias `@/app/ui/statsPanel.js` est résolu et jugé ; la sonde de Step147 F4
  fait maintenant échouer l'assertion ;
- un `import()` dynamique échappe aux assertions 1 et 2 (sonde exécutée) —
  limite acceptée, non corrigée ;
- ~~l'assertion 5 compte des littéraux sans distinguer commentaires et classes~~
  — **corrigé** : les commentaires sont retirés par un petit scanner (une
  apostrophe ne peut plus ouvrir de fausse chaîne) et les listes de classes CSS
  sont exclues ; il reste un compte de littéraux, donc un message de console
  reste compté comme une phrase, et c'est un proxy directionnel ;
- l'assertion 6 considère un nom comme consommé dès qu'il apparaît dans un
  autre fichier, y compris en commentaire.

La garde élève le coût d'une erreur ; elle ne rend pas impossible une mauvaise
décision.

---

## 10. Ce qu'on ne range pas (et pourquoi)

| Candidat | Taille | Décision | Raison |
| --- | --- | --- | --- |
| `domain/storage/reserve.ts` | 349 | **ne pas toucher** | une seule doctrine (plan, statut, prévision, population durable) ; la couper séparerait ce qui doit rester cohérent |
| `domain/jobs/jobs.ts` | 335 | **plus tard, si besoin** | mêle deux sujets (ordre d'affectation, verrou de réserve d'eau) ; couper maintenant rouvre un fichier de règles couvert par des tests |
| `application/persistence/save.ts` | 409 | **hors périmètre** | format versionné + migrations testées ; le découper ne sert aucun lot produit |
| `renderer/scene/terrain.ts` | 45 | **au lot P1** | ce n'est pas du rangement, c'est du visuel (576 boîtes → une dalle) |
| `styles/nova.css` | 420 | **au lot P2** | deviendra ~700 lignes avec la coquille ; à diviser en jetons / base / panneaux / coquille **à ce moment-là** |
| `ui.ts` | 220 | **garder** | il fait exactement une chose : assembler la façade |

---

## 11. Risques

| Risque | Probabilité | Parade |
| --- | --- | --- |
| R1 change un libellé visible sans le vouloir | moyenne | diff de captures avant/après, phrases déplacées telles quelles |
| La garde R0 bloque un besoin légitime (un panneau qui a vraiment besoin d'un autre) | faible | on ajoute une exception **nommée et commentée** dans le test, pas un `eslint-disable` |
| R3 déplace des callbacks que P2/P3 réécrivent | moyenne | R3 est placé **après** P2, et P3 après R3 |
| Le rangement retarde le visible | certaine (2,5 sessions cumulées) | il n'est exécuté qu'aux points où il **paie** le lot suivant (R1 avant P2, R3 après P2) |
| 59 exports à retirer cassent un test qui importe par effet de bord | faible | `tsc` après chaque symbole ; R2 est facultatif |

---

## 12. Note du document

| # | Critère | Verdict | Preuve |
| --- | --- | --- | --- |
| 1 | L'audit est mesuré | tenu | §1, quatre commandes rejouables |
| 2 | Ce qui est sain est nommé, pas embelli | tenu | §3, trois vérifications de couches vides |
| 3 | Chaque dette a une ligne de code | tenu | §4, neuf dettes avec `fichier:ligne` |
| 4 | Chaque correction est plus petite que le problème | tenu | §6, budgets par fichier |
| 5 | Le rangement ne touche pas le moteur | tenu | §10, six refus argumentés |
| 6 | Le contrat e2e est écrit avant le déplacement | tenu | §8 |
| 7 | La garde est exécutable, pas déclarative | tenu | §9, cinq assertions |
| 8 | Un chiffre périmé est rectifié | tenu | §4 D-H (`Step034` vs HEAD) |
| 9 | Le coût est annoncé | tenu | R0 ½ + R1 1 + R2 ⅓ + R3 1 = **2,8 sessions** |
| 10 | Ce qui reste ouvert est assumé | tenu | §10, §11 |

**Prochaine action** : R0 est **fait** (garde verte, échec prouvé sur un import
probe puis annulé) ; vient P1 (le plateau) de `Step145`. R1 reste la première
tranche de rangement, à exécuter juste avant P2 — le contrat de session
(`docs/game/12-SESSION-CONTRACT.md`) retient déjà S1/S3 comme défauts
réversibles, donc R1 n'attend plus qu'un créneau, pas un arbitrage.

### Lire ce qui a été livré (2026-12-04)

- La garde : [tests/structure.test.ts](http://localhost:8000/tests/structure.test.ts)
- La carte du code réécrite : [docs/CODE-STRUCTURE.md](http://localhost:8000/docs/CODE-STRUCTURE.md)
- Le contrat de session (P0) : [docs/game/12-SESSION-CONTRACT.md](http://localhost:8000/docs/game/12-SESSION-CONTRACT.md)
- Le plan produit : [Step145](http://localhost:8000/docs/roadmap/Step145-playable-base-plan.md)
