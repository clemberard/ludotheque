/** Configuration de la connexion GitHub, stockée uniquement dans le localStorage. */
export interface GithubConfig {
  owner: string;
  repo: string;
  branch: string;
  token: string;
  /** Login GitHub du propriétaire du token (sert pour Play.createdBy). */
  login?: string;
  /**
   * false si le compte n'a pas le droit d'écrire sur le repo : l'app passe en lecture seule.
   * (C'est le droit du compte, pas du token : un token limité à la lecture n'est détecté
   * qu'au premier envoi, qui échoue avec une erreur de permission explicite.)
   */
  canWrite?: boolean;
}

const KEY = 'ludotheque:github';

export function loadConfig(): GithubConfig | undefined {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return undefined;
    const c = JSON.parse(raw) as Partial<GithubConfig>;
    if (!c.owner || !c.repo || !c.branch || !c.token) return undefined;
    return c as GithubConfig;
  } catch {
    return undefined;
  }
}

export function saveConfig(config: GithubConfig): void {
  localStorage.setItem(KEY, JSON.stringify(config));
}

export function clearConfig(): void {
  localStorage.removeItem(KEY);
}

/** 'owner/repo' (ou une URL GitHub collée) → { owner, repo }. */
export function parseRepo(input: string): { owner: string; repo: string } | undefined {
  const cleaned = input
    .trim()
    .replace(/^https?:\/\/github\.com\//, '')
    .replace(/^git@github\.com:/, '')
    .replace(/\.git$/, '')
    .replace(/\/+$/, '');
  const match = /^([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)$/.exec(cleaned);
  return match ? { owner: match[1]!, repo: match[2]! } : undefined;
}

/** Identifiant des données locales (cache, file d'attente) pour un repo + branche. */
export function storageKey(config: Pick<GithubConfig, 'owner' | 'repo' | 'branch'>): string {
  return `${config.owner}/${config.repo}@${config.branch}`.toLowerCase();
}
