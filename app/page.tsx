import { landingModel } from '../lib/landing';
import { loadRequestClub } from '../lib/store/load-public';
import { HomeView } from './home';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function HomePage() {
  const club = await loadRequestClub();
  return <HomeView model={landingModel(club)} />;
}
