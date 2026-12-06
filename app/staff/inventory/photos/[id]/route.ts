import { requireInventoryStaff } from '../../../../../lib/operations/access';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { store } = await requireInventoryStaff();
  const { id } = await params;
  if (!/^[a-f0-9-]{36}-stock-[1-6]$/.test(id)) return new Response(null, { status: 404 });
  const photo = await store.getInventoryPhoto(id);
  if (!photo) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(Buffer.from(photo, 'base64')), {
    headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}
