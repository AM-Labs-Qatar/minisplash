'use client';

import { customerImage } from '../../../../lib/domain/product-images';

import { useEffect, useMemo, useState } from 'react';
import { blankPackage, type CustomMenu, type PartyPackage } from '../../../../lib/domain/catalog';
import type { Quantity, StockItem } from '../../../../lib/operations/model';
import { CustomForm, PackageForm, type PackageCatalogSection } from './package-forms';
import { StockMappings } from './stock-mappings';

export type PackageDomainSection = PackageCatalogSection | 'stock';

const CATALOG_SECTIONS: Array<{ id: PackageCatalogSection; label: string; hint: string }> = [
  { id: 'listing', label: 'Listing', hint: 'Name, story, price' },
  { id: 'contents', label: 'Contents', hint: 'Included items & choices' },
  { id: 'addons', label: 'Add-ons', hint: 'Recommended upsells' },
];

const DOMAIN_SECTIONS: Array<{ id: PackageDomainSection; label: string; hint: string }> = [
  ...CATALOG_SECTIONS,
  { id: 'stock', label: 'Stock', hint: 'Inventory recipes' },
];

export function PackageEditor({
  packages,
  custom,
  version,
  stock,
  recipes,
  stockOptions,
  labels,
  initialSource,
}: {
  packages: PartyPackage[];
  custom: CustomMenu;
  version: number;
  stock: StockItem[];
  recipes: Record<string, Quantity[]>;
  stockOptions: string[];
  labels: Record<string, string>;
  initialSource?: string;
}) {
  const archivedSkus = new Set(stock.filter(item => item.archived).map(item => item.sku));
  const archivedNames = [...new Set([
    ...stock.filter(item => item.archived && !stock.some(other => !other.archived && other.name === item.name)).map(item => item.name),
    ...Object.entries(recipes).filter(([source, parts]) => source.startsWith('item:') && parts.some(part => archivedSkus.has(part.sku)))
      .map(([source]) => source.slice(5)),
  ])];
  const coverOptions = (() => {
    const rows = stock.flatMap(item => {
      const imageUrl = customerImage(item);
      return imageUrl && (!item.archived || packages.some(pkg => pkg.coverItem === item.name))
        ? [{ name: item.name, imageUrl }] : [];
    });
    return rows.sort((a, b) => a.name.localeCompare(b.name));
  })();
  const [selected, setSelected] = useState(tabForSource(initialSource, packages, custom) ?? packages[0]?.id ?? 'pricing');
  const [section, setSection] = useState<PackageDomainSection>(initialSource ? 'stock' : 'listing');
  const [visited, setVisited] = useState(() => new Set([selected]));
  const [catalogSection, setCatalogSection] = useState<PackageCatalogSection>('listing');

  const tabs = useMemo(
    () => [
      ...packages.map((pkg) => ({
        id: pkg.id,
        title: pkg.id === 'custom' ? 'Make your own' : `Package ${Number(pkg.no)}`,
        subtitle: pkg.name,
      })),
      { id: 'pricing', title: 'Custom pricing', subtitle: 'Items & extras' },
      { id: 'create', title: 'New package', subtitle: 'Add a package' },
    ],
    [packages],
  );

  useEffect(() => {
    if (selected === 'create' && section === 'stock') setSection('listing');
  }, [selected, section]);

  useEffect(() => {
    if (section !== 'stock') setCatalogSection(section);
  }, [section]);

  const scopeKeys = useMemo(() => {
    if (selected === 'pricing') {
      return Object.keys(recipes).filter((key) => key.startsWith('item:'));
    }
    const pkg = packages.find((item) => item.id === selected);
    if (!pkg) return [];
    const names = new Set<string>([
      ...pkg.fixed,
      ...pkg.groups.flatMap((group) => group.options),
    ]);
    if (pkg.id === 'custom') {
      for (const item of [...custom.basics, ...custom.features, ...custom.seating]) names.add(item.name);
    }
    return [`package:${pkg.id}`, ...[...names].map((name) => `item:${name}`)];
  }, [selected, packages, custom, recipes]);

  const alwaysKeys = useMemo(() => {
    const pkg = packages.find((item) => item.id === selected);
    if (!pkg || selected === 'pricing' || selected === 'create') return undefined;
    return [`package:${pkg.id}`, ...pkg.fixed.map((name) => `item:${name}`)];
  }, [selected, packages]);

  function selectPackage(id: string) {
    setVisited(current => new Set(current).add(id));
    setSelected(id);
    if (id === 'create' && section === 'stock') setSection('listing');
  }

  function changeSection(next: PackageDomainSection) {
    setSection(next);
    if (next !== 'stock') setCatalogSection(next);
  }

  return (
    <>
      <div className="staff-page-title bookings-head">
        <div>
          <h1>Packages</h1>
          <p>Choose a package to edit its details, extras or stock.</p>
        </div>
      </div>
      <div
        className="package-editor-tabs"
        role="tablist"
        aria-label="Package editors"
        onKeyDown={(event) => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
          const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
          const current = buttons.indexOf(event.target as HTMLButtonElement);
          if (current < 0) return;
          event.preventDefault();
          const next =
            event.key === 'Home'
              ? 0
              : event.key === 'End'
                ? buttons.length - 1
                : (current + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
          buttons[next]?.focus();
          buttons[next]?.click();
        }}
      >
        {tabs.map((tab) => (
          <button
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={selected === tab.id}
            aria-controls={`editor-${tab.id}`}
            key={tab.id}
            onClick={() => selectPackage(tab.id)}
          >
            {tab.title}
            <small>{tab.subtitle}</small>
          </button>
        ))}
      </div>
      {packages.map((pkg) => (
        <section role="tabpanel" id={`editor-${pkg.id}`} aria-labelledby={`tab-${pkg.id}`} hidden={selected !== pkg.id} key={pkg.id}>
          {visited.has(pkg.id) ? (
            <>
              <DomainSectionTabs
                packageId={pkg.id}
                sections={DOMAIN_SECTIONS}
                section={section}
                onChange={changeSection}
              />
              <div hidden={section === 'stock'}>
                <PackageForm
                  key={`${pkg.id}:${version}`}
                  pkg={pkg}
                  version={version}
                  stockOptions={stockOptions}
                  coverOptions={coverOptions}
                  archivedNames={archivedNames}
                  section={catalogSection}
                />
              </div>
              {selected === pkg.id && section === 'stock' ? (
                <StockMappings
                  stock={stock}
                  recipes={recipes}
                  labels={labels}
                  version={version}
                  scopeKeys={scopeKeys}
                  alwaysKeys={alwaysKeys}
                  initialSource={initialSource}
                />
              ) : null}
            </>
          ) : null}
        </section>
      ))}
      {visited.has('create') && (
        <section role="tabpanel" id="editor-create" hidden={selected !== "create"} aria-labelledby="tab-create">
          <DomainSectionTabs
            packageId="create"
            sections={CATALOG_SECTIONS}
            section={section === 'stock' ? 'listing' : section}
            onChange={changeSection}
          />
          <PackageForm
            pkg={blankPackage()}
            version={version}
            stockOptions={stockOptions}
            coverOptions={coverOptions}
            archivedNames={archivedNames}
            creating
            section={section === 'stock' ? 'listing' : section}
          />
        </section>
      )}
      <section role="tabpanel" id="editor-pricing" aria-labelledby="tab-pricing" hidden={selected !== 'pricing'}>
        <CustomForm key={version} custom={custom} version={version} stockOptions={stockOptions} />
      </section>
    </>
  );
}

function DomainSectionTabs({
  packageId,
  sections,
  section,
  onChange,
}: {
  packageId: string;
  sections: Array<{ id: PackageDomainSection; label: string; hint: string }>;
  section: PackageDomainSection;
  onChange: (section: PackageDomainSection) => void;
}) {
  return (
    <div
      className="pkg-domain-tabs"
      role="tablist"
      aria-label="Package domain"
      onKeyDown={(event) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
        const current = buttons.indexOf(event.target as HTMLButtonElement);
        if (current < 0) return;
        event.preventDefault();
        const next =
          event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? buttons.length - 1
              : (current + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
        buttons[next]?.focus();
        buttons[next]?.click();
      }}
    >
      {sections.map((tab) => (
        <button
          type="button"
          role="tab"
          id={`domain-${packageId}-${tab.id}`}
          key={tab.id}
          title={tab.hint}
          aria-selected={section === tab.id}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

function tabForSource(source: string | undefined, packages: PartyPackage[], custom: CustomMenu): string | null {
  if (!source) return null;
  if (source.startsWith('package:')) {
    const id = source.slice(8);
    return packages.some((pkg) => pkg.id === id) ? id : null;
  }
  if (!source.startsWith('item:')) return null;
  const name = source.slice(5);
  const owner = packages.find((pkg) => pkg.fixed.some((item) => item === name) || pkg.groups.some((group) => group.options.some((item) => item === name)));
  if (owner) return owner.id;
  const priced = [...custom.basics, ...custom.features, ...custom.seating].some((item) => item.name === name);
  return priced ? 'custom' : null;
}
