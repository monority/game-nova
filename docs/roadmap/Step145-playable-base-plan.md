# Step145 — Base saine et jouable : plan d'amélioration

Statut : **PLAN, RIEN N'EST IMPLÉMENTÉ**. Date : 2026-12-04. Branche `main`,
HEAD `7fbddad`, arbre de travail non commité (Step143 lot 1 + Step144), décrit
par `git status` et non par ce document.

Pipeline P0 → P6 de l'owner. Chaque affirmation porte son statut : **FAIT**
(mesuré aujourd'hui), **DÉCISION VALIDÉE** (registre uniquement), **PROPOSITION**
(non validée), **HYPOTHÈSE**, **À ARBITRER**.

Ce document est le **plan produit** : ce que le joueur voit, dans quel ordre, et
pourquoi. Le **plan de structure** est son annexe obligatoire :
`Step146-code-audit-refactor.md` (audit mesuré, cible de fichiers, tranches de
rangement R0–R3). Les deux se lisent ensemble ; aucun ne remplace les autres :
`Step140-opening-design-arbitrations.md` (T1–T13, D1–D11), `Step143-villageois-plan.md`
(l'affectation), `Step144-player-interface-plan.md` (l'écran joueur).

---

## 0. Résumé exécutif

**Le moteur et les tests sont sains ; le produit joueur n'existe pas encore.**
Le jeu livré n'a ni objectif de session, ni plateau lisible, ni interface de
jeu : un joueur ouvre un damier de 576 cases dont 36 sont occupées, avec 29
boutons de développeur en bas.

Le plan a donc **deux flux**, et c'est sa seule originalité :

| Flux | Nature | Ce qui le juge |
| --- | --- | --- |
| **P** (produit) | change ce que le joueur voit ou peut faire | capture avant/après + parcours chronométré |
| **R** (rangement) | change où vit le code, jamais le comportement | tests identiques + diff de captures nul |

Les tranches `R` ne sont admises **que** juste avant le lot `P` qu'elles
servent : `R0` (garde de structure) avant `P1`, `R1` (dédoublonnage + copie)
avant `P2`, `R3` (composition) après `P2`. Une tranche `R` ne s'exécute jamais
au milieu d'un lot `P`, pour qu'un `git bisect` tombe toujours sur un
changement de comportement.

Coût total annoncé : **≈ 13–15 sessions** ; premier écran crédible en **2,5
sessions** (`P0` + `R0` + `P1` points 1–2).

---

## 1. Le diagnostic

### 1.1 Ce qui est déjà sain — **FAIT**

| Fait | Valeur mesurée (2026-12-04) |
| --- | --- |
| Tests unitaires | **334 passed / 6 skipped**, 44 fichiers, 14,2 s |
| Direction des dépendances | `domain` → `application` → `app`/`renderer` ; **0 violation** (vérifié par `grep`, trois couches) |
| Taille du code de jeu | **11 559** lignes (`src/**`), dont 2 676 pour `app/` et 1 231 pour le rendu |
| Déterminisme | tick fixe, sauvegarde versionnée v24, migrations v13 → v24 |
| Diagnostic agent | `window.__nova` (état, stats, commandes, perf, caméra) |

Ce socle n'est **pas** à réécrire. Les lots ci-dessous le consomment.

### 1.2 Ce qui rend le jeu injouable — **FAIT, mesuré**

| # | Fait | Mesure exacte | Conséquence joueur |
| --- | --- | --- | --- |
| 1 | **Aucun objectif de session** | l'écran joueur affiche 11 faits et aucun « but » ; le panneau Âge liste 4 jalons dont 3 sont déjà verts au boot | le joueur ne sait pas quoi faire, ni quand il a gagné |
| 2 | **Rien ne se passe si on ne clique pas** | 431 ticks à 8× : pop **10**, **24** bâtiments, **0** alerte, stocks inchangés | le jeu paraît cassé ou vide |
| 3 | **Ouverture saturée** | **10 ouvriers / 12 postes**, 2 ateliers inactifs, **bois 0**, **pierre 0**, **planches 12**, logement **10/10** | la croissance et la chaîne du bois sont bloquées sans que rien ne le dise |
| 4 | **Le plateau est un tapis** | 24×24 = **576** cases ; 24 bâtiments dans une bbox de **6×6 = 36** cases (**6,25 %** du plateau) | 94 % de l'écran est du vide |
| 5 | **29 boutons dans la barre du bas** | 2 scénarios + save/load/reset + route + 8 bâtiments + 8 calques + 5 vitesses + 2 événements | les outils de dev et d'expert ont le même poids que « construire une ferme » |
| 6 | **Barre du bas = 159 px** | 171 px avec la marge, **19 %** de la hauteur en 1440×900 ; 5 rangées | le plateau est comprimé au-dessus d'un cockpit |
| 7 | **Aucune identité visuelle de maquette** | `grep shadowMap/emissive` : **0** occurrence ; un seul matériau `MeshLambert` par pièce ; sol = 576 boîtes + damier | bâtiments illisibles à distance, pas de relief, pas de lumière |
| 8 | **La caméra cadre la carte, pas la colonie** | cible `(12,12)` = centre de la carte ; colonie à `(18..23, 18..23)` | la colonie est petite, en bas, et le joueur regarde d'abord du vide |
| 9 | **Les outils de dev sont dans le jeu** | « Day-0 colony », « Empty board », « Save », « Load », « Reset saved colony » | un joueur peut effacer sa partie par erreur |
| 10 | **L'information experte est permanente** | 8 calques + réglages d'événements visibles en permanence | l'écran est un cockpit, pas un jeu |

> Les faits 1–3 sont déjà documentés par `Step140` (bois 0 en 300 ticks,
> première maison muette, âge 2 en 51 ticks). Ce plan ne les re-mesure pas : il
> les **traite dans l'ordre où le joueur les rencontre**.
>
> Le fait 5 est doublé d'un fait de structure : `src/app/ui/controlsPanel.ts`
> (349 lignes) porte à lui seul cinq responsabilités. C'est le sujet de
> `Step146` §4 D-G.

---

## 2. Ce que la vision demande (rappel, pas interprétation)

Sources : `docs/game/01-PRODUCT-VISION.md`, `09-UI-UX.md`,
`10-VISUAL-DIRECTION.md`, `00-GAME-DESIGN-CONTRACT.md`, `02-MVP.md`.

| Exigence de la doc | Traduction concrète | État |
| --- | --- | --- |
| « dark, colorful, elegant, minimalistic, slightly dystopian, strongly readable » (`01` §19) | maquette 3D stylisée, contraste, silhouettes | **non tenu** (fait 7) |
| « information-dense when needed, visually calm by default » (`09` §1) | détail à la demande, pas de cockpit permanent | **non tenu** (faits 5, 10) |
| « The UI should answer : is something wrong / what / why / where / what can I change » (`09` §2) | objectif + alertes causales + inspection | **partiel** (Step144) |
| « Beginner view / advanced view » (`09` §3) | divulgation progressive | **partiel** (Step144) |
| « A well-optimized city should also have the potential to look beautiful » (`10` §4) | le beau récompense le bon plan | **non tenu** |
| « The player designs systems ; agents execute » (`01` §1) | peu de clics, des décisions | **partiel** |
| « No arbitrary punishment ; failures understandable » (`03` §6) | famine, eau, pollution traçables | **partiel** |
| MVP : biens, services, satisfaction progressive (`02` §4) | une catégorie de biens + un service | **absent** (assumé hors périmètre immédiat) |

---

## 3. La méthode : cinq règles

C'est la réponse à « comment peut-on établir ça ? ». Elles sont la partie
durable du plan. (Numérotées `M` pour ne pas collisionner avec les tranches
`R0–R3` de `Step146`.)

### M1 — Un contrat de session avant tout code

On écrit **une page** qui dit ce que le joueur fait en 10–15 minutes, quel est
le but, comment il échoue, et ce qu'il doit avoir compris à la fin. Sans cette
page, chaque lot fabrique une interface pour un jeu qui n'existe pas encore.

> **Mesure du 2026-12-04 (`Step147` C1/C6) :** la ligne la moins chère ouvre la
> porte de l'Âge 2 en **50 ticks, soit 25 s à 1×**, par la recherche seule. Les
> « 10–15 minutes » ci-dessus sont l'objectif de plan, pas une mesure ; le
> contrat pointe le chiffre mesuré et laisse C4 (allonger la session) à l'owner.

### M2 — On mesure le joueur, pas seulement la simulation

Trois instruments, systématiquement avant/après :

1. **capture** 1440×900 et 1024×640 ;
2. **parcours chronométré** : ouverture → premier bâtiment → première alerte
   comprise → objectif atteint, avec le nombre de clics et de boutons visibles ;
3. **lecture du code** quand un chiffre de l'écran ne correspond pas au code.

Les 334 tests prouvent le moteur. Ils ne prouvent **pas** qu'un humain comprend
l'écran. Aucun lot n'est déclaré fini sur la seule base des tests.

### M3 — Des lots verticaux, jamais des couches invisibles

Chaque lot `P` change **ce que le joueur voit ou peut faire**. Un lot qui ne
produit qu'une capture avant/après et un e2e n'est pas un lot : c'est de la
dette — et c'est précisément pour cela que les tranches `R` sont **budgétées,
bornées et placées** au lieu d'être cachées dans les lots.

### M4 — Une décision produit par lot, maximum

Toute question de gameplay, de scope MVP ou d'identité visuelle majeure est
classée C (`docs/DECISION-PROTOCOL.md`) : posée avec ses options chiffrées,
jamais tranchée en silence. Les décisions déjà validées ne se rouvrent pas.

### M5 — La porte de sortie est toujours la même

Un lot est terminé quand :

- `tsc --noEmit`, `eslint` et `vitest` sont verts ;
- l'e2e ciblé passe (et les specs du cockpit si l'UI a bougé) ;
- une capture avant/après existe et les gains sont **chiffrés** ;
- `docs/STATE.md` et la ligne MVP concernée sont à jour ;
- aucun fichier préexistant non lié n'est touché, aucun commit sans demande.

---

## 4. Le contrat de session proposé — **PROPOSITION, à valider**

C'est le cœur du plan. Il n'ajoute **aucune règle** : il rend visible ce que le
moteur fait déjà.

### 4.1 La promesse

> **« Tiens ta colonie jusqu'à l'Âge de l'Expansion. »**
>
> Jour 0 : 10 colons, 5 fermes, 5 puits, 2 ateliers, 1 parc. La première saison
> maigre arrive. Tu as trois décisions à prendre : loger ou nourrir, ouvrir le
> bois ou vivre sur les planches, équilibrer l'eau et l'air. Atteins l'Âge 2
> avant que la colonie ne se vide.

### 4.2 Les trois décisions du lot de base

| Décision | Ce que le joueur arbitre | Ce qui l'informe | Ce qui le punit |
| --- | --- | --- | --- |
| **Loger ou nourrir** | une maison (1 planche) ou une ferme (1 planche) | `housing full`, `reserve thin`, prévision de saison maigre | logement plein = pas de croissance ; ferme manquante = famine |
| **Ouvrir le bois** | camp + route (coût réel) ou continuer sur les 12 planches | `wood 0`, « aucun bois n'entre », distance au gisement | les planches s'épuisent, plus de construction |
| **Équilibrer l'eau et l'air** | un puits (25 $) ou un parc (25 $) | couverture d'eau, qualité d'air, admission | départ d'eau, admission bloquée par la pollution |

### 4.3 Ce que le joueur doit pouvoir dire après 15 minutes

*(Durée mesurée : 50–120 ticks, soit 25–60 s de simulation à 1×. Le titre garde
la cible du plan ; le contrat écrit la mesure. Voir `Step147` §4.1.)*

1. « Je sais pourquoi ma population ne grandit pas. »
2. « Je sais ce qui me manque pour construire la suite. »
3. « Je sais quelle saison arrive et ce qu'elle va coûter. »
4. « J'ai changé un choix, et j'ai vu le résultat. »

### 4.4 Ce qui reste hors du contrat (assumé)

- pas de biens ni de services au premier lot (MVP §4, manque réel mais postérieur) ;
- pas d'événements narratifs ;
- pas de nouveau bâtiment ;
- pas de refonte du moteur.

---

## 5. Arbitrages ouverts

### 5.1 Produit — classe C

| # | Question | Option A (recommandée) | Option B | Option C |
| --- | --- | --- | --- | --- |
| Q1 | Quel objectif de session ? | **« Passer la première saison maigre sans perdre un colon, puis atteindre l'Âge 2 »** (utilise l'existant) | « 20 colons + Âge 2 » (plus long, plus chiffré) | sandbox sans objectif (statu quo) |
| Q2 | La langue de l'interface ? | **français** (langue de l'owner et des docs de travail) | anglais (langue du code et de la doc de design) | bilingue |
| Q3 | Le degré de refonte visuelle ? | **maquette lisible** : caméra colonie, sol unifié, ombres, silhouettes, ciel (2 sessions) | « beau » : matériaux, néons, végétation animée (5+ sessions) | strict minimum : caméra + contraste (1 session) |

### 5.2 Structure — classe B, portée par `Step146`

| # | Question | Recommandation | Effet si refusée |
| --- | --- | --- | --- |
| S1 | « Aucune phrase joueur hors de `src/app/ui/copy/` » | **oui** | Q2 reste une refonte de 7 fichiers au lieu d'un dossier |
| S2 | Garde de structure exécutable (`tests/structure.test.ts`) | **oui** | la dette revient sans signal |
| S3 | Budget de 300 lignes par fichier de `src/app` | **oui** | `controlsPanel` repasse à 600 au lot P2 |
| S4 | Tranches `R` placées entre les lots `P` | **oui** | le rangement sera fait deux fois, ou pas |

Tant que Q1–Q3 ne sont pas tranchées, `P1` avance sur les parties qui n'en
dépendent pas (cadrage, sol) et `P0` peut être écrit avec les options A en
marquage « à confirmer ».

---

## 6. La séquence complète

Une seule liste ordonnée, `P` et `R` mêlés. C'est le plan exécutable.

| Ordre | ID | Type | But visible | Sessions | Décision |
| --- | --- | --- | --- | --- | --- |
| 1 | **P0** | produit, doc | figer le contrat de session | ½ | Q1, Q2, Q3 |
| 2 | **R0** | rangement | poser la garde de structure, corriger la carte du code | ½ | S2 |
| 3 | **P1** | produit | le plateau devient une maquette lisible | 1½ | Q3 |
| 4 | **R1** | rangement | dédoublonner l'UI, sortir la copie, requête de progression | 1 | S1, S3 |
| 5 | **R2** | rangement | retirer les 59 exports sans consommateur (facultatif) | ⅓ | — |
| 6 | **P2** | produit | la coquille de jeu (≤ 12 boutons, objectif, menu ⚙) | 2 | Q2 + validation de cible |
| 7 | **R3** | rangement | sortir commandes/session/refresh de `boot.ts` | 1 | — |
| 8 | **P3** | produit | la boucle jouable (objectif vivant, refus expliqués) | 2 | D9/D10, spec de D2 |
| 9 | **P4** | produit | le gameplay de base aligné vision | 3–5 | une par sous-lot |
| 10 | **G** | garde + mesure | une commande rend les 10 chiffres et les captures | 1 | — |

**Total : ≈ 13–15 sessions.** Les tranches `R` en représentent **2,8** — c'est
le prix du rangement, annoncé et borné, pas caché.

---

## 7. Le détail des lots

### P0 — Figer le contrat de session (½ session, doc seulement) — **FAIT le 2026-12-04**

**But** : écrire la page du §4 dans `docs/game/12-SESSION-CONTRACT.md` (ou en
annexe de `02-MVP.md`), avec Q1–Q3 tranchées.

**Livrables** : la page, la mise à jour de `docs/game/README.md` et de
`docs/STATE.md` (statut PLAN).

**Critère de sortie** : chaque lot suivant cite une ligne de ce contrat ;
aucune règle du moteur n'est modifiée.

---

### R0 — La garde (`Step146` §7) — **FAIT le 2026-12-04**

**But** : empêcher la dette de revenir **avant** d'ajouter six fichiers de
coquille.

**Livrables** : `tests/structure.test.ts` (5 assertions), `docs/CODE-STRUCTURE.md`
réécrit pour décrire **ce dépôt** (il décrit aujourd'hui une arborescence
« recommandée » qui n'existe pas), `docs/STATE.md` corrigé (HEAD, v24).

**Critère de sortie** : la garde passe sur le code actuel, et échoue réellement
si l'on ajoute un import interdit (vérifié en le provoquant puis en l'annulant).
Aucune ligne de `src/`.

---

### P1 — Le plateau lisible (1½ session)

**But** : que l'écran ressemble à une maquette de ville, pas à un damier vide.

**Mesures de départ (FAIT)** : colonie = 6,25 % du plateau ; caméra centrée sur
`(12,12)` ; 0 ombre ; 576 tuiles + 24 bâtiments = 688 draw calls ; 8 600
triangles.

**Travail, dans cet ordre :**

1. **Cadrage colonie** : au boot, au chargement et au changement de scénario,
   cadrer la bbox des bâtiments + 4–6 cases de marge, en gardant le zoom arrière
   possible pour voir la carte. Cible : la colonie occupe **≥ 45 %** de la
   hauteur utile en 1440×900.
2. **Sol unifié** : une seule dalle avec bord biseauté (« plateau de maquette »),
   grille fine, variations déterministes ; supprimer les 576 boîtes.
3. **Lumière** : ciel en dégradé, brouillard, lumière directionnelle + ombres
   douces (mesurer le coût), émissifs discrets sur les fenêtres.
4. **Silhouettes** : une passe par type (maison à étages, ferme à sillons,
   puits, atelier avec cheminée, camp avec grumes, carrière, parc, entrepôt,
   centre) ; base au sol pour asseoir les volumes.
5. **Routes** : rubans continus avec bordures, pas des dalles isolées.
6. **Gisements** : arbres et rochers lisibles, avec halo quand ils sont hors de
   portée.

**Critère de sortie** : sur capture 1440×900 et 1024×640, un lecteur reconnaît
**6 types de bâtiments sans survol** ; la colonie est le point focal ;
`perf()` reste sous **1 500 draw calls** et **8 ms** d'update ; le test
`tests/orbit-framing.test.ts` est mis à jour (il exige aujourd'hui la carte
entière ; il devient « la colonie est entièrement visible, la carte reste
atteignable »).

**Risque** : les ombres coûtent cher sur un GPU faible → mesure avant/après,
repli sur une ombre de contact (disque sombre) si dépassement.

---

### R1 — Dédoublonner l'UI et sortir la copie (1 session, `Step146` §7)

**But** : arriver au lot `P2` avec des briques, pas avec trois copies.

**Livrables** : `ui/shared/{liveValue,alertList,note}.ts`,
`ui/copy/{format,workforce,buildings,inspection,refusals}.ts`,
`ui/cockpitRows.ts`, `application/queries/progression.ts`,
`ColonyStats.airIsUnhealthy`.

**Ce qui ne change pas** : aucun libellé visible, aucune `data-action`, aucun
id de panneau, aucune règle.

**Critère de sortie** : captures identiques avant/après ; `statsPanel` et
`playerPanel` ≤ 260 lignes ; 0 import panneau → panneau.

---

### P2 — La coquille d'interface (2 sessions)

**But** : une interface de jeu, pas une console de développeur.

**Mesures de départ (FAIT)** : 29 boutons, 159 px de haut, 19 % de l'écran ;
8 calques + 2 événements permanents ; Save/Load/Reset au même niveau que les
bâtiments.

**Cible (PROPOSITION) :**

```text
┌─────────────────────────────────────────────────────────────┐
│  NOVA · Printemps  ·  [objectif : passer la saison maigre]  │  ← bandeau fin
│  Vivres 47/180   Eau 30/80   Air 100   Bois 0  Planches 12  │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│                     MAQUETTE 3D                             │
│                                                             │
│  ┌ détail au clic ─┐                       ┌ objectif ────┐ │
│  │ Bâtiment        │                       │ Âge 1        │ │
│  │ cause, stocks   │                       │ 1/3 jalons   │ │
│  └─────────────────┘                       └──────────────┘ │
├─────────────────────────────────────────────────────────────┤
│ [Construire ▾] [Routes] [Démolir]   [⏸][1×][2×][4×][8×] [⚙] │
└─────────────────────────────────────────────────────────────┘
```

**Règles de la coquille :**

- **≤ 12 boutons visibles** hors menus (contre 29).
- **Bandeau ressources** : 6 chiffres + saison + objectif ; cliquable pour le
  détail (ouvre l'analyse).
- **Dock de construction** : catégories (Habitat, Survie, Industrie, Nature),
  icônes + nom + coût ; état « abordable / trop cher / verrouillé » avec la
  raison au survol.
- **Panneau objectif** : le contrat de session, pas la liste de jalons.
- **Fiche de bâtiment** : seulement à la sélection (inspection existante).
- **Menu ⚙** : sauvegarde, chargement, scénarios, événements, calques
  d'analyse, raccourcis. C'est là que vivent les outils de dev.
- **Analyse** : tiroir à la demande (les 8 calques + le cockpit `#stats`) ;
  Step144 reste le mode joueur par défaut.

**Découpage de structure (obligatoire, `Step146` §4 D-G)** : `controlsPanel.ts`
(349 l., 29 boutons) éclate en `shell/buildDock.ts`, `shell/gameMenu.ts`,
`shell/analysisDrawer.ts`, `shell/{shell,resourceStrip,objectivePanel}.ts`.

**Contrat e2e (`Step146` §8)** : les 16 `data-action` et les ids `#ui`,
`#player`, `#stats` ne sont **jamais** renommés ; le menu ⚙ cache ses boutons,
il ne les crée pas à la demande.

**Critère de sortie** : parcours chronométré « ouvrir → poser une ferme →
comprendre pourquoi la population stagne » en **≤ 6 clics** et **≤ 60 s** ;
aucun défilement en 1024×640 ; le cockpit reste accessible en un clic ; e2e
`player-view`, `smoke`, `accessibility`, `settings` verts.

---

### R3 — Sortir la composition du root (1 session, `Step146` §7)

**But** : `boot.ts` (380 l.) redevient la racine de composition.

**Livrables** : `app/controller/{commands,session,refresh}.ts` (D-E, D-F déjà
traité en R1 pour la requête) ; restauration des préférences par API au lieu du
clic DOM.

**Critère de sortie** : `boot.ts` ≤ 130 lignes ; comportement identique ;
e2e `settings`, `smoke`, `player-view`, `simulation` verts **sans modification**.

---

### P3 — La boucle jouable (2 sessions)

**But** : le joueur peut agir, voir l'effet, et progresser sans lire le code.

**Travail :**

1. **Objectif vivant** : le panneau suit le contrat (saison maigre passée,
   colons perdus, Âge 2), avec un état « à risque / accompli / manqué » — pas
   une coche binaire.
2. **Ouverture réparée**, en appliquant `Step140` :
   - T1–T13 (information : postes vides, coût en eau, net 0, âge fantôme,
     centre qui ment, technos sans effet) ;
   - **D2 déjà validée** (admission sur capacité soutenable) : écrire sa
     spécification et son bench avant de la coder ;
   - D9/D10 (chaîne du bois) : **À ARBITRER** — la carte doit-elle mettre le
     centre près d'un gisement, ou le camp doit-il être réellement accessible ?
3. **Premier pas guidé par l'état, jamais par une injonction** : quand le
   logement est plein, le panneau dit « logement plein : aucune arrivée » et met
   en avant les deux réponses possibles ; quand le bois est à 0 et l'atelier
   debout, il dit « aucun bois n'entre ».
4. **Refus expliqués** : chaque bouton grisé dit pourquoi (argent, planche,
   pierre, âge, eau) ; chaque placement refusé nomme la cause.
5. **Parcours de 10 minutes** rejoué en headless **et** en e2e.

**Critère de sortie** : un parcours scripté de 600 ticks atteint l'Âge 2 sans
modifier une règle ; le joueur n'a jamais besoin d'ouvrir le cockpit ; zéro
alerte muette ; e2e `first-session.spec.ts` vert.

---

### P4 — Le gameplay de base aligné vision (3–5 sessions)

**But** : combler les manques durs du MVP, un seul à la fois.

Ordre imposé par les dépendances (`MVP-REFERENCE.md` §8) :

1. **Satisfaction progressive** (nourriture/eau/logement 0–100, effets
   graduels) — remplace le binaire nourri/non nourri.
2. **Une catégorie de biens** (les outils existent déjà comme usure ; décider
   s'ils deviennent un besoin ou si l'on ajoute un bien de confort).
3. **Un service de base** (école ou santé) — un seul, avec une décision claire.
4. **Les technos en méthodes** (pas +1 par bâtiment) et **l'entrepôt** comme
   décision (D4 ouverte).
5. **L'Âge 2 comme âge de contenu**, pas seulement de technos (D6 Step140).

**Critère de sortie** : chaque ajout passe le test de la règle 8 de
`03-DESIGN-RULES` : quelle décision, quel système existant, quelle observation,
quel échec compréhensible.

---

### G — La garde et la mesure (1 session, en continu ensuite)

**But** : empêcher le retour du cockpit et des régressions visuelles.

| Garde | Ce qu'elle empêche |
| --- | --- |
| `tests/structure.test.ts` (R0) | la couche qui remonte, le fichier à 600 lignes, la copie qui s'échappe |
| `e2e/first-session.spec.ts` | le parcours de 10 min ne casse pas |
| `e2e/ui-shell.spec.ts` | > 12 boutons visibles, objectif absent, dev tools visibles |
| capture de référence 1440×900 + 1024×640 | régression de cadrage (seuil de diff, pas pixel-perfect) |
| `tools/measure-play.mjs` (read-only) | re-mesure des 10 faits du §1.2 |

**Critère de sortie** : un nouveau contributeur lance **une** commande et obtient
les 10 chiffres du diagnostic + les captures.

---

## 8. Ordre et dépendances

```text
P0 (contrat)
   │
   ├──> R0 (garde) ──> P1 (plateau) ──> R1 (dédoublonnage) ──[R2]──> P2 (coquille)
   │                                                                    │
   │                                                                    ├──> R3 (composition)
   │                                                                    │        │
   │                                                                    │        └──> P3 (boucle)
   │                                                                    │                 │
   │                                                                    │                 └──> P4 (gameplay)
   └──> G (garde + mesure, après chaque lot)
```

Pourquoi cet ordre :

- **La garde avant tout le reste** : elle coûte ½ session et elle doit être
  verte sur le code *actuel*, sinon elle décrit un dépôt imaginaire.
- **Le plateau avant l'interface** : une belle coquille sur un damier vide ne
  convainc personne ; le cadrage colonie est un prérequis de toutes les captures.
- **Le dédoublonnage avant la coquille** : sans `R1`, `P2` écrirait une
  troisième copie des alertes et de la copie joueur dans six nouveaux fichiers.
- **La composition après la coquille** : `R3` déplace des callbacks que `P2`
  vient de stabiliser ; le faire avant, c'est les déplacer deux fois.
- **Le gameplay en dernier** : les besoins progressifs n'ont de sens que si le
  joueur peut déjà voir et tenir sa colonie.

**Première session recommandée** : `P0` (½) puis `R0` (½), ou — si l'on veut du
visible tout de suite — `R0` puis `P1` points 1–2 (cadrage + sol), avec capture
avant/après. Ne pas commencer par `P2` : sans `R1`, c'est le double du travail.

---

## 9. Ce qu'on ne fait pas

- **Pas de réécriture du moteur** : le domaine est testé et déterministe.
- **Pas de framework UI** (ADR-015) : DOM vanilla, mais une vraie coquille.
- **Pas de nouvelle ressource, faction, âge ou bâtiment** avant `P4`.
- **Pas de commit, push, reset** sans demande explicite.
- **Pas de « beau » avant « lisible »** : la maquette doit d'abord se lire.
- **Pas de tuto modal** : l'information est dans l'état (M3, §4).
- **Pas de refonte de la carte** sans arbitrage (D9/D10) : elle invalide les benches.
- **Pas de rangement hors des tranches `R`** : pas de « pendant que j'y suis ».

---

## 10. Risques et parades

| Risque | Probabilité | Parade |
| --- | --- | --- |
| Les ombres coûtent le budget de 8 ms | moyenne | mesurer, repli sur ombres de contact |
| `P2` casse 6 specs e2e | forte | contrat de sélecteurs (`Step146` §8) : ids et `data-action` figés |
| `R1` change un libellé sans le vouloir | moyenne | diff de captures, phrases déplacées telles quelles |
| Q1–Q3 non tranchées bloquent `P0` | certaine si silence | `P1` avance sur cadrage/sol, `P0` s'écrit en option A marquée « à confirmer » |
| `P4` rouvre une décision validée | moyenne | une question produit par sous-lot, registre `DESIGN-DECISIONS.md` |
| La mesure « joueur » reste subjective | forte | capture + chrono + nombre de clics, pas d'avis |
| `docs/STATE.md` continue de diverger | certaine | `R0` le corrige, puis porte de sortie M5 de chaque lot |

---

## 11. Note du plan

| # | Critère | Verdict | Preuve |
| --- | --- | --- | --- |
| 1 | Le problème est mesuré, pas ressenti | tenu | 10 faits du §1.2, chacun avec sa commande ou sa capture |
| 2 | Le plus petit lot vient en premier | tenu | `P0` = une page ; `R0` = un test ; `P1` = cadrage + sol |
| 3 | Chaque lot a un critère observable | tenu | §7, colonne « critère de sortie » |
| 4 | Les tests existants sont protégés | tenu | 334 verts au départ, porte M5 |
| 5 | Les décisions validées ne sont pas rouvertes | tenu | D2 citée comme validée, jamais rediscutée |
| 6 | Les décisions produit sont explicites | tenu | Q1–Q3, D9/D10, `P4` |
| 7 | Aucune réécriture inutile | tenu | §1.1, §9, et les six refus de `Step146` §10 |
| 8 | L'effet joueur est visible | tenu | captures + parcours chronométré |
| 9 | Le rangement est borné et chiffré | tenu | 2,8 sessions, `Step146` |
| 10 | Les risques sont nommés | tenu | §10 |
| 11 | Ce qui reste ouvert est assumé | tenu | biens/services hors lot de base, carte non tranchée |
| 12 | Les chiffres cités sont datés | tenu | §1.1 et §1.2 mesurés le 2026-12-04 |

**Limite honnête** : aucun test humain n'a été mené. Le plan mesure des états et
des écrans, pas la compréhension d'un joueur. Les lots `P1`–`P3` devront être
rejoués par une personne qui n'a pas lu le code, avec le parcours chronométré
de M2.

---

## 12. Prochaine action

1. ~~Trancher **Q1–Q3** (produit) et **S1–S4** (structure).~~ **Fait le
   2026-12-04, en défauts retenus** : les options A et les quatre « oui » sont
   exécutés et marqués réversibles dans le contrat, pas présentés comme validés.
   L'owner peut encore les remplacer au prix d'une ligne du tableau §6 du
   contrat.
2. ~~Exécuter `P0` (page de contrat) puis `R0` (garde + correction de
   `docs/CODE-STRUCTURE.md`).~~ **Fait** (voir §13).
3. Enchaîner `P1` points 1–2 (cadrage colonie, sol unifié) avec capture
   avant/après — c'est le plus petit changement qui rend l'écran crédible.

Aucun fichier de `src/` n'est modifié par ce document.

---

## 13. P0 et R0 exécutés — 2026-12-04

### P0 — le contrat existe

`docs/game/12-SESSION-CONTRACT.md` (écrit, 8 sections) fixe la promesse, l'état
de départ **mesuré** (10 colons, 24 bâtiments, 60 nourriture / 40 eau, 100 $ /
12 planches, 12 postes), l'hiver aux ticks 45–59, les trois décisions et les
quatre phrases d'acceptation. Il nomme aussi la porte de l'Âge 1 telle qu'elle
est dans le code (3 technos + pop 8 + 8 bâtiments + nourriture 30) : elle n'est
**pas** satisfaite au départ, puisqu'aucune techno n'est recherchée — le but
de session n'est donc pas un clic.

**Arbitrages** : Q1, Q2, Q3, S1, S3 sont enregistrés comme **DEFAULTS RETENUS**
(options A du §5.1, français, maquette lisible, règle de copie, budget de 300
lignes), pas comme décisions du propriétaire. S2 et S4 sont **exécutés** (la
garde existe, R0 a été fait avant P1). Le contrat dit lequel des deux mots
s'applique à chaque ligne.

### R0 — la garde existe et mord

`tests/structure.test.ts`, **6 assertions**, mesure le 2026-12-04 :

| # | Assertion | Valeur au dépôt | Comportement |
| --- | --- | --- | --- |
| 1 | `domain`/`application` n'importent pas `app` ni `renderer` | 0 violation | plafond 0 |
| 2 | `renderer` n'importe pas `app` ni `application` | 0 violation | plafond 0 |
| 3 | un panneau n'importe pas un autre panneau | **2 violations connues** | ensemble exact épinglé : une 3ᵉ échoue, R1 doit vider la liste |
| 4 | budget `src/app` | 4 fichiers au-dessus de 300 l. | plafond par fichier, seulement décroissant |
| 5 | littéraux de 30+ car. hors `ui/copy/` (proxy de copie) | **126** (dans `src/app`, compteur corrigé par C3 le 2026-12-04) | cliquet `≤ 126` |
| 6 | exports sans consommateur | **60** | cliquet `≤ 60` |

Deux trous fermés depuis la livraison par `Step147` C2/C3 : l'assertion 3
résout aussi les alias `@/app/ui/…` (le contournement par `@/app/ui/statsPanel.js`
échoue maintenant, sonde exécutée), et le compteur de l'assertion 5 ignore
commentaires et listes de classes CSS avant de compter.

Trois écarts avec `Step146` §9, assumés et écrits là-bas : six assertions au
lieu de cinq (les deux sens de dépendance sont séparés), l'assertion 4 est un
cliquet parce que le code actuel ne passe pas un plafond dur, l'assertion 5
mesure `src/app` et non tout `src/` (les alertes restent dans `application` par
conception). Le fichier lit ses sources par `import.meta.glob` : aucune
dépendance ajoutée.

**Preuve que la garde mord** : un fichier probe importé depuis `src/domain/`
vers `src/app/` fait échouer l'assertion 1 avec son chemin, puis repasse vert
après suppression.

### Vérifications exécutées (sortie réelle)

- `node node_modules/vitest/vitest.mjs run` → **340 passed, 6 skipped**, 50
  fichiers (45 passés + 5 opt-in ignorés), 11,6 s.
- `node node_modules/typescript/bin/tsc --noEmit` → 0 erreur.
- `node node_modules/eslint/bin/eslint.js tests/structure.test.ts` → 0 constat.
- `git status src` → inchangé : **aucune ligne de `src/` touchée** par P0/R0.

### Ce que P0/R0 ne prouvent pas

- Que le contrat est le bon : il n'est pas validé par l'owner, et aucun joueur
  humain n'a été observé.
- Que la dette ne reviendra pas par un chemin que la garde ne lit pas (import
  dynamique, ré-export, phrase construite par concaténation). Les cliquets
  relèvent le coût d'une régression, ils ne l'interdisent pas.

### Lire ce qui a été livré

- Le contrat : [docs/game/12-SESSION-CONTRACT.md](http://localhost:8000/docs/game/12-SESSION-CONTRACT.md)
- La carte du code réelle : [docs/CODE-STRUCTURE.md](http://localhost:8000/docs/CODE-STRUCTURE.md)
- La garde : [tests/structure.test.ts](http://localhost:8000/tests/structure.test.ts)
- L'audit qui a précédé : [Step146](http://localhost:8000/docs/roadmap/Step146-code-audit-refactor.md)
