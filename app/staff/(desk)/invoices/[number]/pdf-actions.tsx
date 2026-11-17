'use client';

import { useEffect, useState } from 'react';
import { Icon } from '../../../../../components/ui/icons';

type PdfFile = { file: File; url: string };

export function InvoicePdfActions({ number }: { number: string }) {
  const [pdf, setPdf] = useState<PdfFile | null>(null);
  const [message, setMessage] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const pdfPath = `/staff/invoices/${encodeURIComponent(number)}/pdf`;

  useEffect(() => {
    const controller = new AbortController();
    let url: string | undefined;

    async function loadPdf() {
      try {
        const response = await fetch(pdfPath, { signal: controller.signal, redirect: 'error', cache: 'no-store' });
        if (!response.ok || !response.headers.get('content-type')?.startsWith('application/pdf')) {
          throw new Error('Invoice PDF could not be loaded.');
        }
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        const file = new File([blob], `${number}.pdf`, { type: 'application/pdf' });
        url = URL.createObjectURL(file);
        setPdf({ file, url });
      } catch {
        if (!controller.signal.aborted) setLoadFailed(true);
      }
    }

    void loadPdf();
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [pdfPath, number, attempt]);

  async function sharePdf() {
    if (!pdf) return;
    const files = [pdf.file];
    setMessage('');
    try {
      if (!navigator.share || !navigator.canShare?.({ files })) {
        setMessage('Download the PDF to share it from your device.');
        return;
      }
      await navigator.share({ files, title: `Mini Splash invoice ${number}` });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setMessage('Sharing could not open. Download the PDF to share it from your device.');
      }
    }
  }

  return (
    <div className="invoice-pdf-actions">
      <div className="invoice-pdf-buttons">
        {pdf ? <>
          <a className="button small light" href={pdf.url} download={pdf.file.name}>
            <Icon name="down" /> Download PDF
          </a>
          <button className="button small dark" type="button" onClick={sharePdf}>
            <Icon name="share" /> Share PDF
          </button>
        </> : loadFailed ? (
          <button className="button small light" type="button" onClick={() => {
            setLoadFailed(false);
            setAttempt(previous => previous + 1);
          }}>Retry PDF</button>
        ) : <span className="muted" role="status">Preparing PDF…</span>}
      </div>
      {loadFailed && <p className="field-error" role="status">The PDF could not be loaded.</p>}
      {message && <p className="muted" role="status">{message}</p>}
    </div>
  );
}
