import { loadStaffDesk } from '../actions';
import { CustomForm, PackageForm } from './package-forms';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const metadata = { title: 'Packages · Staff desk' };

export default async function StaffPackagesPage() {
  const snapshot = await loadStaffDesk();
  const { packages, custom } = snapshot.state;
  return (
    <div className="admin-columns">
      {packages.map((pkg) => (
        <PackageForm key={`${pkg.id}:${snapshot.version}`} pkg={pkg} version={snapshot.version} />
      ))}
      <CustomForm key={`custom:${snapshot.version}`} custom={custom} version={snapshot.version} />
    </div>
  );
}
