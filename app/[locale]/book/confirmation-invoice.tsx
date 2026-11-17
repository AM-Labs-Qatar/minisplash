'use client';

import { useEffect, useState } from 'react';
import { Icon } from '../../../components/ui/icons';
import type { AppLocale } from '../../../lib/i18n/config';
import { messages, t } from '../../../lib/i18n/messages';

export function ConfirmationInvoice({ bookingId, number, token, locale = 'en' }: {
  bookingId: string;
  number: string;
  token?: string;
  locale?: AppLocale;
}) {
  const invoice = messages(locale).done.invoice;
  const [pdf, setPdf] = useState<{ file: File; url: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    let url: string | undefined;

    async function prepareInvoice() {
      try {
        const response = await fetch(`/book/invoice/${encodeURIComponent(bookingId)}?locale=${locale}`, {
          signal: controller.signal,
          headers: token ? { 'x-booking-confirmation': token } : undefined,
          cache: 'no-store',
          referrerPolicy: 'no-referrer',
        });
        if (!response.ok || !response.headers.get('content-type')?.startsWith('application/pdf')) {
          throw new Error('Invoice unavailable.');
        }
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        const file = new File([blob], `${number}.pdf`, { type: 'application/pdf' });
        url = URL.createObjectURL(file);
        setPdf({ file, url });
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }

    void prepareInvoice();
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [bookingId, locale, number, token, attempt]);

  async function shareInvoice() {
    if (!pdf) return;
    setMessage('');
    try {
      const files = [pdf.file];
      if (navigator.share && navigator.canShare?.({ files })) {
        await navigator.share({ files, title: t(invoice.shareTitle, { number }) });
      } else {
        setMessage(invoice.shareFallback);
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setMessage(invoice.shareFailed);
      }
    }
  }

  return (
    <section className="confirmation-invoice" aria-labelledby="confirmation-invoice-title">
      <h2 id="confirmation-invoice-title">{invoice.title}</h2>
      <p>{number}</p>
      {pdf ? <div className="confirmation-invoice-actions">
        <a className="button small light" href={pdf.url} download={pdf.file.name}><Icon name="down" /> {invoice.save}</a>
        <button className="button small dark" type="button" onClick={shareInvoice}><Icon name="share" /> {invoice.share}</button>
      </div> : failed ? <>
        <p role="status">{invoice.loadFailed}</p>
        <button type="button" className="button small light" onClick={() => {
          setFailed(false);
          setAttempt(previous => previous + 1);
        }}>{invoice.tryAgain}</button>
      </> : <p role="status">{invoice.preparing}</p>}
      {message && <p className="muted" role="status">{message}</p>}
    </section>
  );
}
