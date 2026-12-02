# SAMA-TRADE · Dijkstra et Bellman-Ford sur le réseau routier du Sénégal

Projet du module **Algorithme et complexité** (M1) : *Algorithme de Dijkstra et de Bellman-Ford*.
Le cours et les exercices du sujet se font au tableau ; cette application est le **cas réel** : un camion,
une commande, de vraies routes, et les deux algorithmes animés pas à pas.

## Lancer l'application

```bash
npm install
npm run dev        # développement : http://localhost:5173
npm run build && npm run preview   # version de démonstration, en local, sans dépendre d'un hébergement
npm test           # 31 tests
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

Un seul voyage, raconté en trois actes (écran « Voir l'algorithme »).

1. **Acte 1 · L'aller** (touche `1`). Dakar → Kaolack au moindre coût. Dès Dakar, deux sorties : la RN1 gratuite par Rufisque ou l'autoroute à péage. Dijkstra (`Espace`) part de Dakar ; chaque ville extraite reçoit un cadenas. Résultat : 104 900 FCFA par les nationales puis la nouvelle autoroute Mbour–Fatick–Kaolack. Touche `G` : la carte se redresse en graphe, comme au tableau. À la fin, on remonte les π de Kaolack vers Dakar, un arc à la fois : le chemin retenu se dessine en bleu, la caméra zoome dessus et le reste de l'arbre s'estompe. En acte 3 (zone 2), le chemin rendu par Dijkstra apparaît en orange avec l'écart trouvé par Bellman-Ford.
2. **Acte 2 · L'imprévu** (touche `2`). Critère durée : le plan le plus rapide prend les autoroutes (départ 06 h 30, arrivée prévue 09 h 26). À 08 h 20, un accident bloque l'autoroute entre Fatick et Kaolack jusqu'à 11 h 00 (touche `A` pour y aller directement). Pas de demi-tour : à Fatick, Dijkstra est relancé, animé, avec arrêt anticipé dès que Kaolack est extrait. L'autoroute bloquée pèse attente + trajet. Nouveau plan par la N1 : arrivée 09 h 56. Un camion fantôme garde l'ancien plan et arrive à 11 h 29 : **1 h 33 gagnées**.
3. **Acte 3 · Le retour** (touche `3`). Le camion rentre à vide. Baol Agro (fictif) paie pour transporter de l'arachide **de Diourbel vers Fatick** : dans ce sens seulement, le poids de l'arc devient transport − recette.
   - Recette ≤ 36 404 FCFA : les deux algorithmes sont d'accord (104 900 FCFA).
   - Recette entre 36 405 et 47 736 FCFA (par défaut 42 000) : **Dijkstra se trompe**. Il fige Fatick à 22 096 avant d'examiner l'arc Diourbel → Fatick qui donnerait 16 500. Touche `E` : l'instant exact de l'erreur. Bellman-Ford (`B`) trouve 99 304 FCFA par Diourbel.
   - Recette ≥ 47 737 FCFA (> 2 × 23 868, un aller-retour Diourbel ⇄ Fatick) : **cycle négatif**, détecté par la passe de contrôle et dessiné sur la carte.
4. **Complexité** : clairsemé (le tas gagne largement), dense aléatoire (le tas gagne encore : E log V est un pire cas), pire cas du tas (le tableau O(V²) passe devant).

Tous ces chiffres sont vérifiés par les tests (`src/test/trace.test.ts`, `src/test/journey.test.ts`). Les seuils de l'acte 3 sont retrouvés par recherche sur les données, pas saisis à la main.

## Réseau 2026

13 villes et 22 routes. Entre deux mêmes villes, il peut y avoir deux routes (autoroute à péage et nationale gratuite) : le graphe est un **multigraphe**, et chaque algorithme identifie une route par son identifiant, jamais par ses deux villes.

| Liaison | Autoroute | Nationale |
| --- | --- | --- |
| Dakar – Diamniadio | Autoroute de l'Avenir | N1 par Rufisque |
| Diamniadio – Mbour | Autoroute AIBD–Mbour | N1 par Sindia |
| Mbour – Fatick – Kaolack | Autoroute Mbour–Fatick–Kaolack (inaugurée le 22 août 2026, 100 km) | N1 |
| Thiès – Diourbel – Touba | Autoroute Ila Touba (113 km) | N3 |

Les tracés des routes ajoutées sont **schématiques** (ils suivent la route parallèle) et leurs km, minutes et péages sont des estimations documentées dans `src/data/network.ts`. Pour les remplacer par les tracés réels, depuis une machine connectée : `node scripts/fetch-geometries.mjs`, puis reporter les km et minutes affichés dans `network.ts`.

### Raccourcis clavier (écran « Voir l'algorithme »)

| Touche | Action |
| --- | --- |
| `Espace` | lecture / pause |
| `→` / `←` | pas suivant / précédent ; avec `Maj`, étape clé suivante / précédente |
| `Origine` / `Fin` | début / fin de l'exécution |
| `D` / `B` | Dijkstra / Bellman-Ford |
| `1` / `2` / `3` | acte 1 / acte 2 / acte 3 |
| `A` | (acte 2) avancer l'horloge juste avant l'alerte |
| `G` | vue graphe ↔ carte |
| `F` | plein écran (masque la barre latérale, la carte prend la place) |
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
