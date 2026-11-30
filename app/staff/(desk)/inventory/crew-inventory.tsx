import type { StockItem } from '../../../../lib/operations/model';

export function CrewInventory({ stock }: { stock: StockItem[] }) {
  return <div className="operations-desk"><header className="staff-page-title"><h1>Inventory</h1><a className="button small light" href="/staff/schedule">My schedule</a></header><section className="panel"><h2>Equipment &amp; supplies</h2><p className="muted">View stock here. Report damage or missing items on the assigned booking.</p><div className="crew-stock-grid">{stock.filter(item => !item.archived).sort((a,b) => a.name.localeCompare(b.name)).map(item => <article key={item.sku} className="crew-stock-item">{item.imageUrl && <img src={item.imageUrl} alt="" loading="lazy" />}<div><strong>{item.name}</strong><small>{item.sku}</small><span>{item.quantity} total stock</span></div></article>)}</div></section></div>;
}
