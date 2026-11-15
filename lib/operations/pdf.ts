import PDFDocument from 'pdfkit';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { today } from '../domain/booking';
import { invoiceBalance, money, type Invoice } from './model';

const ink = '#20343b';
const green = '#215e41';
const muted = '#52656b';
const lineColor = '#dce7df';
const margin = 44;

export function invoicePdf(invoice: Invoice): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin, bufferPages: true, info: { Title: invoice.number, Author: 'Mini Splash' } });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('error', reject);
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    const billing = invoiceBalance(invoice, today());
    const width = doc.page.width - 2 * margin;
    const right = margin + width;
    const logo = join(process.cwd(), 'public/assets/brand-logo.png');

    function font(size = 10, bold = false, color = ink) {
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(size).fillColor(color);
    }

    function rule(y: number) {
      doc.moveTo(margin, y).lineTo(right, y).strokeColor(lineColor).lineWidth(0.7).stroke();
    }

    function ensureSpace(height: number) {
      if (doc.y + height <= doc.page.height - margin - 22) return;
      doc.addPage();
      font(10, true, green);
      doc.text('Mini Splash  /  ' + invoice.number, margin, margin);
      doc.moveDown();
    }

    function heading(label: string) {
      ensureSpace(46);
      font(11, true, green);
      doc.text(label, margin, doc.y);
      doc.moveDown(0.45);
    }

    function row(label: string, amount: string, emphasized = false, onBreak?: () => void) {
      font(10, emphasized);
      const height = Math.max(28, doc.heightOfString(label, { width: width - 146 }) + 16);
      const page = doc.bufferedPageRange().count;
      ensureSpace(height + (onBreak ? 28 : 0));
      if (doc.bufferedPageRange().count !== page) onBreak?.();
      const y = doc.y;
      if (emphasized) doc.rect(margin, y, width, height).fill('#eaf5ed');
      font(10, emphasized, emphasized ? green : ink);
      doc.text(label, margin + 10, y + 8, { width: width - 146 });
      doc.text(amount, right - 130, y + 8, { width: 120, align: 'right' });
      rule(y + height);
      doc.x = margin;
      doc.y = y + height;
    }

    function chargesHeader() {
      const y = doc.y;
      doc.rect(margin, y, width, 26).fill(green);
      font(9, true, '#ffffff');
      doc.text('Description', margin + 10, y + 8);
      doc.text('Amount (QAR)', right - 130, y + 8, { width: 120, align: 'right' });
      doc.x = margin;
      doc.y = y + 26;
    }

    if (existsSync(logo)) doc.image(logo, margin, margin, { fit: [50, 50] });
    font(16, true, green);
    doc.text('Mini Splash', margin + 62, margin + 9, { width: 200 });
    font(9, false, muted);
    doc.text('Party rentals and delivery', margin + 62, margin + 31);
    font(24, true, green);
    doc.text('Invoice', right - 170, margin, { width: 170, align: 'right' });
    font(10, true);
    doc.text(invoice.number, right - 170, margin + 31, { width: 170, align: 'right' });
    font(9, true, muted);
    doc.text(billing.status.toUpperCase(), right - 170, margin + 46, { width: 170, align: 'right' });
    rule(margin + 66);

    const metaY = margin + 81;
    [
      ['Booking reference', invoice.bookingId],
      ['Issued', invoice.issued],
      ['Due date', invoice.due],
    ].forEach(([label, value], index) => {
      const x = margin + index * width / 3;
      font(9, true, muted);
      doc.text(label!, x, metaY, { width: width / 3 - 8 });
      font(10);
      doc.text(value!, x, metaY + 15, { width: width / 3 - 8 });
    });
    doc.y = metaY + 41;
    heading('Bill to');
    let arabicFont: Buffer | undefined;
    for (const value of Object.values(invoice.customer).filter(Boolean)) {
      ensureSpace(36);
      font();
      if (/[\u0600-\u06ff]/.test(value)) {
        arabicFont ??= readFileSync(join(process.cwd(), 'node_modules/@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-400-normal.woff'));
        doc.font(arabicFont).text(value, margin, doc.y, { width, align: 'right' });
      } else {
        doc.text(value, margin, doc.y, { width });
      }
    }
    font();
    doc.moveDown();
    heading('Event');
    font();
    doc.text(invoice.packageName, margin, doc.y);
    doc.text(invoice.date + (invoice.time ? ' at ' + invoice.time + ' Qatar time' : ''), margin, doc.y);
    doc.moveDown();

    ensureSpace(60);
    chargesHeader();
    for (const charge of invoice.lines) {
      row(charge.name, charge.amount === null ? 'Included' : money(Math.round(charge.amount * 100)), false, chargesHeader);
    }
    doc.moveDown();
    ensureSpace(billing.refundDue > 0 ? 150 : 122);
    row('Invoiced total', money(invoice.total));
    row('Payments after refunds', money(billing.paid));
    row('Credits', money(billing.credited));
    row('Balance due', money(billing.balance), true);
    if (billing.refundDue > 0) row('Refund due', money(billing.refundDue), true);

    if (invoice.selections.length) {
      doc.moveDown();
      heading('Selected options and add-ons');
      for (const selection of invoice.selections) {
        ensureSpace(30);
        font();
        doc.text(selection, margin, doc.y, { width });
        doc.moveDown(0.3);
      }
    }

    const pages = doc.bufferedPageRange();
    for (let page = 0; page < pages.count; page++) {
      doc.switchToPage(page);
      const y = doc.page.height - margin - 4;
      rule(y - 7);
      font(8, false, muted);
      doc.text('Mini Splash  /  ' + invoice.number, margin, y, { lineBreak: false });
      doc.text(`Page ${page + 1} of ${pages.count}`, right - 92, y, { width: 92, align: 'right', lineBreak: false });
    }
    doc.end();
  });
}
