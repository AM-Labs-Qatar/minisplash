import PDFDocument from 'pdfkit';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { today } from '../domain/booking';
import { invoiceBalance, money, type Invoice } from './model';

const arabicFont = () => readFileSync(join(process.cwd(), 'node_modules/@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-400-normal.woff'));

export function invoicePdf(invoice: Invoice): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 44, info: { Title: invoice.number, Author: 'Mini Splash' } });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('error', reject);
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    const billing = invoiceBalance(invoice, today());
    const heading = '#215e41';
    doc.font('Helvetica-Bold').fontSize(20).fillColor(heading).text('Mini Splash');
    doc.fontSize(16).text(`Invoice ${invoice.number}${billing.voided ? ' · VOID' : ''}`);
    doc.moveDown(0.5).font('Helvetica').fontSize(10).fillColor('#20343b');
    doc.text(`Booking ${invoice.bookingId}  |  Issued ${invoice.issued}  |  Due ${invoice.due}`);
    doc.text(`Event ${invoice.date}${invoice.time ? ' at ' + invoice.time + ' Qatar' : ''}`);
    doc.moveDown().font('Helvetica-Bold').text('Bill to').font('Helvetica');
    for (const text of Object.values(invoice.customer).filter(Boolean)) {
      if (/[\u0600-\u06ff]/.test(text)) {
        doc.font(arabicFont()).text(text, { align: 'right' }).font('Helvetica');
      } else {
        doc.text(text);
      }
    }
    doc.moveDown().font('Helvetica-Bold').text('Booking charges (QAR)').font('Helvetica');
    for (const line of invoice.lines) {
      doc.text(`${line.name}  ${line.amount === null ? 'Included' : money(Math.round(line.amount * 100))}`);
    }
    if (invoice.selections.length) {
      doc.moveDown().font('Helvetica-Bold').text('Selected options and add-ons').font('Helvetica');
      for (const selection of invoice.selections) doc.text(selection);
    }
    doc.moveDown().font('Helvetica-Bold').text(`Invoiced  ${money(invoice.total)}`);
    doc.font('Helvetica').text(`Payments after refunds  ${money(billing.paid)}`);
    doc.text(`Credits  ${money(billing.credited)}`);
    doc.font('Helvetica-Bold').fillColor(heading).text(`Balance due  ${money(billing.balance)}`);
    if (billing.refundDue > 0) doc.text(`Refund due  ${money(billing.refundDue)}`);
    doc.end();
  });
}
