import { playSchema, type Game, type ID, type Participant, type Play, type Player } from '../data/schema';
import type { Op } from '../data/ops';
import { distinctValues, normalize } from '../lib/text';

export type Scoring = NonNullable<Game['scoring']>;

/** Ligne « joueur » du formulaire. Score en texte, comme le champ HTML. */
export interface ParticipantForm {
  playerId: ID;
  score: string;
  team: string;
  winner: boolean;
}

export interface PlayFormValues {
  gameId: ID;
  expansionIds: ID[];
  date: string;
  mode: Play['mode'];
  participants: ParticipantForm[];
  coopResult: '' | 'win' | 'loss';
  winningTeam: string;
  durationMin: string;
  location: string;
  notes: string;
  /** Les gagnants ont été modifiés à la main : on arrête de les recalculer. */
  winnersTouched: boolean;
}

export type PlayFormErrors = Partial<Record<'gameId' | 'date' | 'participants' | 'coopResult' | 'teams' | 'durationMin' | 'scores', string>>;

export function parseScore(s: string): number | undefined {
  const t = s.trim().replace(',', '.');
  if (t === '' || t === '-') return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

const better = (scoring: Scoring) => (a: number, b: number) => (scoring === 'low' ? a < b : a > b);

/**
 * Gagnants d'après les scores : plus haut (ou plus bas) score, ex æquo compris.
 * `undefined` = impossible de décider (pas de score, ou jeu sans score).
 */
export function detectWinners(participants: ParticipantForm[], scoring: Scoring = 'high'): Set<ID> | undefined {
  if (scoring === 'none') return undefined;
  const scored = participants.map((p) => ({ id: p.playerId, score: parseScore(p.score) })).filter((p) => p.score !== undefined);
  if (scored.length === 0) return undefined;
  const isBetter = better(scoring);
  let best = scored[0]!.score!;
  for (const p of scored) if (isBetter(p.score!, best)) best = p.score!;
  return new Set(scored.filter((p) => p.score === best).map((p) => p.id));
}

/** Équipe gagnante d'après le total des scores de chaque équipe. */
export function detectWinningTeam(participants: ParticipantForm[], scoring: Scoring = 'high'): string | undefined {
  if (scoring === 'none') return undefined;
  const totals = new Map<string, number>();
  for (const p of participants) {
    const score = parseScore(p.score);
    const team = p.team.trim();
    if (score === undefined || !team) continue;
    totals.set(team, (totals.get(team) ?? 0) + score);
  }
  if (totals.size < 2) return undefined;
  const isBetter = better(scoring);
  const entries = [...totals];
  let [bestTeam, bestScore] = entries[0]!;
  let tie = false;
  for (const [team, score] of entries.slice(1)) {
    if (isBetter(score, bestScore)) [bestTeam, bestScore, tie] = [team, score, false];
    else if (score === bestScore) tie = true;
  }
  return tie ? undefined : bestTeam;
}

/** Rangs « 1, 2, 2, 4 » d'après les scores (compétitif uniquement). */
export function computeRanks(participants: ParticipantForm[], scoring: Scoring = 'high'): Map<ID, number> {
  const ranks = new Map<ID, number>();
  if (scoring === 'none') return ranks;
  const scored = participants
    .map((p) => ({ id: p.playerId, score: parseScore(p.score) }))
    .filter((p): p is { id: ID; score: number } => p.score !== undefined)
    .sort((a, b) => (scoring === 'low' ? a.score - b.score : b.score - a.score));
  scored.forEach((p, i) => {
    const prev = scored[i - 1];
    ranks.set(p.id, prev && prev.score === p.score ? ranks.get(prev.id)! : i + 1);
  });
  return ranks;
}

/** Recalcule les gagnants automatiques après une modification (sauf si modifiés à la main). */
export function withAutoWinners(v: PlayFormValues, scoring: Scoring | undefined): PlayFormValues {
  if (v.winnersTouched) return v;
  if (v.mode === 'competitive') {
    const winners = detectWinners(v.participants, scoring);
    if (!winners) return v;
    return { ...v, participants: v.participants.map((p) => ({ ...p, winner: winners.has(p.playerId) })) };
  }
  if (v.mode === 'teams') {
    const team = detectWinningTeam(v.participants, scoring);
    return team ? { ...v, winningTeam: team } : v;
  }
  return v;
}

export function teamsOf(v: Pick<PlayFormValues, 'participants'>): string[] {
  return distinctValues(v.participants.map((p) => p.team));
}

// ------------------------------------------------------------- construction

export function emptyPlayForm(date: string, gameId = '', mode: Play['mode'] = 'competitive', playerIds: ID[] = []): PlayFormValues {
  return {
    gameId,
    expansionIds: [],
    date,
    mode,
    participants: playerIds.map((playerId) => ({ playerId, score: '', team: '', winner: false })),
    coopResult: '',
    winningTeam: '',
    durationMin: '',
    location: '',
    notes: '',
    winnersTouched: false,
  };
}

export function playToForm(p: Play): PlayFormValues {
  return {
    gameId: p.gameId,
    expansionIds: p.expansionIds ?? [],
    date: p.date,
    mode: p.mode,
    participants: p.participants.map((x) => ({
      playerId: x.playerId,
      score: x.score === undefined ? '' : String(x.score).replace('.', ','),
      team: x.team ?? '',
      winner: x.winner ?? false,
    })),
    coopResult: p.coopResult ?? '',
    winningTeam: p.winningTeam ?? '',
    durationMin: p.durationMin === undefined ? '' : String(p.durationMin),
    location: p.location ?? '',
    notes: p.notes ?? '',
    // Une partie existante : on respecte les gagnants enregistrés.
    winnersTouched: true,
  };
}

function compact<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

export interface BuildPlayContext {
  id: ID;
  now: string;
  game?: Game;
  existing?: Play;
  createdBy?: string;
  photoPaths?: string[];
}

export function buildPlay(v: PlayFormValues, ctx: BuildPlayContext): { play: Play } | { errors: PlayFormErrors } {
  const errors: PlayFormErrors = {};
  if (!v.gameId || !ctx.game) errors.gameId = 'Choisis un jeu.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date)) errors.date = 'Date invalide.';
  if (v.participants.length === 0) errors.participants = 'Ajoute au moins un joueur.';

  const duration = v.durationMin.trim() === '' ? undefined : Number(v.durationMin.trim());
  if (duration !== undefined && (!Number.isInteger(duration) || duration <= 0)) errors.durationMin = 'Durée en minutes (nombre entier).';

  const badScore = v.participants.some((p) => p.score.trim() !== '' && parseScore(p.score) === undefined);
  if (badScore) errors.scores = 'Un score n’est pas un nombre.';

  if (v.mode === 'coop' && !v.coopResult) errors.coopResult = 'Victoire ou défaite ?';
  if (v.mode === 'teams') {
    if (v.participants.some((p) => !p.team.trim())) errors.teams = 'Chaque joueur doit avoir une équipe.';
    else if (teamsOf(v).length < 2) errors.teams = 'Il faut au moins deux équipes.';
  }
  if (Object.keys(errors).length) return { errors };

  const scoring = ctx.game?.scoring ?? 'high';
  const ranks = v.mode === 'competitive' ? computeRanks(v.participants, scoring) : new Map<ID, number>();
  const participants: Participant[] = v.participants.map((p) =>
    compact({
      playerId: p.playerId,
      score: parseScore(p.score),
      team: v.mode === 'teams' ? p.team.trim() : undefined,
      winner: v.mode === 'competitive' ? p.winner : undefined,
      rank: ranks.get(p.playerId),
    }),
  );
  const winningTeam = v.mode === 'teams' && teamsOf(v).includes(v.winningTeam.trim()) ? v.winningTeam.trim() : undefined;

  const play: Play = compact({
    id: ctx.id,
    gameId: v.gameId,
    expansionIds: v.expansionIds.length ? v.expansionIds : undefined,
    date: v.date,
    durationMin: duration,
    location: v.location.trim() || undefined,
    mode: v.mode,
    participants,
    coopResult: v.mode === 'coop' ? (v.coopResult as 'win' | 'loss') : undefined,
    winningTeam,
    notes: v.notes.trim() || undefined,
    photoPaths: ctx.photoPaths?.length ? ctx.photoPaths : undefined,
    // En modification, on garde le créateur d'origine (même absent) : l'éditeur n'est pas l'auteur.
    createdBy: ctx.existing ? ctx.existing.createdBy : ctx.createdBy,
    createdAt: ctx.existing?.createdAt ?? ctx.now,
    updatedAt: ctx.now,
  });
  const check = playSchema.safeParse(play);
  if (!check.success) return { errors: { participants: check.error.issues[0]?.message ?? 'Partie invalide.' } };
  return { play: check.data };
}

export function savePlayOp(play: Play): Op {
  return { kind: 'upsert', collection: 'plays', value: play };
}

/** Chemins des nouvelles photos : photos/plays/<playId>-<n>.<ext>, n après le plus grand existant. */
export function nextPhotoPaths(playId: ID, existing: string[], extensions: string[]): string[] {
  const re = new RegExp(`${playId}-(\\d+)\\.`);
  const max = Math.max(0, ...existing.map((p) => Number(re.exec(p)?.[1] ?? 0)));
  return extensions.map((ext, i) => `photos/plays/${playId}-${max + i + 1}.${ext}`);
}

// ------------------------------------------------------------- suggestions

/** Joueurs actifs, les plus récemment vus à une table en premier. */
export function recentPlayers(players: Player[], plays: Play[]): Player[] {
  const last = new Map<ID, string>();
  for (const p of plays) {
    for (const x of p.participants) {
      const prev = last.get(x.playerId);
      if (!prev || p.date > prev) last.set(x.playerId, p.date);
    }
  }
  return players
    .filter((p) => !p.archived)
    .sort((a, b) => {
      if (a.isMe !== b.isMe) return a.isMe ? -1 : 1;
      const la = last.get(a.id) ?? '';
      const lb = last.get(b.id) ?? '';
      return la === lb ? a.name.localeCompare(b.name, 'fr') : la < lb ? 1 : -1;
    });
}

/** Valeurs par défaut pour un jeu : le mode et les joueurs de la dernière partie. */
export function lastPlayOf(plays: Play[], gameId: ID): Play | undefined {
  let last: Play | undefined;
  for (const p of plays) if (p.gameId === gameId && (!last || p.date >= last.date)) last = p;
  return last;
}

/** Participants repris d'une partie : joueurs actifs, équipes gardées, scores et gagnants vidés. */
function carriedParticipants(play: Play, players: Player[]): ParticipantForm[] {
  const active = new Set(players.filter((p) => !p.archived).map((p) => p.id));
  return play.participants
    .filter((x) => active.has(x.playerId))
    .map((x) => ({ playerId: x.playerId, score: '', team: play.mode === 'teams' ? (x.team ?? '') : '', winner: false }));
}

/**
 * « Rejouer » : même jeu, extensions, mode, joueurs (et équipes) et lieu,
 * à la date donnée. Scores, gagnants, durée, notes et photos repartent de zéro.
 */
export function replayForm(play: Play, players: Player[], date: string): PlayFormValues {
  return {
    ...emptyPlayForm(date, play.gameId, play.mode),
    expansionIds: play.expansionIds ?? [],
    location: play.location ?? '',
    participants: carriedParticipants(play, players),
  };
}

/**
 * Joueurs proposés pour une nouvelle partie de ce jeu : ceux de la dernière
 * partie, « moi » toujours inclus (en premier).
 */
export function suggestedParticipants(plays: Play[], players: Player[], gameId: ID): ParticipantForm[] {
  const me = players.find((p) => p.isMe && !p.archived);
  const last = gameId ? lastPlayOf(plays, gameId) : undefined;
  const carried = last ? carriedParticipants(last, players) : [];
  if (me && !carried.some((x) => x.playerId === me.id)) carried.unshift({ playerId: me.id, score: '', team: '', winner: false });
  return carried;
}

/** Nouvelle partie (éventuellement pour un jeu) : mode et joueurs de la dernière partie de ce jeu. */
export function newPlayForm(plays: Play[], players: Player[], date: string, gameId = ''): PlayFormValues {
  const last = gameId ? lastPlayOf(plays, gameId) : undefined;
  return { ...emptyPlayForm(date, gameId, last?.mode), participants: suggestedParticipants(plays, players, gameId) };
}

/** Les joueurs n'ont pas été touchés : personne, ou seulement « moi », sans score ni équipe. */
export function hasDefaultParticipants(v: Pick<PlayFormValues, 'participants'>, players: Player[]): boolean {
  const me = players.find((p) => p.isMe && !p.archived);
  const ps = v.participants;
  return ps.length === 0 || (ps.length === 1 && ps[0]!.playerId === me?.id && !ps[0]!.score.trim() && !ps[0]!.team.trim());
}

export function locations(plays: Play[]): string[] {
  return distinctValues(plays.map((p) => p.location));
}

export function teamNames(plays: Play[]): string[] {
  return distinctValues(plays.flatMap((p) => p.participants.map((x) => x.team)));
}

// ----------------------------------------------------------------- joueurs

const PLAYER_COLORS = ['#4f46e5', '#db2777', '#059669', '#d97706', '#0891b2', '#7c3aed', '#dc2626', '#65a30d', '#c026d3', '#0d9488'];

export function nextPlayerColor(players: Player[]): string {
  const used = new Set(players.map((p) => p.color));
  return PLAYER_COLORS.find((c) => !used.has(c)) ?? PLAYER_COLORS[players.length % PLAYER_COLORS.length]!;
}

export function findPlayerByName(players: Player[], name: string): Player | undefined {
  return players.find((p) => normalize(p.name) === normalize(name));
}

export function newPlayer(id: ID, name: string, players: Player[]): Player {
  return { id, name: name.trim(), color: nextPlayerColor(players) };
}

export function savePlayerOp(player: Player): Op {
  return { kind: 'upsert', collection: 'players', value: player };
}

/** Un joueur présent dans des parties ne se supprime pas : on l'archive. */
export function playerPlayCount(playerId: ID, plays: Play[]): number {
  return plays.filter((p) => p.participants.some((x) => x.playerId === playerId)).length;
}
