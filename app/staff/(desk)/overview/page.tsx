import { today } from '../../../../lib/domain/booking';
import { emptyOperations, invoiceBalance } from '../../../../lib/operations/model';
import { availableStock } from '../../../../lib/operations/stock';
import { loadStaffDesk } from '../actions';

export default async function StaffOverview() {
  const { state } = await loadStaffDesk();
  const ops = state.operations ?? emptyOperations();
  const date = today();
  const now = Date.now();
  const awaiting = ops.reservations.filter(row => row.phase === 'delivered' || row.phase === 'collected');
  const upcoming = state.bookings.filter(booking => booking.status === 'Confirmed' && (booking.schedule?.delivery.slice(0,10) ?? booking.date) >= date && !ops.reservations.some(row => row.bookingId === booking.id && ['delivered','collected','returned'].includes(row.phase)));
  const balances = ops.invoices.map(invoice => invoiceBalance(invoice,date));
  const low = ops.stock.filter(item => item.kind === 'consumable' && availableStock(ops,item,now,now + 1,now) <= item.low);
  const cards = [
    { label: 'Upcoming deliveries', count: upcoming.length, href: '/staff/bookings?view=deliveries' },
    { label: 'Outstanding invoices', count: balances.filter(row => row.balance > 0).length, href: '/staff/invoices?view=unpaid' },
    { label: 'Overdue invoices', count: balances.filter(row => row.overdue).length, href: '/staff/invoices?view=overdue' },
    { label: 'Bookings awaiting return', count: awaiting.length, href: '/staff/bookings?view=returns' },
    { label: 'Low consumable stock', count: low.length, href: '/staff/inventory?view=low' },
  ];
  return <div className="operations-desk"><div className="staff-page-title"><h1>Overview</h1><p>{date} · Qatar</p></div><div className="ops-metrics">{cards.map(card => <a className="panel" key={card.href} href={card.href}><strong>{card.count}</strong><span>{card.label}</span></a>)}</div></div>;
}
