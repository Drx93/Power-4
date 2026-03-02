# Puissance 4 3D

Un jeu de **Puissance 4** en 3D, jouable dans le navigateur, réalisé avec des technologies web de base.

---

## C'est quoi le Puissance 4 ?

Le Puissance 4 est un jeu de société à deux joueurs. Le but est simple : **aligner 4 jetons de sa couleur** avant l'adversaire, que ce soit horizontalement, verticalement ou en diagonale.

Les joueurs jouent chacun leur tour en laissant tomber un jeton dans l'une des 7 colonnes d'une grille de 6 lignes.

---

## Ce que fait ce projet

- Affiche une grille de jeu en **3D** dans le navigateur grâce à la bibliothèque **Three.js**
- Gère les tours de jeu entre **Joueur 1 (rouge)** et **Joueur 2 (jaune)**
- Détecte automatiquement la **victoire** (horizontale, verticale, diagonale) et le **match nul**
- Permet de **faire pivoter le plateau** en maintenant le clic + en déplaçant la souris
- Les jetons **tombent avec une animation** dans la colonne choisie

---

## Comment jouer ?

1. Ouvre `index.html` dans ton navigateur
2. **Clique sur une colonne** (ou utilise les boutons numérotés en bas) pour poser ton jeton
3. Fais **glisser la souris** (clic maintenu) sur le plateau pour le faire pivoter en 3D
4. Le bouton **⟳ Vue** remet le plateau à son angle de départ
5. Le bouton **🔄 Rejouer** relance une nouvelle partie

---

## Fichiers du projet

| Fichier | Rôle |
|---|---|
| `index.html` | Structure de la page (les éléments HTML) |
| `style.css` | Apparence visuelle (couleurs, mise en page) |
| `game.js` | Logique du jeu + rendu 3D |

---

## Technologies utilisées

- **HTML5** — structure de la page
- **CSS3** — style et animations d'interface
- **JavaScript (Vanilla)** — logique du jeu
- **[Three.js r128](https://threejs.org/)** — rendu 3D dans le navigateur (chargé via CDN)

---

## Auteur

Projet réalisé dans le cadre d'un apprentissage du développement web.
