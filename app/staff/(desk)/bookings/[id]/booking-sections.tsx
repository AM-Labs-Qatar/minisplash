'use client';

import { useEffect, useState, type ReactNode } from 'react';

const TABS = [
  { id: 'delivery', hash: 'delivery-progress', label: 'Delivery & collection' },
  { id: 'payment', hash: 'booking-payment', label: 'Invoice & payments' },
  { id: 'remarks', hash: 'booking-remarks', label: 'Remarks' },
  { id: 'activity', hash: 'booking-activity', label: 'Activity' },
] as const;

type TabId = (typeof TABS)[number]['id'];

function tabFromHash(hash: string): TabId {
  const clean = hash.replace(/^#/, '');
  const match = TABS.find((tab) => tab.hash === clean || tab.id === clean);
  return match?.id ?? 'delivery';
}

export function BookingSections({
  hidePayment = false,
  summary,
  schedule,
  payment,
  delivery,
  remarks,
  activity,
}: {
  hidePayment?: boolean;
  summary: ReactNode;
  schedule: ReactNode;
  payment: ReactNode;
  delivery: ReactNode;
  remarks: ReactNode;
  activity: ReactNode;
}) {
  const tabs = TABS.filter(row => !hidePayment || row.id !== 'payment');
  const panels: Record<TabId, ReactNode> = { payment, delivery, remarks, activity };
  const [tab, setTab] = useState<TabId>('delivery');

  useEffect(() => {
    const apply = () => { const next = tabFromHash(window.location.hash); setTab(hidePayment && next === 'payment' ? 'delivery' : next); };
    apply();
    window.addEventListener('hashchange', apply);
    return () => window.removeEventListener('hashchange', apply);
  }, [hidePayment]);

  function select(id: TabId) {
    const meta = TABS.find((row) => row.id === id)!;
    setTab(id);
    const url = `${window.location.pathname}${window.location.search}#${meta.hash}`;
    window.history.replaceState(null, '', url);
  }

  return (
    <div className="booking-sections">
      <div id="booking-schedule" className="booking-section-panel">{schedule}</div>
      {summary}
      <div
        className="pkg-domain-tabs booking-section-tabs"
        role="tablist"
        aria-label="Booking sections"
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
        {tabs.map((row) => (
          <button
            key={row.id}
            type="button"
            role="tab"
            id={`booking-tab-${row.id}`}
            aria-selected={tab === row.id}
            aria-controls={row.hash}
            onClick={() => select(row.id)}
          >
            {row.label}
          </button>
        ))}
      </div>
      {tabs.map((row) => (
        <div
          key={row.id}
          role="tabpanel"
          id={row.hash}
          aria-labelledby={`booking-tab-${row.id}`}
          hidden={tab !== row.id}
          className="booking-section-panel"
        >
          {panels[row.id]}
        </div>
      ))}
    </div>
  );
}
