import { loadStaffDesk } from '../actions';
import {PackageEditor} from './package-editor';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const metadata = { title: 'Packages · Staff desk' };

export default async function StaffPackagesPage() {
  const snapshot = await loadStaffDesk();
  const { packages, custom } = snapshot.state;
  return (
    <PackageEditor packages={packages} custom={custom} version={snapshot.version}/>
  );
}
