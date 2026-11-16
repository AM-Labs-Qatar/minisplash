import PDFDocument from 'pdfkit';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { today } from '../domain/booking';
import { invoiceBalance, money, type Invoice, type Source } from './model';

const margin = 46;
const ink = '#212121';
const gold = '#dabb66';
const muted = '#5c5550';
const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

function itemNames(invoice: Invoice, sources: Source[]) {
  const counts = new Map<string, number>();
  for (const { key, quantity } of sources) {
    if (!key.startsWith('item:')) continue;
    const name = key.slice(5);
    counts.set(name, (counts.get(name) ?? 0) + quantity);
  }
  if (counts.size) return [...counts].map(([name, qty]) => qty > 1 ? `${name} × ${qty}` : name);

  const names = new Set(invoice.selections.flatMap(selection => {
    if (selection.startsWith('Add-on: ')) return [selection.slice(8)];
    const colon = selection.indexOf(': ');
    if (colon < 0 || selection.startsWith('Extra chairs: ')) return [selection];
    return selection.slice(colon + 2).split(', ');
  }));
  for (const { name } of invoice.lines) {
    if (name !== invoice.packageName && !/^(?:refundable insurance|insurance|package discount|service and staff|delivery to .+)$/i.test(name)) names.add(name);
  }
  return [...names];
}

export function invoicePdf(invoice: Invoice, sources: Source[] = []): Promise<Buffer> {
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
    const numberLabel = 'INV. #' + invoice.number;
    let arabicFont: Buffer | undefined;
    let y = margin;

    function font(size = 10, bold = false, color = ink, value = '') {
      if (/[\u0600-\u06ff]/.test(value)) {
        arabicFont ??= readFileSync(join(process.cwd(), 'node_modules/@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-400-normal.woff'));
        doc.font(arabicFont);
      } else {
        doc.font(bold ? 'Helvetica-Bold' : 'Helvetica');
      }
      doc.fontSize(size).fillColor(color);
    }

    function paintPaper() {
      doc.rect(0, 0, doc.page.width, doc.page.height).fill('#ffffff');
    }

    function packageHeading(continued = false) {
      const title = invoice.packageName;
      font(15, true, ink, title);
      const options = { width: width - 165 };
      const height = Math.max(38, doc.heightOfString(title, options) + 20);
      doc.roundedRect(margin, y, width, height, 6).fill(gold);
      font(15, true, ink, title);
      doc.text(title, margin + 13, y + 11, options);
      if (!continued) {
        font(14, true);
        doc.text(money(invoice.total), right - 143, y + 11, { width: 130, align: 'right' });
      }
      y += height + 11;
    }

    function continuedPage() {
      doc.addPage();
      paintPaper();
      font(10, true);
      doc.text(numberLabel, margin, margin, { width, align: 'right' });
      y = margin + 24;
      packageHeading(true);
    }

    paintPaper();
    if (existsSync(logo)) doc.image(logo, margin, y, { fit: [57, 57] });
    else {
      font(14, true);
      doc.text('Mini Splash', margin, y + 9, { width: 175 });
    }
    font(11, true);
    doc.text(numberLabel, margin, y + 4, { width, align: 'right' });
    font(9, false, muted);
    doc.text(invoice.bookingId + '  |  ' + billing.status, margin, y + 22, { width, align: 'right' });

    y += 67;
    const customer = invoice.customer.name || 'Customer';
    const date = new Date(invoice.date);
    const eventDate = Number.isNaN(date.getTime()) ? invoice.date : dateFormat.format(date);
    const event = [eventDate, invoice.time].filter(Boolean).join('  |  ');
    font(11, true, ink, customer);
    doc.text(customer, margin, y, { width: width - 178 });
    const customerEnd = doc.y;
    font(10, false, muted);
    doc.text(event, right - 168, y, { width: 168, align: 'right' });
    y = Math.max(customerEnd, doc.y) + 9;
    packageHeading();

    const names = itemNames(invoice, sources);
    if (names.length) {
      font(9, true, muted);
      doc.text('Items', margin + 13, y, { width: width - 26 });
      y = doc.y + 5;
      const colWidth = (width - 40) / 2;
      for (let index = 0; index < names.length; index += 2) {
        const row = names.slice(index, index + 2);
        const height = Math.max(...row.map(name => {
          font(10, false, ink, name);
          return doc.heightOfString(name, { width: colWidth - 10 });
        })) + 5;
        if (y + height > doc.page.height - 100) continuedPage();
        row.forEach((name, column) => {
          const x = margin + 13 + column * (colWidth + 14);
          doc.circle(x + 2, y + 5, 1.6).fill(gold);
          font(10, false, ink, name);
          doc.text(name, x + 10, y, { width: colWidth - 10 });
        });
        y += height;
      }
    }

    const paymentNote = billing.refundDue > 0 ? 'Refund due  ' + money(billing.refundDue)
      : billing.balance > 0 && billing.balance !== invoice.total ? 'Balance due  ' + money(billing.balance) : '';
    if (y + 64 > doc.page.height - margin) continuedPage();
    if (paymentNote) {
      y += 8;
      font(10, true);
      doc.text(paymentNote, margin, y, { width, align: 'right' });
      y = doc.y;
    }
    y += 14;
    doc.moveTo(margin, y).lineTo(right, y).strokeColor(gold).stroke();
    font(9, false, muted);
    doc.text('Thank you for Splashing with us!', margin, y + 9, { width });
    doc.end();
  });
}
