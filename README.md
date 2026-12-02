# SAMA-TRADE · Dijkstra et Bellman-Ford sur le réseau routier du Sénégal

Projet du module **Algorithme et complexité** (M1) : *Algorithme de Dijkstra et de Bellman-Ford*.
Le cours et les exercices du sujet se font au tableau ; cette application est le **cas réel** : un camion,
une commande, de vraies routes, et les deux algorithmes animés pas à pas.

## Lancer l'application

```bash
npm install
npm run dev        # développement : http://localhost:5173
npm run build && npm run preview   # version de démonstration, en local, sans dépendre d'un hébergement
npm test           # 25 tests
```

Sans internet, la carte reste lisible : le contour du Sénégal et des pays voisins est embarqué dans l'application
(`src/data/basemap.json`, Natural Earth, domaine public). Les tuiles OpenStreetMap s'affichent par-dessus quand le réseau répond.

## Les trois écrans

| Écran | Rôle |
| --- | --- |
| **Carte opérationnelle** (`/`) | La commande CMD-2026-0142 (9,5 t de riz, port de Dakar → Kaolack), 3 itinéraires (Yen), perturbations, navigation avec recalcul à chaque ville. |
| **Voir l'algorithme** (`/algorithme`) | Dijkstra et Bellman-Ford rejoués pas à pas sur la carte : cadenas sur les sommets définitifs, relâchements qui parcourent les routes, tas binaire dessiné, tableau d[u] / π[u], vue graphe, compteurs comparés aux bornes. |
| **Complexité** (`/complexite`) | Banc d'essai : Dijkstra avec tas, Dijkstra avec tableau, Bellman-Ford, sur graphes clairsemés, denses et le pire cas du tas. Opérations comptées, pas millisecondes. |

## Scénario de démonstration

1. **Acte 1 · L'aller** (touche `1`). Dakar → Kaolack, poids positifs. On lance Dijkstra (`Espace`) : la vague part de Dakar, chaque ville extraite reçoit un cadenas. Touche `G` : la carte se redresse en graphe, comme au tableau.
2. **Acte 3 · Le retour** (touche `3`). Le camion rentre à vide. Baol Agro (fictif) paie pour transporter de l'arachide **de Diourbel vers Fatick** : dans ce sens seulement, le poids de l'arc devient transport − recette.
   - Recette ≤ 35 100 FCFA : les deux algorithmes sont d'accord (112 568 FCFA).
   - Recette entre 35 101 et 47 736 FCFA (par défaut 42 000) : **Dijkstra se trompe**. Il fige Fatick à 23 400 avant d'examiner l'arc Diourbel → Fatick qui donnerait 16 500. Touche `E` : l'instant exact de l'erreur. Bellman-Ford (`B`) trouve 105 668 FCFA par Diourbel.
   - Recette ≥ 47 737 FCFA (> 2 × 23 868, un aller-retour Diourbel ⇄ Fatick) : **cycle négatif**, détecté par la passe de contrôle et dessiné sur la carte.
3. **Complexité** : clairsemé (le tas gagne largement), dense aléatoire (le tas gagne encore : E log V est un pire cas), pire cas du tas (le tableau O(V²) passe devant).

Les seuils ne sont pas saisis à la main : l'application les retrouve par recherche sur les données, et des tests les vérifient.

### Raccourcis clavier (écran « Voir l'algorithme »)

| Touche | Action |
| --- | --- |
| `Espace` | lecture / pause |
| `→` / `←` | pas suivant / précédent ; avec `Maj`, étape clé suivante / précédente |
| `Origine` / `Fin` | début / fin de l'exécution |
| `D` / `B` | Dijkstra / Bellman-Ford |
| `1` / `3` | acte 1 / acte 3 |
| `G` | vue graphe ↔ carte |
| `E` | (acte 3) aller à l'erreur de Dijkstra |

## Choix techniques

- `src/lib/dijkstra.ts` : tas binaire écrit à la main, Dijkstra avec suppression paresseuse (on réinsère au lieu de diminuer la clé ; les entrées périmées sont ignorées à l'extraction), Yen pour les k plus courts chemins. Égalités tranchées par l'identifiant du sommet : chaque exécution est identique.
- `src/lib/trace.ts` : versions **tracées** de Dijkstra et Bellman-Ford. Chaque opération est enregistrée avec un instantané de l'état. L'animation ne calcule rien : elle relit la trace, d'où lecture, retour arrière et pas à pas toujours cohérents.
- `src/lib/routing.ts` : graphe **orienté** construit depuis les routes ; chaque sens a son propre poids (le fret ne baisse qu'un sens). Une route fermée est retirée du graphe, jamais affectée d'un poids arbitraire.
- `src/lib/bench.ts` : générateur de graphes à graine fixe et versions instrumentées des trois algorithmes.
- `src/test/` : graphes A et B du sujet (traces identiques au tableau), fret retour et seuils, multigraphe, impasse en navigation, banc.

## Données

Villes, routes et tracés réels (OpenStreetMap). Entreprises, véhicules, tarifs et commandes sont **fictifs**.
Gasoil de référence : 755 FCFA/L (Primature, 15 août 2026).
