import { applyGatewayEvent } from '../../../../lib/payments/settle';
import { PaymentConfigError, paymentGateway } from '../../../../lib/payments';
import { sharedClubStore } from '../../../../lib/infrastructure/store/load-public';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Gateway → Billing ledger. Idempotent on event id. */
export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get('x-payment-signature');
  try {
    const event = await paymentGateway().parseWebhook(rawBody, signature);
    if (!event) return Response.json({ ok: false, code: 'UNRECOGNIZED_EVENT' }, { status: 400 });
    const result = await applyGatewayEvent(sharedClubStore(), event);
    if (!result.ok) return Response.json({ ok: false, code: 'PAYMENT_CONFLICT' }, { status: 409 });
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof PaymentConfigError) {
      const status = error.code === 'SADAD_REQUIRED' ? 503 : 500;
      return Response.json({ ok: false, code: error.code }, { status });
    }
    return Response.json({ ok: false, code: 'WEBHOOK_REJECTED' }, { status: 400 });
  }
}
