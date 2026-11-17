import { today } from '../../../../lib/domain/booking';
import { formatQatarDateTime } from '../../../../lib/domain/qatar-time';
import { emptyOperations, hasLowStockAlert, invoiceBalance, money } from '../../../../lib/operations/model';
import { availableStock } from '../../../../lib/operations/stock';
import { staffDate, staffMoney } from '../../../../lib/staff/desk';
import { loadStaffDesk } from '../actions';
import { bookingNextAction } from '../bookings/next-action';
import { StatusChip } from '../bookings/status-chip';

export const metadata = { title: 'Overview · Staff desk' };

export default async function StaffOverview() {
  const { state } = await loadStaffDesk();
  const ops = state.operations ?? emptyOperations();
  const date = today();
  const now = Date.now();

  const requested = state.bookings
    .filter((booking) => booking.status === 'Requested')
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

  const deliveries = state.bookings
    .filter((booking) => {
      const hold = ops.reservations.find((row) => row.bookingId === booking.id && row.phase !== 'released');
      const phase = hold?.phase ?? 'Unscheduled';
      return (
        booking.status === 'Confirmed' &&
        !['delivered', 'collected', 'returned'].includes(phase) &&
        (booking.schedule?.delivery.slice(0, 10) ?? booking.date) >= date
      );
    })
    .sort((a, b) => {
      const left = a.schedule?.delivery ?? `${a.date}T99:99`;
      const right = b.schedule?.delivery ?? `${b.date}T99:99`;
      return left.localeCompare(right);
    })
    .slice(0, 8);

  const returns = state.bookings.filter((booking) =>
    ops.reservations.some(
      (row) => row.bookingId === booking.id && (row.phase === 'delivered' || row.phase === 'collected'),
    ),
  );

  const invoiceRows = ops.invoices
    .map((invoice) => ({ invoice, billing: invoiceBalance(invoice, date) }))
    .filter((row) => row.billing.balance > 0)
    .sort((a, b) => a.invoice.due.localeCompare(b.invoice.due))
    .slice(0, 8);

  const overdueCount = ops.invoices.filter((invoice) => invoiceBalance(invoice, date).overdue).length;
  const lowStock = ops.stock
    .filter((item) => hasLowStockAlert(item, availableStock(ops, item, now, now + 1, now)))
    .slice(0, 6);

  const tasks = [...state.bookings]
    .sort((a, b) => {
      const time = (booking: typeof a) => booking.schedule?.delivery ?? booking.date;
      return time(a).localeCompare(time(b)) || a.id.localeCompare(b.id);
    })
    .flatMap(booking => {
      const action = bookingNextAction(booking, ops, date);
      return action ? [{ booking, action }] : [];
    });
  const renderTask = ({ booking, action }: (typeof tasks)[number]) => (
    <li key={booking.id}>
      <a href={`/staff/bookings/${booking.id}${action[2]}`}>
        <strong>{action[0]}</strong>
        <span>{booking.name || booking.id} · {staffDate(booking.date)}</span>
      </a>
    </li>
  );
  const activity = ops.activity.slice().reverse().slice(0, 8);

  const metrics = [
    { label: 'New requests', count: requested.length, href: '/staff/bookings?status=Requested', alert: requested.length > 0 },
    { label: 'Upcoming deliveries', count: deliveries.length, href: '/staff/bookings?view=deliveries', alert: false },
    { label: 'Awaiting return', count: returns.length, href: '/staff/bookings?view=returns', alert: returns.length > 0 },
    { label: 'Outstanding invoices', count: invoiceRows.length, href: '/staff/invoices?view=unpaid', alert: invoiceRows.length > 0 },
    { label: 'Overdue invoices', count: overdueCount, href: '/staff/invoices?view=overdue', alert: overdueCount > 0 },
    { label: 'Low stock', count: lowStock.length, href: '/staff/inventory?view=low', alert: lowStock.length > 0 },
  ];

  return (
    <div className="operations-desk overview-desk">
      <div className="staff-page-title bookings-head">
        <div>
          <h1>Overview</h1>
          <p>{staffDate(date)}, Qatar</p>
        </div>
      </div>

      <section className="panel overview-panel attention-panel" aria-labelledby="booking-tasks">
        <div className="overview-panel-head">
          <h2 id="booking-tasks">Needs attention <span className="attention-count">{tasks.length}</span></h2>
          <a href="/staff/bookings">View bookings</a>
        </div>
        {tasks.length ? (
          <>
            <ul className="attention-list">{tasks.slice(0, 4).map(renderTask)}</ul>
            {tasks.length > 4 && <details className="attention-more">
              <summary>Show {tasks.length - 4} more</summary>
              <ul className="attention-list">{tasks.slice(4).map(renderTask)}</ul>
            </details>}
          </>
        ) : <p className="empty">No booking actions pending.</p>}
      </section>

      <section className="ops-metrics" aria-label="Key metrics">
        {metrics.map((card) => (
          <a
            className={card.alert ? 'panel metric-card metric-alert' : 'panel metric-card'}
            key={card.href + card.label}
            href={card.href}
          >
            <strong>{card.count}</strong>
            <span>{card.label}</span>
          </a>
        ))}
      </section>

      <div className="overview-grid">
        <section className="panel staff-bookings overview-panel">
          <div className="overview-panel-head">
            <h2>New requests</h2>
            <a href="/staff/bookings?status=Requested">View all</a>
          </div>
          {requested.length === 0 ? (
            <p className="empty">No open requests.</p>
          ) : (
            <div className="table-wrap">
              <table className="table bookings-table">
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Customer</th>
                    <th scope="col">Package</th>
                    <th scope="col" className="num">
                      Total
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {requested.slice(0, 6).map((booking) => (
                    <tr key={booking.id}>
                      <td>
                        <a className="cell-stack" href={`/staff/bookings/${booking.id}`}>
                          <span className="cell-primary">{staffDate(booking.date)}</span>
                          <span className="cell-secondary">{booking.id}</span>
                        </a>
                      </td>
                      <td>
                        <span className="cell-stack">
                          <span className="cell-primary">{booking.name || '-'}</span>
                          {booking.tel ? (
                            <a className="cell-secondary cell-link" href={`tel:${booking.tel.replace(/\s+/g, '')}`}>
                              {booking.tel}
                            </a>
                          ) : null}
                        </span>
                      </td>
                      <td>
                        <span className="cell-primary">{booking.packageName || booking.packageId}</span>
                      </td>
                      <td className="num">
                        <span className="cell-primary">{staffMoney(booking.quote ?? 0)}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="panel staff-bookings overview-panel">
          <div className="overview-panel-head">
            <h2>Upcoming deliveries</h2>
            <a href="/staff/bookings?view=deliveries">View all</a>
          </div>
          {deliveries.length === 0 ? (
            <p className="empty">No upcoming deliveries.</p>
          ) : (
            <div className="table-wrap">
              <table className="table bookings-table">
                <thead>
                  <tr>
                    <th scope="col">When</th>
                    <th scope="col">Customer</th>
                    <th scope="col">Stage</th>
                  </tr>
                </thead>
                <tbody>
                  {deliveries.map((booking) => {
                    const hold = ops.reservations.find((row) => row.bookingId === booking.id && row.phase !== 'released');
                    const when = booking.schedule?.delivery?.replace('T', ' ') ?? staffDate(booking.date);
                    return (
                      <tr key={booking.id}>
                        <td>
                          <a className="cell-stack" href={`/staff/bookings/${booking.id}`}>
                            <span className="cell-primary">{when}</span>
                            <span className="cell-secondary">{booking.packageName || booking.packageId}</span>
                          </a>
                        </td>
                        <td>
                          <span className="cell-stack">
                            <span className="cell-primary">{booking.name || '-'}</span>
                            {booking.tel ? (
                              <a className="cell-secondary cell-link" href={`tel:${booking.tel.replace(/\s+/g, '')}`}>
                                {booking.tel}
                              </a>
                            ) : null}
                          </span>
                        </td>
                        <td>
                          <StatusChip kind="fulfillment" value={hold?.phase ?? 'Unscheduled'} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="panel staff-bookings overview-panel">
          <div className="overview-panel-head">
            <h2>Outstanding invoices</h2>
            <a href="/staff/invoices?view=unpaid">View all</a>
          </div>
          {invoiceRows.length === 0 ? (
            <p className="empty">No balances due.</p>
          ) : (
            <div className="table-wrap">
              <table className="table bookings-table">
                <thead>
                  <tr>
                    <th scope="col">Booking</th>
                    <th scope="col">Due</th>
                    <th scope="col" className="num">
                      Balance
                    </th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {invoiceRows.map(({ invoice, billing }) => (
                    <tr key={invoice.number}>
                      <td>
                        <a className="cell-stack" href={`/staff/bookings/${invoice.bookingId}`}>
                          <span className="cell-ref">{invoice.bookingId}</span>
                          <span className="cell-secondary">{invoice.number} · {invoice.customer.name || '—'}</span>
                        </a>
                      </td>
                      <td>
                        <time dateTime={invoice.due}>{staffDate(invoice.due)}</time>
                      </td>
                      <td className="num">
                        <strong>{money(billing.balance)}</strong>
                      </td>
                      <td>
                        <StatusChip kind="payment" value={billing.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="panel overview-panel">
          <div className="overview-panel-head">
            <h2>Inventory and returns</h2>
          </div>
          <ul className="overview-attention">
            {lowStock.map((item) => (
              <li key={item.sku}>
                <a href="/staff/inventory?view=low">
                  <strong>{item.name}</strong>
                  <span>
                    Free now {Math.max(0, availableStock(ops, item, now, now + 1, now))}, alert at {item.low}
                  </span>
                </a>
              </li>
            ))}
            {returns.slice(0, 4).map((booking) => (
              <li key={booking.id}>
                <a href={`/staff/bookings/${booking.id}`}>
                  <strong>{booking.name || booking.id}</strong>
                  <span>Awaiting return or inspection</span>
                </a>
              </li>
            ))}
            {!lowStock.length && !returns.length ? <li className="empty">Nothing waiting right now.</li> : null}
          </ul>
          {activity.length > 0 ? (
            <>
              <h3 className="overview-activity-title">Recent activity</h3>
              <ul className="ops-list overview-activity">
                {activity.map((row) => (
                  <li key={row.id}>
                    {row.text}
                    <br />
                    <small>
                      {row.actor}
                      {', '}
                      {formatQatarDateTime(row.at)}
                      {row.bookingId ? (
                        <>
                          {' '}
                          <a href={`/staff/bookings/${row.bookingId}`}>{row.bookingId}</a>
                        </>
                      ) : null}
                    </small>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>
      </div>
    </div>
  );
}
