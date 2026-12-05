# Step140 — Arbitrages de conception du début de partie

Statut : **AUDIT LIVRÉ**, arbitrages initialement `NEEDS OWNER DECISION`. **D2 est
validée par le propriétaire le 2026-12-03** (option B « Liberté avec
protection ») ; sa spécification reste à écrire et cette décision seule
n'autorise aucune modification du moteur. AUDIT + ANALYSE + ARBITRAGES
DOCUMENTAIRES.
Aucune règle de simulation, aucun test, aucun outil, aucun scénario, aucune
sauvegarde, aucun contenu, aucune dépendance n'a été modifié. Aucun commit,
aucun push, aucun changement de branche, aucun reset.

Date : 2026-12-03. Branche `main`, HEAD au départ et à la fin :
`7fbddad docs(roadmap): record steps 116 to 128`.

Document jumeau : `Step140-gameplay-bilan-confrontation.md` (§3 bis), qui
confronte les sept constats du bilan du 18 novembre 2026 au même HEAD. Le
présent document en reprend les mesures, les complète par les vérifications
3.1–3.7 du brief, et en tire les arbitrages D1–D11.

## 1. Contexte et périmètre

Le début de partie de NOVA est un sandbox contemplatif : 24 bâtiments livrés,
10 colons, 12 postes, +1 pièce/tick. Les audits de novembre ont nommé des
défauts structurels (saturation de la main-d'œuvre, chaîne industrielle
inatteignable, âges en sprint, impasses muettes). Ce dossier transforme ces
constats en **décisions de conception explicites**, chacune accompagnée de ses
faits mesurés, de ses options, d'une recommandation et de la validation
nécessaire.

Dans le périmètre : l'ouverture, la croissance, l'eau, le jalon alimentaire,
l'économie, la chaîne bois → planches → pierre, les âges 1–3, les alertes et
l'information. Hors périmètre : la fin de partie, les événements, la carte
étendue, les factions, le multijoueur. Le brief le rappelle : la fin de partie
reste optionnelle et ne doit pas devenir un objectif de conception ici.

Aucune décision de ce document n'est appliquée. Aucun ADR n'est créé : un
arbitrage en attente n'est pas une décision d'architecture validée.

## 2. État réel du dépôt au début de l'audit

| Élément | Valeur constatée | Preuve |
| --- | --- | --- |
| Branche | `main` | `git branch --show-current` |
| HEAD | `7fbddad17d71a8c91bb173e9444c6bb897a8dcb6` | `git rev-parse HEAD` |
| Dernier commit | `docs(roadmap): record steps 116 to 128` | `git log -1` |
| Working tree initial | ` M docs/roadmap/README.md`, `?? docs/roadmap/Step140-gameplay-bilan-confrontation.md`, `?? agy-login.html` | `git status --porcelain` |
| Version du jeu | `nova 0.1.0` | `package.json` |
| Version des sauvegardes | `SAVE_VERSION = 24`, migrable depuis 13 | `src/application/persistence/save-format.ts` |
| Roadmap | plate : `docs/roadmap/StepNNN-<nom>.md`, s'arrête à `Step128-park-distinct-deposit.md` | `ls docs/roadmap/` |
| `docs/roadmap/steps/` | **absent** | `ls docs/roadmap/` |
| `docs/validation-lab/` | **absent** | `ls docs/` |
| Step139 | **absent** | aucun fichier, aucun commit |
| commit `94cbff2` (bilan du 18/11) | **inexistant** (`Not a valid object name`) | `git cat-file -t` |
| `agy-login.html` | non suivi, apparu pendant la session ; **non touché** | `git status` |

**Divergences documentaires, à ne pas confondre avec l'état réel.**
`docs/STATE.md` annonce `HEAD 4b5052a` (Step112) et `SAVE_VERSION = 22` dans sa
ligne Persistence. Le code dit 24 et le dépôt est à `7fbddad`. Ce document ne
s'appuie donc pas sur `STATE.md` pour l'état courant : il le cite comme un
document daté, non comme une mesure.

**Ce que l'absence du Step139 et du commit `94cbff2` interdit.** Aucune colonne
« résultat du Step139 » n'est remplie : elle est marquée INDISPONIBLE. Aucun
diff historique n'est reconstitué ; les causes des écarts sont lues dans le
code présent et dans les Steps 070–128 réellement disponibles.

## 3. Sources examinées

| Source | État | Usage | Limite |
| --- | --- | --- | --- |
| `docs/audits/GAMEPLAY-BILAN-2026-11-18.md` | présent, 194 lignes | constats à confronter | mesuré sur `94cbff2`, absent d'ici |
| `docs/roadmap/Step140-gameplay-bilan-confrontation.md` | créé le 2026-12-03 (cette session) | mesures §3 bis, HEAD courant | audit-only, non commité |
| `docs/roadmap/Step070`–`Step128` | présents | décisions qui expliquent les écarts | pas de Step139 |
| `src/domain/**`, `src/content/**`, `src/application/**`, `src/app/**` | présent | lois, contenu, présentation | — |
| `tools/agent/run.mjs`, `tools/agent/play.ts` | présents | harnais réel (commandes + tick + queries) | pas de commande de population |
| `tools/agent/scenarios/*.jsonl` | présents | lignes de référence | `age3` s'arrête à pop 22 |
| `docs/game/01-PRODUCT-VISION.md`, `03-DESIGN-RULES.md`, `07-PROGRESSION.md` | présents | identité et règles de conception | contrat, pas mesure |
| `tests/` | présents (36 fichiers détectés) | lecture seule | aucun test ajouté ni lancé |

## 4. Méthodologie

Harnais existant uniquement : `node tools/agent/run.mjs --script …`. Les
mutations passent par `applyCommand`, les ticks par `stepTicks`, les lectures
par les queries de l'app (`getColonyStats`, `getResourceSummaries`,
`getAlerts`, `getStaffingOverview`, `evaluateMilestones`). **Aucun second
moteur.** Les scripts de mesure sont dans `/tmp/nova140bis/`, hors dépôt.

Le harnais ne permet pas de fixer la population : les paliers 10→15 sont
**construits** par commandes réelles (puits, fermes, résidences, routes), ce qui
signifie que les chiffres par population incluent l'état réel des postes à cet
instant, pas une population imposée hors jeu.

| Sonde | Commande | Ce qu'elle mesure |
| --- | --- | --- |
| A–M | voir `Step140-gameplay-bilan-confrontation.md` §2 | les sept constats du 18/11 |
| N | `init`, `tick 3`, `report`, `state` | ouverture, plan de capacité |
| O | `init`, `tick 30`, réseau de routes + 3 puits + 2 fermes + 5 résidences, `tick 1` × 5 | échelle de population 10→15 (composition finale) |
| P | même ouverture, ajouts un par un | compositions minimales à 10, 11, 12, 13 |
| Q | 9 blocs séparés (1 ferme au repos, 2 fermes, CropRotation, CropRotation + 2 repos, +puits, +atelier, +camp, +parc, +résidence) | leviers de la §3.1 |
| R | 1 résidence à t=3, relevés t=23/43/63/103/203, puis ferme + puits | première maison et récupération |
| S | 1 puits au repos 20 ticks puis réactivé | eau : couverture, stock, pression |
| T | `assess` à t=0/40/50/60/70/80/1141, puis 1 ferme | jalon food30 |
| U | `plan` × 8 sur l'ouverture | économie marginale |
| V | puits + 15 routes, `tick 3`/`tick 50` | impasse à net 0 |
| W | CropRotation + 2 fermes au repos + camp (5,4) + atelier (5,5) | chaîne industrielle complète |
| X | 3 technos à t=50, `tick 1` × 3 ; puis `age3.jsonl` + `advanceAge` | âges 2, 3 et 4 |

Chaque chiffre de ce document est daté par sa sonde et son tick. Aucun chiffre
du 18 novembre n'est présenté comme actuel.

## 5. Confrontation des audits historiques

Sept constats, classés selon le vocabulaire du brief. Le détail (causes de
différence, confiance) est dans le document §3 bis, §4.

| # | Constat du 18/11 | Step139 | HEAD 2026-12-03 | Catégorie | Confiance |
| --- | --- | --- | --- | --- | --- |
| 1 | Main-d'œuvre exactement saturée | INDISPONIBLE | 10/12 à l'ouverture, 22/25 en âge 3 ; identité `f+w=N` vérifiée à 10, 11, 12, 13, 14, 15 | STILL_VALID | haute |
| 2 | Chaîne industrielle inatteignable | INDISPONIBLE | atteignable mais seulement après tech + repos de fermes ; sans cela carrières et entrepôts restent vides | PARTIALLY_VALID | haute |
| 3 | Filet de bois du centre hors de portée | INDISPONIBLE | 0 bois en 300 ticks, gisements 100/100 intacts | STILL_VALID | haute |
| 4 | Commerce indépendant du staffing | INDISPONIBLE | plancher 2/atelier connecté inchangé ; +1/planche couplé | PARTIALLY_VALID | haute |
| 5 | Croissance appauvrissante, impasses muettes | INDISPONIBLE | +1 colon = +1 taxe −2 entretien = −1/tick ; net 0 exact muet | STILL_VALID | haute |
| 6 | Âges : sprint, âge 4 fantôme, aucun verrou | INDISPONIBLE | âge 2 en **t=51** ; âge 4 accepté ; `requiredAge` absent | PARTIALLY_VALID | haute |
| 7 | Impasse économique sans avertissement | INDISPONIBLE | alerte ajoutée pour le net **négatif** ; net 0 muet ; aucun signal « bras manquant » / « bois bloqué » | PARTIALLY_VALID | haute |

Aucun constat n'est `RESOLVED`, aucun n'est `REGRESSION`, aucun n'est
`NOT_REPRODUCED`. Le 18 novembre décrivait un jeu bloqué ; le HEAD décrit le
même jeu avec une **sortie technique** que rien n'enseigne.

## 6. Vérifications empiriques

### 6.1 Main-d'œuvre et parité (§3.1)

**Loi mesurée.** Pour `N` colons, la colonie qui se nourrit et s'abreuve
exactement construit `ceil((N−1)/2)` fermes et `ceil(N/2)` puits, et
`ceil((N−1)/2) + ceil(N/2) = N` : **aucun bras libre à aucune population.**
Vérifié par construction sur six populations (sondes P pour 10–13, O pour
14–15). La colonne « postes » inclut les deux ateliers ; « + 2 » les rappelle :

| Pop | Fermes | Puits | Postes | Staffés | Nourriture prod/besoin | Eau prod/besoin | Net pièces |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 10 | 5 | 5 | 10 + 2 ateliers | 10/12 | 11/10 (−1 avec perte) | 10/10 | +1 |
| 11 | 5 | 6 | 11 + 2 | 11/13 | 11/11 (−1) | 12/11 | +1 |
| 12 | 6 | 7 (dont 1 vide) | 13 + 2 | 12/15 | 13/12 (+0) | 12/12 | 0 |
| 13 | 6 | 7 | 13 + 2 | 13/15 | 13/13 (−1) | 14/13 | +1 |
| 14 | 7 | 8 (dont 1 vide) | 15 + 2 | 14/17 | 15/14 (−1) | 14/14 | 0 |
| 15 | 7 | 8 | 15 + 2 | 15/17 | 15/15 (−2) | 16/15 | 0 (foule 1) |

À 12 et 14, la composition **exacte** serait 6 + 6 et 7 + 7 ; les parties
mesurées portaient un puits de plus, resté vide — c'est précisément le point :
le puits surnuméraire ne produit rien tant que les fermes n'ont pas pris leurs
bras. Les deux places non pourvues sont **les ateliers** (ni bras ni bois : la
loi conditionnelle les écarte) et, à 12 et 14, ce puits.

**Le piège de composition, mesuré.** Construire d'avance la composition de
population 15 (sonde O, t=30) donne, à population 11–14, **moins** d'eau que la
composition minimale, parce que les fermes prennent les bras avant les puits :

| Tick | Pop | Staffés | Eau produite | Tendance du stock |
| --- | --- | --- | --- | --- |
| t=32 | 11 | 11/17 (7 fermes + 4 puits) | 8 | −3/tick |
| t=33 | 12 | 12/17 | 10 | −2/tick |
| t=34 | 13 | 13/17 | 12 | −1/tick |
| t=35 | 14 | 14/17 | 14 | 0 |
| t=36 | 15 | 15/17 (7 fermes + 8 puits) | 16 | +1 |

Autrement dit : **une ferme construite pour corriger la nourriture retire un
puits**, et le `plan` le dit déjà (`plan farm` ⇒ eau 10 → 8, sonde U). C'est la
substitution qui rend les populations impaires difficiles, pas un manque de
règle de rendement.

**Stratégies testées (sonde Q, ouverture pop 10).**

| Action | Staffés | Nourriture | Eau | Pièces/tick | Lecture |
| --- | --- | --- | --- | --- | --- |
| rien | 10/12 | 11 / 10, net −1 | 10 | +1 | équilibre « thin » |
| 1 ferme au repos | 9/11 | 9 / 10, net −3 puis −1 | 10 | +2 | 1 bras libéré, **famine lente** |
| 2 fermes au repos | 8/10 | 7 / 10, net −4 | 10 | +3 | 2 bras libérés, famine rapide |
| CropRotation (50 $) | 10/12 | 16 / 10, **+4** | 10 | +1 | aucun bras libéré |
| CropRotation + 2 fermes au repos | 8/10 | 10 / 10, net −2 | 10 | +3 | 2 bras libérés, stock qui baisse |
| +1 puits | 10/13 | 11 / 10 | **10 (inchangé)** | 0 | **le 11e poste reste vide** |
| +1 atelier | 10/13 | 11 / 10 | 10 (−1 de pose) | **+2** | atelier vide, pollution +3 |
| +1 camp (5,4) | 10/13 | 11 / 10 | 10 | 0 | camp vide, bois 0 |
| +1 parc | 10/12 | 11 / 10 | 10 | 0 | pollution nette −2 |
| +1 résidence | 10/12 | 11 / 11 | 12 → stock −1 | +2 | **le 11e colon n'a pas de poste** |

**Verdict §3.1.** La contrainte est une **mécanique stratégique réelle** (choisir
entre nourrir, abreuver et industrialiser), mais elle est **illisible** : rien
n'affiche le besoin (`ceil((N−1)/2)`, `ceil(N/2)`), rien ne dit qu'un poste
excédentaire coûte un bras, et un puits qui ne produit rien ressemble à un
puits qui produit. Sans les règles internes, la décision correcte (mothballer
une ferme après CropRotation, ou n'en construire qu'une) n'est pas déductible
de l'écran. Ce n'est ni une impasse de progression ni une friction pure : c'est
une **règle compréhensible non communiquée**.

### 6.2 Première maison (§3.2)

Ouverture + 1 résidence à t=3 (sonde R). Coût : 1 planche, 0 pièce (la route
5 $ est facultative).

| Tick | Pop | Pièces (net) | Nourriture | Eau | Staffés | Verdict | Alertes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 23 | 11/11 | 137 (+2) | 22, net −1, 35 ticks | 12, **−1**, 12 ticks | 10/12 | CRITICAL | food seulement |
| 43 | 11/11 | 177 (+2) | 7, net 0 | **0, couverture 91 %** | 10/12 | CRITICAL | food + `Water: 10/11` |
| 63 | 11/11 | 216 (+2) | 1, net −1 | 0, 91 % | 10/12 | CRITICAL | food « 1 tick », eau |
| 103 | 11/11 | 289 (+2) | 1, net 0 | 0, 91 % | 10/12 | CRITICAL | identique |
| 203 | 11/11 | **472** (+2) | 1, net 0 | 0, 91 %, **pression 0/100 normal** | 10/12 | CRITICAL | identique |

La colonie **ne meurt pas** et **ne grandit plus** : elle s'installe dans un
palier de famine à `food 1`, un colon jamais servi, 472 pièces qui n'ont rien
débloqué et un verdict CRITICAL qui ne change plus. La prévision affiche
« stock 1 → 2 ticks » pendant 200 ticks sans que rien ne se vide (voir T13).

**Actions de récupération, mesurées.**

| Action | Effet | Résultat |
| --- | --- | --- |
| 1 ferme (t=203) | nourriture 11 → 13, net +2 | eau toujours 91 %, CRITICAL |
| + 1 puits (t=206) | eau toujours 10/tick | **puits non staffé** : 6 fermes prennent 6 des 11 bras |
| CropRotation (50 $) | 5 fermes suffisent à 16/tick | 1 bras libéré → 6e puits staffable, sortie réelle |
| mothball d'une ferme | 1 bras libéré | eau 12, nourriture 11 = besoin, plus de marge |

**Verdict §3.2.** La croissance n'est **pas naturellement soutenable** et elle
n'est **pas soutenable avec une action identifiable** : elle l'est avec une
**combinaison** (ferme + puits + tech, ou tech seule). Le mécanisme est clair
dans le code — l'admission teste `food > 0` et l'eau **servie**, jamais la
capacité —, mais il produit une crise que le joueur ne peut pas comprendre :
« plus de nourriture » dégrade l'eau, et le puits qu'on ajoute ne reçoit pas de
bras.

### 6.3 Eau : couverture, stock, construction (§3.3)

| Notion | Loi | Mesure |
| --- | --- | --- |
| Production | 2/eau par puits staffé | 5 puits ⇒ 10/tick |
| Consommation | 1 par colon servi | 10 colons ⇒ 10 |
| Stock | 80 de base (+40 entrepôt) | 30 au t=3 |
| Couverture | `min(stock + production, pop) / pop` | 100 % |
| Pression | jauge 0–100, bandes de **pénurie grave** | 0/100 « normal » même à 8/10 servis |
| Refus de pose | `water < waterCost` | atelier : 1 eau |

**Couverture 100 % avec stock 0 est un état valide.** Sonde S : un puits mis
au repos 20 ticks vide le stock (couverture 80 %, pression toujours 0) ; le
réactiver donne `water 0, +0/tick, coverage 100 %` et `assess verdict=HEALTHY`
(t=24). C'est cohérent avec la loi (l'eau est produite puis bue dans le même
tick) mais **illisible** : « water 0 » ressemble à une crise, et la pression à
0 dit « normal » alors qu'un colon peut être à sec en permanence (§6.2).

**Coût en eau de l'atelier.** Il existe toujours (1 eau à la pose). Il n'est
affiché **nulle part avant l'achat** : l'étiquette de palette liste `$`, `pl`,
`st` (`controlsPanel.ts`, `paletteLabel`) et `BUILDING_DETAIL.workshop` ne
mentionne que le commerce, les planches et la pollution. Le refus n'arrive
qu'au survol (« Cannot place here — not enough water ») ou au clic. Un joueur
qui pose son premier atelier avec 30 eaux ne le remarque jamais ; à 0 eau, il
découvre la règle par un refus.

### 6.4 Jalon food30 (§3.4)

| Moment | Nourriture | `food30` | `canAdvanceAge` |
| --- | --- | --- | --- |
| t=0 | 60 | **accompli** | non (tech3 manque) |
| t=40 | 31 | accompli | non |
| t=50 | 28 | **incomplet** | non |
| t=60 | 27 | incomplet | non |
| t=1141 (ouverture passive) | 22 | **incomplet depuis 1 090 ticks** | non |
| t=70, après 1 ferme | 40 | accompli de nouveau | non (tech3) |
| t=51, 3 technos + CropRotation (sonde X) | 33 | accompli | **oui** |

**Condition exacte** : `state.resources.food >= 30` (`AGE_MILESTONES[1]`,
dimension `stock`). Ce n'est pas un latch : le jalon se re-évalue à chaque
lecture et **redevient incomplet** dès que le stock passe sous 30. L'ouverture
livrée est à 60 au tick 0, donc l'âge 1 démarre avec ce jalon **déjà coché par
la dotation**, puis le perd vers t=41–50, et ne le regagne jamais sans une
action alimentaire (une ferme ou CropRotation). À l'inverse, l'âge 2 demande
`food 60`, que l'ouverture ne tient pas non plus.

**Verdict §3.4.** Ce n'est pas un objectif de progression : c'est une
**condition momentanée** qui bascule dans les deux sens, vraie au boot par
dotation et fausse ensuite par simple conservation (3 %/tick). Elle gate
pourtant l'âge 1, donc elle peut **bloquer la progression sans jamais avoir été
gagnée**.

### 6.5 Économie (§3.5)

**Ouverture (t=3)** : taxes 10 + commerce 4 − entretien 13 = **+1/tick**.
24 bâtiments dont 13 opérationnels ; 12 résidences et le centre exemptés.

**Effet marginal de chaque achat (`plan`, sonde U, clone à population épinglée).**

| Achat | Coût | Pièces/tick | Nourriture | Eau | Capacité (contrainte) |
| --- | --- | --- | --- | --- | --- |
| rien | — | +1 | 11/tick | 10/tick | **9 (nourriture)** |
| résidence | 5 $ (route) | +1 (inchangé) | 11 | 10 | 9 (nourriture) |
| ferme | 5 $ | **0** (−1) | 13 | **8** | 8 (eau) |
| puits | 30 $ | **0** (−1) | 11 | **10 (inchangé)** | 9 (nourriture) |
| atelier | 5 $ | **+2** | 11 | 10 | 9 · air fermée dans 73 ticks |
| camp | 5 $ | 0 (−1) | 11 | 10 | 9 |
| parc | 30 $ | 0 (−1) | 11 | 10 | 9 · pollution nette −2 |
| carrière | 5 $ | 0 (−1) | 11 | 10 | 9 · pollution +3 |
| entrepôt | — | **non évalué** : `plan` ne remplit pas la pierre | — | — | — |

Trois faits en découlent.

1. **Le seul achat rentable est l'atelier vide** (+2/tick, sans bras, sans
   bois). C'est le plancher de commerce, indépendant du staffing (§D8).
2. **Chaque colon coûte 1/tick net** : +1 taxe, −2 entretien (logement + puits
   ou ferme). Mesuré : pop 10 +1/tick, pop 12 0/tick, pop 15 0/tick avec la
   foule (`floor((15−10)/5) = 1`).
3. **La capacité soutenable de l'ouverture est 9**, pas 10 : la doctrine de
   réserve (5 ticks) juge 11 nourriture/tick insuffisants pour 10 colons. La
   colonie livrée est donc **au-dessus de son plafond alimentaire** dès le
   premier tick.

**Impasse à net 0 (sonde V)** : 1 puits + 15 routes ⇒ `money 6`, `net +0/tick`,
aucune alerte de budget, `assess verdict=HEALTHY`, et rien d'achetable (25 $
minimum). Le négatif est désormais dit (`Budget: net -1/tick`, sonde M de la
confrontation), le **zéro exact** reste muet.

### 6.6 Chaîne industrielle et bois (§3.6)

**Chaîne complète, mesurée (sonde W).** CropRotation (50 $) à t=3, fermes 11 et
12 au repos, camp en (5,4) (adjacent au gisement 60) + atelier en (5,5) :
planches **12 → 25 (t=13) → 69 (t=43)**, gisement de bois **100 → 84 → 40**,
pièces **89 → 223** (+3/tick), atelier staffé et produisant.

Coûts réels de cette réussite :

| Effet | Mesure |
| --- | --- |
| Nourriture | 33 → 7 en 30 ticks (3 fermes × 3 + 1 = 10 = besoin, la perte de 3 % fait −1/tick) |
| Pollution | 9 (q91) → 39 (q61), `air closes admission in 37 ticks` |
| Gisement | le 60 adjacent est vidé en ~30 ticks ; le camp passe `no deposit in reach` à t=43 |
| Atelier | s'arrête faute de bois à t=43 (workforce 9/12) |
| Bras | 3 fermes + 5 puits + 1 camp + 1 atelier = 10, aucun spare |

Sur la ligne de référence `age3` (pop 22), la même chaîne fonctionne à grande
échelle (710 bois, 590 planches à t=1141) et **2 fermes au repos suffisent** à
staffer une carrière (`stone 152` en 40 ticks, pop stable). Quatre fermes au
repos donnent la pierre **et la famine** (pop 22 → 18).

**Accessibilité.** La chaîne est **techniquement possible** et **non
accessible** : elle exige CropRotation (50 $, invisible dans sa fonction), le
repos de 2 fermes (un `setBuildingActive`, jamais suggéré), et le bon dosage
(2, pas 4). Le camp vide ses 60 bois en 30 ticks et asphyxie la colonie ; la
carrière et l'entrepôt sont payés puis inertes si le dosage est faux. Aucune
alerte ne dit « aucun bois n'entre » ni « 3 postes attendent un bras ».

### 6.7 Progression des âges (§3.7)

| Élément | Constat |
| --- | --- |
| Conditions âge 1 | pop 8, 8 bâtiments, food 30, 3 technos |
| Conditions âge 2 | pop 15, 14 bâtiments, food 60, 5 technos |
| Conditions âge 3 | pop 20, food 75, 30 bâtiments, 20 logements |
| Âge 2 atteint | **t=51** (3 technos à t=50, CropRotation incluse, food 33) — 25 s à 2 ticks/s ; la §3 bis datait t=58 parce que sa sonde n'achetait les 3 technos qu'à t=55 : l'écart est le tick où la trésorerie atteint 150 $, pas une règle |
| Âge 3 atteint | t=1141 sur la ligne `age3.jsonl` (la ligne paie tard ; ce n'est pas un plancher) |
| Technos | 9 définies, **8 livrées** (`wellShafts` `shipped: false`) ; 3 à 50 $ (âge 1), 3 à 150 $ (âge 2), 2 à 800/1 200 $ (âge 3) |
| Nouveaux bâtiments par âge | **aucun** : `requiredAge` n'est renseigné sur aucune entrée |
| Nouvelles ressources | **aucune** ; la pierre est là dès l'âge 1 (3 gisements de 240) |
| Nouvelles mécaniques | âge 3 : usure des outils (`WEAR_START_AGE`), niveau 3 des maisons |
| Âge non défini | `advanceAge` depuis l'âge 3 ⇒ **`age4 "Age 4"`**, `milestones none`, `canAdvanceAge=false`, `assess HEALTHY` (t=1141) |

**Ce que l'âge ouvre réellement** : des technologies (3 puis 2), le niveau 3 des
maisons et l'usure des outils. Rien d'autre. L'âge 2 est donc, en l'état, un
**âge technologique**, et l'âge 4 est un **âge fantôme** accepté par le domaine
et affiché sans nom.

## 7. Résultats chiffrés (tableau consolidé)

| Question | Résultat mesuré | Source |
| --- | --- | --- |
| Bras libres à l'ouverture | 0 (10 ouvriers / 12 postes, les 2 ateliers sont vides) | sonde N, t=3 |
| Bras libres en âge 3 | 0 (22/25, 3 ateliers vides) | `age3.jsonl`, t=1141 |
| Identité de parité | `ceil((N−1)/2)+ceil(N/2)=N` pour N = 10…15 | sondes O/P |
| Effet d'un puits de plus à pop 10 | eau **inchangée** (10/tick), poste vide | sonde Q |
| Effet d'une ferme de plus à pop 10 | nourriture +2, **eau −2** | sonde U |
| Première maison seule | palier de famine permanent : food 1, eau 0/91 %, 472 pièces, CRITICAL | sonde R, t=203 |
| Couverture 100 % à stock 0 | état valide et `HEALTHY` | sonde S, t=24 |
| Pression à 8/10 servis | 0/100 « normal » | sonde S, t=23 |
| food30 | coché au boot, perdu vers t=41–50, jamais regagné passivement | sonde T |
| Ouverture passive à t=1141 | pop 10, food 22/30, âge 1, 1 241 pièces | sonde T |
| Âge 2 | t=51 | sonde X |
| Âge 4 | accepté, `Age 4`, aucun jalon | sonde X + `age3` |
| Chaîne industrielle | planches 25 (t=13) → 69 (t=43), gisement 60 vidé, pollution 39 | sonde W |
| Impasse à net 0 | 6 pièces, net 0, aucune alerte, `HEALTHY` | sonde V |

## 8. Arbitrages de conception

Chaque arbitrage suit le même plan : problème, faits vérifiés, options,
avantages/inconvénients, recommandation, conséquences gameplay, validations.
**Toutes les décisions restent en attente du propriétaire.**

### D1 — Quelle intention pour le début de partie ?

**Problème.** Le jeu livré ne dit pas ce qu'il attend du joueur : l'ouverture
est stable (10/10, +1/tick), la seule pression est un déficit alimentaire de
−1/tick, et la première maison mène à un palier muet. Le panneau de progression
est le seul fil conducteur, et il est aussi le verrou.

**Faits vérifiés.** Ouverture 24 bâtiments, 12 postes, 10 staffés, +1/tick ;
capacité soutenable 9 < population 10 ; ouverture passive : `food30` perdu vers
t=50 et jamais regagné (t=1141) ; première maison : CRITICAL à t=23 puis
immobile jusqu'à t=203 ; un joueur informé atteint l'âge 2 en **51 ticks**.

**Options.**
- **A — Sandbox contemplatif.** Aucune échéance, aucune pression ; le joueur
  découvre. Risque : l'état passif est un palier permanent et l'âge 1 ne
  s'ouvre jamais sans action, donc « contemplatif » devient « bloqué ».
- **B — Sandbox avec objectifs doux.** Liberté totale, objectifs facultatifs
  (sécuriser l'eau, la nourriture, accueillir, industrialiser).
- **C — Progression guidée.** Jalons ordonnés, liberté conservée.
- **D — Progression sous pression.** Conséquences rapides, anticipation
  obligatoire.
- **Hybride B+C** : objectifs doux + ordre suggéré par le panneau existant.

**Avantages / inconvénients.** A est fidèle à la vision (« slow and
contemplative », `01-PRODUCT-VISION` §17) mais ne règle pas l'absence de
direction. B utilise le panneau de jalons déjà présent, n'ajoute aucun système
et laisse le joueur libre. C transforme le panneau en campagne, ce que le
contrat ne demande pas et que le contenu (3 âges) ne soutient pas. D contredit
le positionnement et, mesuré, la pression existe déjà — elle est simplement
muette.

**Recommandation.** **B, avec l'ordre suggéré par le panneau de progression**
(hybride B+C faible). Concrètement : les jalons restent la seule liste, mais
ils sont présentés comme des objectifs facultatifs avec leur état, et le
panneau nomme ce qui manque (déjà le cas). Pas de tutoriel, pas de quête, pas
d'échéance. D est écarté ; A seul est écarté parce que l'état passif mesuré est
un blocage, pas un repos.

**Conséquences gameplay.** Aucune règle ne change. Le début de partie gagne une
direction lisible sans perdre sa lenteur. La difficulté reste dans les choix
(nourrir/abreuver/industrialiser), pas dans un chronomètre.

**Validations nécessaires.** Décision propriétaire sur l'intention ; puis test
humain de l'ouverture (temps avant la première décision comprise, temps avant
le premier blocage compris). Aucune mesure d'agent ne prouve la compréhension
humaine : c'est un test de joueur qu'il faut.

### D2 — Comment traiter la première maison ?

**Problème.** Une maison construit immédiatement un colon de plus ; l'admission
teste le **stock** de nourriture (`food > 0`) et l'eau **servie**, pas la
capacité à nourrir/abreuver un colon de plus. Résultat mesuré : palier de
famine permanent.

**Faits vérifiés.** Voir §6.2 : pop 11 à t=23, CRITICAL, puis `food 1` /
`water 0, 91 %` et 289 → 472 pièces de t=103 à t=203 ; la ferme de secours vole
le bras du puits ; le puits ajouté reste vide ; seul CropRotation libère un
bras.
`plan residence` annonce déjà `capacity 9 (binding: food)` — l'information
existe, elle n'est pas reliée à la décision.

**Options.**
- **A — Croissance libre.** Statu quo : le joueur anticipe. Mesuré : il ne
  peut pas, l'écran ne dit rien et la crise est un palier sans issue.
- **B — Avertissement préalable.** Le jeu informe (nourriture, eau, bras).
- **C — Condition de construction.** Une maison exige des réserves minimales.
- **D — Croissance plus progressive.** Arrivée différée des habitants.
- **E — Autre.** Admission sur capacité soutenable.

**Avantages / inconvénients.** A est le plus simple et le plus opaque. B corrige
la lisibilité sans corriger le mécanisme (le palier resterait). C ajoute une
condition binaire, facile à contourner et peu lisible (« pourquoi ma maison est
refusée ? »). D est un minuteur artificiel, contraire au déterminisme lisible.
E (test de capacité) supprime la cause : on n'admet pas un colon qu'on ne peut
pas nourrir/abreuver, et la croissance devient un acte délibéré.

**Recommandation.** **B + E.** Conserver la construction libre, mais faire
passer l'admission par la capacité : `foodSustainablePopulation(production,
grenier) ≥ pop + 1` **et** `eau produite ≥ pop + 1` (les deux fonctions
existent déjà, `reserve.ts` et `waterProductionPerTick`), au lieu de
`food > 0` et `served ≥ pop`. Afficher dans le détail de la résidence et dans
`plan` le besoin marginal (1 nourriture, 1 eau, 1 bras). C reste écarté : la
construction n'est pas le problème, l'admission l'est.

**Conséquences gameplay.** La maison redevient un choix : elle ne produit un
colon que si l'infrastructure suit. Le palier mesuré disparaît (la colonie
reste à 10 et attend une ferme/un puits, ce qui est lisible). La croissance
ralentit d'un à deux ticks par colon ; l'âge 2 reste atteignable. Risque :
l'admission sur capacité rend l'ouverture encore plus statique si le joueur ne
construit pas — c'est pourquoi B (l'avertissement) doit être livré avec.

**Validations nécessaires.** Décision propriétaire ; puis rejouer la sonde
« première maison » et une ligne de référence : attendu = aucun palier, aucune
admission non finançable, âge 2 toujours atteignable. Bench self-play
obligatoire avant de toucher `SHIPPED_TUNING` (aucun tuning n'est proposé ici).

**Décision du propriétaire — 2026-12-03 : VALIDÉE, option B « Liberté avec
protection ».** Le joueur conserve la liberté de construire des résidences, mais
la croissance démographique doit tenir compte de la capacité **réelle** de la
colonie. Le jeu doit :

- avertir lorsque les capacités alimentaires, hydriques ou humaines deviennent
  insuffisantes ;
- éviter une admission automatique qui dégrade structurellement la survie de la
  colonie ;
- distinguer la construction d'une résidence de l'admission effective de
  nouveaux habitants ;
- communiquer clairement les conditions qui empêchent ou retardent cette
  admission.

La construction ne doit pas être interdite uniquement en raison d'un manque de
ressources (l'option C du présent arbitrage est donc écartée). Cette décision
couvre à la fois l'avertissement (B) et l'admission sur capacité (E), qui
cessent d'être deux choix séparés.

**À spécifier ultérieurement** — aucune formule n'est arrêtée par cette
décision : capacité soutenable ; réserves minimales ; durée éventuelle de
stabilité requise ; comportement lorsque les capacités diminuent après une
admission ; informations présentées au joueur.

**Aucune modification du moteur n'est autorisée par cette décision seule.** Le
bench self-play et la re-mesure de la sonde « première maison » restent
préalables à toute livraison.

### D3 — Que doit représenter le jalon food30 ?

**Problème.** `food 30` est coché par la dotation initiale (60), perdu par la
seule conservation, et jamais regagné passivement. Il gate pourtant l'âge 1.

**Faits vérifiés.** §6.4 : accompli à t=0, incomplet dès t=50, encore incomplet
à t=1141 (22/30) ; re-accompli par une ferme (t=70) ou CropRotation (t=51) ;
`canAdvanceAge` suit exactement.

**Options.**
- **A — Objectif ponctuel** (statu quo) : atteindre 30 une fois, succès acquis.
- **B — Condition de stabilité** : rester ≥ 30 pendant une durée.
- **C — Indicateur permanent**, non bloquant.
- **D — Suppression.**

**Avantages / inconvénients.** A est faux au boot et ne mesure rien. B mesure ce
que l'âge prétend mesurer (une colonie qui nourrit ses gens) ; coût : un
compteur ou une lecture de la prévision existante, aucune ressource. C supprime
le seul objectif alimentaire de l'âge 1. D retire une condition qui, bien
formulée, est le cœur de la boucle.

**Recommandation.** **B, avec un horizon court (10 ticks consécutifs ≥ 30)**,
affiché comme une progression (« 30 food · 6/10 ticks »). L'horizon doit rester
sous la durée d'une saison maigre (15 ticks) pour ne pas devenir un piège de
calendrier ; 10 ticks est mesurable et lisible. Le seuil 30 ne bouge pas.

**Conséquences gameplay.** L'âge 2 arrive quelques ticks plus tard sur les
lignes qui frôlent 30 ; la condition devient une vraie question (produire plus
que le besoin + la perte) au lieu d'un héritage. Aucun nouveau système : la
prévision de réserve existe déjà.

**Validations nécessaires.** Décision propriétaire ; mesurer le tick d'âge 2 sur
`opening`, `balanced`, `age2`, `age3` ; vérifier que la saison maigre ne rend
pas le jalon impossible (le stock de la ligne de référence oscille au-dessus de
30).

### D4 — Comment communiquer le coût en eau des bâtiments ?

**Problème.** L'atelier coûte 1 eau à la pose ; ce coût n'est affiché nulle
part avant l'achat.

**Faits vérifiés.** `waterCost: 1` dans le contenu ; `paletteLabel` n'affiche
que `$`, `pl`, `st` ; `BUILDING_DETAIL.workshop` ne mentionne pas l'eau ; le
refus n'apparaît qu'au survol/clic (« not enough water »). Aucune autre
construction n'a de coût en eau.

**Options.**
- **A — Affichage exhaustif** : tous les coûts visibles avant construction.
- **B — Affichage contextuel** : coût visible, conséquences expliquées au refus.
- **C — Affichage minimal** : découverte par expérimentation.

**Avantages / inconvénients.** A est le plus honnête, coût quasi nul (une
étiquette). B est déjà partiellement en place (le refus au survol) mais arrive
trop tard. C transforme une règle simple en piège.

**Recommandation.** **A pour le prix, B pour la conséquence** : ajouter `1w` à
l'étiquette de palette quand `waterCost > 0`, et la mention dans le détail de
l'atelier ; conserver le refus contextuel existant. **Aucune règle économique
n'est touchée** : c'est une correction d'interface, pas un arbitrage.

**Conséquences gameplay.** Le joueur cesse de découvrir un coût par un refus.
Le prix de l'atelier reste 2 planches + 1 eau.

**Validations nécessaires.** Test d'étiquette (texte de palette) ; aucune
mesure d'équilibre.

### D5 — Comment traiter la saturation de la main-d'œuvre ?

**Problème.** Un colon = un poste, et la colonie qui se nourrit/s'abreuve
exactement n'a aucun bras libre. Les postes excédentaires (fermes/puits)
capturent les bras sans produire au-delà du besoin.

**Faits vérifiés.** §6.1 : identité vérifiée à 10–15 ; +1 puits à pop 10 ⇒ 0 eau
de plus ; une ferme de plus ⇒ eau −2 ; à pop 11, 6 fermes ⇒ 5 puits staffés ⇒
10 eau pour 11 colons, donc **pas d'admission** ; les populations impaires
alternent le besoin (une ferme ou un puits).

**Options.**
- **A — Conserver la règle** (statu quo).
- **B — Priorité dynamique** : affecter selon les besoins réels.
- **C — Réserve de travailleurs** : une part de population disponible.
- **D — Productivité variable** : fonctionner à rendement réduit avec moins de
  bras.
- **E — Combinaison argumentée.**

**Avantages / inconvénients.** A préserve l'arbitrage mais reste opaque. B
supprime l'arbitrage (le joueur ne choisit plus ce qui est produit). C crée une
seconde catégorie de colons (redondant avec le staffing). D ajoute une courbe
de rendement (nouvelle mécanique, nouvelle lisibilité, nouveau tuning). E peut
garder A et rendre le besoin visible + plafonner l'affectation des postes de
survie au besoin réel.

**Recommandation.** **E = A (un colon = un poste) + plafonnement des postes de
survie au besoin + affichage du besoin.**
1. `staffingDecision` n'affecte aux fermes que `ceil((pop−1)/foodPerFarm)` et
   aux puits que `ceil(pop/waterPerWell)` (mêmes lectures que la réserve
   hydrique, `waterWorkerReserve` le fait déjà) ; les postes au-delà restent
   **construits et non staffés volontairement**, donc mothballables.
2. Afficher `besoin` (fermes/puits) à côté de `workforce n/total`, et les
   postes excédentaires (T1), plus l'alerte « N postes attendent un bras »
   (T2).
B reste écarté (il retire le choix) ; C et D sont écartés faute de décision
joueur démontrable.

**Conséquences gameplay.** Les bras libérés par une ferme excédentaire
deviennent disponibles pour la chaîne : c'est un **changement d'équilibre**, pas
un correctif. Mesuré : à pop 10, plafonner libère 0 bras (5 fermes/5 puits =
besoin exact) ; à pop 12 avec 7 puits, 1 bras. À pop 22 (ligne `age3`),
10 fermes + 11 puits + 1 camp saturent déjà les 22 bras : une carrière ne reçoit
un bras qu'après repos de fermes. Le gain réel est de rendre le sur-effectif
**visible et intentionnel**, pas de donner des bras gratuits. Risque : la chaîne s'ouvre plus tôt ; D2/D7 devront
être re-mesurés.

**Validations nécessaires.** Décision propriétaire (changement de règle) ; bench
self-play 183 parties avant/après ; vérifier que la carrière et l'entrepôt
restent payables ; vérifier qu'aucune ligne de référence ne régresse.

### D6 — Quelle fonction donner à l'Âge II ?

**Problème.** L'âge 2 n'ajoute aucun bâtiment, aucune ressource, aucun système :
seulement 3 technologies (150 $) et 2 jalons.

**Faits vérifiés.** §6.7 : âge 2 en t=51 ; `requiredAge` absent ; nouvelles
mécaniques seulement en âge 3 (outils, niveau 3) ; technos d'âge 2 :
irrigation, deepMining, wheelbarrow.

**Options.**
- **A — Âge technologique** (améliorer l'existant).
- **B — Âge d'expansion** (nouveaux bâtiments).
- **C — Âge industriel** (rendre la chaîne accessible).
- **D — Âge de spécialisation.**
- **E — Progression mixte.**

**Avantages / inconvénients.** B et D ajoutent du contenu sans décision
démontrable (règle 8/25). C est déjà partiellement vrai : les trois technos
d'âge 2 touchent la chaîne (rendement ferme, pierre, logistique). A est honnête
et ne ment pas au joueur si c'est dit.

**Recommandation.** **A, explicitement assumé et nommé dans le panneau**
(« Age of Expansion — technologies only »), et **C seulement si le propriétaire
veut du contenu** : dans ce cas, la plus petite preuve utile n'est pas un
bâtiment neuf mais une techno qui lève la contrainte mesurée (le bois du camp
voisin, la pollution, ou les bras). Ne pas ajouter de bâtiment sans test de
décision réussi.

**Conséquences gameplay.** Aucune pour A. Pour C, le risque est d'ajouter une
mécanique que le joueur n'utilise pas (comme `wellShafts`, retiré).

**Validations nécessaires.** Décision propriétaire sur l'intention ; test humain
de l'âge 2 (le joueur doit pouvoir dire ce que l'âge lui a apporté).

### D7 — Quelle économie pour le début de partie ?

**Problème.** Le seul achat rentable est l'atelier vide ; chaque colon coûte
1/tick ; il n'existe aucun puits pour les ressources ; l'impasse à 0/tick est
muette.

**Faits vérifiés.** §6.5 : ouverture +1 ; atelier vide +2 ; ferme/puits/camp/
parc/carrière −1 ; résidence 0 ; +1 colon −1 ; foule à partir de 11 ; capacité
soutenable 9 ; 6 pièces/net 0 sans alerte.

**Options.**
- **A — Économie contemplative** (équilibre facile).
- **B — Économie de gestion** (conséquences visibles).
- **C — Économie de spécialisation.**
- **D — Économie progressive** (simple au début, profonde ensuite).

**Avantages / inconvénients.** A colle à l'ouverture mais laisse le jeu sans
tension. B est déjà partiellement le cas (entretien, foule, taxes) mais illisible
et dominé par un achat. C demande des chaînes et des prix régionaux (hors MVP).
D utilise ce qui existe : marge en âge 1, profondeur par les matériaux et le
débit ensuite.

**Recommandation.** **D.** Conserver la marge d'ouverture (+1/tick) et faire
venir la profondeur des flux réels (planches, pierre, outils, taxe de qualité)
plutôt que d'ajouter des dépenses. Deux corrections accompagnent D : le
commerce de présence (D8) et le silence à 0/tick (T4). Aucun nouveau puits
d'argent n'est proposé.

**Conséquences gameplay.** L'ouverture reste contemplative ; les âges 2–3
deviennent économiquement différents (matériaux). Risque : sans sink, la
trésorerie s'accumule encore (1 241 pièces à t=1141 en passif) ; c'est un
problème de fin de partie, hors périmètre.

**Validations nécessaires.** Décision propriétaire ; bench de l'ouverture si D8
bouge ; vérifier que la chaîne matérielle reste finançable.

### D8 — Le commerce doit-il dépendre du staffing ?

**Problème.** Un atelier connecté rapporte 2/tick même vide, et la production de
planches dépend, elle, du staffing et du bois.

**Faits vérifiés.** Ouverture : 2 ateliers vides ⇒ +4/tick, soit tout le
bénéfice de l'ouverture (taxes 10 + commerce 4 − entretien 13 = +1). 3 ateliers
⇒ +6. Le seul terme couplé est `+1/planche produite`. Rendre le plancher
dépendant du staffing ferait tomber l'ouverture à **−3/tick** (10 + 0 − 13),
cohérent avec le −2/tick historique mesuré sur l'ouverture D2 à 2 ateliers.

**Options.**
- **A — Conserver le commerce de présence et de connexion.**
- **B — Le rendre dépendant du staffing.**
- **C — Distinguer revenu de base et bonus de production** (déjà le cas).
- **D — Autre règle justifiée.**

**Avantages / inconvénients.** A garde l'ouverture jouable et l'atelier comme
moteur ; il rend le travail optionnel. B rend le travail obligatoire mais gèle
l'ouverture sans re-calibrage. C est déjà implémenté et ne change rien. D
n'apporte pas de meilleure règle mesurable.

**Recommandation.** **A (statu quo), documenté** : le détail de l'atelier dit
déjà « works without workers » ; ajouter que le plancher est une **présence
commerciale**, pas une production. Si le propriétaire veut B, il faut le faire
**dans le même pas qu'un re-calibrage D2/D7** et re-mesurer l'ouverture, pas
seul.

**Conséquences gameplay.** Aucune si A. Si B : ouverture −3/tick, trésorerie
gelée, il faut re-caler les coûts (25 $ devient inatteignable) — un changement
d'équilibre majeur.

**Validations nécessaires.** Décision propriétaire ; si B, bench complet et
re-calibrage ; sinon, test de texte du détail.

### D9 — Comment rendre la chaîne industrielle accessible ?

**Problème.** La chaîne est possible mais exige une action non signalée, vide
son gisement et asphyxie la colonie.

**Faits vérifiés.** §6.6 : planches 12 → 25 → 69 ; gisement 60 vidé en ~30
ticks ; pollution 39, admission fermée dans 37 ticks ; camp sans gisement à
t=43 ; food 33 → 7 ; 4 fermes au repos = famine, 2 = pierre.

**Options.**
- **A — Conserver et mieux expliquer la gestion des travailleurs.**
- **B — Revoir les priorités de staffing.**
- **C — Améliorer la disponibilité du bois.**
- **D — Rendre certaines productions moins coûteuses en main-d'œuvre.**
- **E — Progression technologique qui facilite l'industrie.**

**Avantages / inconvénients.** B retire l'arbitrage. C déplace le problème (le
bois n'est pas rare, les bras le sont). D est un changement d'équilibre sans
preuve. E est déjà partiellement vrai (irrigation, wheelbarrow) mais n'enseigne
rien. A est le seul qui ne change pas la loi et s'attaque à la cause mesurée :
l'absence de signal et le dosage.

**Recommandation.** **A + les corrections T1/T2** (besoin en bras affiché,
« aucun bois n'entre », « N postes attendent un bras »), plus **D10** pour le
second gisement. Ne pas toucher aux rendements ni aux priorités dans ce pas.
« Techniquement possible » ne veut pas dire « accessible » : c'est précisément
ce que T1/T2 corrigent.

**Conséquences gameplay.** La chaîne reste aussi difficile, mais le joueur peut
voir pourquoi elle s'arrête. Aucune ressource ni bâtiment ajouté.

**Validations nécessaires.** Mesurer la chaîne sur une ouverture fraîche avec
les alertes : le joueur doit pouvoir nommer le bras manquant et le bois manquant
sans ouvrir l'inspecteur ; test humain.

### D10 — Quelle fonction pour le centre et le bois initial ?

**Problème.** Le centre ne produit aucun bois sur la carte livrée, et son détail
annonce « +1 Wood/tick ».

**Faits vérifiés.** Centre en (23,23) ; gisements (4,4) 60 et (18,6) 40 ; le
filet n'ajoute une source que sur un gisement **orthogonalement adjacent**
(`extractAdjacent`) ; 300 ticks ⇒ `wood 0`, gisements 100/100 intacts ; aucune
alerte sans camp.

**Options.**
- **A — Déplacer le centre près d'un gisement.**
- **B — Modifier la portée d'extraction.**
- **C — Fournir une réserve initiale de bois.**
- **D — Clarifier la fonction du centre.**
- **E — Conserver si c'est intentionnel.**

**Avantages / inconvénients.** A et B changent la carte ou la loi et invalidént
le bench 183 parties. C ajoute une ressource gratuite sans preuve (les planches
de départ suffisent à payer camp et atelier). D ne change aucune règle et
corrige un mensonge. E est défendable (le centre est un filet anti-softlock
alimentaire, pas un producteur de bois).

**Recommandation.** **D + E** : corriger le détail (« collects 1 wood/tick from
an orthogonally adjacent deposit ») et afficher sur l'inspecteur du centre
« aucun gisement adjacent » (la projection forestière existe déjà). Ne pas
déplacer le centre ni ajouter de réserve sans mesure ; si le propriétaire veut
que le filet morde, c'est un changement de **carte** (précédent Step104) à
mesurer sur les 183 parties.

**Conséquences gameplay.** Aucune règle ; le joueur cesse de croire à une
production inexistante.

**Validations nécessaires.** Test de texte ; si carte modifiée, bench complet.

### D11 — Quel comportement pour la progression des âges ?

**Problème.** `advanceAge` n'est pas borné : l'âge 4 est accepté, nommé
« Age 4 », sans jalon ni contenu.

**Faits vérifiés.** `applyAdvanceAge` fait `state.age += 1` ; `AGE_NAMES[4]`
absent ; `canAdvanceAge` exige `milestones.length > 0`, donc faux en âge 4 ;
`requiredAge` n'est renseigné sur aucun bâtiment (champ lu par `placement.ts`,
`controlsPanel.ts`, `boot.ts`, jamais écrit) ; seul le niveau 3 des maisons
exige l'âge 3.

**Options.**
- **A — Borner strictement la progression aux âges existants.**
- **B — Définir un âge supplémentaire seulement si le contenu le justifie.**
- **C — Supprimer toute possibilité de dépassement.**

**Avantages / inconvénients.** A et C sont la même correction technique (refus
`ageMaxReached`, plus de nom inventé) et ne changent pas le design. B est une
décision de contenu qui n'a pas de justification mesurée aujourd'hui.

**Recommandation.** **A/C comme correction technique (T8)** — refuser
`advanceAge` quand l'âge courant n'a pas de jalons définis, et ne jamais
afficher un âge sans nom. **Décision de design séparée** : aucun âge 4 tant
qu'aucun contenu ne le justifie. Sur `requiredAge` (T9), deux choix seulement :
le renseigner (mais cela verrouille des bâtiments existants et change
l'ouverture) ou retirer le mécanisme mort ; recommander de **retirer** le
mécanisme tant qu'aucun bâtiment n'est verrouillé, et de le réintroduire avec
le contenu qui le justifie.

**Conséquences gameplay.** Le clic en âge 3 cesse de produire un âge fantôme.
Aucun contenu retiré (il n'y en a pas).

**Validations nécessaires.** Test de commande (`advanceAge` refusé en âge 3) ;
chargement d'une sauvegarde en âge 3 ; test d'affichage du nom.

## 9. Tableau de synthèse des arbitrages

Statut de chaque ligne au terme de l'audit : **NEEDS OWNER DECISION**. Les
décisions ultérieures du propriétaire sont datées dans la colonne Statut et
détaillées dans la section de l'arbitrage concernée (D2 : validée le
2026-12-03).

| ID | Sujet | Constat vérifié | Recommandation | Alternative | Conséquence gameplay | Validation nécessaire | Statut |
| --- | --- | --- | --- | --- | --- | --- | --- |
| D1 | Intention du début | passif = blocage (food 22/30 à t=1141), maison = palier muet, âge 2 en t=51 | B + ordre suggéré par le panneau | A seul ; C ; D | aucune règle ; direction lisible | décision + test humain | NEEDS OWNER DECISION |
| D2 | Première maison | pop 11 ⇒ food 1 / eau 0 / 472 pièces, CRITICAL permanent | B + admission sur capacité soutenable | D (arrivée différée) ; C | croissance délibérée, fin du palier | spécification + sonde + ligne de référence + bench | **VALIDÉE — B** (propriétaire, 2026-12-03) ; spécification à écrire |
| D3 | food30 | coché à 60 au boot, perdu t≈50, jamais regagné | B, stabilité 10 ticks | A (statu quo) ; C | âge 2 un peu plus tard, condition honnête | décision + tick d'âge 2 sur 4 lignes | NEEDS OWNER DECISION |
| D4 | Coût en eau | 1 eau à la pose, invisible avant l'achat | A (prix affiché) + B (refus contextuel) | C | aucune règle | test d'étiquette | NEEDS OWNER DECISION |
| D5 | Saturation | `f+w=N`, +1 puits = 0 eau, ferme = −2 eau | A + plafond au besoin + T1/T2 | A + T seulement ; B ; D | équilibre modifié, sur-effectif visible | décision + bench 183 | NEEDS OWNER DECISION |
| D6 | Âge II | aucun bâtiment/ressource/système ; 3 technos | A assumé et nommé | C si contenu justifié | aucune ; risque d'âge vide | décision + test humain | NEEDS OWNER DECISION |
| D7 | Économie | +1 ouverture, atelier vide +2, colon −1, 0/tick muet | D (progressive) + T4 | A ; B | marge au début, profondeur par les flux | décision + bench si D8 | NEEDS OWNER DECISION |
| D8 | Commerce/staffing | 2 ateliers vides = +4/tick ; staffing ⇒ −3/tick | A (statu quo documenté) | B avec re-calibrage | B gèle l'ouverture | décision ; bench complet si B | NEEDS OWNER DECISION |
| D9 | Chaîne accessible | planches 69 mais gisement vidé, pollution 39, food 7 | A + T1/T2 + D10 | B ; C ; D ; E | difficulté inchangée, cause visible | décision + test humain | NEEDS OWNER DECISION |
| D10 | Centre et bois | 0 bois en 300 ticks, détail mensonger | D + E (clarifier, garder la loi) | A ; B ; C | aucune règle ; carte inchangée | test de texte ; bench si carte | NEEDS OWNER DECISION |
| D11 | Âges | âge 4 accepté et affiché ; `requiredAge` mort | A/C (borner) + retirer `requiredAge` | B (âge 4 avec contenu) | plus d'âge fantôme | test de commande | NEEDS OWNER DECISION |

## 10. Corrections techniques indépendantes

Ces corrections ne changent **aucune règle**. Elles peuvent être livrées sans
attendre les arbitrages, à condition de ne pas modifier silencieusement
l'équilibre.

| ID | Correction | Nature | Ce que ça change | Risque |
| --- | --- | --- | --- | --- |
| T1 | Afficher le **besoin** en fermes/puits et les postes excédentaires à côté de `workforce n/total` | UX | le sur-effectif devient lisible | aucun |
| T2 | Alertes info : « aucun bois n'entre » (atelier debout, ni camp staffé ni stock) et « N postes attendent un bras » | UX (information) | la chaîne muette parle | risque de bruit si mal seuillé |
| T3 | Afficher `1w` dans l'étiquette de l'atelier et dans son détail | UX | le coût en eau est visible avant l'achat | aucun |
| T4 | Alerter quand le net est **exactement 0** et la trésorerie sous le plus petit achat | bug/UX | l'impasse mesurée (6 pièces, net 0) parle | aucun |
| T5 | Rendre la **couverture** autoritaire et ne plus afficher « pression normale » quand un colon n'est pas servi | UX | `pressure 0` cesse de contredire `91 %` | aucun |
| T6 | Afficher dans le détail de la résidence le besoin marginal (1 food, 1 eau, 1 bras) et la capacité du `plan` | UX | la première maison devient une décision | aucun |
| T7 | Afficher l'état **live** de food30 (« accompli / à risque / incomplet ») au lieu d'un basculement silencieux | UX (ou D3) | le jalon ne ment plus | aucun |
| T8 | Borner `state.age` aux âges définis (`ageMaxReached`) et ne jamais nommer un âge sans nom | bug | plus d'« Age 4 » | sauvegardes en âge 4 invalides (à refuser ou migrer) |
| T9 | `requiredAge` : le renseigner ou retirer le mécanisme (lu par 3 surfaces, écrit par aucune) | bug/cohérence | plus de code mort | si renseigné, verrouille des bâtiments existants |
| T10 | Détail du centre : « +1 bois/tick depuis un gisement orthogonalement adjacent » + « aucun gisement adjacent » dans l'inspecteur | doc/UX | le centre cesse de mentir | aucun |
| T11 | `plan` ne remplit pas la pierre : l'entrepôt est refusé (`insufficientStone`) alors que le plan est censé ignorer l'accessibilité | bug d'outil (harnais) | le plan peut chiffrer l'entrepôt | aucun sur le jeu |
| T12 | Les boutons de recherche n'affichent que le nom et le prix, sans effet ni infobulle | UX | le joueur sait ce qu'il achète | aucun |
| T13 | « stock 1 → 2 ticks » affiché 200 ticks de suite sans que rien ne se vide (net fractionnaire) | bug/UX | la prévision cesse de clignoter | aucun |

## 11. Risques et conséquences

1. **D5 est un changement d'équilibre, pas un correctif.** Plafonner les postes
   de survie libère des bras ; la chaîne peut s'ouvrir plus tôt. Sans bench
   183 parties, la recommandation ne doit pas être livrée.
2. **D2 change l'admission**, donc le rythme de toute la progression. Il doit
   être mesuré sur les quatre lignes de référence avant d'être retenu.
3. **D8 (B) gèle l'ouverture** (−3/tick) : à ne jamais livrer seul.
4. **D10 (A/B/C) touche la carte ou la loi** et invalide les journaux de bench ;
   la clarification (D) est sans risque.
5. **T8** peut invalider une sauvegarde en âge 4 (aucune sauvegarde livrée
   n'est dans cet état, mais un joueur peut en avoir une).
6. **Aucun test humain n'a été mené.** Les mesures prouvent des états, pas la
   compréhension d'un joueur. Les recommandations qui parlent de lisibilité
   (D1, D2, D9) exigent un test de joueur.
7. **Le Step139 et le commit `94cbff2` sont absents** : aucune comparaison avec
   l'audit demandé n'est possible, et aucune conclusion n'est tirée de leur
   contenu supposé.

## 12. Questions nécessitant une validation humaine

- **Q1.** D1 : B (objectifs doux + ordre suggéré) est-il la bonne intention, ou
  le propriétaire veut-il A pur (et alors accepter que l'état passif bloque) ?
- **Q2.** D5 : le propriétaire accepte-t-il un **changement d'équilibre**
  (plafond au besoin) après bench, ou veut-il seulement T1/T2 ?
- **Q3.** D8 : le commerce de présence reste-t-il, ou faut-il le coupler au
  staffing avec un re-calibrage D2/D7 ?
- **Q4.** D6 : l'âge 2 est-il officiellement un âge technologique, ou doit-il
  ouvrir du contenu — et lequel, avec quel test de décision ?
- **Q5.** D10 : la carte livrée doit-elle être modifiée (centre adjacent), ou le
  filet du centre reste-t-il décoratif et documenté ?
- **Q6.** D3 : quel horizon de stabilité pour food30 (10 ticks ? une saison ?).

## 13. Recommandations finales

- **Garder** l'identité contemplative : aucune pression artificielle, aucun
  tutoriel, aucun nouveau système (D1 = B, D6 = A, D7 = D).
- **Rendre visible avant de changer** : T1–T13 corrigent les mensonges mesurés
  (postes vides, coût en eau, net 0, pression, food30, âge 4, centre, technos)
  sans toucher une règle.
- **Deux seuls changements de règle méritent un bench** : l'admission sur
  capacité (D2) et le plafond des postes de survie (D5). Les deux répondent aux
  deux défauts prioritaires du brief — la première maison et la saturation —
  et aucun des deux n'est un simple tooltip. **D2 est validée** (2026-12-03) :
  elle attend sa spécification et son bench, plus une décision ; D5 reste en
  attente.
- **Ne pas toucher** au commerce de présence (D8) ni aux rendements (D9) sans
  re-calibrage complet : l'ouverture mesurée en dépend.
- **Ne pas ajouter** de bâtiment, ressource ou mécanique pour remplir l'âge 2
  (D6) ni pour animer le centre (D10).

## 14. État du working tree après intervention

| Fichier | État |
| --- | --- |
| `docs/roadmap/Step140-opening-design-arbitrations.md` | **créé** (ce document), non commité |
| `docs/roadmap/Step140-gameplay-bilan-confrontation.md` | créé plus tôt dans la session, non commité |
| `docs/roadmap/README.md` | **modifié** : ligne d'index Step140 |
| `src/`, `tests/`, `tools/`, `e2e/`, `playwright.config.ts` | **inchangés** (`git diff --stat` vide) |
| `agy-login.html` | non suivi, **non touché** |
| Commit / push / reset / changement de branche | **aucun** |

Limites déclarées : aucun test applicatif, aucun build, aucun navigateur n'a
été lancé (étape documentaire, aucune ligne de `src/` modifiée). Les mesures
sont celles du harnais, reproductibles par les commandes citées ; les scripts
temporaires sont dans `/tmp/nova140bis/` et ne font pas partie du dépôt.

**RESULT.** Dossier Step140 complet : sept constats du 18 novembre confrontés
au HEAD (1 confirmé tel quel, 1 confirmé en substance, 4 partiels), sept
vérifications empiriques 3.1–3.7 mesurées, onze arbitrages D1–D11 argumentés,
laissés en **NEEDS OWNER DECISION** à la livraison et dont **D2 est validée**
par le propriétaire le 2026-12-03 (option B « Liberté avec protection »),
treize corrections techniques classées et isolées des décisions de gameplay.
Aucun code de jeu, aucun test, aucun outil, aucun scénario, aucune sauvegarde,
aucun équilibrage n'a été modifié.
