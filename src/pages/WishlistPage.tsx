import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../store/useData';
import { PageHeader } from '../components/PageHeader';
import { GameThumb } from '../components/GameThumb';
import { Alert, Button, buttonClass } from '../components/ui';
import { GamepadIcon } from '../components/Icons';
import { priorityLabel, wishDetails, wishlist, wishlistText } from '../collection/wishlist';
import { formatPrice, plural } from '../lib/format';
import { downloadBlob } from '../lib/download';
import { wishlistImage } from '../lib/wishlistImage';
import { useCanEdit } from '../hooks/useCanEdit';

const tone = {
  high: 'bg-violet-100 text-violet-800',
  medium: 'bg-indigo-50 text-indigo-700',
  low: 'bg-stone-100 text-stone-600',
} as const;

/** Liste d'envies à partager (Noël, anniversaires…). Rien n'est mis en ligne : on copie, on partage ou on télécharge. */
export function WishlistPage() {
  const games = useData((s) => s.data.games);
  const players = useData((s) => s.data.players);
  const canEdit = useCanEdit();
  const groups = useMemo(() => wishlist(games), [games]);
  const count = groups.reduce((n, g) => n + g.items.length, 0);
  const me = players.find((p) => p.isMe);
  const title = me && me.name.toLowerCase() !== 'moi' ? `Les envies de ${me.name}` : 'Ma liste d’envies';
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string }>();
  const [busy, setBusy] = useState(false);

  const text = () => wishlistText(groups, title);
  const run = async (action: () => Promise<string | undefined>) => {
    setMessage(undefined);
    setBusy(true);
    try {
      const done = await action();
      if (done) setMessage({ tone: 'success', text: done });
    } catch (e) {
      // L'utilisateur a fermé la feuille de partage : pas une erreur.
      if (!(e instanceof DOMException && e.name === 'AbortError')) setMessage({ tone: 'error', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  const copy = () =>
    run(async () => {
      await navigator.clipboard.writeText(text());
      return 'Liste copiée : il ne reste plus qu’à la coller dans un message.';
    });
  const share = () =>
    run(async () => {
      await navigator.share({ title, text: text() });
      return undefined;
    });
  const image = () =>
    run(async () => {
      const blob = await wishlistImage(groups, title);
      const file = new File([blob], 'liste-envies.png', { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title });
        return undefined;
      }
      downloadBlob(file.name, blob);
      return 'Image téléchargée.';
    });

  return (
    <>
      <PageHeader title="Liste d’envies" subtitle={count ? `${plural(count, 'idée')} de cadeau, à partager avec la famille` : undefined} />

      {count === 0 ? (
        <div className="empty-state">
          <p>Ta liste d’envies est vide.</p>
          {canEdit && (
            <p className="mt-2">
              Ajoute un jeu avec le statut « Liste d’envies ».{' '}
              <Link to="/jeux/nouveau" className="font-medium text-indigo-700 hover:underline">
                Ajouter un jeu
              </Link>
            </p>
          )}
        </div>
      ) : (
        <>
          <div className="mb-2 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            {'share' in navigator && (
              <Button variant="primary" onClick={() => void share()} disabled={busy} className="col-span-2">
                Partager la liste
              </Button>
            )}
            <Button onClick={() => void copy()} disabled={busy}>
              Copier le texte
            </Button>
            <Button onClick={() => void image()} disabled={busy}>
              En image
            </Button>
          </div>
          <p className="mb-4 text-xs text-stone-500">Rien n’est mis en ligne : la liste part seulement là où tu la colles ou l’envoies.</p>
          {message && (
            <div className="mb-4">
              <Alert tone={message.tone}>{message.text}</Alert>
            </div>
          )}

          <div className="space-y-5">
            {groups.map((g) => (
              <section key={g.priority}>
                <h2 className="mb-2.5 flex items-center gap-2 px-1 text-lg font-bold">
                  {priorityLabel[g.priority]}
                  <span className={`rounded-full px-2 py-0.5 font-sans text-xs font-semibold ${tone[g.priority]}`}>{g.items.length}</span>
                </h2>
                <ul className="card divide-y divide-stone-100 overflow-hidden">
                  {g.items.map((item) => {
                    const details = wishDetails(item);
                    return (
                      <li key={item.game.id}>
                        <Link to={`/jeux/${item.game.id}`} className="flex items-center gap-3 px-3.5 py-3 transition active:bg-stone-50 md:hover:bg-stone-50">
                          <GameThumb game={item.game} className="size-13 shrink-0 rounded-2xl text-sm shadow-sm" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold">{item.game.name}</p>
                            {details && (
                              <p className="flex items-center gap-1 truncate text-xs text-stone-500">
                                {(item.game.medium ?? item.base?.medium) === 'video' && <GamepadIcon className="size-3.5 shrink-0" strokeWidth={2.2} />}
                                {details}
                              </p>
                            )}
                          </div>
                          {item.game.wish?.price !== undefined && (
                            <span className="shrink-0 text-sm font-semibold tabular-nums">{formatPrice(item.game.wish.price)}</span>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
          {canEdit && (
            <Link to="/jeux/nouveau?statut=envie" className={buttonClass('ghost', 'mt-4')}>
              + Ajouter une envie
            </Link>
          )}
        </>
      )}
    </>
  );
}
