import { CUSTOM } from '../../../../lib/domain/catalog';
import { packageStockOptions } from '../../../../lib/operations/package-stock';
import { emptyOperations } from '../../../../lib/operations/model';
import { loadStaffDesk } from '../actions';
import { PackageEditor } from './package-editor';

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
  const labels: Record<string, string> = Object.fromEntries(
    Object.keys(ops.recipes).map((key) => [
      key,
      key.startsWith('package:')
        ? `${packageNames.get(key.slice(8)) ?? key.slice(8)} · setup supplies`
        : itemLabel(key.slice(5)),
    ]),
  );
  for (const pkg of packages) {
    const setup = `package:${pkg.id}`;
    if (!labels[setup]) labels[setup] = `${pkg.name} · setup supplies`;
    for (const name of [...pkg.fixed, ...pkg.groups.flatMap((group) => group.options)]) {
      const key = `item:${name}`;
      if (!labels[key]) labels[key] = itemLabel(name);
    }
  }
  return (
    <PackageEditor
      key={mapping ?? "packages"}
      packages={packages}
      custom={custom}
      version={snapshot.version}
      stock={ops.stock}
      stockOptions={[...packageStockOptions(ops).keys()].sort((a, b) => a.localeCompare(b))}
      recipes={ops.recipes}
      labels={labels}
      initialSource={mapping}
    />
  );
}
