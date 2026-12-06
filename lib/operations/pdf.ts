import PDFDocument from 'pdfkit';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { today } from '../domain/booking';
import { contactIconPaths, miniSplashContacts } from '../domain/brand-contact';
import { formatQatarTime } from '../domain/qatar-time';
import type { AppLocale } from '../i18n/config';
import { displayPayment } from '../i18n/wizard-display';
import { invoicePresentation } from './invoice-presentation';
import { invoiceBalance, money, type Invoice, type Source } from './model';

const margin = 46;
const ink = '#212121';
const gold = '#dabb66';
const coral = '#a34e52';
const muted = '#5c5550';
const policyUrl = 'https://minisplash-customer.vercel.app/policy';
const amountFormat = new Intl.NumberFormat('en-QA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

type Pair = readonly [string, string];

/** English first, Arabic second. Line item names are not in this table. */
const labels = {
  description: ['Description', 'الوصف'],
  qty: ['Qty', 'الكمية'],
  rate: ['Rate', 'السعر'],
  amount: ['Amount', 'المبلغ'],
  invoiceDate: ['Invoice Date', 'تاريخ الفاتورة'],
  eventDate: ['Event Date', 'تاريخ الحفلة'],
  eventTime: ['Event Time', 'وقت الحفلة'],
  contact: ['Contact', 'التواصل'],
  location: ['Location', 'الموقع'],
  dueDate: ['Due Date', 'تاريخ الاستحقاق'],
  subTotal: ['Sub Total', 'المجموع الفرعي'],
  total: ['Total', 'الإجمالي'],
  payments: ['Payments received', 'المدفوعات المستلمة'],
  credits: ['Credits', 'الأرصدة'],
  refundDue: ['Refund due', 'المبلغ المطلوب رده'],
  refunded: ['Refunds issued', 'المبالغ المستردة'],
  insuranceRefunded: ['Insurance refunded', 'التأمين المسترد'],
  insuranceCredit: ['Insurance refund approved', 'استرداد التأمين المعتمد'],
  balanceDue: ['Balance due', 'الرصيد المستحق'],
  included: ['Included', 'مشمول'],
  bookingRef: ['Booking reference', 'مرجع الحجز'],
  invoiceWord: ['Invoice', 'فاتورة'],
  terms: ['See the Mini Splash customer terms and conditions.', 'راجعوا شروط وأحكام العملاء'],
  thanks: ['Thank you for Splashing with us!', 'شكراً لاختياركم'],
  customer: ['Customer', 'العميل'],
} as const satisfies Record<string, Pair>;

function displayDate(value: string) {
  const date = new Date(value);
  return value && !Number.isNaN(date.getTime()) ? dateFormat.format(date) : value;
}

export function invoicePdf(
  invoice: Invoice,
  sources: Source[] = [],
  deliveryZone?: 'inside' | 'outside',
  locale: AppLocale = 'en',
): Promise<Buffer> {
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
    const qtyWidth = 64;
    const rateWidth = 64;
    const amountWidth = 72;
    const columnGap = 8;
    const descWidth = width - 14 - qtyWidth - columnGap - rateWidth - columnGap - amountWidth;
    const qtyX = margin + 14 + descWidth;
    const rateX = qtyX + qtyWidth + columnGap;
    const amountX = rateX + rateWidth + columnGap;
    const numberLabel = 'INV. #' + invoice.number;
    const amount = (minor: number) => amountFormat.format(minor / 100);
    let arabicReady = false;
    let y = margin;
    const paintPaper = () => doc.rect(0, 0, doc.page.width, doc.page.height).fill('#ffffff');
    paintPaper();

    function ordered(pair: Pair): [string, string] {
      return locale === 'ar' ? [pair[1], pair[0]] : [pair[0], pair[1]];
    }

    function font(size = 10, bold = false, color = ink, value = '') {
      if (/[\u0600-\u06ff]/.test(value)) {
        if (!arabicReady) {
          const arabicFont = readFileSync(join(process.cwd(), 'node_modules/@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-400-normal.woff'));
          doc.registerFont('NotoArabic', arabicFont);
          arabicReady = true;
        }
        doc.font('NotoArabic');
      } else {
        doc.font(bold ? 'Helvetica-Bold' : 'Helvetica');
      }
      doc.fontSize(size).fillColor(color);
    }

    function paintPair(pair: Pair, x: number, yPos: number, box: number, align: 'left' | 'right' | 'center', size = 8, bold = false, color = ink) {
      ordered(pair).forEach((line, index) => {
        font(size, bold, color, line);
        doc.text(line, x, yPos + index * 16, { width: box, align, lineBreak: false });
      });
    }

    function paintPhrase(text: string, yPos: number, size: number, color = muted, link?: string, align: 'right' | 'center' = 'right') {
      if (!/[\u0600-\u06ff]/.test(text)) {
        font(size, false, color, text);
        doc.text(text, margin, yPos, { width, align: align === 'center' ? 'center' : 'left', link });
        return;
      }
      const words = text.split(/\s+/).filter(Boolean);
      font(size, false, color, words[0] ?? text);
      const space = doc.widthOfString(' ');
      const total = words.reduce((sum, word) => sum + doc.widthOfString(word), 0) + space * Math.max(0, words.length - 1);
      let x = align === 'center' ? (doc.page.width + total) / 2 : right;
      for (const word of words) {
        const wordWidth = doc.widthOfString(word);
        x -= wordWidth;
        font(size, false, color, word);
        doc.text(word, x, yPos, { lineBreak: false, link });
        x -= space;
      }
    }

    function ensureSpace(height: number) {
      if (y + height <= doc.page.height - 96) return false;
      doc.addPage();
      paintPaper();
      font(10, true);
      doc.text(numberLabel, margin, margin, { width, align: 'right', lineBreak: false });
      font(8, false, muted, labels.invoiceWord[1]);
      doc.text(labels.invoiceWord[1], margin, margin + 13, { width, align: 'right', lineBreak: false });
      y = margin + 28;
      return true;
    }

    function tableHeader() {
      doc.rect(margin, y, width, 48).fill(gold);
      paintPair(labels.description, margin + 14, y + 8, descWidth, 'left', 8, true);
      paintPair(labels.qty, qtyX, y + 8, qtyWidth, 'right', 8, true);
      paintPair(labels.rate, rateX, y + 8, rateWidth, 'right', 8, true);
      paintPair(labels.amount, amountX, y + 8, amountWidth, 'right', 8, true);
      y += 48;
    }

    function chargeRow(charge: Invoice['lines'][number], index: number) {
      const units = charge.name.match(/(?: × (\d+)$|^(\d+) extra chairs?$)/);
      const qty = Number(units?.[1] ?? units?.[2] ?? 1);
      const label = units?.[1] ? charge.name.slice(0, units.index) : charge.name;
      font(10, false, coral, label);
      const height = Math.max(32, doc.heightOfString(label, { width: descWidth }) + 14);
      if (ensureSpace(height + 48)) tableHeader();
      if (index % 2 === 0) doc.rect(margin, y, width, height).fill('#fbfaf7');
      const isPackage = index === 0;
      font(10, isPackage, coral, label);
      doc.text(label, margin + 14, y + 8, { width: descWidth });
      font(10, false, coral);
      doc.text(String(qty.toFixed(2)), qtyX, y + 8, { width: qtyWidth, align: 'right' });
      if (charge.amount === null) {
        paintPair(labels.included, rateX, y + 6, right - rateX, 'right', 8, false, coral);
      } else {
        const minor = Math.round(charge.amount * 100);
        doc.text(amount(minor / qty), rateX, y + 8, { width: rateWidth, align: 'right' });
        doc.text(amount(minor), amountX, y + 8, { width: amountWidth, align: 'right' });
      }
      y += height;
    }

    function totalRow(pair: Pair, value: string, highlighted = false) {
      const rowHeight = 40;
      const valueWidth = 108;
      const labelWidth = width / 2 - 8;
      const start = right - valueWidth - labelWidth;
      if (highlighted) doc.rect(start, y, labelWidth + valueWidth, rowHeight).fill(gold);
      paintPair(pair, start, y + 4, labelWidth - 8, 'right', 8, highlighted);
      font(10, highlighted);
      doc.text(value, right - valueWidth, y + 8, { width: valueWidth - 4, align: 'right', lineBreak: false });
      y += rowHeight;
    }

    let metaY = 48;
    function metaLine(text: string, size: number, bold = false, color = ink) {
      font(size, bold, color, text);
      doc.text(text, margin, metaY, { width, align: 'right', lineBreak: false });
      metaY += 16;
    }
    const [invoicePrimary, invoiceSecondary] = ordered(labels.invoiceWord);
    if (invoicePrimary === labels.invoiceWord[0]) metaLine(numberLabel, 11, true);
    else metaLine(invoicePrimary, 9);
    if (invoiceSecondary === labels.invoiceWord[0]) metaLine(numberLabel, 11, true);
    else metaLine(invoiceSecondary, 8, false, muted);
    const reference = labels.bookingRef[0] + '  ' + invoice.bookingId;
    const [refPrimary, refSecondary] = ordered(labels.bookingRef);
    metaLine(refPrimary === labels.bookingRef[0] ? reference : refPrimary, 9, false, muted);
    metaLine(refSecondary === labels.bookingRef[0] ? reference : refSecondary, 8, false, muted);
    const statusEn = displayPayment('en', billing.status);
    const statusAr = displayPayment('ar', billing.status);
    const statusLines = statusEn === statusAr ? [statusEn] : ordered([statusEn, statusAr]);
    for (const line of statusLines) metaLine(line, 9, false, muted);

    if (existsSync(logo)) doc.image(logo, margin + 59, 67, { fit: [110, 118] });
    else {
      font(21, true);
      doc.text('Mini Splash', margin, 116, { width: 226, align: 'center' });
    }
    font(12, true, '#947428');
    doc.text('Big Fun For Little SPLASHERS!', margin, 188, { width: 226, align: 'center' });

    for (const [index, { icon, label, href }] of miniSplashContacts.filter(contact => contact.icon !== 'whatsapp').entries()) {
      const contactY = 209 + index * 13;
      doc.save().translate(margin + 65, contactY).scale(0.4);
      const shape = doc.path(contactIconPaths[icon]);
      if (icon === 'phone') shape.lineWidth(2).stroke(muted);
      else shape.fill(muted);
      doc.restore();
      font(9, false, muted);
      doc.text(label, margin + 80, contactY, { lineBreak: false, link: href });
    }

    const detailRows: Array<[Pair, string]> = [
      [labels.invoiceDate, displayDate(invoice.issued)],
      [labels.eventDate, displayDate(invoice.date)],
      [labels.eventTime, invoice.time ? formatQatarTime(invoice.time) : ''],
      [labels.contact, invoice.customer.tel],
      [labels.location, invoice.customer.address],
      [labels.dueDate, displayDate(invoice.due)],
    ];
    const details = detailRows.filter((entry) => entry[1]);
    let detailsY = 236;
    for (const [pair, value] of details) {
      const [primary, secondary] = ordered(pair);
      font(9, false, ink, value);
      const valueWidth = Math.min(150, doc.widthOfString(value) + 8);
      doc.text(value, right - valueWidth, detailsY, { width: valueWidth, align: 'right', lineBreak: false });
      font(8, false, ink, primary);
      const primaryWidth = doc.widthOfString(primary);
      doc.text(primary, right - valueWidth - 22 - primaryWidth, detailsY + 1, { lineBreak: false });
      font(8, false, muted, secondary);
      const secondaryWidth = doc.widthOfString(secondary);
      doc.text(secondary, right - valueWidth - 32 - primaryWidth - secondaryWidth, detailsY + 1, { lineBreak: false });
      detailsY += 18;
    }

    const named = invoice.customer.name.trim();
    const customerLines = named ? [named] : [...ordered(labels.customer)];
    font(17, true, ink, customerLines[0] ?? '');
    let customerHeight = 0;
    for (const line of customerLines) {
      font(named ? 17 : 14, true, ink, line);
      customerHeight += doc.heightOfString(line, { width: 238 }) + 2;
    }
    const emailHeight = invoice.customer.email ? 17 : 0;
    const customerY = Math.max(268, detailsY - customerHeight - emailHeight - 5);
    let customerCursor = customerY;
    for (const line of customerLines) {
      font(named ? 17 : 14, true, ink, line);
      const lineHeight = doc.heightOfString(line, { width: 238 });
      doc.text(line, margin, customerCursor, { width: 238 });
      customerCursor += lineHeight + 2;
    }
    if (invoice.customer.email) {
      font(9, false, muted);
      doc.text(invoice.customer.email, margin, customerCursor + 2, { width: 238 });
    }
    y = Math.max(detailsY, customerCursor + emailHeight) + 12;
    ensureSpace(70);
    tableHeader();
    const { packageCharge, items: names, charges } = invoicePresentation(invoice, sources, deliveryZone);
    chargeRow(packageCharge, 0);
    if (names.length) {
      const items = names.join('  •  ');
      const options = { width: width - 28, lineGap: 2 };
      font(8.5, false, muted, items);
      const height = doc.heightOfString(items, options) + 13;
      if (ensureSpace(height + 48)) tableHeader();
      font(8.5, false, muted, items);
      doc.text(items, margin + 14, y + 4, options);
      y += height;
    }
    charges.forEach((charge, index) => chargeRow(charge, index + 1));
    y += 8;

    const insuranceCredit = invoice.entries.filter(entry => entry.type === 'credit' && ['Insurance refund approved', 'Insurance refund'].includes(entry.reference))
      .reduce((sum, entry) => sum + entry.amount, 0);
    const refunded = invoice.entries.filter(entry => entry.type === 'refund').reduce((sum, entry) => sum + entry.amount, 0);
    const paid = billing.paid + refunded;
    const insuranceRefunded = invoice.entries.filter(entry => entry.type === 'refund' && entry.reference.startsWith('Insurance refund · '))
      .reduce((sum, entry) => sum + entry.amount, 0);
    const insurancePending = Math.min(billing.refundDue, Math.max(0, insuranceCredit - insuranceRefunded));
    const ledgerRows: Array<[Pair, string]> = [
      ...(paid ? [[labels.payments, money(paid)] as [Pair, string]] : []),
      ...(billing.credited > insuranceCredit ? [[labels.credits, money(billing.credited - insuranceCredit)] as [Pair, string]] : []),
      ...(insurancePending ? [[labels.insuranceCredit, money(insurancePending)] as [Pair, string]] : []),
      ...(insuranceRefunded ? [[labels.insuranceRefunded, money(insuranceRefunded)] as [Pair, string]] : []),
      ...(refunded > insuranceRefunded ? [[labels.refunded, money(refunded - insuranceRefunded)] as [Pair, string]] : []),
      ...(billing.refundDue ? [[labels.refundDue, money(billing.refundDue)] as [Pair, string]] : []),
      [labels.balanceDue, money(billing.balance)],
    ];
    ensureSpace(90 + ledgerRows.length * 40);
    totalRow(labels.subTotal, amount(invoice.total));
    totalRow(labels.total, money(invoice.total), true);
    ledgerRows.forEach(([pair, value]) => totalRow(pair, value));

    y += 12;
    ensureSpace(40);
    const [termsPrimary, termsSecondary] = ordered(labels.terms);
    paintPhrase(termsPrimary, y, 9, muted, policyUrl);
    paintPhrase(termsSecondary, y + 14, 9, muted, policyUrl);

    const pages = doc.bufferedPageRange();
    for (let page = 0; page < pages.count; page++) {
      doc.switchToPage(page);
      if (pages.count > 1) {
        font(8, false, muted);
        const pageLabel = `Page ${page + 1} of ${pages.count}`;
        doc.text(pageLabel, right - doc.widthOfString(pageLabel), doc.page.height - 78, { lineBreak: false });
      }
      paintPhrase(labels.thanks[1], doc.page.height - 58, 11, ink, undefined, 'center');
      doc.rect(0, doc.page.height - 39, doc.page.width, 39).fill(gold);
      font(14, true);
      const thanks = labels.thanks[0];
      doc.text(thanks, (doc.page.width - doc.widthOfString(thanks)) / 2, doc.page.height - 26, { lineBreak: false });
    }
    doc.end();
  });
}
