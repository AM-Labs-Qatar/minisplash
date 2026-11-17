import { landingModel } from '../../lib/marketing/landing';
import { loadRequestClub } from '../../lib/infrastructure/store/load-public';
import { HomeView } from '../../components/site/home';
import { requireLocale } from './locale';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const club = await loadRequestClub();
  const resolved = requireLocale(locale);
  return <HomeView model={landingModel(club, resolved)} locale={resolved} />;
}
