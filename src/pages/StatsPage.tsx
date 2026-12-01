import { ComingSoon, PageHeader } from '../components/PageHeader';

export function StatsPage() {
  return (
    <>
      <PageHeader title="Statistiques" />
      <ComingSoon phase={5}>
        Jeux les plus joués, « la honte de l’étagère », stats par joueur, coût par partie, parties par mois, heatmap
        et plus longue série.
      </ComingSoon>
    </>
  );
}
