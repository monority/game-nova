# Step142 — L'agent joue longtemps, cinq stratégies (mesures du 2026-12-03)

Statut : **MESURE — AUCUNE MODIFICATION DE CODE**. Ce rapport enregistre ce que
l'agent headless (`tools/agent/run.mjs`) produit quand on le laisse jouer
longtemps sur plusieurs lignes, au HEAD `7fbddad`. Il couvre les lignes A–F ; le
bilan des onze sessions, avec les six lignes suivantes, est dans
[`Step142-agent-sessions-bilan.md`](Step142-agent-sessions-bilan.md). Il ne décide rien et ne
remplace pas le plan : il fournit les valeurs dont le lot 2 a besoin et les
anomalies observées.

Toutes les lignes ont été construites par `stdin` (ou en concaténant un scénario
livré), **sans créer ni modifier de scénario**. Les commandes et les sorties
citées sont celles réellement exécutées.

## 1. Les cinq lignes

| # | Stratégie | Construction de la ligne | Durée | Verdict final |
| --- | --- | --- | --- | --- |
| A | **passive** — le joueur ne fait rien | `opening.jsonl` + 6×500 ticks | 3 300 | `HEALTHY`, pop 10/10 figée |
| B | **croissance** — la ligne gagnante livrée, puis arrêt des ordres | `balanced.jsonl` + 5×500 ticks | 3 160 | `HEALTHY`, pop 16/16 figée |
| C | **progression** — la ligne livrée jusqu'à l'âge 3, puis un âge de plus | `age3.jsonl` + `advanceAge` | 1 142 | `HEALTHY`, **âge 4** |
| D | **expansion active** — huit constructions d'un coup | `balanced.jsonl` + 500 ticks + 4 résidences, 2 puits, 1 ferme, 1 parc | 3 160 | `TIGHT`, pop 20/20 |
| E | **investissement technologique** — neuf recherches tentées | `balanced.jsonl` + 2 500 ticks + 9 `researchTech` | 4 160 | `HEALTHY`, 3 techs, `canAdvanceAge=true` |
| F | **horizon long dans l'âge 4** | ligne C + 4×500 ticks + 1 `advanceAge` | 3 142 | `HEALTHY`, eau 0, âge 4 |

Toutes les lignes se terminent par `EXIT=0`, **sauf E et F** (`EXIT=1`) : c'est
attendu, elles contiennent des commandes volontairement refusées (voir §4 et
§6).

## 2. A — la colonie passive n'est jamais menacée (3 300 ticks)

```bash
{ cat tools/agent/scenarios/opening.jsonl;
  for i in 1 2 3 4 5 6; do printf '%s\n' '{"cmd":"tick","n":500}' '{"cmd":"assess"}'; done; } \
  | node tools/agent/run.mjs --quiet
```

| Tick | Population | Trésorerie | Aliment | Verdict |
| --- | --- | --- | --- | --- |
| 120 | 10/10 | 220 | 23 | `HEALTHY` |
| 800 | 10/10 | 900 | 23 | `HEALTHY` |
| 1 800 | 10/10 | 1 900 | 22 | `HEALTHY` |
| 3 300 | 10/10 | 3 400 | 22 (réserve 2,2/5, `thin`) | `HEALTHY` |

`stagnant 3300 ticks`, aucune alerte, `net +1/tick` de trésorerie, jamais
dépensée. **Fait** : sans aucune action, la colonie livrée ne meurt pas, ne
progresse pas et accumule une trésorerie linéaire et non bornée. Les jalons
restent `food30 22/30 · tech3 0/3`, `canAdvanceAge=false`.

## 3. B — la ligne de croissance plafonne, puis s'arrête (3 160 ticks)

| Tick | Population | Trésorerie | Verdict |
| --- | --- | --- | --- |
| 660 | 16/16 | 614 | `HEALTHY` |
| 1 660 | 16/16 | 1 614 | `HEALTHY` |
| 3 160 | 16/16 | 3 114 | `HEALTHY` |

`stagnant 2680 ticks`, jalons `tech3 1/3`, aliment stable 69 (prod 19, mangé
16, perdu 3). **Fait** : la ligne livrée est saine, mais elle ne se termine pas
d'elle-même — il manque deux technologies sur trois et le joueur doit les
acheter. Sans ordre, la trésorerie monte (+1/tick) et rien ne se passe.

## 4. C et F — l'âge 4, et ce qu'il devient sur 2 000 ticks

À `t=1141`, l'agent lit `age3 Age of Prosperity` avec
`milestones pending: none · canAdvanceAge=true`. Un `advanceAge` de plus donne
`t=1142 · age4 Age 4`, `verdict=HEALTHY`, `milestones pending: none
· canAdvanceAge=false`. **L'âge 4 est atteignable, sans nom propre, sans jalon,
sans contenu, et rien ne le signale.** T8 est confirmé par le jeu, pas par le
code.

Prolongé 2 000 ticks dans cet âge :

| Tick | Population | Trésorerie | Eau | Verdict |
| --- | --- | --- | --- | --- |
| 1 142 | 22/22 | 813 | 74 | `HEALTHY` |
| 1 642 | 22/22 | 1 313 | **0** | `HEALTHY` |
| 3 142 | 22/22 | 2 813 | **0** | `HEALTHY` |

Détail au `t=1841` (run séparé, `report`) : `water 0/80 (+0/tick) · coverage
100 % · pressure 3/100 normal`, `no-road 0`, `pollution 0`, aucune alerte.

Deux faits :

1. **Eau à zéro avec couverture 100 % n'est pas une incohérence de simulation** :
   11 puits produisent exactement les 22 unités que 22 habitants boivent ; le
   stock est vidé chaque tick et rien ne s'accumule. La colonie tourne sans
   réserve d'eau, avec une marge **nulle**.
2. **Cette marge nulle est invisible** : verdict `HEALTHY`, couverture 100 %,
   jauge `3/100`. Un puits fermé, un colon de plus ou une variation de
   production fait passer la couverture sous 100 % **sans préavis**. C'est un
   angle mort d'information, pas un bug de calcul — cohérent avec D2, qui exige
   d'avertir avant que la capacité ne casse.

Un second `advanceAge` depuis l'âge 4 est refusé : `{ "ok": false, "reason":
"milestonesIncomplete" }` — mais **par accident** (`AGE_MILESTONES[4]` absent),
pas par une borne terminale.

## 5. D — huit constructions d'un coup rendent la colonie fragile

Les huit constructions sont **toutes acceptées**, sans un seul refus (routes
automatiques comprises) :

```text
ok · road 7,7 · Residence at 6,7 (−0$)
ok · road 9,7 · Residence at 8,7 (−0$)
ok · road 11,7 · Residence at 10,7 (−0$)
ok · road 13,7 · Residence at 12,7 (−0$)
ok · road 15,7 · Well at 14,7 (−25$)
ok · road 17,7 · Well at 16,7 (−25$)
ok · road 19,7 · Farm at 18,7 (−0$)
ok · road 21,7 · Park at 20,7 (−25$)
```

Verdict trois cents ticks plus tard, puis stable :

```text
assess t=2660 age1 (Age of Founding) verdict=TIGHT
  pop 20/20 (headroom 0) · money 997 (net -2/tick, zero in 498)
  food 45 · prod 22 · eaten 20 · spoiled 3 · net -1/tick
  · reserve 2.2/5 ticks (thin) · water 80 +0/tick
  workforce 19/20 · no-road 0 · pollution 0 (q100, net -6)
  timeline t1660 pop20 $997 | t2160 pop20 $997 | t2660 pop20 $997
  reasons: treasury net -2/tick
```

**Fait** : construire sans planifier fait passer la colonie de `HEALTHY` à
`TIGHT` (trésorerie négative, réserve alimentaire 2,2 ticks), et l'état est
stable dans cet équilibre dégradé — il ne s'effondre pas, il ne s'améliore pas.
Le code punit l'excès de bâti par l'entretien, comme prévu ; c'est le joueur qui
n'a reçu aucun avertissement **avant** de payer.

## 6. E — les portes technologiques tiennent, mais l'âge 1 suffit à tout ouvrir

Neuf recherches tentées depuis `money 3114`, dans l'ordre du catalogue :

| Tech | Résultat |
| --- | --- |
| `cropRotation` | `alreadyResearched` |
| `wellShafts` | **`techNotAvailable`** (prototype hors catalogue) |
| `masonry` | accepté |
| `tradeRoutes` | accepté |
| `irrigation`, `deepMining`, `wheelbarrow`, `cobbledRoads`, `winterWheat` | **`techRequiresLaterAge`** |

Après quoi : `techs 3`, `milestones pending: none`, **`canAdvanceAge=true` à
l'âge 1**. Puis 1 000 ticks sans ordre : `money 3014 → 6014` (+3/tick),
`food 69 → 59`, toujours `HEALTHY`.

**Faits** : les refus sont explicites et nommés (bon point pour le contrat
d'erreur) ; deux technologies de plus suffisent à ouvrir l'âge 2 ; la
trésorerie continue de croître sans emploi. `wellShafts` confirme qu'un
identifiant hors catalogue existe encore et que le catalogue doit être figé
avant d'être étendu.

## 7. Ce que ces mesures changent pour le Step142

| Constat | Conséquence sur le plan |
| --- | --- |
| Âge 2 complet à `t=900`, âge 3 à `t=1141` (et non `t=780` / pop 17) | la référence de non-régression du lot 2 est `t=900` / `t=1141` (§2.1 et critère 1 du plan) |
| Âge 4 atteint, nommé « Age 4 », `HEALTHY` | la borne `noNextAge` (tâche 2.4) est bien le premier correctif de code, et doit être testée par rejeu de la ligne C |
| Refus d'âge 4 en `milestonesIncomplete` | la raison actuelle est **fausse** (elle parle de jalons, pas d'absence d'âge) ; la nouvelle raison doit être `noNextAge` |
| Trésorerie +1 à +3/tick sans dépense obligatoire, non bornée | le dossier d'économie (D7/D8) doit prévoir un emploi ; hors périmètre du lot 2 |
| Expansion non planifiée → `TIGHT` stable | D2 exige un avertissement **avant** la dépense ; à couvrir par les portes/panneaux des phases suivantes |
| Eau 0 avec couverture 100 %, verdict `HEALTHY` | marge nulle non signalée : un indicateur de marge est à prévoir, pas à coder au lot 2 |

## 8. Comment rejouer

```bash
# A — passif
{ cat tools/agent/scenarios/opening.jsonl; \
  for i in 1 2 3 4 5 6; do printf '%s\n' '{"cmd":"tick","n":500}' '{"cmd":"assess"}'; done; } \
  | node tools/agent/run.mjs --quiet

# C et F — âge 4 et horizon long
{ cat tools/agent/scenarios/age3.jsonl; \
  printf '%s\n' '{"cmd":"do","command":{"kind":"advanceAge"}}' \
               '{"cmd":"tick","n":1}' '{"cmd":"assess"}'; \
  for i in 1 2 3 4; do printf '%s\n' '{"cmd":"tick","n":500}' '{"cmd":"assess"}'; done; } \
  | node tools/agent/run.mjs --quiet

# D — expansion active (après balanced.jsonl + 500 ticks)
printf '%s\n' '{"cmd":"build","type":"residence","x":6,"y":7}' \
             '{"cmd":"build","type":"residence","x":8,"y":7}' \
             '{"cmd":"build","type":"well","x":14,"y":7}' \
             '{"cmd":"build","type":"park","x":20,"y":7}'
```

## 9. Limites

- Aucun test unitaire, aucun build, aucun navigateur : ces mesures portent sur
  la simulation headless, pas sur l'écran. Rien de visuel n'a été regardé.
- Les coordonnées de la ligne D sont choisies sur une carte relevée à `t=3160`
  de la ligne B ; une autre carte demanderait d'autres cellules.
- Les chiffres cités sont ceux d'un seul passage par ligne ; l'agent est
  déterministe à graine et commandes égales, mais aucune répétition n'a été
  faite pour chiffrer la variance.
