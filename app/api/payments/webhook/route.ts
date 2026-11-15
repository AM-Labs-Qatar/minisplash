import { applyGatewayEvent } from '../../../../lib/payments/settle';
import { paymentGateway } from '../../../../lib/payments';
import { sharedClubStore } from '../../../../lib/infrastructure/store/load-public';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Gateway → Billing ledger. Idempotent on event id. */
export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get('stripe-signature') ?? request.headers.get('x-payment-signature');
  try {
    const event = await paymentGateway().parseWebhook(rawBody, signature);
    if (!event) return Response.json({ ok: false, message: 'Unrecognized event.' }, { status: 400 });
    const result = await applyGatewayEvent(sharedClubStore(), event);
    if (!result.ok) return Response.json(result, { status: 409 });
    return Response.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Webhook failed.';
    return Response.json({ ok: false, message }, { status: 400 });
  }
}
