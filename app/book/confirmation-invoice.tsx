'use client';

import { useEffect, useState } from 'react';
import { Icon } from '../../components/ui/icons';

export function ConfirmationInvoice({ bookingId, number, token }: {
  bookingId: string;
  number: string;
  token?: string;
}) {
  const [pdf, setPdf] = useState<{ file: File; url: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    let url: string | undefined;

    async function prepareInvoice() {
      try {
        const response = await fetch(`/book/invoice/${encodeURIComponent(bookingId)}`, {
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
  }, [bookingId, number, token, attempt]);

  async function shareInvoice() {
    if (!pdf) return;
    setMessage('');
    try {
      const files = [pdf.file];
      if (navigator.share && navigator.canShare?.({ files })) {
        await navigator.share({ files, title: `Mini Splash invoice ${number}` });
      } else {
        setMessage('Save the PDF to share it from your device.');
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setMessage('Sharing could not open. Save the PDF to share it from your device.');
      }
    }
  }

  return (
    <section className="confirmation-invoice" aria-labelledby="confirmation-invoice-title">
      <h2 id="confirmation-invoice-title">Your invoice</h2>
      <p>{number}</p>
      {pdf ? <div className="confirmation-invoice-actions">
        <a className="button small light" href={pdf.url} download={pdf.file.name}><Icon name="down" /> Save PDF</a>
        <button className="button small dark" type="button" onClick={shareInvoice}><Icon name="share" /> Share PDF</button>
      </div> : failed ? <>
        <p role="status">The invoice could not be loaded.</p>
        <button type="button" className="button small light" onClick={() => {
          setFailed(false);
          setAttempt(previous => previous + 1);
        }}>Try again</button>
      </> : <p role="status">Preparing your PDF…</p>}
      {message && <p className="muted" role="status">{message}</p>}
    </section>
  );
}
