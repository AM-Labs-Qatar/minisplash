import type { BookingEvidence } from '../../../../../lib/operations/evidence';
import type { Inspection, Exception } from '../../../../../lib/operations/model';
import type { ReactNode } from 'react';

export function ReturnReport({ rows, issues, visit, remarks, stockName, gallery }: {
  rows: Inspection[];
  issues: Exception[];
  visit: BookingEvidence[];
  remarks: (BookingEvidence & { text: string })[];
  stockName: (sku: string) => string;
  gallery: (entry: BookingEvidence, label: string) => ReactNode;
}) {
  const exceptions = rows.filter(row => row.damaged || row.missing);
  const ready = rows.filter(row => !row.damaged && !row.missing);

  return <section className="return-report" aria-label="Return inspection">
    <h3>Return inspection</h3>
    {exceptions.length === 0 && <p className="return-ready">No damage or missing items reported.</p>}
    {exceptions.map(row => {
      const name = stockName(row.sku);
      const notes = [
        ...visit.filter(entry => entry.remarkSku === row.sku || (!entry.remarkSku && entry.remark?.startsWith(name + ' · ')))
          .map(entry => ({ ...entry, text: entry.remark ?? '' })),
        ...remarks.filter(entry => entry.text.startsWith(`Item: ${name} (${row.sku})`)),
      ];
      return <article className="return-exception" key={row.sku}>
        <div className="return-exception-heading">
          <strong>{name}</strong>
          <div className="return-badges">
            {row.damaged > 0 && <span data-condition="damaged">{row.damaged} damaged</span>}
            {row.missing > 0 && <span data-condition="missing">{row.missing} missing</span>}
            {row.quantity > 0 && <span data-condition="ready">{row.quantity} ready</span>}
          </div>
        </div>
        {issues.filter(issue => issue.sku === row.sku && issue.resolved).map(issue =>
          <small key={issue.id}>{issue.quantity} {issue.kind}: {issue.resolution ?? 'resolved in Inventory'}</small>
        )}
        {notes.map(entry => <div className="return-evidence" key={entry.id}>
          {entry.text && <p>{entry.text}</p>}
          {gallery(entry, `${name} photos`)}
        </div>)}
      </article>;
    })}
    {ready.length > 0 && <details><summary>Ready items ({ready.length})</summary>
      <ul className="booking-packed-items">{ready.map(row => <li key={row.sku}><span>{stockName(row.sku)}</span><strong>{row.quantity} ready</strong></li>)}</ul>
    </details>}
  </section>;
}
