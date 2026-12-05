# Step142 — Bilan précis des sessions de l'agent (14 lignes, mesures du 2026-12-03)

Statut : **MESURE — AUCUNE MODIFICATION DE CODE**. Ce document rassemble, avec
leurs chiffres, les **quatorze lignes** jouées par l'agent headless
(`tools/agent/run.mjs`) au HEAD `7fbddad` : les cinq de
`Step142-agent-long-run.md` (A–F) et les **huit nouvelles** jouées ensuite
(G, G2, L, H, I, J, K, M). Il ne tranche aucun des douze arbitrages ; il donne
les faits dont le lot 2 a besoin et nomme les angles morts mesurés.

Rappel de méthode : toutes les lignes sont construites par `stdin` ou en
concaténant un scénario livré ; **aucun scénario n'a été créé ni modifié**. Les
lignes qui contiennent des commandes volontairement refusées rendent `EXIT=1` :
c'est le contrat du harnais, pas un échec de mesure.

## 1. Les quatorze lignes

| # | Stratégie | Tick final | Verdict final | Fait marquant |
| --- | --- | --- | --- | --- |
| A | passive (rien faire) | 3 300 | `HEALTHY` | pop 10 figée, trésorerie +1/tick sans emploi |
| B | croissance livrée, puis arrêt | 3 160 | `HEALTHY` | pop 16 figée, `stagnant 2680` |
| C | progression → âge 4 | 1 142 | `HEALTHY` | âge 4 nommé « Age 4 », sans jalon ni contenu |
| D | expansion non planifiée | 3 160 | `TIGHT` | 8 constructions acceptées, net −2/tick stable |
| E | investissement technologique | 4 160 | `HEALTHY` | 3 techs, 2 refus nommés, `canAdvanceAge=true` à l'âge 1 |
| F | horizon long dans l'âge 4 | 3 142 | `HEALTHY` | eau 0, couverture 100 %, marge nulle invisible |
| **G** | **ateliers à l'arrêt** | **960** | **`CRITICAL`** | **trésorerie 614 → 0 en ~230 ticks, gel définitif** |
| **G2** | **démolitions (parc, puits, résidence)** | **961** | **`CRITICAL`** | **pop 16/15, eau 0, aucun départ** |
| **L** | **famine forcée (6 fermes à l'arrêt)** | **1 060** | **`CRITICAL`** | **16 → 1 colon en 25 ticks, irrécupérable** |
| **H** | **événements `frequent`** | **2 260** | **`HEALTHY`/`CRITICAL`** | **la réserve d'eau vidée ne se remplit plus jamais** |
| **I** | **pierre + montée en gamme** | **1 401** | **`CRITICAL`** | **carrière non staffée 350 ticks ; +1 logement pour 4 pierre** |
| **J** | **sauvegarde / reprise** | **1 060** | **`HEALTHY`** | **état rechargé identique à l'octet** |
| **K** | **8 000 ticks sans ordre** | **8 660** | **`HEALTHY`** | **or 8 614 et 16 358 planches, sans usage** |
| **M** | **retrait des trois parcs** | **961** | **`CRITICAL`** | **pollution 100 / qualité 0, admission gelée à vie** |

## 2. G — mettre les ateliers à l'arrêt ruine la colonie sans la tuer

Depuis la fin de `balanced.jsonl` (t=660, or 614, 2 ateliers actifs), les deux
ateliers sont mis en veille (`setBuildingActive … active:false`) :

| Tick | Trésorerie | Net | Verdict |
| --- | --- | --- | --- |
| 660 | 614 | +0/tick | `HEALTHY` |
| 710 | 464 | −3/tick | `HEALTHY` |
| 810 | 164 | −3/tick | `HEALTHY` |
| 910 | **0** | −3/tick | `CRITICAL` (« frozen at 0 · net −3/tick ») |
| 960 | **0** | −3/tick | `CRITICAL` |

**Faits** : l'atelier est le seul producteur de monnaie de la ligne ; l'arrêter
retire ~3 $/tick (deux ateliers) alors que l'entretien du bâti reste dû, et la
trésorerie tombe de 614 à 0 en ~230 ticks. La trésorerie ne descend pas sous 0
(« frozen at 0 ») et l'entretien impayé **n'est pas une dette** : la colonie
reste en `CRITICAL` indéfiniment avec de la nourriture pleine et 80/80 d'eau,
16 colons et aucune mortalité. Il n'existe aucun levier de sortie joué ici
(rien à vendre, aucun revenu passif une fois les ateliers à l'arrêt).

## 3. G2 — démolir ne rend rien et ne fait pas partir les habitants

Trois démolitions simultanées à t=660 : un parc, un puits, une résidence.

| Tick | Pop / logements | Eau | Trésorerie | Verdict |
| --- | --- | --- | --- | --- |
| 661 | **16/15 (headroom −1)** | 78/80 (−2/tick) | 617 | `HEALTHY` |
| 961 | 16/15 | **0/80** | 1 277 | `CRITICAL` : « Water: 14/16 colonists served », « stocks under 20 ticks » |

**Faits** : la démolition est gratuite et **sans remboursement** ; elle ne rend
ni les pierres ni les planches. Démolir une résidence alors que la population
l'occupe laisse **16 habitants pour 15 logements** (headroom −1) pendant les
300 ticks observés : aucun départ, aucune alerte de logement. Démolir un puits
retire 2 eau/tick et vide la réserve en 40 ticks, mais **la population ne bouge
pas** (16 colons, 14 servis, 300 ticks).

## 4. L — la famine est le seul mécanisme qui tue, et il tue en 25 ticks

Depuis t=660 (16 colons, 6 fermes), les six fermes sont mises à l'arrêt :

| Tick | Population | Aliment | Verdict / alerte |
| --- | --- | --- | --- |
| 660 | 16 | 40 | `CRITICAL` : « Food: −16/tick · stock 40 → 3 ticks » |
| 665 | **13** | 0 | « 13 colonists unfed (−1/tick) » |
| 685 | **1** | 0 | trésorerie net −13/tick, plus de main-d'œuvre |
| 760 | 1 | 0 | « Treasury: frozen at 0 » |
| 1 060 | 1 | 1 | `CRITICAL` permanent, « growth stalled 395 ticks with 15 housing headroom » |

**Faits** : l'alerte est immédiate et chiffrée en ticks (« → 3 ticks »), puis la
mortalité est **15 colons en 25 ticks** (16 → 13 → 1). Après le choc, la colonie
est **irrécupérable** : 1 colon, 1 aliment/tick, un entretien de −13/tick, une
trésorerie gelée à 0 et 15 logements vides. Aucun état de fin de partie n'est
déclenché : le jeu continue en `CRITICAL` sans issue, et rien dans l'interface
headless ne signale que la partie est perdue.

## 5. H — les événements, mesurés

`configureEvents {enabled:true, frequency:"frequent"}` à t=660, puis 1 600 ticks.
Cinq événements sont tirés (intervalles ~300–350 ticks) ; sur cette fenêtre,
3 récoltes et 2 sécheresses, aucune fermeture de commerce.

| Tick | Événement | Effet mesuré |
| --- | --- | --- |
| 661 | récolte | +40 aliment une fois (grenier 40 → 80) |
| ~1 630 | sécheresse | eau 80 → 24 → **0** en 20 ticks, **couverture 50 %** (8/16 servis) |
| 1 660 | sécheresse (3 ticks restants) | **`CRITICAL`**, eau 0, pression 23/100 |
| ~1 940 | sécheresse | **`CRITICAL`** : « Water: 8/16 colonists served » |
| 1 760 / 2 060 | retour au calme | `HEALTHY` |

**Faits** :

1. Une sécheresse seule suffit à faire passer le verdict en **`CRITICAL`**, même
   sans conséquence sur la nourriture ni la trésorerie.
2. **La réserve d'eau vidée ne se remplit plus jamais** : la production (16) est
   exactement la consommation (16), donc la réserve de 80 reste à 0 de t=1 640 à
   t=2 260. La première sécheresse est donc un **choc permanent**, pas un
   incident réversible.
3. Malgré 8/16 colons servis pendant ~20 ticks, **aucune mortalité** : la
   population reste à 16/16 du début à la fin. La lecture de code
   (`src/domain/population/population.ts`) explique pourquoi — un départ exige
   `waterPressure >= WATER_PRESSURE_MAX` **soutenu** plusieurs ticks, et la
   pression mesurée plafonne à 23/100 — mais c'est bien la mesure qui établit
   qu'une pénurie d'eau ne tue pas.

## 6. I — la chaîne pierre/outils est bloquée par l'ordre d'affectation

Depuis la fin de `age3.jsonl` (t=1 141, âge 3, 22 colons, or 812, **pierre 0**,
outils 0, planches 586) :

| Étape | Résultat mesuré |
| --- | --- |
| `upgradeResidence building-1` | refusé : **`insufficientStone`** |
| construire une carrière en (6,18), à côté du dépôt (7,18) de 240 pierre | accepté (route 5,18 automatique) |
| +350 ticks | **pierre 0**, dépôt **720/720 intact**, carrière `staffed:false` |
| mouiller l'atelier (8,4) | carrière **toujours** non staffée (pierre 0) |
| mouiller le camp de bûcherons (3,4) **et** l'atelier (8,4) | carrière staffée : **pierre 220 en 60 ticks** (~3,7/tick), dépôt 720 → 500 |
| `upgradeResidence building-1` | **accepté** : pierre 220 → 216 (**coût 4 pierre**), logement 22 → 23 |
| +5 ticks | population **23/23** ; eau 6/80, **−1/tick** |
| +200 ticks | `CRITICAL` : **« Water: 22/23 colonists served »**, eau 0 |

**Faits** : la ligne gagnante de l'âge 3 est à **22 colons pour 25 postes** ;
l'ordre d'affectation (fermes → puits → un seul seau trié par cellule, donc le
camp en y=4 avant la carrière en y=18) ne laisse **qu'un** travailleur flexible.
La carrière et l'atelier d'outils en réclament deux : **la montée en gamme est
inatteignable sans sacrifier le bois** (mouiller les deux bâtiments ci-dessus).
Quand on paie ce prix, l'étage 2 d'une résidence coûte **4 pierre, 0 planche,
0 $** et donne **+1 logement** ; le colon supplémentaire arrive en 5 ticks et
l'eau devient le facteur limitant (22/23 servis, `CRITICAL`).

## 7. J — sauvegarde et reprise : identiques à l'octet

Depuis t=660, `save /tmp/nova-s1.json` (6 633 octets, `SAVE_VERSION` courant),
puis dans un **processus neuf** `load` + 400 ticks : l'état obtenu est
**byte-identique** (`cmp`) à celui de la même ligne jouée sans sauvegarde. La
simulation reprend exactement (or 1 014, aliment 69, eau 80, `HEALTHY`).

Seule différence observée, cosmétique : le compteur de stagnation est reparti de
la reprise (`stagnant 1060 ticks` après chargement, `stagnant 580` sans), parce
qu'il se mesure depuis le début de la session et non depuis le début de la
partie. La timeline ne contient alors que deux points (t660, t1060).

## 8. K — 8 000 ticks de plus ne changent rien, et remplissent des stocks

Depuis t=660, 8 000 ticks sans ordre (t=8 660) :

| Tick | Or | Planches | Aliment | Eau | Pop | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| 1 660 | 1 614 | 2 358 | 69 | 80/80 | 16/16 | `HEALTHY` |
| 4 660 | 4 614 | 8 358 | 69 | 80/80 | 16/16 | `HEALTHY` |
| 8 660 | **8 614** | **16 358** | 40–69 | 80/80 | 16/16 | `HEALTHY` |

**Faits** : sur 8 000 ticks, l'or monte de **+1/tick** et les planches de
**+2/tick**, linéairement, sans plafond et **sans aucun usage possible** (rien
n'est acheté, aucune commande n'est nécessaire). Tout le reste est parfaitement
stable : 16/16, eau pleine, aliment oscillant 40–69 (saison maigre), pollution 0,
aucune alerte. Le jeu n'a **ni fin, ni objectif, ni pression** à ce stade.

## 9. M — les parcs sont l'absorption d'air ET la repousse du bois

Depuis t=660, les trois parcs sont démolis :

| Tick | Pollution | Qualité | Verdict / alerte |
| --- | --- | --- | --- |
| 661 | 2 | 98 | `CRITICAL` : « air closes admission in 37 ticks (net +2/tick) » |
| 711 | **100** | **0** | « admission frozen (air quality 0 < 25) », « Wood: 1 camp(s) with no deposit in reach » |
| 961 | 100 | 0 | toujours gelé ; dépôts bois **100 → 40** ; or 1 278 |

**Faits** : les parcs ne sont pas décoratifs — ils absorbent la pollution des
ateliers **et** font repousser les dépôts de bois adjacents. Les enlever ferme
l'admission en ~47 ticks (la prédiction « 37 ticks » était juste), fige la
qualité à 0 **définitivement** (pollution +2/tick sans absorbeur) et arrête la
repousse : le dépôt de (4,4) est épuisé, le camp n'a plus de dépôt à portée. La
colonie reste vivante (`HEALTHY` de la nourriture) mais `CRITICAL` à vie.

## 10. Bilan transversal — ce que les quatorze lignes disent ensemble

1. **La mort vient uniquement de la faim.** Famine : 15 morts en 25 ticks (L).
   Eau à 0 et 14/16 servis (G2, H, I) ou pollution 100 / qualité 0 (M) ne tuent
   personne : elles gèlent l'admission et le verdict, pas la population.
2. **Deux vitesses de sanction.** La nourriture prévient avec le nombre exact de
   ticks (« → 3 ticks ») et tue ; l'air prévient aussi (« admission in 37
   ticks ») ; l'eau ne prévient qu'en dessous de 100 % de couverture, et jamais
   quand la marge est nulle (F, H) — c'est l'angle mort d'information déjà
   signalé, confirmé sur 1 600 ticks.
3. **L'économie n'a pas d'exutoire.** Or et planches croissent sans borne
   (+1/tick, +2/tick) : 8 614 $ et 16 358 planches à t=8 660 (K), 2 214 $ à
   t=2 260 (H), 1 278 $ après le désastre (M). Rien ne les consomme, rien ne les
   plafonne, et aucune décision du joueur n'est nécessaire.
4. **Les leviers inverses sont des pièges.** Mothballer les producteurs de
   monnaie mène à la faillite gelée (G) ; démolir ne rend rien, ne fait pas
   partir les habitants (16/15) et peut vider l'eau (G2) ; les parcs sont une
   infrastructure vitale déguisée en décoration (M).
5. **L'ordre d'affectation est la contrainte cachée de l'âge 3.** 22 colons /
   25 postes, un seul travailleur flexible : la carrière n'est staffée que si
   l'on mouille le camp et un atelier (I). Le joueur ne reçoit aucune alerte
   expliquant pourquoi la carrière ne produit pas.
6. **Aucune fin de partie, aucun état irrécupérable signalé.** Pop 1 / or 0 /
   −13/tick (L), qualité 0 à vie (M), or gelé (G) : trois culs-de-sac
   différents, tous rendus `CRITICAL`, tous jouables indéfiniment.
7. **Déterminisme et persistance tiennent.** Save/load byte-identique et reprise
   exacte (J) ; les quatorze lignes sont reproductibles par leurs commandes.

## 11. Ce que ces sessions ne disent pas

- **Rien de visuel** : aucun test, aucun build, aucun navigateur. Les verdicts
  viennent des requêtes de l'app, pas de l'écran ; l'ergonomie des alertes
  (couleur, ordre, lisibilité) n'est pas mesurée.
- **Aucune variance** : une passe par ligne. L'agent est déterministe à graine
  et commandes égales (J le confirme), mais aucun intervalle de confiance n'est
  calculé.
- **Le catalogue technologique n'est pas épuisé** : les lignes ne testent que
  l'âge 1 et l'âge 3 ; `winterWheat` (1 200 $) et les techs d'âge 3 n'ont jamais
  été achetées.
- **Aucune mesure de l'interface de commande** (panneaux, boutons) : tout passe
  par le harnais, donc par `applyCommand`.

## 12. Comment rejouer

```bash
# G — mettre les deux ateliers à l'arrêt (faillite en ~230 ticks)
{ cat tools/agent/scenarios/balanced.jsonl;
  printf '%s\n' '{"cmd":"do","command":{"kind":"setBuildingActive","id":"building-21","active":false}}' \
               '{"cmd":"do","command":{"kind":"setBuildingActive","id":"building-22","active":false}}';
  for i in 1 2 3 4 5 6; do printf '%s\n' '{"cmd":"tick","n":50}' '{"cmd":"report"}'; done; } \
  | node tools/agent/run.mjs --quiet

# L — famine forcée (16 → 1 colon en 25 ticks)
{ cat tools/agent/scenarios/balanced.jsonl;
  for id in 11 12 13 14 15 33; do printf '%s\n' "{\"cmd\":\"do\",\"command\":{\"kind\":\"setBuildingActive\",\"id\":\"building-$id\",\"active\":false}}"; done;
  printf '%s\n' '{"cmd":"tick","n":5}' '{"cmd":"assess"}' '{"cmd":"tick","n":20}' '{"cmd":"assess"}'; } \
  | node tools/agent/run.mjs --quiet

# I — carrière staffée puis montée en gamme
{ cat tools/agent/scenarios/age3.jsonl;
  printf '%s\n' '{"cmd":"build","type":"quarry","x":6,"y":18}' \
               '{"cmd":"do","command":{"kind":"setBuildingActive","id":"building-34","active":false}}' \
               '{"cmd":"do","command":{"kind":"setBuildingActive","id":"building-42","active":false}}' \
               '{"cmd":"tick","n":60}' '{"cmd":"report"}' \
               '{"cmd":"do","command":{"kind":"upgradeResidence","id":"building-1"}}' '{"cmd":"report"}'; } \
  | node tools/agent/run.mjs --quiet

# J — sauvegarde / reprise (comparer les deux fichiers)
printf '%s\n' '{"cmd":"load","path":"/tmp/nova-s1.json"}' '{"cmd":"tick","n":400}' '{"cmd":"save","path":"/tmp/nova-s2.json"}' \
  | node tools/agent/run.mjs --quiet
cmp /tmp/nova-s2.json /tmp/nova-s3.json   # s3 = la même ligne jouée sans sauvegarde
```

## 13. Conséquences pour le Step142 (sans trancher)

| Constat | Ce que le plan doit en tenir compte |
| --- | --- |
| La famine tue en 25 ticks, l'eau et l'air ne tuent pas | la hiérarchie des sanctions est à décider (D2) : l'eau et l'air ne sont aujourd'hui que des verdicts |
| Réserve d'eau vidée à jamais après une sécheresse (H) | une réserve qui ne se recharge pas est un piège silencieux ; à traiter avec la marge d'eau (F) |
| Or +1/tick et planches +2/tick sans usage (K, H, G2) | le dossier économie (D7/D8) doit donner un emploi et une borne, sinon 8 000 ticks ne changent rien |
| Carrière non staffée sans explication (I) | une alerte « aucun travailleur disponible » est un prérequis à la montée en gamme |
| Trois culs-de-sac sans fin de partie (G, L, M) | l'état irrécupérable doit être nommé (et éventuellement conclu) |
| Save/load byte-identique, reprise déterministe (J) | la migration de sauvegarde du lot 2 peut s'appuyer sur cette base |
