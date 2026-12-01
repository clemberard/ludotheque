import { ComingSoon, PageHeader } from '../components/PageHeader';

export function NewPlayPage() {
  return (
    <>
      <PageHeader title="Nouvelle partie" />
      <ComingSoon phase={4}>
        Formulaire rapide : jeu, date, mode (compétitif / coop / équipes), joueurs, scores, gagnant détecté selon le
        sens du score du jeu, durée, lieu, notes et photos.
      </ComingSoon>
    </>
  );
}
