import { redirect } from 'next/navigation';

export default async function InvoiceRedirect({ params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  redirect(`/staff/invoices/${encodeURIComponent(number)}/pdf?view=inline`);
}
