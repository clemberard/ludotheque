import { gameSchema, type Dataset, type Game, type GameMedium, type ID, type WishPriority } from '../data/schema';
import type { Op } from '../data/ops';
import { dedupe, distinctValues, normalize } from '../lib/text';

/** Valeurs du formulaire « jeu » : tout en texte, comme les champs HTML. */
export interface GameFormValues {
  name: string;
  kind: Game['kind'];
  baseGameId: string;
  medium: GameMedium;
  platform: string;
  format: '' | NonNullable<Game['format']>;
  publisher: string;
  year: string;
  minPlayers: string;
  maxPlayers: string;
  playTimeMin: string;
  minAge: string;
  scoring: '' | NonNullable<Game['scoring']>;
  imageUrl: string;
  status: Game['status'];
  purchaseDate: string;
  purchasePrice: string;
  purchasePlace: string;
  wishPriority: '' | WishPriority;
  wishPrice: string;
  wishUrl: string;
  rating: number;
  tags: string[];
  notes: string;
}

export type GameFormErrors = Partial<Record<keyof GameFormValues, string>>;

export function emptyGameForm(baseGameId?: ID): GameFormValues {
  return {
    name: '',
    kind: baseGameId ? 'expansion' : 'base',
    baseGameId: baseGameId ?? '',
    medium: 'board',
    platform: '',
    format: '',
    publisher: '',
    year: '',
    minPlayers: '',
    maxPlayers: '',
    playTimeMin: '',
    minAge: '',
    scoring: '',
    imageUrl: '',
    status: 'owned',
    purchaseDate: '',
    purchasePrice: '',
    purchasePlace: '',
    wishPriority: '',
    wishPrice: '',
    wishUrl: '',
    rating: 0,
    tags: [],
    notes: '',
  };
}

const str = (n: number | undefined) => (n === undefined ? '' : String(n));

export function gameToForm(g: Game): GameFormValues {
  return {
    name: g.name,
    kind: g.kind,
    baseGameId: g.baseGameId ?? '',
    medium: g.medium ?? 'board',
    platform: g.platform ?? '',
    format: g.format ?? '',
    publisher: g.publisher ?? '',
    year: str(g.year),
    minPlayers: str(g.minPlayers),
    maxPlayers: str(g.maxPlayers),
    playTimeMin: str(g.playTimeMin),
    minAge: str(g.minAge),
    scoring: g.scoring ?? '',
    imageUrl: g.imageUrl ?? '',
    status: g.status,
    purchaseDate: g.purchase?.date ?? '',
    purchasePrice: g.purchase?.price === undefined ? '' : String(g.purchase.price).replace('.', ','),
    purchasePlace: g.purchase?.place ?? '',
    wishPriority: g.wish?.priority ?? '',
    wishPrice: g.wish?.price === undefined ? '' : String(g.wish.price).replace('.', ','),
    wishUrl: g.wish?.url ?? '',
    rating: g.rating ?? 0,
    tags: g.tags ?? [],
    notes: g.notes ?? '',
  };
}

/** Texte → nombre ; accepte la virgule décimale. NaN si invalide, undefined si vide. */
function num(s: string): number | undefined {
  const t = s.trim().replace(/\s/g, '').replace(',', '.');
  return t === '' ? undefined : Number(t);
}

const blank = (s: string) => s.trim() || undefined;

/** Supprime les clés `undefined` pour garder un JSON propre. */
function compact<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

export interface BuildContext {
  id: ID;
  now: string;
  existing?: Game;
  games: Game[];
  photoPath?: string;
}

/** Formulaire → Game validé, ou erreurs par champ. */
export function buildGame(v: GameFormValues, ctx: BuildContext): { game: Game } | { errors: GameFormErrors } {
  const errors: GameFormErrors = {};
  const ints: (keyof GameFormValues)[] = ['year', 'minPlayers', 'maxPlayers', 'playTimeMin', 'minAge'];
  const parsed: Record<string, number | undefined> = {};
  for (const key of ints) {
    const n = num(v[key] as string);
    if (n !== undefined && (!Number.isInteger(n) || n < 0)) errors[key] = 'Nombre entier attendu.';
    parsed[key] = n;
  }
  const price = num(v.purchasePrice);
  if (price !== undefined && (Number.isNaN(price) || price < 0)) errors.purchasePrice = 'Prix invalide.';
  const wishPrice = num(v.wishPrice);
  if (wishPrice !== undefined && (Number.isNaN(wishPrice) || wishPrice < 0)) errors.wishPrice = 'Prix invalide.';

  if (!v.name.trim()) errors.name = 'Le nom est obligatoire.';
  if (parsed.minPlayers && parsed.maxPlayers && parsed.minPlayers > parsed.maxPlayers) {
    errors.maxPlayers = 'Doit être supérieur ou égal au minimum.';
  }
  if (v.kind === 'expansion') {
    const base = ctx.games.find((g) => g.id === v.baseGameId);
    if (!base) errors.baseGameId = 'Choisis le jeu de base.';
    else if (base.kind !== 'base') errors.baseGameId = 'Le jeu de base ne peut pas être une extension.';
    else if (base.id === ctx.id) errors.baseGameId = 'Un jeu ne peut pas être sa propre extension.';
    if (ctx.games.some((g) => g.baseGameId === ctx.id)) {
      errors.kind = 'Ce jeu a des extensions : il ne peut pas devenir lui-même une extension.';
    }
  }
  if (Object.keys(errors).length) return { errors };

  // Une extension (DLC) suit le support de son jeu de base.
  const base = v.kind === 'expansion' ? ctx.games.find((g) => g.id === v.baseGameId) : undefined;
  const medium: GameMedium = base ? (base.medium ?? 'board') : v.medium;
  const video = medium === 'video';

  const purchase = compact({ date: blank(v.purchaseDate), price, place: blank(v.purchasePlace) });
  const tags = dedupe(v.tags);
  // Les infos d'envie ne servent que tant que le jeu est dans la liste d'envies.
  const wish = v.status === 'wishlist' ? compact({ priority: v.wishPriority || undefined, price: wishPrice, url: blank(v.wishUrl) }) : {};

  const game: Game = compact({
    id: ctx.id,
    name: v.name.trim(),
    kind: v.kind,
    baseGameId: v.kind === 'expansion' ? v.baseGameId : undefined,
    medium: video ? medium : undefined,
    platform: video && v.kind === 'base' ? blank(v.platform) : undefined,
    format: video ? v.format || undefined : undefined,
    publisher: blank(v.publisher),
    year: parsed.year,
    minPlayers: parsed.minPlayers || undefined,
    maxPlayers: parsed.maxPlayers || undefined,
    playTimeMin: parsed.playTimeMin || undefined,
    minAge: parsed.minAge,
    scoring: v.scoring || undefined,
    imageUrl: blank(v.imageUrl),
    photoPath: ctx.photoPath,
    status: v.status,
    loan: video && v.format === 'digital' ? undefined : ctx.existing?.loan,
    purchase: Object.keys(purchase).length ? purchase : undefined,
    wish: Object.keys(wish).length ? wish : undefined,
    rating: v.rating >= 1 && v.rating <= 5 ? Math.round(v.rating) : undefined,
    tags: tags.length ? tags : undefined,
    notes: blank(v.notes),
    createdAt: ctx.existing?.createdAt ?? ctx.now,
    updatedAt: ctx.now,
  });

  // Dernier filet : le schéma (URL d'image, année plausible…).
  const check = gameSchema.safeParse(game);
  if (!check.success) {
    for (const issue of check.error.issues) {
      const field = issue.path[0];
      const key: keyof GameFormValues =
        field === 'purchase' ? 'purchasePrice' : field === 'wish' ? (issue.path[1] === 'url' ? 'wishUrl' : 'wishPrice') : typeof field === 'string' && field in v ? (field as keyof GameFormValues) : 'name';
      errors[key] ??=
        key === 'imageUrl'
          ? 'Adresse d’image invalide (doit commencer par https://).'
          : key === 'wishUrl'
            ? 'Lien invalide (doit commencer par https://).'
            : issue.message;
    }
    return { errors };
  }
  return { game: check.data };
}

// ---------------------------------------------------------------- actions

export function saveGameOp(game: Game): Op {
  return { kind: 'upsert', collection: 'games', value: game };
}

/** Note rapide depuis la fiche : `undefined` retire la note. */
export function rateGame(game: Game, rating: number | undefined, now: string): Game {
  const { rating: _old, ...rest } = game;
  return rating ? { ...rest, rating, updatedAt: now } : { ...rest, updatedAt: now };
}

export function lendGame(game: Game, to: string, since: string, now: string, playerId?: ID): Game {
  return { ...game, loan: compact({ to: to.trim(), playerId, since }), updatedAt: now };
}

export function returnGame(game: Game, date: string, now: string): Game {
  if (!game.loan) return game;
  return { ...game, loan: { ...game.loan, returnedAt: date }, updatedAt: now };
}

/** On ne supprime pas un jeu qui a un historique : il vaut mieux le marquer vendu ou donné. */
export function deleteBlocker(game: Game, data: Pick<Dataset, 'games' | 'plays'>): string | undefined {
  const playCount = data.plays.filter((p) => p.gameId === game.id || p.expansionIds?.includes(game.id)).length;
  if (playCount > 0) {
    return `Ce jeu apparaît dans ${playCount} partie${playCount > 1 ? 's' : ''} : marque-le plutôt comme vendu ou donné pour garder l’historique.`;
  }
  const expansions = data.games.filter((g) => g.baseGameId === game.id).length;
  if (expansions > 0) return `Supprime d’abord ses ${expansions} extension${expansions > 1 ? 's' : ''}.`;
  return undefined;
}

export function expansionsOf(games: Game[], baseId: ID): Game[] {
  return games.filter((g) => g.kind === 'expansion' && g.baseGameId === baseId);
}

/** Suggestions d'autocomplétion à partir de ce qui a déjà été saisi. */
export function suggestions(games: Game[]) {
  return {
    publishers: distinctValues(games.map((g) => g.publisher)),
    places: distinctValues(games.map((g) => g.purchase?.place)),
    tags: distinctValues(games.flatMap((g) => g.tags ?? [])),
    borrowers: distinctValues(games.map((g) => g.loan?.to)),
  };
}

/** Jeu déjà présent sous le même nom (sans tenir compte des accents ni de la casse). */
export function findDuplicate(games: Game[], name: string, excludeId?: ID): Game | undefined {
  const key = normalize(name);
  if (!key) return undefined;
  return games.find((g) => g.id !== excludeId && normalize(g.name) === key);
}

/**
 * Formulaire suivant en saisie « en série » : on garde ce qui se répète
 * d'un jeu à l'autre (type, support, plateforme, statut, éditeur, achat, tags), le reste est vidé.
 */
export function nextGameForm(prev: GameFormValues): GameFormValues {
  return {
    ...emptyGameForm(),
    kind: prev.kind,
    baseGameId: prev.baseGameId,
    medium: prev.medium,
    platform: prev.platform,
    format: prev.format,
    status: prev.status,
    publisher: prev.publisher,
    purchaseDate: prev.purchaseDate,
    purchasePlace: prev.purchasePlace,
    tags: prev.tags,
  };
}
