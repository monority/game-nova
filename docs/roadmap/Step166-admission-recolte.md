# Step166 — L'admission paie la récolte, jamais l'épargne (P1′a)

> Plan d'exécution de la première étape du plan de correction Step165 (§10.3),
> écrit **avant** la première ligne de `src/`, puis vérifié contre le code.
> Décision du propriétaire : D4 « oui » (admission sur la récolte), constante
> du surplus tranchée à **1** par la mesure (voir §4).
>
> État de départ : branche `main`, arbre propre, `HEAD = 3443f2d` (docs).
> Dernier commit `src/` : `a0f3f35`.

---

## 1. Objectif et périmètre

**But.** Un colon n'est admis que si **la récolte du tick peut le nourrir**,
jamais parce qu'il reste de la nourriture en réserve.

**Dans le périmètre.** `updatePopulation`, son point d'appel, la seconde copie
de la loi dans les alertes, les tests et bancs qui l'épinglent, la doc.

**Hors périmètre, explicitement.** Les lits à 4 et la nouvelle ouverture (P1′b),
le plafond du joueur de référence (P1′c), les portes d'âge (P1′d/e), la copie
« une maison ajoute un lit » (P3), les lots 4 et 6 de la passe UI.

**Sauvegardes.** Aucune migration : la récolte et la capacité sont dérivées,
rien de neuf n'est persisté (`storage.ts` le dit déjà pour `housingCapacity`).

---

## 2. Le défaut

`src/domain/population/population.ts:57` : `state.resources.food > 0`.

La croissance dépense l'épargne. Elle est **latente au tick 0** (10 lits, 10
colons) mais **active dès qu'un lit se libère** — un colon perdu par une famine
ponctuelle ou par un départ hydrique suffit : le jeu ré-admet aussitôt et le
grenier repart à zéro.

Mesuré en E1 (Step165 §10.1) : **pop 15 au t10, grenier 0, un colon perdu**,
puis 70 colons au t120.

---

## 3. La loi

```
admission  ⇔  population < housingCapacity
          ∧  récolte ≥ population + ADMISSION_SURPLUS
          ∧  eau servie ≥ population
          ∧  (population = 0 ∨ qualité air ≥ MIN_QUALITY_FOR_ADMISSION)
```

Les trois dernières conditions existent déjà et **ne bougent pas**. Seule la
deuxième change : `food > 0` devient « la récolte couvre les bouches **plus**
le nouveau colon ».

La récolte est celle du tick, telle que `runHarvest` la mesure
(`tick.ts:147`) : fermes + huttes de cueillette + trickle du centre, **brute**,
avant conservation et avant repas. `addFood` ne plafonne pas
(`resource.ts:46`), donc la mesure n'est jamais tronquée par le grenier.

---

## 4. La constante : 1, et pas 2

| constante | comportement | effet |
| --- | --- | --- |
| `0` (= `food > 0`) | croissance jusqu'au nombre de lits | **le défaut actuel** |
| **`1`** | croissance tant que la récolte couvre les bouches + 1 | l'admission n'entame jamais l'épargne |
| `2` | idem, avec un tick de marge | **casse une promesse du produit** |

**Preuve du choix, vérifiée dans le code.** L'ouverture livrée produit
**5 huttes × 2 + 1 du centre = 11** pour **10 bouches** : une marge exacte de
**+1**. Avec `+2`, la condition demande 12 et **le 11ᵉ colon n'arrive jamais** :
`e2e/onboarding.spec.ts:117` attend `population === 11` après une maison, et son
commentaire ligne 145 écrit déjà « huttes 10 + trickle 1 = 11, mangé 11 ».
`tests/worldState.test.ts:113` épingle la même promesse à l'unité.

Avec `+1` : la promesse tient (11 ≥ 10 + 1) **et** le défaut est fermé — une
colonie de 16 lits avec 11 de récolte s'arrête à 11 au lieu de 16.

---

## 5. Cas limites tranchés

| cas | comportement | pourquoi c'est juste |
| --- | --- | --- |
| **population 0** | admise si récolte ≥ 1 ; le centre assure 1/tick | aucune exemption spéciale : l'inégalité contient l'amorçage, comme l'eau (`0 >= 0`) |
| **récolte nulle, grenier plein** | refus | sans production, pas de nouvelle bouche |
| **récolte > 0, grenier au plafond** | admise | colonie riche ; strictement mieux qu'aujourd'hui |
| **tick de famine** | pas d'admission possible | si `fed < pop`, alors `récolte < pop`, donc `< pop + 1` : les deux conditions s'excluent |
| **départ hydrique le même tick** | l'admission passe avant la crise (ordre du tick inchangé) | un admis boit au tick suivant (Step077) |
| **terrains de cueillette épuisés** | la récolte baisse → la croissance s'arrête avant la famine | c'est le signal voulu de Step152 |

---

## 6. Inventaire des lecteurs (vérifié par recherche)

| fichier:ligne | rôle | action |
| --- | --- | --- |
| `src/domain/population/population.ts:46-64` | **la loi** | réécrite, docblock refait |
| `src/domain/simulation/tick.ts:213` | point d'appel unique | reçoit `harvest.foodProduced` |
| `src/application/queries/alerts/environment.ts:34-42` | **2ᵉ copie de la loi** (`food > 0`) | remplacée par le prédicat partagé |
| `src/domain/simulation/state.ts:210-213` | commentaire « dès qu'une maison se dresse » | devient faux → corrigé |
| `src/domain/production/production.ts:44-51` | commentaire du trickle | reste vrai, re-lu |
| `tests/population.test.ts:93-110` | famine progressive, **suppose** une croissance libre | réécrit sur la loi |
| `tests/population.test.ts:171-190` | appelle `updatePopulation` directement | signature élargie → réécrit |
| `tests/environment.test.ts:155-171` | porte d'air, **suppose** une croissance libre | fixture : producteur ajouté |
| `tests/worldState.test.ts:98-130` | `?empty=1`, 11ᵉ colon | doit rester vert (marge +1) |
| `tests/famine-recovery.test.ts` | 3 scénarios E1–E3 | à re-mesurer : la reprise réveille les huttes, donc la récolte remonte |
| `tests/food-reserve.test.ts:311` | croissance surveillée (5 fermes) | doit rester vert |
| `tests/session-contract.test.ts:66-101` | ligne passive, 120 ticks | doit rester verte (10 lits pleins) |
| `tests/selfplay.*` (11 mesures) | stratégie | re-mesurées, jamais relâchées |
| `tools/testing/probe-mutations.mjs:126-133` (M7), `:247-253` (M20) | gardes | ancrages intacts |
| `tools/testing/probe-mutations.mjs` | — | **nouvelle sonde** `ADMISSION_SURPLUS 1 → 0` |
| `e2e/onboarding.spec.ts:96-141` | le 11ᵉ colon | preuve de la constante `+1` |
| `tools/agent/scenarios/*.jsonl` | 3 parcours rejoués | rejouer, re-mesurer si les fins bougent |

---

## 7. Nettoyage compris dans le travail

1. La seconde copie de la loi dans `alerts/environment.ts` disparaît au profit
   d'un prédicat pur `harvestAllowsAdmission(state, foodProduced)` ; l'alerte
   lui passe `foodProductionPerTick(state)` (qui inclut fermes + huttes +
   trickle, `production.ts:121-127`).
2. Les commentaires faux : `population.ts:32-45`, `state.ts:210-213`. Aucun
   commentaire ne doit plus dire « while food is available ».
3. Un garde de plus : mutation `ADMISSION_SURPLUS = 1 → 0`, tuée par le test de
   régression E1.

---

## 8. Les étapes

### C1 — la loi
`ADMISSION_SURPLUS = 1`, `harvestAllowsAdmission()`,
`updatePopulation(state, foodProduced, fedColonists, servedWater)`, appel dans
`tick.ts` ; `population.test` réécrit sur la loi + 3 cas neufs (dont la
régression E1, **rouge sur l'ancienne loi**).

### C2 — le nettoyage
Alerte alignée, commentaires corrigés, sonde de mutation ajoutée.

### C3 — la mesure
`famine-recovery`, `session-contract`, 11 selfplays, `check-scenarios`, e2e
complet ; chaque chiffre recopié.

### C4 — la clôture
`docs/STATE.md` (une ligne `DELIVERED` avec les chiffres), §10.3/§10.4 de
Step165 corrigés (`pop + 2` → `pop + 1`), ce document mis à jour avec le
journal d'exécution.

---

## 9. Critères d'acceptation

1. La régression E1 est verte **et vérifiée rouge sur l'ancienne loi**.
2. Suite unitaire verte ; aucun test supprimé ni affaibli ; chaque valeur
   changée recalculée.
3. `tsc` 0, `eslint` 0, `audit-vacuity` 0.
4. `e2e/onboarding` : le 11ᵉ colon arrive toujours.
5. `check-scenarios` 9/9 ; selfplays re-mesurés et documentés.
6. 200 ticks avec croissance : **aucun colon perdu par la croissance**, grenier
   jamais vidé par une admission.
7. Format de sauvegarde inchangé.

---

## 10. Risques

| risque | gravité | parade |
| --- | --- | --- |
| retenir `+2` par habitude → 11ᵉ colon perdu, `onboarding` rouge | élevée | constante argumentée + pin unitaire du 11ᵉ colon |
| réparer un test en le supprimant | élevée | réécriture au niveau du sens, cas par cas |
| l'alerte d'air ment (« l'air bloque » alors que c'est la récolte) | moyenne | prédicat partagé, pas une copie |
| le selfplay compte les maisons et non les lits (`selfplay.growth.ts:113`) | hors périmètre ici (1 lit/maison : équivalent), piège pour P1′b | noté pour P1′c |

---

## 11. Vérification du plan (pipeline, avant exécution)

Chaque affirmation du plan a été confrontée au code. Résultat : **le plan tient,
avec trois corrections**.

| # | vérification | résultat |
| --- | --- | --- |
| V1 | `foodProduced` est la récolte brute | ✅ `tick.ts:147` mesure la delta de stock après `produceFood` + `produceGatheredFood` ; `addFood` ne plafonne pas (`resource.ts:46`) |
| V2 | `foodProductionPerTick` inclut la cueillette | ✅ `production.ts:121-127` = fermes + centre + `gatheringYieldForTick` |
| V3 | la marge de l'ouverture est exactement +1 | ✅ 5 huttes × 2 + 1 = 11 pour 10 ; `onboarding.spec.ts:117/145` et `worldState.test.ts:113` en dépendent |
| V4 | l'ordre du tick place l'admission après la récolte et le repas | ✅ `tick.ts:213`, avant la crise hydrique (`:215`) |
| V5 | aucune migration de sauvegarde | ✅ rien de persisté n'est ajouté (`storage.ts:9`) |
| V6 | **correction** : `tests/environment.test.ts:155` manquait à l'inventaire | ⚠️ la fixture passe de pop 1 à 2 avec une récolte de 1 : sous la nouvelle loi elle reste à 1. Le sujet du test est l'air → **ajouter un producteur**, ne pas changer l'attendu |
| V7 | **correction** : `population.test.ts:93-110` grandit par admission | ⚠️ la colonie n'a que le trickle (1) : la croissance à 2 devient impossible. Le sujet est la famine → **poser la population directement** et déplacer la reprise d'admission dans un appel unitaire explicite |
| V8 | **correction** : `famine-recovery` change de sémantique | ❌ trop tôt : la reprise réveille les huttes (récolte 22–26), donc elle couvre `pop + 1`. À **re-mesurer**, pas à réécrire d'avance |
| V9 | les sondes M7/M20 ne touchent pas la ligne modifiée | ✅ M7 = `housingCapacity`, M20 = `STARVATION_LOSS_PER_TICK` |
| V10 | le ratchet d'exports acceptera les nouveaux symboles | ✅ `harvestAllowsAdmission` est lu par `alerts/environment.ts` ; `ADMISSION_SURPLUS` par les tests (corpus `src`, `tests`, `e2e`, `tools`) |
| V11 | aucune autre porte ne dépend de `food > 0` | ✅ recherche : seul `alerts/environment.ts:37` en portait une copie |

**Verdict de vérification : plan valide, corrections V6 et V7 intégrées à C1,
V8 reclassé en mesure.**

---

## 12. Journal d'exécution

Chaque chiffre ci-dessous est recopié d'une sortie de commande.

### C1 — la loi

- `tsc --noEmit` : **0** ; `eslint .` : **0**.
- Les cinq fichiers sensibles (`population`, `environment`, `worldState`,
  `famine-recovery`, `food-reserve`) : **35/35**.
- **Preuve que le test de régression mord** : avec `ADMISSION_SURPLUS = 0`
  (l'ancienne loi), `population.test` lit **12 colons au lieu de 11** et trois
  cas tombent. Constante restaurée à 1, vérifiée par `grep`.
- Suite complète : **387 passés / 11 ignorés** (385 + 2 cas neufs).
- **Deux rouges de pipeline, traités, pas neutralisés :**
  1. *ratchet d'exports* — `ADMISSION_SURPLUS` exporté sans consommateur :
     la vérification V10 était fausse. Le symbole est **local au module** ; la
     sonde de mutation travaille sur le texte, pas sur l'import.
  2. *selfplay Step085* — la loi déplace la courbe de population d'un à deux
     ticks : réveil **1416** (1414), puits **t146** (t147), pollution **179**
     ticks jusqu'à **t1491** (178 / t1492). Re-mesuré et daté dans le test,
     avec sa cause ; la posture ne change pas (4 ateliers ouverts).
- V6 et V7 appliquées : `environment.test` gagne un producteur,
  `population.test` pose sa population au lieu de la faire croître.
- V8 confirmée : `famine-recovery` reste vert **sans être réécrit** — la
  reprise réveille les huttes, la récolte remonte à 23–26.

### C2 — le nettoyage

- L'alerte d'air lit désormais `harvestAllowsAdmission(state,
  foodProductionPerTick(state))` : plus de seconde copie de la loi.
- `state.ts:210-213` corrigé (l'amorçage passe par le trickle du centre).
- Sonde **M24** (`ADMISSION_SURPLUS 1 → 0`) : **caught** en 39,2 s, tuée par
  `population.test` (3 cas) et `selfplay.test` (1).
  *Défaut trouvé par la sonde elle-même* : l'identifiant `M23` était déjà pris
  (`--only M23` a lancé deux mutations) — renommé **M24**, liste vérifiée sans
  doublon.
- `audit-vacuity` : **0** (67 fichiers / 416 déclarations).

### C3 — la mesure

- `check-scenarios` : **9/9**, chiffres **identiques** aux journées livrées
  (t37 pop 14/14 food 109 · t143 · t193).
- e2e, premier passage : **19/20**. Rouge : `progression.spec.ts:160`, la
  croissance vers le 15ᵉ colon. Diagnostiqué sur l'état réel (pas deviné) :
  au tick 30 la colonie a **14 bouches, 5 huttes, 5 puits, aucune ferme** —
  récolte 11 pour 14. L'ancienne règle admettait quand même ; la nouvelle
  refuse, à raison.
  **Réparation de la fixture, pas de la loi** : le scénario construit deux
  fermes (3 nourriture chacune, route gratuite en âge 1, une main chacune) et
  la récolte passe à 17. Le panneau de l'âge 3 lit **29/30** bâtiments
  (22 livrés + 5 maisons + 2 fermes) ; `15/20` colons est inchangé (15 lits).
  e2e complet après réparation : **20/20 (2,1 min)**.
- **Mesure 200 ticks, ouverture livrée + 6 maisons (16 lits), joueur inactif :**
  `beds 16 · pop finale 2 · 18 pertes · 10 admissions · grenier descendu à 0`.
  La population ne dépasse **jamais 11** — la récolte de l'ouverture plafonne à
  `5 × 2 + 1 = 11`, donc le dépassement E1 (16 lits remplis) est bien fermé.
  Les pertes viennent de **l'épuisement des terrains de cueillette**
  (Step152), pas d'une admission : la loi ne peut pas prévoir qu'un terrain
  s'épuise. C'est la limite déjà écrite dans la doctrine de réserve
  (`reserve.ts:24-30`) et elle reste vraie après ce pas : **le joueur doit
  construire des fermes**. Le critère 6 est donc tenu au sens « aucune perte
  causée par un dépassement de l'admission », pas au sens « aucune perte sur
  200 ticks sans joueur ».
- Vérifications finales : `tsc` **0**, `eslint .` **0**, suite **387/11**,
  `check-scenarios` **9/9**, e2e **20/20**, `audit-vacuity` **0**,
  sonde M24 **caught**.

### C4 — la clôture

- `docs/STATE.md` : ligne Step166.
- `docs/roadmap/Step165-housing-4.md` §10.3/§10.4 : `pop + 2` → **`pop + 1`**,
  avec la raison mesurée (marge de l'ouverture = +1 ; `onboarding:117`).
- Commité et poussé sur `main` (2026-12-08).
