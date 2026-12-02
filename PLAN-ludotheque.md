# Plan — App « Ma Ludothèque » (gestion de jeux de société)

> Plan de développement à donner à Claude Code. Construire par phases, dans l'ordre, et valider chaque phase avant la suivante.

## 1. Objectif

Une web app perso pour gérer :
- **ma collection de jeux** (boîtes, extensions, wishlist, prêts, achats) ;
- **mes parties** (date, durée, lieu, joueurs, scores, coop/équipes, notes, photos) ;
- **des statistiques** (jeux les plus joués, jeux jamais joués, stats par joueur, coût par partie, historique/calendrier).

Utilisateur unique pour l'instant, mais l'architecture doit permettre d'ajouter d'autres personnes plus tard.

## 2. Contraintes et choix techniques

| Sujet | Choix |
|---|---|
| Hébergement | GitHub Pages (site statique) |
| Stack | React + TypeScript + Vite |
| Routing | `HashRouter` (évite les 404 au rafraîchissement sur GitHub Pages) |
| État | Zustand (ou Context + reducer si plus simple) |
| Style | Tailwind CSS, **mobile first** (la saisie de parties se fait souvent sur téléphone) |
| Graphiques | Recharts |
| Stockage | Fichiers **JSON commités dans un repo GitHub** via l'API GitHub (Contents API) |
| Photos | Fichiers image commités dans le même repo de données, compressés côté client |
| Infos des jeux | Saisie manuelle (voir §5) |
| Déploiement | GitHub Actions → GitHub Pages (`base` Vite = nom du repo) |

### Deux repos séparés
- `ludotheque` (public) : le code de l'app, déployé sur Pages.
- `ludotheque-data` (**privé** par défaut) : les données JSON + photos.
  L'app lit et écrit ce repo via l'API avec le token de l'utilisateur. Les prix d'achat et les données ne sont donc pas publics. Pour un partage en lecture plus tard, il suffira de rendre ce repo public ou d'ajouter des collaborateurs.

## 3. Authentification GitHub

- **Connexion par token :** un écran Paramètres où je colle un *fine-grained personal access token* limité au repo `ludotheque-data` (permission *Contents: read & write*), stocké dans `localStorage`. Aucun serveur ni proxy nécessaire.
- **Plus tard (optionnel) :** réutiliser le device flow GitHub de mon projet « Mon espace vélo », avec le même mécanisme anti-CORS que là-bas.
- Le nom du repo de données (`owner/repo`) et la branche sont configurables dans Paramètres.

## 4. Couche de données (le point le plus important)

### Fichiers dans `ludotheque-data`
```
data/
  games.json      # jeux + extensions
  plays.json      # parties
  players.json    # joueurs
  meta.json       # schemaVersion, date de dernière modif
photos/
  plays/<playId>-<n>.webp
  games/<gameId>.webp   # photo perso optionnelle de la boîte
```
Un fichier par collection : les commits restent petits et les conflits rares.

### Module `src/data/githubStore.ts`
- `load()` : lit les 4 fichiers via `GET /repos/{owner}/{repo}/contents/{path}` et garde le `sha` de chaque fichier.
- `save(collection)` : `PUT` avec le `sha` connu et un message de commit lisible (ex. `Partie ajoutée : Azul (2026-12-01)`).
- **Gestion des conflits :** en cas de 409/422 (sha périmé), relire le fichier, réappliquer la modification sur la version fraîche, puis réessayer une fois. Sinon, afficher une erreur claire.
- **Encodage :** contenu en base64 **UTF-8 safe** (accents !). Utiliser `TextEncoder`, pas `btoa` directement.
- **File d'écriture :** sérialiser les sauvegardes (une à la fois) pour ne pas se marcher dessus.
- **Cache local :** copie dans IndexedDB/localStorage pour un affichage instantané au démarrage. Si une sauvegarde échoue (hors ligne), la garder en file d'attente et la renvoyer plus tard. Badge « non synchronisé » visible.
- **Fichiers absents :** si un fichier n'existe pas encore (premier lancement), le créer avec un tableau vide.
- Isoler cette couche derrière une interface `DataStore` (`load`, `saveGames`, `savePlays`, `savePlayers`, `uploadPhoto`) pour pouvoir changer de backend plus tard (ex. Supabase) sans toucher à l'UI.

### Photos
- Compression côté client avant l'envoi : redimensionner à 1600 px max, WebP qualité ~0,8 (canvas), viser moins de 300 Ko.
- Upload via la Contents API (base64) dans `photos/…`. Le JSON ne stocke que le chemin.
- Affichage : le repo étant privé, récupérer l'image via l'API (`Accept: application/vnd.github.raw`) puis créer une `blob:` URL. Mettre ces URLs en cache.

### Sauvegarde
Dans Paramètres : **Exporter tout** (un JSON unique) et **Importer** (avec confirmation et aperçu du nombre d'éléments).

## 5. Saisie des jeux

- Saisie **100 % manuelle**, aucune API externe : nom, éditeur, année, joueurs min/max, durée, âge.
- Image de la boîte : **photo prise avec le téléphone** (compressée et uploadée comme les autres photos, §4), ou une URL d'image collée à la main.
- Formulaire rapide : seul le nom est obligatoire, le reste peut être complété plus tard.
- Autocomplétion des éditeurs et des tags à partir de ceux déjà saisis.
- Sans image, afficher une vignette générée (initiales du jeu sur une couleur dérivée du nom).

## 6. Modèle de données (TypeScript)

```ts
type ID = string; // crypto.randomUUID()

interface Game {
  id: ID;
  name: string;
  kind: 'base' | 'expansion';
  baseGameId?: ID;            // si extension
  publisher?: string;
  year?: number;
  minPlayers?: number;
  maxPlayers?: number;
  playTimeMin?: number;       // minutes
  minAge?: number;
  imageUrl?: string;          // URL d'image collée à la main
  photoPath?: string;         // photo perso dans le repo data
  status: 'owned' | 'wishlist' | 'sold' | 'given';
  loan?: { to: string; since: string; returnedAt?: string };
  purchase?: { date?: string; price?: number; place?: string };
  tags?: string[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

interface Player {
  id: ID;
  name: string;
  isMe?: boolean;
  color?: string;
  userLogin?: string;         // futur : lien vers un compte GitHub
  archived?: boolean;
}

interface Play {
  id: ID;
  gameId: ID;
  expansionIds?: ID[];
  date: string;               // ISO yyyy-mm-dd
  durationMin?: number;
  location?: string;
  mode: 'competitive' | 'coop' | 'teams';
  participants: Participant[];
  coopResult?: 'win' | 'loss';   // si mode coop
  notes?: string;
  photoPaths?: string[];
  createdBy?: string;         // futur multi-utilisateur
  createdAt: string;
  updatedAt: string;
}

interface Participant {
  playerId: ID;
  score?: number;
  team?: string;              // si mode teams
  winner: boolean;
  rank?: number;
}
```
- `meta.json` contient `schemaVersion: 1`. Prévoir une fonction de migration `migrate(data, fromVersion)`, même vide au départ.
- Validation au chargement avec **zod** (les données sont éditables à la main, donc il faut s'en protéger).

## 7. Écrans

1. **Ludothèque** : grille de cartes (image, nom, nb de parties) ou liste. Recherche texte. Filtres : statut, nb de joueurs (« jouable à N »), durée max, jamais joué, prêté. Tri : nom, dernière partie, nb de parties, date d'achat.
2. **Fiche jeu** : infos, extensions rattachées, achat, prêt (prêter / marquer rendu), historique des parties, mini-stats (nb de parties, coût par partie, meilleur score, taux de victoire par joueur). Bouton « Nouvelle partie ».
3. **Ajouter / modifier un jeu** : formulaire manuel (§5), photo de la boîte, option « c'est une extension de… ».
4. **Nouvelle partie** (écran prioritaire, rapide sur mobile) : choix du jeu, date (aujourd'hui par défaut), mode, sélection des joueurs (joueurs récents en premier, création rapide d'un nouveau joueur), scores, gagnant(s) détecté(s) automatiquement d'après le score le plus haut et modifiable, durée, lieu (avec suggestions des lieux déjà saisis), notes, photos.
5. **Historique** : liste chronologique et **vue calendrier** (heatmap type GitHub + vue mois).
6. **Joueurs** : liste et fiche joueur (parties, victoires, taux de victoire, jeux préférés, meilleurs scores).
7. **Stats** : voir §8.
8. **Paramètres** : connexion GitHub, repo de données, export/import, état de synchronisation.

Navigation : barre d'onglets en bas sur mobile (Ludothèque, Parties, + Nouvelle partie, Stats, Plus), barre latérale sur desktop.

## 8. Statistiques — définitions

- **Jeux les plus joués** : nombre de parties par jeu de base (les extensions comptent pour leur jeu de base). Top 10 sur une période choisie (tout, année, 12 derniers mois).
- **« La honte de l'étagère »** : jeux `owned` sans aucune partie, triés par ancienneté d'achat.
- **Stats par joueur** : parties, victoires, taux de victoire (**hors coop**), meilleur score par jeu. Les parties coop sont comptées à part (taux de réussite coop).
- **Coût par partie** = (prix du jeu + prix des extensions possédées) ÷ nombre de parties. Afficher « — » si 0 partie ou pas de prix. Classement du meilleur au pire rapport.
- **Historique** : parties par mois (barres), heatmap calendrier, plus longue série de semaines consécutives avec au moins une partie, temps de jeu total.
- Tous les calculs dans des fonctions pures `src/stats/*.ts`, **testées avec Vitest**.

## 9. Préparer le multi-utilisateur (sans le coder maintenant)

- Séparer clairement **Player** (une personne autour de la table) et **utilisateur** (quelqu'un qui se connecte). Seul `userLogin` les relie.
- `createdBy` renseigné sur chaque partie avec le login GitHub.
- Plus tard : ajouter des collaborateurs au repo `ludotheque-data` pour l'écriture, ou rendre le repo public pour un mode lecture seule sans connexion.
- Ne rien coder en dur sur « un seul utilisateur » dans la couche de données.

## 10. Phases

**Phase 1 — Socle**
- Projet Vite React TS, Tailwind, HashRouter, layout mobile/desktop.
- Workflow GitHub Actions de déploiement sur Pages.
- Types, schémas zod, données de démo en local (mode « démo » sans connexion).

**Phase 2 — Stockage GitHub**
- Écran Paramètres + connexion par token (PAT).
- `githubStore` : lecture, écriture, sha, conflits, encodage UTF-8, file d'écriture, cache local, création des fichiers manquants.
- Export / import JSON.

**Phase 3 — Collection**
- Ludothèque (liste, filtres, tri), fiche jeu, formulaire jeu, extensions, statuts, prêts, achats.

**Phase 4 — Parties et joueurs**
- Formulaire « Nouvelle partie » (competitive / coop / teams), historique, gestion des joueurs.
- Upload de photos compressées.

**Phase 5 — Stats**
- Fonctions de stats + tests Vitest, écran Stats, fiche joueur, mini-stats sur la fiche jeu, calendrier/heatmap.

**Phase 6 — Finitions (optionnel)**
- PWA installable sur téléphone (manifest + service worker), mode sombre.
- Connexion par device flow GitHub (en gardant le token en secours).

> Les phases 7 à 10 ont été ajoutées après l'usage réel : saisir toute la collection jeu par jeu est trop long. On reste sur une saisie **sans API externe** (§5).

**Phase 7 — Ajout de jeux en lot**
- Nouvel écran `/jeux/lot` (« Ajouter plusieurs jeux »), accessible depuis le bouton « Plusieurs » à côté de « Ajouter » dans la Ludothèque, depuis le formulaire « Nouveau jeu » et depuis l'état « ludothèque vide ».
- Une grande zone de texte : **un jeu par ligne**. Seul le nom est requis.
- Syntaxe courte optionnelle, analysée en fin de ligne, dans n'importe quel ordre :
  - joueurs : `2-4`, `2–4 j`, `1j` ou `solo` → `minPlayers` / `maxPlayers` ;
  - durée : `45'`, `45 min` ou `1h30` → `playTimeMin` ;
  - année : `(2017)` → `year` ;
  - prix : `34,90 €` ou `35€` → `purchase.price` ;
  - tags : `#famille #coop` → `tags`.
  - Exemple : `Azul 2-4 45' (2017) #famille`.
- Options communes à tout le lot : statut (possédé par défaut / envie), date et lieu d'achat, tags ajoutés à chaque jeu.
- **Aperçu avant validation** : un tableau qui montre ce qui a été compris pour chaque ligne (nom, joueurs, durée…), avec les lignes ignorées (vides) et les **doublons** signalés, qu'ils soient déjà dans la collection ou présents deux fois dans le lot. Comparaison via `normalize()`, sans accents ni casse. Les doublons sont décochés par défaut, une case par ligne.
- Enregistrement : **un seul `apply()` avec N ops `upsert`**, donc un seul commit (`Jeux ajoutés : 12 jeux`). Chaque jeu passe par `gameSchema`.
- Code : parseur pur `parseGameLine(line)` / `parseGameList(text, games)` dans `src/collection/bulk.ts`, **testé avec Vitest** (accents, tirets longs, virgule décimale, lignes ambiguës comme « 7 Wonders », où un nombre en début de nom ne doit pas être pris pour des joueurs).
- Après l'enregistrement : retour à la Ludothèque, triée par « Ajout récent » (nouveau tri sur `createdAt`), avec un message « 12 jeux ajoutés ».

**Phase 8 — Formulaire jeu « en série »**
- Bouton **« Enregistrer et ajouter un autre »** (création uniquement). Il enregistre, vide le formulaire, remet le focus sur le nom et affiche un message bref « Azul ajouté ».
- Reprise des valeurs utiles du jeu précédent : type (et jeu de base, pour saisir plusieurs extensions), statut, date et lieu d'achat, éditeur, tags. Un lien « Tout effacer » remet le formulaire à zéro.
- Formulaire allégé : seuls « L'essentiel » et « Caractéristiques » sont ouverts. « Image », « Achat » et « Notes » sont **repliés** (`<details>`), mais ouverts d'office en modification si un champ est rempli.
- **Alerte doublon** sous le champ nom : « Un jeu nommé “Azul” existe déjà », avec un lien vers sa fiche. L'alerte n'empêche pas d'enregistrer.
- La touche Entrée dans le champ nom enregistre (déjà le cas via le `<form>`). Sur mobile, `enterkeyhint="done"`.

**Phase 9 — « Rejouer » une partie**
- Sur la fiche partie (bouton) et dans l'historique (icône en bout de ligne) : **« Rejouer »**. Il ouvre `/parties/nouvelle?depuis=<playId>`, prérempli avec le même jeu, les extensions, le mode, les joueurs (et les équipes) et le lieu. La date est celle du jour ; les scores, gagnants, durée, notes et photos sont vides.
- Sur la fiche jeu, « Nouvelle partie » préremplit aussi **les joueurs** de la dernière partie de ce jeu, pas seulement le mode (`lastPlayOf` existe déjà). Le joueur « moi » est toujours inclus.
- Code : fonction pure `replayForm(play, today)` dans `src/plays/plays.ts`, testée. Les joueurs archivés sont ignorés.

**Phase 10 — « On joue à quoi ? »**
- Nouvel écran `/hasard`, accessible depuis le menu « Plus », la barre latérale desktop et la Ludothèque (bouton dé).
- Critères : nombre de joueurs (pris en compte pour les extensions comme pour le jeu de base, avec la plage min–max), temps disponible (durée max), tags facultatifs, inclure ou non les jeux prêtés (exclus par défaut). Seuls les jeux `owned` et de base.
- Tirage **pondéré** : plus de poids aux jeux jamais joués et à ceux qui ne sont pas sortis depuis longtemps, moins à ceux joués récemment. Une case « Tirage purement aléatoire » coupe la pondération. Les jeux sans nombre de joueurs ou sans durée renseignés restent tirables, mais signalés.
- Résultat : la carte du jeu, la raison du choix (« Jamais joué », « Pas sorti depuis 8 mois ») et les boutons **« Un autre »** (sans retirer le même deux fois de suite) et **« Lancer la partie »**, qui ouvre la nouvelle partie avec ce jeu.
- Code : `eligibleGames(games, criteria)` et `weightedPick(candidates, plays, today, random)` dans `src/collection/pick.ts`. L'aléa est injecté pour des **tests Vitest** déterministes.
- Les critères sont mémorisés dans l'URL, comme les filtres de la Ludothèque.

## 11. Critères de qualité

- `npm run build` et `npm run test` passent à chaque phase.
- Aucun secret dans le repo public (le token GitHub reste uniquement dans le localStorage).
- Accents et caractères spéciaux préservés dans les JSON.
- Le JSON reste lisible et éditable à la main (indentation 2 espaces, tri stable par `id` ou par date).
- Messages d'erreur clairs en français (réseau, conflit, token invalide).
- Interface en français.
