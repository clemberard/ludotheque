# Ma Ludothèque

Une web app perso pour gérer sa collection de jeux de société, noter ses parties et suivre ses statistiques.
Pensée **mobile first**, installable en PWA et hébergée sur GitHub Pages, sans serveur.

👉 **App en ligne :** https://clemberard.github.io/ludotheque/

## Fonctionnalités

- **Ludothèque** : jeux et extensions, statuts (possédé, envie, vendu, donné), prêts, achats, tags et photo de la boîte.
  Recherche, filtres (« jouable à N », durée max, jamais joué, prêté) et tris.
- **Jeux vidéo** : Mario Kart, Mario Party, Overcooked… à côté des jeux de société, avec leur plateforme (Switch, PS5, PC…) et leur format (physique ou dématérialisé, ce dernier n'étant pas prêtable).
  Les DLC sont des extensions et suivent leur jeu de base. Dès qu'il y a un jeu vidéo, la ludothèque, « On joue à quoi ? », les statistiques et le bilan de l'année proposent un choix « Tout / Société / Vidéo ».
- **Liste d'envies à partager** : priorité, prix repéré et lien vers une boutique. La page « Liste d'envies » se partage en texte ou en image, pour Noël ou les anniversaires, sans rien mettre en ligne.
- **Notes** : de 1 à 5 étoiles, modifiables d'un geste depuis la fiche du jeu. Tri « Mieux notés », et le tirage fait sortir plus souvent les jeux adorés.
- **Ajout rapide** : ajout de jeux en lot, un par ligne, avec une syntaxe courte (`Azul 2-4 45' (2017) #famille`), aperçu et détection des doublons.
  Le formulaire peut aussi s'enchaîner en série (« Enregistrer et ajouter un autre »).
- **Parties** : modes compétitif, coop et équipes, scores, gagnants détectés automatiquement, durée, lieu, notes et photos compressées côté client.
  Un bouton « Rejouer » préremplit une nouvelle partie à partir d'une ancienne.
  Historique avec recherche et filtres (joueur, jeu, mode, lieu, période), gardés dans l'URL.
- **Soirées** : les parties d'un même jour au même lieu sont regroupées dans l'historique, avec un bilan (temps de jeu, roi de la soirée, jeux au programme).
- **Duel** : le classement à deux (en couple, en famille) avec le score depuis le début et sur l'année, les séries de victoires, les jeux fétiches de chacun et la réussite en coopératif ensemble.
- **Joueurs** : fiche par joueur avec ses parties, ses victoires, son taux de victoire, ses jeux préférés et un face-à-face contre chaque adversaire.
- **Statistiques** : jeux les plus joués, « la honte de l'étagère » (jeux jamais joués), coût par partie, parties par mois, heatmap calendrier, séries de semaines, records de score par jeu et défi 10×10.
  Un **bilan de l'année** résume chaque année : jeux phares, découvertes, temps forts, compagnons de jeu, achats.
- **« On joue à quoi ? »** : tirage d'un jeu selon le nombre de joueurs, le temps disponible et les tags. Le tirage favorise les jeux peu ou pas joués.
- **PWA et mode sombre** : installable sur téléphone, avec un cache hors ligne.
- **Sauvegarde** : export et import de toutes les données en un fichier JSON.
- **Export CSV** pour les tableurs (jeux, parties, scores par joueur), y compris pour une liste de parties filtrée.
- **Annulation** : après la suppression d'un jeu, d'une partie ou d'un joueur, un bandeau « Annuler » permet de revenir en arrière pendant quelques secondes.

## Stockage des données

L'app n'a pas de backend. Les données sont des fichiers JSON **commités dans un repo GitHub séparé** (privé de préférence), lus et écrits via l'API GitHub avec un token personnel :

```
data/
  games.json     # jeux et extensions
  plays.json     # parties
  players.json   # joueurs
  meta.json      # version du schéma, date de dernière modification
photos/
  plays/<playId>-<n>.webp
  games/<gameId>.webp
```

- Chaque modification produit un commit au message lisible (ex. `Partie ajoutée : Azul (2026-12-01)`).
- Les conflits (sha périmé) sont gérés en relisant le fichier puis en réappliquant la modification.
- Une copie locale permet un affichage instantané. Hors ligne, les modifications restent en file d'attente et sont envoyées plus tard (badge « non synchronisé »).
- La couche de données passe par une interface `DataStore`, avec deux implémentations : `LocalStore` (mode démo) et `GithubStore`.

### Connexion

Sans connexion, l'app tourne en **mode démo** : les données restent dans le navigateur.

Pour utiliser ses propres données :

1. Créer un repo, par exemple `ludotheque-data` (privé).
2. Créer un [fine-grained personal access token](https://github.com/settings/personal-access-tokens/new) limité à ce repo, avec la permission **Contents : Read and write**.
3. Dans l'app, ouvrir **Paramètres**, puis coller le token et indiquer le repo (`owner/repo`) et la branche.

Les fichiers manquants sont créés au premier lancement. Le token reste dans le `localStorage` du navigateur.

## Stack

React 19 · TypeScript · Vite · Tailwind CSS 4 · React Router (`HashRouter`) · Zustand · Zod · Recharts · Vitest

## Développement

Prérequis : Node.js 24.

```bash
npm install
npm run dev        # serveur de développement
npm run test       # tests Vitest
npm run build      # vérification TypeScript et build de production dans dist/
npm run preview    # prévisualiser le build
```

### Organisation du code

```
src/
  pages/        écrans (Ludothèque, fiche jeu, parties, stats, paramètres…)
  components/   composants d'interface et graphiques
  collection/   logique de la collection (filtres, ajout en lot, tirage au sort)
  plays/        logique des parties (« Rejouer »…)
  stats/        calculs de statistiques (fonctions pures, testées)
  data/         schémas, DataStore, stockage local et GitHub, sauvegarde, migrations
  store/        état global (Zustand)
  lib/          utilitaires (dates, base64 UTF-8, images, thème, PWA)
build/          plugin Vite qui génère le service worker
scripts/        génération des icônes
```

La logique métier (stats, parseur d'ajout en lot, tirage, données) est écrite en fonctions pures et testée avec Vitest.

## Déploiement

Chaque push sur `main` lance le workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml). Il exécute les tests, construit l'app puis la publie sur GitHub Pages.
La `base` Vite vaut `/ludotheque/`, le nom du repo.

## Feuille de route

Le plan de développement complet, phase par phase, se trouve dans [`PLAN-ludotheque.md`](PLAN-ludotheque.md).
