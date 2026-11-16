export function StatusChip({
  value,
  kind = 'booking',
}: {
  value: string;
  kind?: 'booking' | 'payment' | 'fulfillment';
}) {
  return (
    <span className="status-chip" data-kind={kind} data-status={value}>
      {kind === 'payment' && value === 'Void' ? 'Invoice voided' : value}
    </span>
  );
}
