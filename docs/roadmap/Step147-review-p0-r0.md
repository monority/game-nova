# Step147 — Revue de P0/R0 : ce qui tient, ce qui ne tient pas

Statut : **AUDIT FAIT, C1/C2/C3/C6 EXÉCUTÉS ET VÉRIFIÉS, C4 OUVERT (owner), C5
ACCEPTÉ COMME LIMITE**. Date : 2026-12-04.
Portée : uniquement le travail livré le 2026-12-04 — `docs/game/12-SESSION-CONTRACT.md`
(P0), `tests/structure.test.ts` + `docs/CODE-STRUCTURE.md` + `docs/STATE.md`
(R0). Aucun autre fichier relu.

Méthode : chaque chiffre annoncé est re-mesuré ; chaque affirmation du contrat est
rejouée dans le moteur réel via `tools/agent` (pas de copie de règle) ; chaque
assertion de la garde est attaquée par une sonde, puis la sonde est annulée.

Vocabulaire : **FAIT** (mesuré ici), **TROU** (la garde ne voit pas une violation),
**FAUX** (affirmation démentie par la mesure), **PROPOSITION** (non appliquée).

---

## 1. Verdict

| Livrable | Ce qu'il promettait | Ce qu'il fait | Note |
| --- | --- | --- | --- |
| P0 contrat | fixer une session de 15 min, trois décisions, un but | faits de départ, porte de l'Âge 1 et coûts **exacts** ; **durée fausse** (25–60 s mesurées), **aucune des trois décisions annoncées n'est requise** — la recherche seule ouvre la porte (§4.1) | **5,5 / 10** |
| R0 garde | 5 assertions, passe sur le code actuel, échoue sur un import interdit | passe, mord sur un import montant, **deux contournements vérifiés**, un compteur qui n'est pas un analyseur | **6,5 / 10** |
| `CODE-STRUCTURE` | décrire le dépôt réel | arborescence et compteurs **exacts** ; une phrase fausse sur l'écrivain de l'état (corrigée) | **8 / 10** |
| `STATE.md` | corriger HEAD et v24 | HEAD et v24 corrigés ; **contredisait encore « working tree CLEAN »** (corrigé) ; ligne e2e périmée (non corrigée) | **7 / 10** |

Le diagnostic central : **le plan n'est pas faux, il est en avance sur sa
preuve.** P0 a transformé une proposition en contrat avant que le propriétaire
ait tranché Q1–Q3, et la mesure montre que l'option A ne tient pas la promesse de
durée qu'elle affiche.

---

## 2. Constats, du plus grave au plus petit

### F1 — FAUX : la session ne dure pas 15 minutes, elle dure 1 minute

Le contrat écrit « One session is **15 minutes at 1×–4×** ». Mesure : la ligne
minimale qui remplit le but retenu s'arrête au **tick 120**, et `SPEED_SETTINGS`
(`src/app/ui/kit.ts:14`) donne **2 ticks/seconde** à 1×.

| Vitesse | 120 ticks | Lecture |
| --- | --- | --- |
| 1× | **60 s** | une minute de jeu |
| 4× | 15 s | |
| 8× | 7,5 s | |

Un joueur qui lit et hésite prendra plus de temps mural, mais **on ne peut pas
écrire 15 minutes** : c'est un chiffre inventé, pas mesuré. C'est le seul défaut
de P0 qui change une décision (Q1), donc le plus cher.

### F2 — FAUX : une seule des trois décisions est contraignante

Le contrat §3 vend trois arbitrages (« loger ou nourrir », « ouvrir le bois »,
« équilibrer l'eau et l'air »). Ligne mesurée, 9 commandes, 120 ticks :

```text
init · research cropRotation (t0) · +20 · research masonry (t20) · +40
     · research tradeRoutes (t60) · build farm 15,19 · +60 · assess
→ t=120  pop 10/10  food 100  techs 3  money 131  planks 11  canAdvanceAge=true
```

| Décision annoncée | Ce que la mesure dit |
| --- | --- |
| loger ou nourrir | **contraignante** : la porte exige nourriture 30, la ligne passive plafonne à 23–30 → il faut une ferme |
| ouvrir le bois | **jamais contraignante** : bois 0 en permanence, et la ligne finit avec **11 planches sur 12** ; aucune construction n'en manque |
| eau et air | **jamais contraignantes** : couverture d'eau **100 %**, pollution **0**, pression **0/100** sur 120 ticks |

Les trois décisions existent dans le moteur ; **elles ne se rencontrent pas dans
la session**. Le contrat les présente comme le contenu de la session, ce qui est
une promesse non tenue, pas une erreur de règle.

### F3 — FAIT : le jeu passif survit à l'hiver, donc « sans perdre un colon » ne prouve rien

Relevé passif, aucune commande :

| Tick | Population | Nourriture | Argent |
| --- | --- | --- | --- |
| 0 | 10 | 60 | 100 |
| 44 | 10 | 30 | 144 |
| 60 (fin d'hiver) | 10 | 27 | 160 |
| 120 | 10 | 23 | 220 |

L'hiver coûte **3 unités de nourriture** et **zéro colon** : la règle adaptative
(`LEAN_SEASON_AFFORDABLE_STOCK_SHARE`) fait exactement ce que `seasons.ts`
documente. Conséquence : le critère « sans perdre un colon » est un **garde-fou**,
pas un défi. Le contrat le dit à moitié (« That is why the session can promise… »)
mais le §1 le vend comme la tension de la session. Ce qui reste comme vrai défi :
**3 technos (150 $) + tenir nourriture ≥ 30**, c'est-à-dire une ferme.

### F4 — TROU : un panneau peut importer un autre panneau par l'alias

Sonde exécutée : `playerPanel.ts` reçoit en première ligne
`import { liveStatRow } from "@/app/ui/statsPanel.js";` → l'assertion 3
**passe verte** (1 passed, 5 skipped). Cause : la règle ne filtre que les
specifiers qui commencent par `.`. La sonde a été retirée ; le fichier est
revenu à l'identique.

C'est le trou le plus gênant parce qu'il contredit la règle **écrite** (« never
another panel ») et que l'alias est le style dominant du dépôt : la correction
la plus naturelle d'un développeur est précisément celle qui passe.

### F5 — TROU (documenté) : `import()` dynamique invisible

Sonde : `export const probe = () => import("@/app/details.js");` dans
`src/domain/` → assertions 1 et 2 **vertes**. Le docblock du test l'annonce
depuis le début (« a dynamic import … can slip past »), donc ce n'est pas une
surprise, mais `Step146` §9 ne le disait pas (corrigé).

### F6 — FAIT : le cliquet de copie compte des littéraux, pas des phrases

Le compteur (129) est un regex de chaînes, pas un analyseur. Trois défauts
constatés sur le code réel :

- `controlsPanel.ts:8` : une **apostrophe dans un commentaire** ouvre une fausse
  chaîne qui avale un bloc de commentaire **et du code** jusqu'au guillemet
  suivant — le compteur voit un « littéral » de plusieurs centaines de caractères ;
- `controlsPanel.ts:226` : `"nova-row--gap nova-row--mt nova-events-row"` — une
  liste de classes CSS compte comme une phrase ;
- `main.ts:7` : `"NOVA: #app root element not found"` — un message de console
  compte comme copie joueur.

Donc **129 n'est pas « 129 phrases joueur »**. Le cliquet reste directionnel
(même compteur avant/après), mais deux conséquences : le chiffre du plan
(`Step145` §4 : 98) et celui du test ne sont pas comparables, et une apostrophe
ajoutée dans un commentaire peut **faire baisser** le compte sans rien ranger.
`Step145` §13 a été renommé « littéraux (proxy) » pendant cet audit.

### F7 — FAIT (friction) : le budget ne laisse aucune marge avant R3

Les plafonds sont les tailles du jour. Conséquence concrète : au lot P2, ajouter
**une ligne** à `boot.ts` (380/380) ou `controlsPanel.ts` (349/349) rend la garde
rouge avant que R3 n'ait eu le droit de passer. Ce n'est pas un bug — c'est le
cliquet qui fonctionne — mais le plan doit dire que P2 commence par extraire, pas
par ajouter. Sinon la première heure de P2 se perd en contournements.

### F8 — FAIT : `STATE.md` se contredisait (corrigé)

La cellule HEAD (réécrite par R0) dit « `src/` carries uncommitted Step143/144 » ;
la cellule « Working tree » disait encore « CLEAN after `b923b1c` ». Deux lignes
du même tableau, deux vérités. Corrigé pendant cet audit.

### F9 — FAIT : deux affirmations de `CODE-STRUCTURE` étaient fausses (une corrigée)

- §3 : « the tick pipeline is the only writer » — faux : `applyCommand`
  (`domain/simulation/commands.ts`) mute l'état via `deductMoney`/`deductFood`/
  `deductWater` (`resource.ts:53-70`). Corrigé : deux écrivains.
- §1 : « `alerts/` one rule per file » — neuf fichiers, dont `types.ts` qui n'est
  pas une règle. Non corrigé (cosmétique, mais l'audit le note).

### F10 — FAIT : `Step146` §9 se contredisait (corrigé)

L'introduction annonçait six assertions depuis la note d'exécution, la liste en
dessous en dénombrait cinq et décrivait un plafond dur de 300 lignes que le
fichier n'applique pas. La liste est maintenant celle du fichier, limites
comprises.

### F11 — FAIT (à porter au lot P2) : « op 13 » sur 24 bâtiments n'est pas un bug, c'est un piège de lecture

Le rapport d'agent affiche `bld 24 (op 13)` au tick 0. `op` est
`stats.operationalBuildings` = `operationalBuildingCount` (`economy.ts:148`),
c'est-à-dire **les bâtiments qui paient l'entretien** : 24 − 10 résidences −
1 Centre = 13. La porte d'âge, elle, compte les bâtiments **actifs**
(`progression.ts:35`), donc 24. Deux sens d'« opérationnel » dans le même
produit, sans que l'écran le dise. Ce n'est pas dans le périmètre P0/R0, mais
c'est exactement le genre de phrase que P2/P3 devra trancher.

---

## 3. Ce qui tient (vérifié, pas supposé)

- **Compteurs du §2 de `Step146`** : `domain` 4 485 l./31, `application` 2 187/18,
  `app` 2 676/15, `renderer` 1 231/12, `content` 560/6, `styles` 420 — identiques.
- **Faits de départ du contrat** : 10 colons, 10 résidences, 5 fermes, 5 puits,
  2 ateliers, 1 parc, 24 bâtiments, 60/40, 100 $, 12 planches, 12 postes —
  relus dans `state.ts` (`D2_*`) et confirmés par `init`.
- **Porte de l'Âge 1** : pop 8, 8 bâtiments actifs, nourriture 30, **3 technos** ;
  elle n'est pas satisfaite au boot (`tech3 0/3`), donc le but n'est pas un clic.
- **Coûts cités** : maison 1 planche, ferme 1 planche, puits 25 $, parc 25 $,
  camp 1 planche — conformes à `content/buildings.ts`.
- **Hiver** : ticks 45–59, pas de quota fixe de fermes, adaptation au grenier.
- **Garde** : verte au dépôt (6/6), et **rouge** sur un import montant
  `@/app` depuis `src/domain` (sonde exécutée puis annulée) — c'est la propriété
  minimale qu'on lui demandait.
- **Aucune ligne de `src/` touchée** par P0/R0 ; `git status` ne montre que docs
  et le test.
- **Suite** : 340 passed / 6 skipped, 50 fichiers ; `tsc` et `eslint` propres.

---

## 4. Corrections proposées — puis appliquées pour quatre d'entre elles

Statut au 2026-12-04 (fin de session) : **C1, C2, C3 et C6 sont EXÉCUTÉS et
vérifiés** (§4.1) ; **C4** reste une décision owner, que le contrat nomme sans
la trancher ; **C5** reste une limite acceptée et écrite (le `import()`
dynamique échappe toujours aux assertions 1 et 2).

| # | Objet | Geste | Coût | Effet si refusé |
| --- | --- | --- | --- | --- |
| C1 | **F1 + F2 + F3** : le contrat dit la vérité mesurée | réécrire §1 et §4 : « 120 ticks ≈ 1 min à 1× », « le but est la porte de l'Âge 2, pas la survie à l'hiver », et nommer la seule décision contraignante ; garder les deux autres comme « disponibles, non requises » | 20 min, doc | P2 affichera un objectif de 15 min qui se termine en 1 |
| C2 | **F4** : fermer l'alias | dans l'assertion 3, résoudre **aussi** les specifiers `@/…` et appliquer la règle au chemin cible (`src/app/ui/*.ts` hors `shared/`, `copy/`, `kit`, `viewMode`) | 20 min, test | la règle écrite reste contournable par le style dominant |
| C3 | **F6** : rendre le compteur honnête | retirer commentaires (`//`, `/* */`) avant de compter, exclure les littéraux sans lettre accentuable, puis **re-baseliner** (le chiffre va changer, dans un sens ou l'autre) | 30 min, test | le cliquet peut baisser sans rangement |
| C4 | **Q1** : trancher la durée | soit accepter une première session courte (et le dire), soit viser la porte de l'Âge 2 → Âge 3 (pop 15, 14 bâtiments, 60 nourriture, 5 technos) **après mesure** du tick atteint | décision owner | le plan P3 construit un objectif dont on ignore la longueur |
| C5 | **F5** : décider le sort de `import()` | l'inscrire comme limite acceptée (déjà fait) ou ajouter une assertion dédiée qui interdit `import(` dans `domain`/`application` | 10 min | un contournement connu reste ouvert |
| C6 | **Le contrat devient exécutable** | `tests/session-contract.test.ts` : (a) une colonie passive ne perd aucun colon sur 120 ticks ; (b) 3 technos + 1 ferme atteignent l'Âge 2 à t ≤ 120 ; (c) la ligne passive **ne** l'atteint pas | 40 min | le contrat reste une page que rien ne vérifie, et un rééquilibrage peut le périmer en silence |

C6 est la proposition la plus utile : elle transforme les trois affirmations
mesurées à la main (§2 F1–F3) en garde, exactement comme R0 l'a fait pour la
structure. Elle est aussi la seule qui empêche le contrat de pourrir.

### 4.1 Exécution — et l'erreur que C6 a trouvée dans cet audit

| # | Ce qui a changé | Preuve |
| --- | --- | --- |
| C1 | `12-SESSION-CONTRACT.md` §1/§3/§4 porte les chiffres re-mesurés : 50–120 ticks, une seule action requise (150 $ de recherche), les trois autres décisions « disponibles, non requises » | sections réécrites, aucune règle touchée |
| C2 | l'assertion panneaux résout les alias et juge le panneau ciblé | la sonde `@/app/ui/statsPanel.js` fait maintenant **échouer** l'assertion (exécutée puis annulée) |
| C3 | le compteur de copie retire les commentaires (scanner) et exclut les listes de classes CSS ; seuil re-baseliné 129 → **126** | test vert à 126 ; `controlsPanel.ts` n'invente plus de faux littéral |
| C6 | `tests/session-contract.test.ts`, 4 tests | passés, voir ci-dessous |

**ERREUR TROUVÉE DANS CET AUDIT — F2 était faux.** F2 affirmait « il faut une
ferme » pour atteindre `food 30`. C6 a mesuré la ligne **sans aucune
construction** : trois technologies achetées, **zéro bâtiment**, nourriture
**100** au tick 120, `canAdvanceAge=true`. La cause est `cropRotation` : +1 par
ferme staffée porte les cinq fermes de départ au-dessus de la consommation, et
la ferme construite au tick 60 par la ligne auditée ne changeait ni la porte ni
le stock.

Conséquence sur F2, corrigée ici : la seule décision **requise** est la
recherche. Les trois arbitrages annoncés existent dans le moteur et ne se
rencontrent pas dans une session de 50 ticks. Le défaut de P0 n'était donc pas
« deux décisions sur trois ne sont pas contraignantes » mais **trois sur trois**,
avec un objectif qui se réduit à un achat de 150 $.

La ligne la moins chère mesurée (deux technos à t0, la troisième dès que la
trésorerie paie, aucune construction) : `cropRotation` t0, `masonry` t0,
`tradeRoutes` t50 → porte ouverte à **t50**, pop 10, nourriture 121, argent 0.
`tests/session-contract.test.ts` garde « porte ouverte ≤ 60 ticks » et non
« t=50 » : un petit réglage de revenu ne doit pas repeindre la page, mais les
quatre affirmations du contrat sont exécutables (passif sans perte sur 120
ticks ; ligne recherche seule ; ligne passive qui n'ouvre pas ; aucune
construction requise).

Validation : `vitest run` **344 passed / 6 skipped** (51 fichiers), `tsc`
propre, `eslint` propre sur les deux fichiers de test, `src/` inchangé.

---

## 5. Ce que cet audit ne couvre pas

- **Aucun test e2e n'a été lancé** : les 20 tests des 9 specs (dont 2 dans
  `player-view.spec.ts`) ne sont pas rejoués ici ; la ligne E2E de `STATE.md`
  (« 18 passed, 9 spec files ») est donc **périmée** et non corrigée.
- **Aucune capture, aucun navigateur** : le rendu, le cadrage et la lisibilité
  restent non mesurés à ce stade (c'est P1).
- **Aucun joueur humain** : la durée de 15 minutes est démentie par l'horloge,
  pas par une observation ; l'inverse (un joueur qui prend 15 min pour 120 ticks)
  reste possible et non mesuré.
- **Aucun commit** : rien de ce travail n'est enregistré.

---

## 6. Note du document

| # | Critère | Verdict | Preuve |
| --- | --- | --- | --- |
| 1 | Chaque chiffre est re-mesuré | tenu | §3, compteurs et faits relus |
| 2 | Les affirmations fausses sont nommées | tenu | F1, F2, F8, F9, F10 |
| 3 | Les trous sont prouvés par sonde | tenu | F4, F5 (sondes exécutées puis annulées) |
| 4 | Ce qui tient n'est pas embelli | tenu | §3, y compris la garde qui mord |
| 5 | Les corrections sont chiffrées | tenu | §4, 20 à 40 min chacune |
| 6 | Rien n'est corrigé sans le dire | tenu | F8, F9, F10 corrigés pendant l'audit ; C1/C2/C3/C6 exécutés après et détaillés §4.1 ; F2 corrigé par mesure |
| 7 | Les limites sont assumées | tenu | §5 |

**Prochaine action** : C4 — trancher la durée (accepter la session de 50 ticks
et le dire, ou viser la porte de l'Âge 3 **après mesure**). C'est la seule
correction restante qui change le produit ; C1/C2/C3/C6 ne changent que la
preuve.

### Lire

- Le contrat à corriger : [docs/game/12-SESSION-CONTRACT.md](http://localhost:8000/docs/game/12-SESSION-CONTRACT.md)
- La garde auditée : [tests/structure.test.ts](http://localhost:8000/tests/structure.test.ts)
- Le contrat rendu exécutable : [tests/session-contract.test.ts](http://localhost:8000/tests/session-contract.test.ts)
- Le plan et son exécution : [Step145](http://localhost:8000/docs/roadmap/Step145-playable-base-plan.md)
- L'audit de structure : [Step146](http://localhost:8000/docs/roadmap/Step146-code-audit-refactor.md)
