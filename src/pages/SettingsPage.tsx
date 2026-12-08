import { useRef, useState, type FormEvent } from 'react';
import { demoStore, useData } from '../store/useData';
import { PageHeader } from '../components/PageHeader';
import { Alert, Button, Field, Section, Segmented } from '../components/ui';
import { setPreference, useThemePreference, type ThemePreference } from '../lib/theme';
import { isStandalone, promptInstall, usePwa } from '../lib/pwa';
import { parseRepo } from '../data/github/config';
import { verifyConnection } from '../data/github/api';
import { backupFileName, buildBackup, importOps, parseBackup, type ImportSummary } from '../data/backup';
import { serialize, type Op } from '../data/ops';
import { DataValidationError } from '../data/validate';
import { downloadText } from '../lib/download';
import { csvFileName, gamesCsv, participationsCsv, playsCsv } from '../data/csv';

const errorMessage = (e: unknown) =>
  e instanceof DataValidationError ? `${e.message}` : e instanceof Error ? e.message : String(e);

// ------------------------------------------------------------- Connexion

function GithubSection() {
  const config = useData((s) => s.config);
  const sync = useData((s) => s.sync);
  const connect = useData((s) => s.connect);
  const disconnect = useData((s) => s.disconnect);

  const [repo, setRepo] = useState(config ? `${config.owner}/${config.repo}` : '');
  const [branch, setBranch] = useState(config?.branch ?? 'main');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [warning, setWarning] = useState<string>();
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    setWarning(undefined);
    const parsed = parseRepo(repo);
    if (!parsed) return setError('Indique le repo sous la forme « utilisateur/nom-du-repo ».');
    if (!token.trim()) return setError('Colle ton token GitHub.');
    setBusy(true);
    try {
      const base = { ...parsed, branch: branch.trim() || 'main', token: token.trim() };
      const check = await verifyConnection(base);
      const warnings = [];
      if (!check.isPrivate) warnings.push('Ce repo est public : tes données (dont les prix d’achat) sont visibles par tous.');
      if (!check.canWrite) warnings.push('Le token n’a que le droit de lecture : l’app sera en lecture seule.');
      await connect({ ...base, login: check.login, canWrite: check.canWrite });
      setToken('');
      setWarning(warnings.join(' ') || undefined);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (config) {
    return (
      <Section title="Connexion GitHub">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-stone-500">Compte</dt>
          <dd className="font-medium">{config.login ?? '—'}</dd>
          <dt className="text-stone-500">Repo de données</dt>
          <dd className="font-medium break-all">
            <a className="text-indigo-700 underline-offset-2 hover:underline" href={`https://github.com/${config.owner}/${config.repo}`} target="_blank" rel="noreferrer">
              {config.owner}/{config.repo}
            </a>
          </dd>
          <dt className="text-stone-500">Branche</dt>
          <dd className="font-medium">{config.branch}</dd>
          <dt className="text-stone-500">Accès</dt>
          <dd className="font-medium">{config.canWrite === false ? 'Lecture seule' : 'Lecture et écriture'}</dd>
        </dl>
        {warning && <div className="mt-4"><Alert tone="warning">{warning}</Alert></div>}
        <div className="mt-4">
          {confirmDisconnect ? (
            <div className="space-y-2">
              <p className="text-sm">
                {sync.pending > 0
                  ? `Attention : ${sync.pending} modification(s) pas encore envoyée(s) seront perdues. Se déconnecter quand même ?`
                  : 'Se déconnecter ? Le token sera effacé de ce navigateur. Tes données restent sur GitHub.'}
              </p>
              <div className="flex gap-2">
                <Button variant="danger" onClick={() => void disconnect()}>Se déconnecter</Button>
                <Button variant="ghost" onClick={() => setConfirmDisconnect(false)}>Annuler</Button>
              </div>
            </div>
          ) : (
            <Button onClick={() => setConfirmDisconnect(true)}>Se déconnecter</Button>
          )}
        </div>
      </Section>
    );
  }

  return (
    <Section
      title="Connexion GitHub"
      description="Tes données sont enregistrées dans un repo GitHub privé, sous forme de fichiers JSON. Le token reste uniquement dans ce navigateur."
    >
      <form onSubmit={(e) => void submit(e)} className="space-y-3">
        <Field
          label="Repo de données"
          placeholder="utilisateur/ludotheque-data"
          value={repo}
          onChange={(e) => setRepo(e.target.value)}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
        />
        <Field label="Branche" value={branch} onChange={(e) => setBranch(e.target.value)} autoCapitalize="off" spellCheck={false} />
        <Field
          label="Token (fine-grained)"
          type="password"
          placeholder="github_pat_…"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          autoComplete="off"
          spellCheck={false}
        />
        {error && <Alert tone="error">{error}</Alert>}
        <Button type="submit" variant="primary" disabled={busy}>
          {busy ? 'Vérification…' : 'Se connecter'}
        </Button>
      </form>

      <details className="mt-5 rounded-lg bg-stone-50 p-3 text-sm text-stone-700">
        <summary className="cursor-pointer font-medium">Comment créer le repo et le token ?</summary>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5">
          <li>
            Crée un repo <strong>privé</strong> (ex. <code>ludotheque-data</code>) en cochant « Add a README » : un repo
            totalement vide n’a pas de branche.
          </li>
          <li>
            Ouvre{' '}
            <a className="text-indigo-700 underline" href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">
              Fine-grained tokens → Generate new token
            </a>
            .
          </li>
          <li>
            <em>Repository access</em> : « Only select repositories » → ton repo de données uniquement.
          </li>
          <li>
            <em>Permissions → Repository permissions → Contents</em> : « Read and write ».
          </li>
          <li>Choisis une date d’expiration, génère le token et colle-le ci-dessus. À l’expiration, l’app te demandera un nouveau token.</li>
        </ol>
      </details>
    </Section>
  );
}

// -------------------------------------------------------- Synchronisation

function SyncSection() {
  const sync = useData((s) => s.sync);
  const retrySync = useData((s) => s.retrySync);
  const discardPending = useData((s) => s.discardPending);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [error, setError] = useState<string>();

  const label = {
    idle: sync.pending ? 'En attente' : 'Tout est synchronisé',
    syncing: 'Synchronisation en cours…',
    offline: 'Hors ligne',
    error: 'Erreur de synchronisation',
  }[sync.state];

  const discard = async () => {
    setError(undefined);
    try {
      await discardPending();
      setConfirmDiscard(false);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Section title="Synchronisation">
      <p className="text-sm">
        <span className="font-medium">{label}</span>
        {sync.pending > 0 && <span className="text-stone-600"> · {sync.pending} modification(s) en attente</span>}
      </p>
      {sync.error && sync.state !== 'idle' && (
        <div className="mt-3">
          <Alert tone={sync.state === 'offline' ? 'warning' : 'error'}>{sync.error}</Alert>
        </div>
      )}
      {error && <div className="mt-3"><Alert tone="error">{error}</Alert></div>}
      {sync.pending > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => void retrySync()} disabled={sync.state === 'syncing'}>
            Réessayer maintenant
          </Button>
          {confirmDiscard ? (
            <>
              <Button variant="danger" onClick={() => void discard()}>Confirmer l’abandon</Button>
              <Button variant="ghost" onClick={() => setConfirmDiscard(false)}>Annuler</Button>
            </>
          ) : (
            <Button variant="ghost" onClick={() => setConfirmDiscard(true)}>Abandonner les modifications en attente</Button>
          )}
        </div>
      )}
    </Section>
  );
}

// ------------------------------------------------------------- Sauvegarde

function BackupSection() {
  const data = useData((s) => s.data);
  const status = useData((s) => s.status);
  const apply = useData((s) => s.apply);
  const fileInput = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ ops: Op[]; summary: ImportSummary; fileName: string }>();
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string>();

  const exportAll = () => {
    downloadText(backupFileName(), serialize(buildBackup(data)));
  };

  const csv = (kind: Parameters<typeof csvFileName>[0], text: string) => downloadText(csvFileName(kind), text, 'text/csv;charset=utf-8');

  const onFile = async (file: File | undefined) => {
    setError(undefined);
    setDone(undefined);
    setPending(undefined);
    if (!file) return;
    try {
      const incoming = parseBackup(await file.text());
      setPending({ ...importOps(data, incoming), fileName: file.name });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const confirmImport = async () => {
    if (!pending) return;
    try {
      // Filet de sécurité : on télécharge l'état actuel avant de le remplacer.
      exportAll();
      await apply(pending.ops, `Import de la sauvegarde ${pending.fileName}`);
      setDone('Import terminé. Une sauvegarde des données précédentes a été téléchargée.');
      setPending(undefined);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const { summary } = pending ?? {};

  return (
    <Section title="Sauvegarde et export" description="La sauvegarde est un fichier JSON unique avec tous tes jeux, parties et joueurs.">
      <div className="flex flex-wrap gap-2">
        <Button onClick={exportAll} disabled={status === 'loading'}>Exporter tout</Button>
        <Button onClick={() => fileInput.current?.click()} disabled={status !== 'ready'}>Importer…</Button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
      </div>
      <div className="mt-4 border-t border-stone-100 pt-4">
        <p className="text-sm font-medium">Export pour tableur (CSV)</p>
        <p className="mt-0.5 mb-3 text-xs text-stone-500">
          Lisible par Excel, LibreOffice ou Google Sheets. Ce n’est pas une sauvegarde : un CSV ne peut pas être réimporté.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => csv('jeux', gamesCsv(data.games))} disabled={status === 'loading' || data.games.length === 0}>
            Jeux
          </Button>
          <Button onClick={() => csv('parties', playsCsv(data.plays, data.games, data.players))} disabled={status === 'loading' || data.plays.length === 0}>
            Parties
          </Button>
          <Button
            onClick={() => csv('participations', participationsCsv(data.plays, data.games, data.players))}
            disabled={status === 'loading' || data.plays.length === 0}
            title="Une ligne par joueur et par partie, pratique pour les tableaux croisés"
          >
            Scores par joueur
          </Button>
        </div>
      </div>
      {error && <div className="mt-3"><Alert tone="error"><span className="whitespace-pre-line">{error}</span></Alert></div>}
      {done && <div className="mt-3"><Alert tone="success">{done}</Alert></div>}
      {pending && summary && (
        <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-semibold">Remplacer toutes tes données par « {pending.fileName} » ?</p>
          <p className="mt-1">
            La sauvegarde contient {summary.counts.games} jeux, {summary.counts.plays} parties et {summary.counts.players} joueurs.
          </p>
          <p className="mt-1">
            {pending.ops.length === 0
              ? 'Elle est identique à tes données actuelles : rien ne changera.'
              : `${summary.added} ajout(s), ${summary.updated} modification(s), ${summary.removed} suppression(s).`}
          </p>
          <p className="mt-1">Tes données actuelles seront d’abord téléchargées par sécurité.</p>
          <div className="mt-3 flex gap-2">
            <Button variant="danger" onClick={() => void confirmImport()} disabled={pending.ops.length === 0}>
              Remplacer mes données
            </Button>
            <Button variant="ghost" onClick={() => setPending(undefined)}>Annuler</Button>
          </div>
        </div>
      )}
    </Section>
  );
}

// ------------------------------------------------------------------ Démo

function DemoSection() {
  const init = useData((s) => s.init);
  const [confirming, setConfirming] = useState(false);

  const resetDemo = async () => {
    demoStore.reset();
    await init();
    setConfirming(false);
  };

  return (
    <Section title="Mode démo" description="Sans connexion, les données sont enregistrées uniquement dans ce navigateur.">
      {confirming ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm">Remettre les données de démo d’origine ?</span>
          <Button variant="danger" onClick={() => void resetDemo()}>Réinitialiser</Button>
          <Button variant="ghost" onClick={() => setConfirming(false)}>Annuler</Button>
        </div>
      ) : (
        <Button onClick={() => setConfirming(true)}>Réinitialiser la démo</Button>
      )}
    </Section>
  );
}

export function SettingsPage() {
  const kind = useData((s) => s.store.kind);

  return (
    <>
      <PageHeader title="Paramètres" />
      <GithubSection />
      {kind === 'github' && <SyncSection />}
      <BackupSection />
      <AppearanceSection />
      <InstallSection />
      {kind === 'demo' && <DemoSection />}
    </>
  );
}

// ------------------------------------------------------------------ Apparence et installation

const themeOptions: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'Système' },
  { value: 'light', label: 'Clair' },
  { value: 'dark', label: 'Sombre' },
];

function AppearanceSection() {
  const pref = useThemePreference();
  return (
    <Section title="Apparence" description="« Système » suit le réglage clair ou sombre de l’appareil.">
      <Segmented label="Thème" value={pref} onChange={setPreference} options={themeOptions} />
    </Section>
  );
}

function InstallSection() {
  const { installPrompt } = usePwa();
  if (isStandalone()) return null;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return (
    <Section title="Installer l’appli" description="Une icône sur l’écran d’accueil, en plein écran, qui s’ouvre même sans réseau.">
      {installPrompt ? (
        <Button variant="primary" onClick={() => void promptInstall()}>Installer</Button>
      ) : ios ? (
        <p className="text-sm text-stone-600">Dans Safari, touche le bouton Partager puis « Sur l’écran d’accueil ».</p>
      ) : (
        <p className="text-sm text-stone-600">Ouvre le menu du navigateur et choisis « Installer l’application » ou « Ajouter à l’écran d’accueil ».</p>
      )}
    </Section>
  );
}
