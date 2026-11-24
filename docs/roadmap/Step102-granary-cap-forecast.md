# Step102 — le grenier annonce son débordement

**Date :** 2026-11-24 · **Nature :** lisibilité, aucun réglage, aucune décision d'équilibrage ·
**Décision propriétaire :** « améliore le gameplay » (24/11), appliquée au trou F15 déjà audité.

## 1. Le problème, mesuré

Le cockpit savait dire quand la nourriture allait **manquer** (`→ N ticks`, marchée sur la loi
réelle), jamais quand elle allait **déborder**. Un colon à 172/180 avec `net +5` ne lisait donc rien
jusqu'au premier tick qui jette : la perte arrivait sans préavis, alors que la pénurie, elle, était
annoncée d'avance. C'est F15 du registre (`docs/STATE.md`) : « la seule ligne manque ».

## 2. La décision

Aucune constante, aucun plafond, aucune loi de jeu ne bouge. Le compte à rebours est **la même loi
que la projection**, marchée tick par tick dans l'ordre du pipeline — production, moisissure
(avec son report), repas, plafond — comme `foodTicksRemaining` marche la pénurie. Diviser
`(plafond − stock) / net` aurait promis une arrivée que la moisissure repousse sans cesse.

- `foodTicksToCap(state)` (`domain/storage/spoilage.ts`) : `0` = plein maintenant, `null` = ne se
  remplira jamais (le point fixe de la loi est sous le plafond, ou le stock ne progresse plus) ;
- **aucun habitant, aucun compte à rebours** : le trickle du Centre remplit bien une ouverture vide,
  mais rien n'y est perdu (Step101, `hasKeepers`) — annoncer un risque qui ne peut pas arriver
  contredirait la règle des pertes ;
- l'eau n'a ni moisissure ni repas partiel quand son stock monte : `(plafond − stock) / net` **est**
  la loi, la division suffit (calculée dans `analysis.ts`, à côté du compte à rebours de pénurie
  qui divise déjà).

Surface : une sous-ligne `full in` sous Food et sous Water, **visible seulement quand il y a un
compte à rebours** (pas de « — » permanent qui ajouterait deux lignes de bruit). Valeur : `N ticks`.
La version en ligne, ajoutée à la rangée Forecast (`stock 172 · net +5 → full in 2 ticks`), a été
**rejetée à la mesure** : la rangée passait de 36 à 54 px de haut et faisait 3–4 lignes à 1440 comme
à 1024 ; la sous-ligne tient sur une ligne et la rangée Forecast reste à 36 px.

## 3. Vérifications exécutées

| Commande / mesure | Résultat |
|---|---|
| `vitest run` | **249 passés, 1 ignoré** (38 fichiers) |
| `tsc --noEmit` | propre |
| `eslint` sur les cinq fichiers touchés | propre |
| `probe-mutations --only C4,F16` | **2 caught**, 0 problème |
| navigateur, D2 normale | aucune ligne `full in` affichée (les deux sont masquées) |
| navigateur, état authoré 172/180 · pop 1 | `full in 2 ticks` (Food) et `full in 6 ticks` (Water), une ligne chacune, 1440×900 et 1024×640, aucune erreur console |

Tests ajoutés (`tests/cockpit-forecast.test.ts`) :

- `counts down to the granary filling, before the waste starts` — un tick plus tard le compte à
  rebours vaut un de moins, et l'arrivée promise est bien le plafond (`food === foodCapacity`) ;
- `promises no fill to a granary that cannot reach its cap` — colonie qui draine, et ouverture vide
  gardée par personne : `null` dans les deux cas.

Le banc de mutations gagne `F16` (le compte à rebours n'annonce jamais le remplissage) et **C4 est
réparée** : son motif citait encore `foodLostPerTick: flows?.foodWasted ?? 0,`, texte remplacé par
`hasKeepers` au commit `fd2d3db` ; le motif n'existait plus, le banc complet aurait dit `STALE`.

## 4. Ce que ce pas ne change pas

Le plafond lui-même — 180 unités, sa conversion en ticks (F4), le vent de récolte mangé par le
plafond (F6) et le prototype SK10 — reste une décision du propriétaire. Ce pas ne fait qu'annoncer
le débordement ; il ne le supprime pas.
