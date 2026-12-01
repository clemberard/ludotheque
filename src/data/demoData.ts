import { CURRENT_SCHEMA_VERSION, type Dataset, type Game, type Play, type Player } from './schema';
import { sortGames, sortPlayers, sortPlays } from './ops';

/** Données de démo, utilisées sans connexion GitHub. */

const T = '2026-01-01T10:00:00.000Z';

const players: Player[] = [
  { id: 'p-moi', name: 'Moi', isMe: true, color: '#4f46e5' },
  { id: 'p-julie', name: 'Julie', color: '#db2777' },
  { id: 'p-thomas', name: 'Thomas', color: '#059669' },
  { id: 'p-sarah', name: 'Sarah', color: '#d97706' },
];

const game = (g: Partial<Game> & Pick<Game, 'id' | 'name'>): Game => ({
  kind: 'base',
  status: 'owned',
  createdAt: T,
  updatedAt: T,
  ...g,
});

const games: Game[] = [
  game({
    id: 'g-azul',
    name: 'Azul',
    publisher: 'Plan B Games',
    year: 2017,
    minPlayers: 2,
    maxPlayers: 4,
    playTimeMin: 40,
    minAge: 8,
    scoring: 'high',
    purchase: { date: '2024-03-12', price: 34.9, place: 'Boutique du coin' },
    tags: ['abstrait', 'familial'],
  }),
  game({
    id: 'g-7wd',
    name: '7 Wonders Duel',
    publisher: 'Repos Production',
    year: 2015,
    minPlayers: 2,
    maxPlayers: 2,
    playTimeMin: 30,
    minAge: 10,
    scoring: 'high',
    purchase: { date: '2023-11-02', price: 24.9 },
    tags: ['duo', 'draft'],
  }),
  game({
    id: 'g-7wd-pantheon',
    name: '7 Wonders Duel – Pantheon',
    kind: 'expansion',
    baseGameId: 'g-7wd',
    purchase: { date: '2024-01-15', price: 15 },
  }),
  game({
    id: 'g-pandemic',
    name: 'Pandémie',
    publisher: 'Z-Man Games',
    year: 2008,
    minPlayers: 2,
    maxPlayers: 4,
    playTimeMin: 45,
    minAge: 8,
    scoring: 'none',
    purchase: { date: '2022-12-24', price: 39.9 },
    tags: ['coopératif'],
  }),
  game({
    id: 'g-codenames',
    name: 'Codenames',
    publisher: 'Iello',
    year: 2015,
    minPlayers: 4,
    maxPlayers: 8,
    playTimeMin: 15,
    scoring: 'none',
    purchase: { date: '2023-06-10', price: 19.9 },
    tags: ['ambiance', 'équipes'],
    loan: { to: 'Thomas', playerId: 'p-thomas', since: '2026-11-20' },
  }),
  game({
    id: 'g-golf',
    name: 'Golf (jeu de cartes)',
    minPlayers: 2,
    maxPlayers: 6,
    playTimeMin: 20,
    scoring: 'low',
    tags: ['cartes'],
  }),
  game({
    id: 'g-terraforming',
    name: 'Terraforming Mars',
    publisher: 'Intrafin',
    year: 2016,
    minPlayers: 1,
    maxPlayers: 5,
    playTimeMin: 120,
    minAge: 12,
    scoring: 'high',
    purchase: { date: '2025-02-01', price: 54 },
    notes: 'Toujours pas sorti de son blister…',
  }),
  game({ id: 'g-ark', name: 'Ark Nova', status: 'wishlist', minPlayers: 1, maxPlayers: 4, playTimeMin: 150 }),
];

const play = (p: Partial<Play> & Pick<Play, 'id' | 'gameId' | 'date' | 'participants'>): Play => ({
  mode: 'competitive',
  createdAt: `${p.date}T20:00:00.000Z`,
  updatedAt: `${p.date}T20:00:00.000Z`,
  ...p,
});

const plays: Play[] = [
  play({
    id: 'pl-1',
    gameId: 'g-azul',
    date: '2026-09-14',
    durationMin: 35,
    location: 'Maison',
    participants: [
      { playerId: 'p-moi', score: 72, winner: true },
      { playerId: 'p-julie', score: 65, winner: false },
    ],
  }),
  play({
    id: 'pl-2',
    gameId: 'g-7wd',
    expansionIds: ['g-7wd-pantheon'],
    date: '2026-10-03',
    durationMin: 40,
    location: 'Maison',
    participants: [
      { playerId: 'p-moi', score: 54, winner: false },
      { playerId: 'p-julie', score: 61, winner: true },
    ],
  }),
  play({
    id: 'pl-3',
    gameId: 'g-pandemic',
    date: '2026-10-18',
    durationMin: 50,
    location: 'Chez Sarah',
    mode: 'coop',
    coopResult: 'win',
    participants: [{ playerId: 'p-moi' }, { playerId: 'p-sarah' }, { playerId: 'p-thomas' }],
  }),
  play({
    id: 'pl-4',
    gameId: 'g-codenames',
    date: '2026-11-08',
    durationMin: 25,
    location: 'Chez Sarah',
    mode: 'teams',
    winningTeam: 'Rouge',
    participants: [
      { playerId: 'p-moi', team: 'Rouge' },
      { playerId: 'p-julie', team: 'Rouge' },
      { playerId: 'p-thomas', team: 'Bleu' },
      { playerId: 'p-sarah', team: 'Bleu' },
    ],
  }),
  play({
    id: 'pl-5',
    gameId: 'g-golf',
    date: '2026-11-22',
    durationMin: 20,
    participants: [
      { playerId: 'p-moi', score: 18, winner: false },
      { playerId: 'p-thomas', score: 12, winner: true },
      { playerId: 'p-julie', score: 25, winner: false },
    ],
    notes: 'Thomas imbattable ce soir.',
  }),
  play({
    id: 'pl-6',
    gameId: 'g-azul',
    date: '2026-11-29',
    durationMin: 45,
    location: 'Maison',
    participants: [
      { playerId: 'p-moi', score: 58, winner: false },
      { playerId: 'p-julie', score: 80, winner: true },
      { playerId: 'p-sarah', score: 66, winner: false },
    ],
  }),
];

/** Renvoie une copie profonde : les appelants peuvent la modifier sans risque. */
export function demoDataset(): Dataset {
  return structuredClone({
    games: sortGames(games),
    plays: sortPlays(plays),
    players: sortPlayers(players),
    meta: { schemaVersion: CURRENT_SCHEMA_VERSION },
  });
}
