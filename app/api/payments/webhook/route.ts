import { sharedClubStore } from '../../../../lib/infrastructure/store/load-public';
import { handlePaymentWebhook } from '../../../../lib/payments/return';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return handlePaymentWebhook(request, sharedClubStore());
}
