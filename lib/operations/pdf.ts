import PDFDocument from 'pdfkit';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { today } from '../domain/booking';
import { invoiceBalance, money, type Invoice, type Source } from './model';

const margin = 46;
const ink = '#212121';
const gold = '#dabb66';
const coral = '#a34e52';
const muted = '#5c5550';
const amountFormat = new Intl.NumberFormat('en-QA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

function displayDate(value: string) {
  const date = new Date(value);
  return value && !Number.isNaN(date.getTime()) ? dateFormat.format(date) : value;
}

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

export function invoicePdf(invoice: Invoice, sources: Source[] = [], deliveryZone?: 'inside' | 'outside'): Promise<Buffer> {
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
    const descWidth = width - 190;
    const qtyX = margin + descWidth + 14;
    const rateX = right - 138;
    const amountX = right - 64;
    const numberLabel = 'INV. #' + invoice.number;
    const amount = (minor: number) => amountFormat.format(minor / 100);
    let arabicFont: Buffer | undefined;
    let y = margin;
    const paintPaper = () => doc.rect(0, 0, doc.page.width, doc.page.height).fill('#ffffff');
    paintPaper();

    function font(size = 10, bold = false, color = ink, value = '') {
      if (/[\u0600-\u06ff]/.test(value)) {
        arabicFont ??= readFileSync(join(process.cwd(), 'node_modules/@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-400-normal.woff'));
        doc.font(arabicFont);
      } else {
        doc.font(bold ? 'Helvetica-Bold' : 'Helvetica');
      }
      doc.fontSize(size).fillColor(color);
    }

    function ensureSpace(height: number) {
      if (y + height <= doc.page.height - 82) return false;
      doc.addPage();
      paintPaper();
      font(10, true);
      doc.text(numberLabel, margin, margin, { width, align: 'right' });
      y = margin + 24;
      return true;
    }

    function tableHeader() {
      doc.rect(margin, y, width, 24).fill(gold);
      font(10, true);
      doc.text('Description', margin + 14, y + 7, { width: descWidth });
      doc.text('Qty', qtyX, y + 7, { width: 36, align: 'right' });
      doc.text('Rate', rateX, y + 7, { width: 54, align: 'right' });
      doc.text('Amount', amountX, y + 7, { width: 55, align: 'right' });
      y += 24;
    }

    function chargeRow(charge: Invoice['lines'][number], index: number) {
      const units = charge.name.match(/(?: × (\d+)$|^(\d+) extra chairs?$)/);
      const qty = Number(units?.[1] ?? units?.[2] ?? 1);
      const label = units?.[1] ? charge.name.slice(0, units.index) : charge.name;
      font(10, false, coral, label);
      const height = Math.max(28, doc.heightOfString(label, { width: descWidth }) + 14);
      if (ensureSpace(height + 24)) tableHeader();
      if (index % 2 === 0) doc.rect(margin, y, width, height).fill('#fbfaf7');
      const isPackage = index === 0;
      font(10, isPackage, coral, label);
      doc.text(label, margin + 14, y + 7, { width: descWidth });
      font(10, false, coral);
      doc.text(String(qty.toFixed(2)), qtyX, y + 7, { width: 36, align: 'right' });
      if (charge.amount === null) {
        doc.text('Included', amountX - 12, y + 7, { width: 67, align: 'right' });
      } else {
        const minor = Math.round(charge.amount * 100);
        doc.text(amount(minor / qty), rateX, y + 7, { width: 54, align: 'right' });
        doc.text(amount(minor), amountX - 5, y + 7, { width: 60, align: 'right' });
      }
      y += height;
    }

    function totalRow(label: string, value: string, highlighted = false) {
      const start = margin + width / 2;
      if (highlighted) doc.rect(start, y, width / 2, 24).fill(gold);
      font(10, highlighted);
      doc.text(label, start + 10, y + 7, { width: 123, align: 'right' });
      doc.text(value, right - 115, y + 7, { width: 106, align: 'right' });
      y += highlighted ? 24 : 20;
    }

    font(11, true);
    doc.text(numberLabel, margin, 59, { width, align: 'right' });
    font(9, false, muted);
    doc.text('Booking reference  ' + invoice.bookingId, margin, 77, { width, align: 'right' });
    doc.text(billing.status, margin, 92, { width, align: 'right' });

    if (existsSync(logo)) doc.image(logo, margin + 59, 67, { fit: [110, 118] });
    else {
      font(21, true);
      doc.text('Mini Splash', margin, 116, { width: 226, align: 'center' });
    }
    font(12, true, '#947428');
    doc.text('Big Fun For Little SPLASHERS!', margin, 188, { width: 226, align: 'center' });

    const details = [
      ['Invoice Date', displayDate(invoice.issued)],
      ['Event Date', displayDate(invoice.date)],
      ['Event Time', invoice.time],
      ['Contact', invoice.customer.tel],
      ['Location', invoice.customer.address],
      ['Due Date', displayDate(invoice.due)],
    ].filter(([, value]) => value);
    let detailsY = 230;
    for (const [label, value] of details) {
      font(10);
      doc.text(label + ' :', right - 238, detailsY, { width: 91, align: 'right' });
      font(10, false, ink, value);
      const options = { width: 136, align: 'right' as const };
      doc.text(value!, right - 136, detailsY, options);
      detailsY += Math.max(20, doc.heightOfString(value!, options) + 7);
    }

    const customer = invoice.customer.name || 'Customer';
    font(17, true, ink, customer);
    const customerHeight = doc.heightOfString(customer, { width: 238 });
    const emailHeight = invoice.customer.email ? 17 : 0;
    const customerY = Math.max(253, detailsY - customerHeight - emailHeight - 5);
    font(17, true, ink, customer);
    doc.text(customer, margin, customerY, { width: 238 });
    if (invoice.customer.email) {
      font(9, false, muted);
      doc.text(invoice.customer.email, margin, customerY + customerHeight + 4, { width: 238 });
    }
    y = Math.max(detailsY, doc.y) + 10;
    ensureSpace(54);
    tableHeader();
    const extras = new Set(invoice.selections.filter(value => value.startsWith('Add-on: ')).map(value => value.slice(8)));
    const accountRows = invoice.lines.filter(({ name }) =>
      /^(?:refundable insurance|insurance|package discount|service and staff|delivery to .+)$/i.test(name));
    const activityRows = invoice.lines.filter(row => !accountRows.includes(row));
    const packageLine = activityRows.find(row => row.name === invoice.packageName)
      ?? activityRows.find(row => row.name === 'Booking');
    const includedRows = packageLine ? [packageLine] : activityRows.filter(row => !extras.has(row.name));
    const additionalRows = activityRows.filter(row => !includedRows.includes(row));
    const sum = (rows: Invoice['lines']) => rows.reduce((total, row) => total + Math.round((row.amount ?? 0) * 100), 0) / 100;
    chargeRow({ name: invoice.packageName, amount: sum(includedRows) }, 0);
    const names = itemNames(invoice, sources);
    if (names.length) {
      const items = names.join('  •  ');
      const options = { width: width - 28, lineGap: 2 };
      font(8.5, false, muted, items);
      const height = doc.heightOfString(items, options) + 13;
      if (ensureSpace(height + 24)) tableHeader();
      font(8.5, false, muted, items);
      doc.text(items, margin + 14, y + 4, options);
      y += height;
    }
    const charges = additionalRows.length ? [{ name: 'Add-ons', amount: sum(additionalRows) }, ...accountRows] : accountRows;
    charges.forEach((charge, index) => {
      if (!/^delivery to /i.test(charge.name)) {
        chargeRow(charge, index + 1);
        return;
      }
      const zone = deliveryZone ?? (charge.amount === 100 ? 'inside' : charge.amount === 150 ? 'outside' : undefined);
      chargeRow({ ...charge, name: zone ? `Delivery ${zone} Doha` : 'Delivery' }, index + 1);
    });
    y += 5;

    const ledgerRows = [
      ...(billing.paid ? [['Payments after refunds', money(billing.paid)]] : []),
      ...(billing.credited ? [['Credits', money(billing.credited)]] : []),
      ...(billing.refundDue ? [['Refund due', money(billing.refundDue)]] : []),
      ['Balance due', money(billing.balance)],
    ];
    ensureSpace(52 + ledgerRows.length * 20);
    totalRow('Sub Total', amount(invoice.total));
    totalRow('Total', money(invoice.total), true);
    ledgerRows.forEach(([label, value]) => totalRow(label!, value!));

    y += 23;
    ensureSpace(18);
    font(9, false, muted);
    doc.text('See the Mini Splash customer terms and conditions.', margin, y, {
      width, link: 'https://minisplash-customer.vercel.app/policy',
    });

    const pages = doc.bufferedPageRange();
    for (let page = 0; page < pages.count; page++) {
      doc.switchToPage(page);
      if (pages.count > 1) {
        font(8, false, muted);
        const pageLabel = `Page ${page + 1} of ${pages.count}`;
        doc.text(pageLabel, right - doc.widthOfString(pageLabel), doc.page.height - 64, { lineBreak: false });
      }
      doc.rect(0, doc.page.height - 39, doc.page.width, 39).fill(gold);
      font(16, true);
      const thanks = 'Thank you for Splashing with us!';
      doc.text(thanks, (doc.page.width - doc.widthOfString(thanks)) / 2, doc.page.height - 27, { lineBreak: false });
    }
    doc.end();
  });
}
