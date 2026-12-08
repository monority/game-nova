# Step165 — La maison est un foyer : 4 colons par maison (2026-12-08)

**Statut : PLAN SEUL.** Aucune règle du jeu n'est changée par ce document,
aucun fichier de `src/` n'est modifié. Les chiffres marqués **fait** sont lus
dans le code ou mesurés ; ceux marqués **dérivé** sont de l'arithmétique sur
ces faits. Les décisions qui appartiennent au propriétaire sont en §8, en tête,
parce que deux d'entre elles changent le jeu.

---

## 0. La demande

> « Je n'arrive pas à jouer moi. Il faudrait déjà faire en sorte que les maisons
> ne soient pas seulement un travailleur mais 4. »

Deux choses dans une phrase : **un symptôme** (le jeu ne se joue pas) et **une
piste** (la maison). Le plan traite les deux séparément, parce que la mesure
montre que la piste est nécessaire mais **pas suffisante** (§1.3).

---

## 1. Ce que la mesure dit (faits)

### 1.1 L'échelle du logement aujourd'hui

| fait | valeur | où |
| --- | --- | --- |
| Couchages d'une maison niveau 1 | **1** | `content/buildings.ts` `RESIDENCE_LEVELS[0].housing = 1`, et `BUILDING_DEFINITIONS.residence.housingCapacity = 1` |
| Niveau 2 | 2 couchages, 4 pierres, âge 1 | `RESIDENCE_LEVELS[1]` |
| Niveau 3 | 3 couchages, 6 pierres + 2 outils, âge 3 | `RESIDENCE_LEVELS[2]` |
| Entretien du niveau 3 | 2 pierres + 1 outil par maison / 20 ticks | `domain/building/residence.ts` |
| Prix d'une maison | 3 bois, 2 ticks de chantier | `BUILDING_DEFINITIONS.residence` |
| Capacité totale | somme des maisons **actives** | `housingCapacity` lit `housingOf`, qui lit l'échelle |

### 1.2 L'ouverture livrée, colonne par colonne

`content/openings.ts` (`D2_OPENING`) : **10 colons, 10 maisons, 5 puits,
5 huttes, 1 parc**, plus le Centre de colonie = **22 bâtiments** (fait : le
commentaire de `content/progression.ts` le dit aussi, « dix colons, vingt-deux
bâtiments »). Stocks : 60 nourriture, 40 eau, 12 bois.

Débit des producteurs (faits) : ferme **3** nourriture/tick, hutte **2** (sol
fini), puits **3** eau/tick, Centre **1** nourriture/tick, colon **1** nourriture
et **1** eau par tick.

Dérivé — l'ouverture est un équilibre **fermé** :

| dimension | offre au tick 0 | demande | marge |
| --- | --- | --- | --- |
| lits | 10 (10 maisons) | 10 | **0** |
| mains | 10 | 10 postes (5 puits + 5 huttes) | **0** |
| nourriture | 5 huttes × 2 + 1 = 11 | 10 | +1 /tick |
| eau | 5 puits × 3 = 15 | 10 | +5 /tick |

### 1.3 Pourquoi on ne peut pas jouer

Trois conséquences arithmétiques, et c'est le cœur du plan :

1. **Chaque colon coûte un bâtiment.** Au tick 0, lits = population : la
   première croissance exige une maison (3 bois, 2 ticks, une case). La porte de
   l'âge 1 demande 14 habitants (`pop14`) — soit **4 maisons supplémentaires =
   12 bois, tout le bois de départ** — alors que la même porte demande aussi
   « 24 bâtiments opérationnels » et « Nourriture 100 ».
2. **Chaque colon coûte aussi un poste.** Un poste = une main (`jobCapacity: 1`).
   Au tick 0 il n'y a **aucune main libre** : pour ouvrir une ferme, il faut
   d'abord mettre un puits ou une hutte au repos. Le joueur n'a pas de levier,
   il a un jeu déjà fini.
3. **La porte de l'âge 3 « 20 couchages »** (`housing20`, dimension `housing`)
   est aujourd'hui à 20 maisons ; demain, à 4 couchages, elle serait à **5
   maisons** — et si l'ouverture gardait ses 10 maisons, elle serait **vraie au
   boot** (40 couchages).

**Conclusion du diagnostic** : le lit est l'unité de croissance, donc le joueur
paie un bâtiment par travailleur ; et l'ouverture est un équilibre sans marge.
Changer le lit seul change l'arithmétique, pas le blocage : l'ouverture doit
bouger en même temps (§3).

---

## 2. Ce que « 4 colons par maison » change réellement

Un colon produit **3 fois** sa consommation (une main sur une ferme = +3
nourriture, −1 pour lui ; idem pour l'eau : +3, −1). Avec 1 lit par maison, un
bâtiment de 3 bois achète **une** main. Avec 4 lits, le même bâtiment achète
**quatre** mains : la boucle production → colons → production devient
auto-financée après la première maison.

Mais trois effets de bord sont mécaniques et doivent être traités dans le même
lot, pas après :

- **l'ouverture existante deviendrait surdimensionnée** (40 couchages pour
  10 colons) ;
- **la porte `housing20` deviendrait gratuite au boot** ;
- **l'échelle 1/2/3 devient un piège** : une maison à 3 bois donne +4 lits,
  un niveau 2 à 4 pierres ne donnerait +1 → l'amélioration serait strictement
  pire que l'étalement, exactement ce que le commentaire de `RESIDENCE_LEVELS`
  interdit déjà (Step104 : « an upgrade priced in planks would be strictly
  worse than simply sprawling »).

---

## 3. Les options d'ouverture (arithmétique, à mesurer en P2)

Toutes gardent 10 colons et le Centre. « Postes » = postes de travail.

| option | maisons (lits) | puits | huttes | parc | bâtiments au boot | mains / postes | nourriture (offre/demande) | effet prévisible |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **O0 — statu quo** | 10 (40) | 5 | 5 | 1 | 22 | 10 / 10 | 11 / 10 | portes de logement gratuites ; ouverture absurde (40 lits, 10 colons) |
| **O1 — foyer** *(recommandée)* | 4 (16) | 5 | 5 | 1 | **16** | 10 / 10 | 11 / 10 | après 1 admission : pop 11, **1 main libre** et 5 lits libres ; la boucle démarre |
| **O2 — marge double** | 4 (16) | 6 | 6 | 1 | **18** | 10 / 12 | 13 / 10 | 2 postes non pourvus au boot, aucune main libre ; il faut construire pour employer |

**O1** est recommandée parce qu'elle donne exactement ce qui manque aujourd'hui :
un colon sans poste (un levier), cinq lits, et la même empreinte de production.
Le coût est la porte « 24 bâtiments » : 8 constructions à faire au lieu de 2.
C'est un choix de difficulté, donc une décision du propriétaire (§8, D2).

**O2** teste l'autre levier (des postes libres plutôt qu'une main libre). Elle
se mesure, elle ne se devine pas.

---

## 4. Les options d'échelle

| option | niveaux | couchages | effet |
| --- | --- | --- | --- |
| **A — +2** | 1/2/3 | 4 / 6 / 8 | chaque palier ajoute 2 lits ; à re-prix bas, l'amélioration reste inférieure à 2 maisons neuves (6 bois) |
| **B — ×2** *(recommandée)* | 1/2/3 | **4 / 8 / 12** | chaque palier double le foyer ; le prix doit rester **sous** celui de l'étalement équivalent |
| **C — sans échelle** | 1 | 4 | on supprime les niveaux 2 et 3 : la pierre et les outils perdent un débouché, le pilier Step104 tombe |

Règle de prix à conserver (elle est déjà écrite dans `RESIDENCE_LEVELS`) :
**un palier doit être au moins aussi bon que l'étalement qu'il remplace**, sinon
il est un piège. Avec B, un palier +4 lits doit coûter moins que 4 maisons
(12 bois) — en pierre et outils, donc 6→8 pierres, puis 10 pierres + 3 outils.
Ces prix sont une **proposition**, pas un fait : P3 les mesure.

---

## 5. Inventaire exhaustif des points de contact (vérifié par recherche)

### 5.1 Contenu et règles

| fichier | ce qu'il porte | change ? |
| --- | --- | --- |
| `src/content/buildings.ts:82` | `residence.housingCapacity: 1` | **oui** (4) |
| `src/content/buildings.ts:336-353` | `RESIDENCE_LEVELS` (1/2/3) | **oui** (B) |
| `src/content/buildings.ts:6` | commentaire « capacity-1 workplaces » | commentaire seulement |
| `src/content/openings.ts` | `D2_OPENING.residences = 10` | **oui** (O1 : 4) |
| `src/domain/population/population.ts` | `housingCapacity`, admission | **non** (lit la table) |
| `src/domain/building/residence.ts` | `housingOf`, entretien niveau 3 | **non** (sauf prix/entretien si B) |
| `src/domain/simulation/state.ts:210-231` | ouverture vide : 20 bois, commentaire « deux maisons (6), une ferme (3), un puits (5) » | **oui** (une maison suffit désormais) |
| `src/content/progression.ts` | `housing20` (âge 3), commentaires « cinq fermes » | **non** (la valeur change au boot), **oui** pour les commentaires |

### 5.2 Copie (la maison ne dit plus « un lit »)

| fichier | texte | change |
| --- | --- | --- |
| `src/app/ui/copy/buildings.ts:78,82` | « N niveau : N couchages (prix) » | oui (libellés dynamiques, pas de texte codé) |
| `src/app/ui/copy/commands.ts:57` | « Maison montée au niveau N — le couchage ouvre au prochain tick. » | oui |
| `src/app/ui/copy/player.ts:33` | « Un nouveau colon n'arrive que si un lit… » | oui |
| `src/app/ui/copy/player.ts:79-80` | « couchages pleins — aucun nouveau colon » | oui |
| `src/app/ui/copy/controls.ts:58` | légende de l'overlay Population | oui |
| `src/application/queries/alerts/workforce.ts:60` | « une maison en ajoute une » | **oui — devient faux** (une maison en ajoute quatre) |

### 5.3 Tests et bancs qui épinglent la règle

| fichier | assertion | nouveau fait |
| --- | --- | --- |
| `tests/population.test.ts:88` | une maison finie → 1 | **4** |
| `tests/population.test.ts:131` | 4 maisons → 4 | **16** |
| `tests/residence-levels.test.ts:63` | niveau 2 → +1 | **+4** (B) |
| `tests/residence-levels.test.ts:105` | niveau 3 → +2 | **+8** (B) |
| `tests/residence-levels.test.ts:287` | maison au repos → −1 | **−4** |
| `tests/deactivation.test.ts:112-114` | 1 → 0 | **4 → 0** |
| `tests/water-crisis.test.ts:331` | 0 sans maison | inchangé |
| `tests/player-view.test.ts:41-46` | « couchages pleins » | inchangé (libellé), chiffres à revoir |
| `tests/measure-*` (3 bancs) et `selfplay.*` | lisent `housingCapacity` | inchangés (lecture), chiffres de sortie à re-mesurer |

### 5.4 e2e (20 specs, 1,8 min la suite)

| spec | dépendance | conséquence |
| --- | --- | --- |
| `progression.spec.ts:189-190` | « 20 couchages » avec la valeur 10 | **rouge** dès P1 (valeur 40) |
| `onboarding.spec.ts:118` | « reste à 11 » après une maison | **rouge** (une maison ouvre 4 lits) |
| `interaction.spec.ts:83,415` | commentaires « un colon par poste » | commentaires |
| `simulation.spec.ts:151` | épisode de famine à 14 colons | à re-mesurer |

### 5.5 Sauvegardes et migration

La capacité est **dérivée** (aucun champ `housingCapacity` dans `GameState`) :
un vieux save garde ses maisons et ses niveaux, et gagne simplement 3 lits par
maison niveau 1. **Aucune migration n'est nécessaire** — c'est à vérifier en
chargeant un save existant (P1), pas à supposer.

---

## 6. Les pas, dans l'ordre (un pas = un lot de commits)

Chaque pas est réversible seul (revert du commit) et a sa porte de vérification.

### P1 — Le lit et le plateau bougent ensemble
`RESIDENCE_LEVELS[0].housing = 4`, `residence.housingCapacity = 4`, et
l'ouverture passée à l'option retenue (O1 par défaut). **Les deux dans le même
lot** : le lit seul rendrait la porte `housing20` gratuite au boot.
- Pins de §5.3 déplacés **vers la nouvelle loi**, jamais relâchés.
- Porte : `tsc` 0, `eslint` 0, unitaire vert avec les nouveaux chiffres ;
  chargement d'un save d'ancien format sans erreur ; `check-scenarios` 9/9.
- Rollback : revert.

### P2 — Re-prix de l'échelle (§4, option retenue)
Prix et entretien du niveau 3 re-calculés sur la règle « un palier bat
l'étalement ». Porte : `residence-levels.test.ts` réécrit sur la nouvelle
échelle, `measure-residence-ladder` re-mesuré, 0 test relâché.

### P3 — La copie dit la vérité
« une maison en ajoute une » → quatre ; textes de couchages ; commentaires
d'ouverture et de jalon. Porte : les 42 pins de copie tiennent (aucun n'est
relâché), e2e copie vert.

### P4 — Mesure de jouabilité (le vrai juge)
Trois postures (`base`, `stock`, `getters`) × 200 ticks à 8×, avant/après :

| mesure | aujourd'hui (dérivé) | seuil d'acceptation |
| --- | --- | --- |
| colons au tick 50 / 100 / 200 | 10 / 10 / 10 (lits pleins) | 14 au plus tard t120, ≥ 18 à t200 |
| ticks de famine sur 200 | 0 | **0** |
| eau minimale | — | jamais 0 pendant une famine |
| mains libres au tick 20 | 0 | **≥ 1** (le joueur a un levier) |
| postes non pourvus | 0 | ≤ 2 et non permanent |
| `housing20` au boot | faux | **faux** (doit rester un objectif) |
| bâtiments au boot | 22 | 16 (O1), porte « 24 » faisable en ≤ 60 ticks |

Commandes : `node tools/agent/check-scenarios.mjs`,
`node tools/testing/audit-vacuity.mjs`, les bancs `measure-*`, et la suite e2e
complète. Aucun chiffre de ce tableau n'est « réussi » sans sortie de commande
recopiée dans `docs/STATE.md`.

### P5 — Clôture
`docs/STATE.md` : une ligne **DELIVERED** ou **REJECTED**, avec les chiffres
mesurés, les pins déplacés et ce qui a échoué. Pas de « fait » sans sortie.

---

## 7. Risques, classés par gravité

| risque | pourquoi | mitigation |
| --- | --- | --- |
| **Famine** | la demande double (4 lits = 4 bouches d'un coup) alors que l'offre d'ouverture ne bouge pas | O1 garde +1 nourriture/tick et une main libre ; P4 mesure la famine avant clôture |
| **Crise de l'eau** | 4 colons boivent 4 eau/tick ; 5 puits en donnent 15 pour 10 | O1 ne touche pas aux puits ; la marge reste +5 |
| **Chômage** | 1 poste = 1 main ; 4 mains neuves n'ont pas de poste | c'est le levier voulu (construire), mais l'alerte « sans poste » doit être surveillée en P4 |
| **Portes d'âge** | `pop14` devient facile, `housing20` devient gratuit si l'ouverture ne bouge pas | P1 lie les deux ; P4 vérifie que `housing20` est faux au boot |
| **E2E** | `progression` et `onboarding` épinglent les anciens chiffres | ils sont mis à jour **vers la nouvelle loi** (pas neutralisés), P1 |
| **Bancs** | 3 bancs `measure-*` et 4 selfplays lisent la capacité | relancer, recopier les nouveaux chiffres, ne pas supprimer |

---

## 8. Décisions demandées (elles changent le jeu, donc elles ne sont pas à moi)

| # | décision | propositions | conséquence |
| --- | --- | --- | --- |
| **D1** | Combien de lits par palier ? | **B : 4 / 8 / 12** (recommandé) · A : 4 / 6 / 8 · C : 4 seulement | B garde le pilier pierre/outils ; C le supprime |
| **D2** | Quelle ouverture ? | **O1 : 4 maisons, 16 lits, 16 bâtiments** (recommandé) · O2 : 4 maisons + 1 puits + 1 hutte · O0 : statu quo 10 maisons | O1 donne une main libre et 5 lits ; O0 rend les portes de logement gratuites |
| **D3** | Le prix de la maison ? | **3 bois inchangé** (recommandé) · 4 à 6 bois | 3 bois pour 4 lits est très généreux, mais c'est le premier achat d'un joueur sans bois ; changer le prix et les lits ensemble rendrait la mesure illisible |

Tant que D1 et D2 ne sont pas tranchées, **aucune ligne de `src/` ne bouge**.

---

## 9. Hors périmètre (explicitement, pour ne pas le rouvrir par accident)

- la capacité des postes de travail (`jobCapacity` reste 1) ;
- les rendements (ferme 3, hutte 2, puits 3) et la consommation (1 + 1) ;
- les prix des autres bâtiments et la chaîne du bois ;
- le format de sauvegarde (aucune migration) ;
- les lots 4 et 6 de la passe UI (kit/rangées, rendu/instancing).

---

## 10. P1 exécuté, vérifié, puis RETIRÉ — ce que la mesure a changé au plan (2026-12-08)

P1 a été exécuté jusqu'au bout (règle, ouverture, joueur de référence, pins),
mesuré, puis **remis à zéro** : l'arbre est revenu propre et la suite est
repassée au vert (385 passés / 11 ignorés). Ce n'est pas un abandon, c'est la
première boucle du pipeline : la vérification a invalidé la version naïve et
elle a produit la liste de corrections ci-dessous, avec ses chiffres.

### 10.1 Ce qui a été mesuré, dans l'ordre

| essai | réglage | résultat mesuré |
| --- | --- | --- |
| E1 | 4 lits, ouverture 4 maisons / 5 huttes / 5 puits, admission inchangée (`food > 0`) | **pop 15 au t10, grenier 0, un colon perdu** ; à t120 : 70 colons, 24 puits, porte jamais ouverte |
| E2 | + admission sur la **récolte** (`≥ pop + 2`), ouverture à 4 puits | **aucune famine**, pop 10 → 24 au t40, 1 main libre au boot ; porte de l'âge 1 à **t94** (contre t37 avant) |
| E3 | + plafond du joueur de référence lu en **lits** (au lieu de maisons) | plafond 24 lits → 7 maisons → 28 colons ; bâtiments actifs 26 au t40 (la porte « 24 » est franchie) |
| E4 | + une ferme dans l'ouverture (16 bâtiments, récolte 14) | pop 12 au t8, 16 au t20, 28 au t40 ; grenier 38–105 ; porte à **t94**, limitée par la **nourriture 100**, pas par les bâtiments |

Deux défauts réels sont sortis de ces essais, tous deux indépendants des lits :

1. **L'admission dépense l'épargne.** `food > 0` laisse la croissance vider le
   grenier jusqu'à zéro puis la famine. Aujourd'hui c'est **latent** : les 10
   lits de l'ouverture sont pleins au tick 0, donc la règle ne peut pas mordre.
   Dès qu'un lit est libre au boot, elle mord (E1).
2. **Le joueur de référence comptait les maisons comme des lits**
   (`pop >= housing`, plafond en maisons). À 4 lits par maison, il bâtissait
   24 maisons = **96 lits** et laissait la colonie courir à 70 colons (E1).

### 10.2 Pourquoi la version naïve n'a pas été livrée

Trois raisons, dans l'ordre de gravité :

- **35 tests rouges** dans cet état (11 selfplay, 4 `worldState`, 4
  `residence-levels`, 2 `session-contract`, 2 `environment`, 2 `deactivation`,
  2 `analysis`, 1 chacun `removal`, `population`, `park-distinct`, `overlay`,
  `measure`, `food-reserve`, `park-before-camp`). Ce ne sont pas des pins à
  déplacer en masse : les selfplays sont des **mesures de stratégie** dont les
  scores changent avec l'économie.
- **La porte « Nourriture 100 » est mal dimensionnée pour la nouvelle
  colonie.** Elle a été calibrée pour 14 bouches (« cinq fermes tiennent 100 en
  hiver »). À 28 bouches, l'équilibre d'hiver `(production × 0,95 − pop) / 0,05`
  est **négatif** : 100 n'est atteignable qu'en été, d'où la porte à t94.
- **La porte « 24 bâtiments »** a été calibrée sur une ouverture de 22
  bâtiments ; l'ouverture corrigée en compte 16. 24 reste franchissable (26 au
  t40), mais la porte ne dit plus la même chose.

### 10.3 Plan de correction (P1′), dans l'ordre, avec ses portes

| pas | changement | nature | porte de vérification |
| --- | --- | --- | --- |
| **P1′a** | Admission sur la récolte : `foodProduced ≥ pop + ADMISSION_SURPLUS` (**1**, pas 2 — voir §10.5), aucune exemption spéciale à pop 0 (le trickle du centre satisfait l'inégalité) | **règle** (D4) | `population.test` (cas réécrits sur la loi + régression E1), famine-recovery, session-contract passive |
| **P1′b** | Ouverture : 4 maisons, 5 huttes, 4 puits, **1 ferme**, 1 parc, centre = 16 bâtiments ; 9 postes pour 10 mains | contenu | `worldState` (4 pins), `onboarding` (2), `interaction` (commentaires) |
| **P1′c** | Joueur de référence : plafond en **lits** (`housingCapacity`), cible de fermes déjà lue sur la porte (`farmsForAgeFoodGoal`) | instrument | selfplay (11 mesures re-mesurées, pas relâchées) |
| **P1′d** | Porte de l'âge 1 : **24 → 20 bâtiments**, « un village » rapporté à l'ouverture de 16 | **règle** (D5) | `progression.test`, `session-contract`, selfplay age2 |
| **P1′e** | Porte de l'âge 1 : **100 absolu → 5 ticks de nourriture** (`5 × pop`, plancher 60), la seule forme qui survit à une colonie de 16 à 28 bouches | **règle** (D6) | `progression.test`, `measure.test` |
| **P1′f** | Pins restants : `residence-levels` (+4 / +8 / −4 / 16 / 32 / 12), `deactivation` (4), `overlay` (producers), `analysis` (water 3), `environment`, `food-reserve`, `park-*`, `removal` | pins | suite unitaire verte, chaque valeur recalculée |
| **P1′g** | Contrat de session : re-mesurer la porte (t94 aujourd'hui) et n'écrire le chiffre qu'après D5/D6 | mesure | `session-contract` |

**Seuils d'acceptation inchangés** (§6, P4) : 14 colons avant t120, **0 famine
sur 200 ticks**, ≥ 1 main libre à t20, `housing20` faux au boot, porte de l'âge 1
dans la première saison (60).

### 10.4 Décisions demandées (elles bloquent P1′)

| # | décision | options | effet mesuré |
| --- | --- | --- | --- |
| **D4** | Admission : la récolte, pas l'épargne ? | **oui — LIVRÉE le 2026-12-08, constante 1 (§10.5)** · non (garder `food > 0`) | sans elle, E1 : famine au t10 et 70 colons en 120 ticks |
| **D5** | Porte « bâtiments » de l'âge 1 | **20** (recommandé) · 24 (statu quo) | 24 : la porte tient, mais elle demande 8 constructions sur une ouverture de 16 |
| **D6** | Porte « nourriture » de l'âge 1 | **5 ticks × pop, plancher 60** (recommandé) · 80 absolu · 100 (statu quo) | 100 : porte à t94, hors saison, pour une colonie de 28 bouches |

Rien de `src/` ne bouge avant D4–D6. Les essais E1–E4 sont reproductibles avec
les réglages du tableau 10.1 et n'ont laissé aucun artefact dans l'arbre.

### 10.5 P1′a livrée (2026-12-08) — la constante vaut 1, pas 2

`ADMISSION_SURPLUS = 1`. La raison est mesurée, pas choisie par goût :
l'ouverture livrée produit `5 huttes × 2 + 1 du centre = 11` pour **10
bouches**, une marge exacte de **+1**. À `2`, la condition demande 12 et le
11ᵉ colon n'arrive jamais : `e2e/onboarding.spec.ts:117` et
`tests/worldState.test.ts:113` épinglent cette promesse du produit. À `1`, la
promesse tient **et** le dépassement d'E1 est fermé (16 lits, 11 de récolte :
la population s'arrête à 11).

Livré : la loi, une seule copie (l'alerte d'air lit le même prédicat), la
sonde M24 (`1 → 0`, tuée par la régression E1), et les pins re-mesurés.
Vérifié : `tsc` 0, `eslint` 0, suite **387/11**, e2e **20/20**,
`check-scenarios` **9/9**, `audit-vacuity` 0. Rapport :
`docs/roadmap/Step166-admission-recolte.md`.

**Limite mesurée, à ne pas confondre avec ce pas** : sur 200 ticks sans
joueur, la colonie perd 18 colons — les terrains de cueillette s'épuisent
(Step152) et la loi d'admission ne peut pas le prévoir. Le critère « 0 famine »
vaut pour une croissance qui ne dépasse pas la terre, pas pour une colonie
laissée sans fermes.
