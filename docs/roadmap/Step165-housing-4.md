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
