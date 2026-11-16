import { sharedClubStore } from '../../../lib/infrastructure/store/load-public';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-f0-9-]{36}$/.test(id)) return new Response(null, { status: 404 });
  const photo = await sharedClubStore().getInventoryPhoto(id);
  if (!photo) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(Buffer.from(photo, 'base64')), {
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'public, max-age=60',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
