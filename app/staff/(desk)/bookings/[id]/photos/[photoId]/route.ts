import { requireOperationsStaff } from '../../../../../../../lib/operations/access';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; photoId: string }> }) {
  const { store } = await requireOperationsStaff();
  const { id, photoId } = await params;
  const photo = await store.getBookingPhoto(id, photoId);
  if (!photo) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(Buffer.from(photo, 'base64')), {
    headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}
