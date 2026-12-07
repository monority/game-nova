# Step156 — L'alerte de personnel (2026-12-07)

**Statut : LOT B LIVRÉ — un poste opérationnel sans ouvrier est nommé, avec les
deux remèdes mesurés ; aucune règle de jeu n'a bougé.** Les correctifs de la
vérification (pluriel, e2e) sont dans `Step157-verification-fixes.md` et le lot
C (bilan de fin d'âge) dans `Step158-age-bilan.md` ; le lot D (décision owner)
reste ouvert.

## 1. Ce qui change

`workforceAlert` ne parlait que d'un défaut de route. Step057 F5 avait
volontairement laissé la pénurie de main-d'œuvre hors du flux : c'était du bruit
permanent sur une colonie qui a plus de postes que de colons. Le plan de l'âge 1
a rouvert la question, parce que le piège de référence est exactement là — on
construit une ferme et un camp, et le camp ne reçoit jamais de main sans qu'aucune
ligne ne dise pourquoi.

La règle s'appelle maintenant `workforceAlerts` et rend deux lignes séparées,
une par cause :

- **un poste opérationnel sans ouvrier** (le rejet `no-workers` de l'affectation,
  jamais une seconde lecture) :

  > `Workplaces: 1 Well without a worker — 1 hand short (a house adds one; a
  > mothballed staffed post frees one)`

  Les postes sont groupés par `displayName` du catalogue, les plus nombreux
  d'abord puis par nom — même ordre que la ligne `idle` du panneau, donc les
  deux surfaces ne se contredisent pas. Le nombre de mains manquantes est le
  total de CES postes : un atelier laissé vide faute de bois ne gonfle pas le
  compte (il a sa propre cause, déjà nommée dans l'inspection) ;
- **un poste hors route**, inchangé : `Workplaces: 1 without road access`.

La sévérité des deux lignes est `info`. Une vacance est un fait de production,
pas une urgence : `play.assess` ne la compte pas comme un avertissement, le
verdict d'une colonie saine ne bascule pas, et la rangée `idle` du panneau garde
sa couleur d'alerte. Une colonie sans habitant ne produit aucune ligne (il n'y a
pas de personnel à décrire).

## 2. Mesures

- Suite unitaire : **359 passés / 11 ignorés** (358 avant, la règle ajoute un
  test et scinde l'ancien).
- `tsc --noEmit` : 0. `eslint .` : 0. `structure` : 6/6. `audit-vacuity` :
  **0 finding** (65 fichiers, 388 déclarations).
- `check-scenarios` : **9/9**. Le scénario `labour-ceiling` (10 ouvriers pour
  11 postes) passe toujours ; les trois parcours livrés finissent toutes leurs
  postes pourvus et restent `HEALTHY` — mesuré : **11/11** à t37, **13/13** à
  t143, **16/16** à t193.
- **e2e complet : 18/20 en 1,9 min**. Les deux rouges sont antérieurs au lot et
  ne mentionnent pas la nouvelle ligne. Mesure de la vérification :
  `simulation.spec.ts:106` échouait **systématiquement** (la fixture ouvre
  l'âge 2 sans planches alors que `PLANKS_AT_AGE_2` facture ferme, puits et
  parc en planches, et `D2_PLANKS = 0`), tandis que
  `accessibility.spec.ts:36` était **intermittent** — 23/30 en
  `--repeat-each=10`, 7 échecs identiques : l'annonceur recevait
  `Granary: 1/tick ... · Water storage full`, un changement de kind légitime,
  parce que la capture précédait l'apparition de la ligne d'eau. Les deux sont
  corrigés et mesurés dans `Step157-verification-fixes.md` (e2e 20/20).
- Sonde DOM réelle (vue cockpit, 1280×720, pop 10, un puits ajouté au bord d'une
  route, deux ticks à 1×) : la ligne s'affiche
  `Workplaces: 1 Well without a worker — 1 hand short (a house adds one; a
  mothballed staffed post frees one)`, bloc de **220 px**, `scrollWidth` égal à
  `clientWidth` (aucun débordement), couleur mesurée `rgb(138, 147, 163)`
  (`--nova-muted`, sévérité `info`).

## 3. Limites

- La copie est en anglais, comme le reste du flux d'alertes ; le bandeau
  d'objectif reste la seule surface française. La traduction générale est P3.
- Aucune capture n'a été prise : le rendu a été mesuré dans le DOM (texte,
  boîte, couleur), pas revu à l'œil.
- La ligne est permanente tant qu'un poste reste vide. C'est le prix de la
  réouverture de F5 : elle nomme maintenant la cause ET les deux leviers, et
  elle est `info` pour ne pas transformer une colonie construite en avance en
  colonie en crise.
- Toujours aucun playtest humain : on ne sait pas si le joueur lit la ligne, ni
  s'il comprend « a mothballed staffed post ».

## 4. Suites proposées

1. ~~**Lot C** — bilan de fin d'âge : colons gardés, technologies, nourriture,
   tick, au moment où la porte s'ouvre.~~ **LIVRÉ 2026-12-07 (Step158)** :
   `Bilan de l'âge 1 — tick 37 · 10/10 colons gardés · 2 technologies · 100
   nourritures` sur le bandeau, la promesse du contrat de session enfin lue.
2. **Lot D** — décision owner : une deuxième voie réelle (maison niveau 2 utile
   ou hiver plus coûteux), mesurée avant/après.
3. ~~Réparer les deux e2e rouges pré-existants.~~ **LIVRÉ 2026-12-07
   (Step157)** : fixture planches, attente de l'ensemble des kinds, et un
   troisième flake d'onboarding découvert pendant la vérification.
