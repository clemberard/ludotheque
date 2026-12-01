import { useEffect, useRef, useState } from 'react';
import { compressImage } from '../lib/image';
import { usePhotoUrl } from '../hooks/usePhotoUrl';
import { Button } from './ui';

export interface NewPhoto {
  key: string;
  blob: Blob;
  preview: string;
}

function StoredPhoto({ path, onRemove }: { path: string; onRemove: () => void }) {
  const { url, failed } = usePhotoUrl(path);
  return (
    <div className="relative">
      {url ? (
        <img src={url} alt="" className="size-24 rounded-xl object-cover" />
      ) : (
        <div className="flex size-24 items-center justify-center rounded-xl bg-stone-100 text-xs text-stone-500">
          {failed ? 'Introuvable' : '…'}
        </div>
      )}
      <RemoveButton onClick={onRemove} />
    </div>
  );
}

function RemoveButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Retirer la photo"
      className="absolute -top-2 -right-2 flex size-7 items-center justify-center rounded-full bg-stone-900 text-sm text-white dark:bg-stone-300 shadow"
    >
      ×
    </button>
  );
}

interface Props {
  existing: string[];
  onExistingChange: (paths: string[]) => void;
  added: NewPhoto[];
  onAddedChange: (photos: NewPhoto[]) => void;
}

/** Photos d'une partie : celles déjà enregistrées + les nouvelles (compressées dès la sélection). */
export function PhotoPicker({ existing, onExistingChange, added, onAddedChange }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const addedRef = useRef(added);
  addedRef.current = added;
  useEffect(() => () => addedRef.current.forEach((p) => URL.revokeObjectURL(p.preview)), []);

  const pick = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    setError(undefined);
    const next: NewPhoto[] = [];
    for (const file of files) {
      try {
        const blob = await compressImage(file);
        next.push({ key: crypto.randomUUID(), blob, preview: URL.createObjectURL(blob) });
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    }
    onAddedChange([...added, ...next]);
    setBusy(false);
    if (input.current) input.current.value = '';
  };

  return (
    <div>
      <div className="flex flex-wrap gap-3">
        {existing.map((path) => (
          <StoredPhoto key={path} path={path} onRemove={() => onExistingChange(existing.filter((p) => p !== path))} />
        ))}
        {added.map((photo) => (
          <div key={photo.key} className="relative">
            <img src={photo.preview} alt="" className="size-24 rounded-xl object-cover" />
            <RemoveButton
              onClick={() => {
                URL.revokeObjectURL(photo.preview);
                onAddedChange(added.filter((p) => p.key !== photo.key));
              }}
            />
          </div>
        ))}
      </div>
      <div className="mt-3">
        <Button onClick={() => input.current?.click()} disabled={busy}>
          {busy ? 'Compression…' : '+ Ajouter des photos'}
        </Button>
      </div>
      <input ref={input} type="file" accept="image/*" multiple className="hidden" onChange={(e) => void pick(e.target.files)} />
      {error && <p className="mt-2 text-xs text-red-700">{error}</p>}
    </div>
  );
}
