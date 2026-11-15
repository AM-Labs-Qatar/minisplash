import { CUSTOM } from '../../../../lib/domain/catalog';
import { emptyOperations } from '../../../../lib/operations/model';
import { loadStaffDesk } from '../actions';
import { PackageEditor } from './package-editor';
import { StockMappings } from './stock-mappings';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const metadata = { title: 'Packages · Staff desk' };

const seatingNames = new Set(CUSTOM.seating.map((item) => item.name));
const itemLabel = (name: string) => (seatingNames.has(name) ? `Tables & chairs for ${name}` : name);

export default async function StaffPackagesPage({ searchParams }: { searchParams: Promise<{ mapping?: string }> }) {
  const { mapping } = await searchParams;
  const snapshot = await loadStaffDesk();
  const { packages, custom } = snapshot.state;
  const ops = snapshot.state.operations ?? emptyOperations();
  const packageNames = new Map(packages.map((pkg) => [pkg.id, pkg.name]));
  const labels = Object.fromEntries(
    Object.keys(ops.recipes).map((key) => [
      key,
      key.startsWith('package:')
        ? `${packageNames.get(key.slice(8)) ?? key.slice(8)} · setup supplies`
        : itemLabel(key.slice(5)),
    ]),
  );
  return (
    <>
      <PackageEditor packages={packages} custom={custom} version={snapshot.version} />
      <StockMappings key={mapping} initialSource={mapping} stock={ops.stock} recipes={ops.recipes} labels={labels} version={snapshot.version} />
    </>
  );
}
