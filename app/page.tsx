import { landingModel } from '../lib/marketing/landing';
import { loadRequestClub } from '../lib/infrastructure/store/load-public';
import { HomeView } from '../components/site/home';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function HomePage() {
  const club = await loadRequestClub();
  return <HomeView model={landingModel(club)} />;
}
