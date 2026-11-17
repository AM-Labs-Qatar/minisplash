import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import type { AppLocale } from '../i18n/config';
import type { Invoice } from './model';
import { invoicePdf } from './pdf';

const invoice: Invoice = {
  number: 'MSI-000099',
  bookingId: 'MS-ABCDEFABCD',
  currency: 'QAR',
  issued: '2026-11-01T00:00:00.000Z',
  due: '2026-11-08T00:00:00.000Z',
  customer: { name: 'Nora', email: 'nora@example.com', tel: '+97455550199', address: 'Al Sadd' },
  date: '2026-12-01T00:00:00.000Z',
  time: '15:00',
  packageName: 'Mini Play',
  selections: ['Add-on: Face Painting'],
  lines: [
    { name: 'Mini Play', amount: 900 },
    { name: 'Face Painting', amount: 150 },
    { name: 'Refundable insurance', amount: 250 },
    { name: 'Delivery to Al Sadd', amount: 100 },
  ],
  total: 140000,
  entries: [],
};

function pdfStreams(pdf: Buffer): string {
  const raw = pdf.toString('latin1');
  let decoded = '';
  const marker = /stream\r?\n/g;
  let match: RegExpExecArray | null;
  while ((match = marker.exec(raw))) {
    const start = match.index + match[0].length;
    const end = raw.indexOf('endstream', start);
    if (end < 0) break;
    const data = pdf.subarray(start, end);
    try {
      decoded += inflateSync(data).toString('latin1');
    } catch {
      decoded += data.toString('latin1');
    }
    decoded += '\n';
  }
  return decoded;
}

function latinText(decoded: string): string {
  let text = '';
  const hex = /<([0-9A-Fa-f\s]+)>/g;
  let match: RegExpExecArray | null;
  while ((match = hex.exec(decoded))) {
    const digits = (match[1] ?? '').replace(/\s+/g, '');
    if (digits.length < 2 || digits.length % 2 !== 0) continue;
    let word = '';
    let ascii = true;
    for (let index = 0; index < digits.length; index += 2) {
      const code = Number.parseInt(digits.slice(index, index + 2), 16);
      if (code < 32 || code > 126) {
        ascii = false;
        break;
      }
      word += String.fromCharCode(code);
    }
    if (ascii) text += word;
  }
  return text;
}

function arabicMapped(decoded: string): string {
  const glyphs = new Map<number, string>();
  const blockStart = decoded.indexOf('beginbfrange');
  const blockEnd = decoded.indexOf('endbfrange');
  const block = blockStart >= 0 ? decoded.slice(blockStart, blockEnd) : '';
  const range = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*\[([^\]]*)\]/.exec(block);
  if (range) {
    const start = Number.parseInt(range[1] ?? '', 16);
    const slots = [...(range[3] ?? '').matchAll(/<([0-9A-Fa-f]*)>/g)].map((item) => item[1] ?? '');
    slots.forEach((code, index) => {
      if (!code) return;
      glyphs.set(start + index, String.fromCharCode(Number.parseInt(code, 16)));
    });
  }
  const cmapAt = decoded.indexOf('begincmap');
  const cmapEnd = decoded.indexOf('endcmap');
  const body = cmapAt < 0 ? decoded : decoded.slice(0, cmapAt) + decoded.slice(cmapEnd + 'endcmap'.length);
  let text = '';
  for (const match of body.matchAll(/<([0-9A-Fa-f]+)>/g)) {
    const digits = match[1] ?? '';
    if (digits.length < 4 || digits.length % 4 !== 0) continue;
    let word = '';
    let mapped = true;
    for (let index = 0; index < digits.length; index += 4) {
      const char = glyphs.get(Number.parseInt(digits.slice(index, index + 4), 16));
      if (!char) {
        mapped = false;
        break;
      }
      word += char;
    }
    if (mapped) text += `${word}\n`;
  }
  return text;
}

function hasArabic(text: string, word: string) {
  const flat = text.replaceAll('\n', '');
  const reversed = [...word].reverse().join('');
  return flat.includes(word) || flat.includes(reversed);
}

async function openInvoice(locale: AppLocale) {
  const pdf = await invoicePdf(invoice, [{ key: 'item:Face Painting', quantity: 1 }], 'inside', locale);
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  expect(pdf.includes(Buffer.from('%%EOF'))).toBe(true);
  expect(pdf.toString('latin1')).toContain('/Type /Page');
  expect(pdf.toString('latin1')).toMatch(/\/Count 1[\s/]/);
  const decoded = pdfStreams(pdf);
  const arabic = arabicMapped(decoded);
  return { latin: latinText(decoded), arabic };
}

describe('customer invoice pdf', () => {
  it('opens in English with bilingual chrome and English line names', async () => {
    const { latin, arabic } = await openInvoice('en');
    expect(latin).toContain('Description');
    expect(latin).toContain('Sub Total');
    expect(latin).toContain('INV. #MSI-000099');
    expect(latin).toContain('Booking reference');
    expect(latin).toContain('MS-ABCDEFABCD');
    expect(latin).toContain('Mini Play');
    expect(latin).toContain('Refundable insurance');
    expect(latin).toContain('Delivery inside Doha');
    expect(hasArabic(arabic, 'الوصف')).toBe(true);
    expect(hasArabic(arabic, 'السعر')).toBe(true);
    expect(hasArabic(arabic, 'فاتورة')).toBe(true);
    expect(hasArabic(arabic, 'لعب صغير')).toBe(false);
  });

  it('opens in Arabic with the same English line names', async () => {
    const { latin, arabic } = await openInvoice('ar');
    expect(latin).toContain('Description');
    expect(latin).toContain('Qty');
    expect(latin).toContain('Balance due');
    expect(latin).toContain('Mini Play');
    expect(latin).toContain('Refundable insurance');
    expect(latin).toContain('Face Painting');
    expect(latin).not.toContain('لعب صغير');
    expect(hasArabic(arabic, 'الوصف')).toBe(true);
    expect(hasArabic(arabic, 'السعر')).toBe(true);
    expect(hasArabic(arabic, 'فاتورة')).toBe(true);
  });
});
