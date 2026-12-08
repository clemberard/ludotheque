import { z } from 'zod';

// Messages d'erreur zod en français.
z.config(z.locales.fr());

/**
 * Schémas « stricts » : une clé inconnue est une erreur. Comme les fichiers
 * JSON peuvent être édités à la main, on préfère refuser (et passer en
 * lecture seule) plutôt que de supprimer silencieusement un champ en
 * réécrivant le fichier.
 */

const id = z.string().min(1);
const isoDate = z.iso.date(); // yyyy-mm-dd (date « locale », sans fuseau)
const isoDateTime = z.iso.datetime({ offset: true });
const positiveInt = z.number().int().positive();

export const gameSchema = z
  .strictObject({
    id,
    name: z.string().trim().min(1),
    kind: z.enum(['base', 'expansion']),
    baseGameId: id.optional(),
    /**
     * Support : 'video' pour un jeu vidéo. Absent = jeu de société (les données
     * d'avant restent valides). Une extension (DLC) suit le support de son jeu de base.
     */
    medium: z.enum(['board', 'video']).optional(),
    /** Jeu vidéo : console ou plateforme (Switch, PS5, PC…). */
    platform: z.string().trim().min(1).optional(),
    /** Jeu vidéo : boîte (physique) ou téléchargé (dématérialisé, donc pas prêtable). */
    format: z.enum(['physical', 'digital']).optional(),
    publisher: z.string().optional(),
    year: z.number().int().min(1800).max(2100).optional(),
    minPlayers: positiveInt.optional(),
    maxPlayers: positiveInt.optional(),
    playTimeMin: positiveInt.optional(),
    minAge: z.number().int().min(0).optional(),
    /** Sens du score : 'high' = le plus haut gagne, 'low' = le plus bas, 'none' = pas de score. */
    scoring: z.enum(['high', 'low', 'none']).optional(),
    imageUrl: z.url().optional(),
    photoPath: z.string().optional(),
    status: z.enum(['owned', 'wishlist', 'sold', 'given']),
    loan: z
      .strictObject({
        to: z.string().min(1),
        playerId: id.optional(),
        since: isoDate,
        returnedAt: isoDate.optional(),
      })
      .optional(),
    purchase: z
      .strictObject({
        date: isoDate.optional(),
        price: z.number().min(0).optional(),
        place: z.string().optional(),
      })
      .optional(),
    /** Liste d'envies : priorité, prix repéré et lien vers une boutique. */
    wish: z
      .strictObject({
        priority: z.enum(['high', 'medium', 'low']).optional(),
        price: z.number().min(0).optional(),
        url: z.url().optional(),
      })
      .optional(),
    /** Note personnelle, de 1 à 5 étoiles. */
    rating: z.number().int().min(1).max(5).optional(),
    tags: z.array(z.string()).optional(),
    notes: z.string().optional(),
    createdAt: isoDateTime,
    updatedAt: isoDateTime,
  })
  .superRefine((g, ctx) => {
    if (g.kind === 'expansion' && !g.baseGameId) {
      ctx.addIssue({ code: 'custom', path: ['baseGameId'], message: 'Une extension doit avoir un jeu de base (baseGameId).' });
    }
    if (g.medium !== 'video' && (g.platform || g.format)) {
      ctx.addIssue({ code: 'custom', path: ['platform'], message: 'platform et format ne concernent que les jeux vidéo (medium: video).' });
    }
    if (g.minPlayers && g.maxPlayers && g.minPlayers > g.maxPlayers) {
      ctx.addIssue({ code: 'custom', path: ['maxPlayers'], message: 'maxPlayers doit être ≥ minPlayers.' });
    }
  });

export const playerSchema = z.strictObject({
  id,
  name: z.string().trim().min(1),
  isMe: z.boolean().optional(),
  color: z.string().optional(),
  userLogin: z.string().optional(),
  archived: z.boolean().optional(),
});

export const participantSchema = z.strictObject({
  playerId: id,
  score: z.number().optional(),
  team: z.string().optional(),
  /** Inutilisé en coop (voir Play.coopResult) ; en équipes, se déduit de Play.winningTeam. */
  winner: z.boolean().optional(),
  rank: positiveInt.optional(),
});

export const playSchema = z
  .strictObject({
    id,
    gameId: id,
    expansionIds: z.array(id).optional(),
    date: isoDate,
    durationMin: positiveInt.optional(),
    location: z.string().optional(),
    mode: z.enum(['competitive', 'coop', 'teams']),
    participants: z.array(participantSchema),
    coopResult: z.enum(['win', 'loss']).optional(),
    winningTeam: z.string().optional(),
    notes: z.string().optional(),
    photoPaths: z.array(z.string()).optional(),
    createdBy: z.string().optional(),
    createdAt: isoDateTime,
    updatedAt: isoDateTime,
  })
  .superRefine((p, ctx) => {
    if (p.mode !== 'coop' && p.coopResult) {
      ctx.addIssue({ code: 'custom', path: ['coopResult'], message: 'coopResult n’est autorisé qu’en mode coop.' });
    }
    if (p.mode !== 'teams' && p.winningTeam) {
      ctx.addIssue({ code: 'custom', path: ['winningTeam'], message: 'winningTeam n’est autorisé qu’en mode teams.' });
    }
  });

export const metaSchema = z.strictObject({
  schemaVersion: z.number().int().positive(),
});

export type ID = string;
export type Game = z.infer<typeof gameSchema>;
export type GameMedium = NonNullable<Game['medium']>;
export type WishPriority = NonNullable<NonNullable<Game['wish']>['priority']>;
export type Player = z.infer<typeof playerSchema>;
export type Participant = z.infer<typeof participantSchema>;
export type Play = z.infer<typeof playSchema>;
export type Meta = z.infer<typeof metaSchema>;

export interface Dataset {
  games: Game[];
  plays: Play[];
  players: Player[];
  meta: Meta;
}

export type CollectionName = 'games' | 'plays' | 'players';

export const collectionSchemas = {
  games: z.array(gameSchema),
  plays: z.array(playSchema),
  players: z.array(playerSchema),
} as const;

export const CURRENT_SCHEMA_VERSION = 1;
