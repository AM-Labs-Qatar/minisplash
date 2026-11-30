import { assignedTo } from '../../../../../../../lib/staff/roles';
import { requireOperationsStaff } from '../../../../../../../lib/operations/access';

export async function GET(request: Request, { params }: { params: Promise<{ id: string; photoId: string }> }) {
  const { store, principal } = await requireOperationsStaff();
  const { id, photoId } = await params;
  const booking = (await store.load()).state.bookings.find(row => row.id === id);
  if (!booking || !assignedTo(booking, principal)) return new Response(null, { status: 404 });
  const photo = await store.getBookingPhoto(id, photoId);
  if (!photo) return new Response(null, { status: 404 });
  const download = new URL(request.url).searchParams.get('download') === '1';
  const filename = `Mini-Splash-${id}-${photoId}`.replace(/[^a-zA-Z0-9_-]/g, '-');
  return new Response(new Uint8Array(Buffer.from(photo, 'base64')), {
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      ...(download ? { 'Content-Disposition': `attachment; filename="${filename}.jpg"` } : {}),
    },
  });
}
