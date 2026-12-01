import { useState } from 'react';
import { demoStore, useData } from '../store/useData';
import { ComingSoon, PageHeader } from '../components/PageHeader';

export function SettingsPage() {
  const kind = useData((s) => s.store.kind);
  const init = useData((s) => s.init);
  const [confirming, setConfirming] = useState(false);

  const resetDemo = async () => {
    demoStore.reset();
    await init();
    setConfirming(false);
  };

  return (
    <>
      <PageHeader title="Paramètres" />
      <section className="mb-4 rounded-2xl border border-stone-200 bg-white p-5">
        <h2 className="font-semibold">Stockage</h2>
        <p className="mt-1 text-sm text-stone-600">
          {kind === 'demo'
            ? 'Mode démo : les données sont enregistrées uniquement dans ce navigateur.'
            : 'Connecté au repo GitHub de données.'}
        </p>
        {kind === 'demo' && (
          <div className="mt-4">
            {confirming ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm">Remettre les données de démo d’origine ?</span>
                <button onClick={() => void resetDemo()} className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white">
                  Réinitialiser
                </button>
                <button onClick={() => setConfirming(false)} className="rounded-lg px-3 py-1.5 text-sm text-stone-600 hover:bg-stone-100">
                  Annuler
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConfirming(true)}
                className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium hover:bg-stone-50"
              >
                Réinitialiser la démo
              </button>
            )}
          </div>
        )}
      </section>
      <ComingSoon phase={2}>
        Connexion GitHub par token (fine-grained, limité au repo de données), choix du repo et de la branche, état de
        synchronisation, export / import JSON.
      </ComingSoon>
    </>
  );
}
