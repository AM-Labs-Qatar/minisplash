import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export const runtime = 'nodejs';
export const dynamic = 'force-static';

export async function GET() {
  const worker = await readFile(join(process.cwd(), 'node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs'), 'utf8');
  return new Response(worker, {
    headers: { 'Content-Type': 'text/javascript; charset=utf-8' },
  });
}
