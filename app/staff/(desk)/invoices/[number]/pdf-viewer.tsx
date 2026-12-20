'use client';

import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { Icon } from '../../../../../components/ui/icons';

type InvoiceFile = { file: File; downloadUrl: string };

export function InvoicePdfViewer({ number, backHref, backLabel }: {
  number: string;
  backHref: string;
  backLabel: string;
}) {
  const [pdf, setPdf] = useState<InvoiceFile | null>(null);
  const [document, setDocument] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [loadError, setLoadError] = useState('');
  const [shareMessage, setShareMessage] = useState('');
  const endpoint = `/staff/invoices/${encodeURIComponent(number)}/pdf`;

  useEffect(() => {
    const controller = new AbortController();
    let url: string | undefined;
    let loadingTask: PDFDocumentLoadingTask | undefined;

    async function load() {
      try {
        const response = await fetch(endpoint, { signal: controller.signal, redirect: 'error', cache: 'no-store' });
        if (!response.ok || !response.headers.get('content-type')?.startsWith('application/pdf')) throw new Error('Invalid PDF response.');
        const blob = await response.blob();
        if (controller.signal.aborted) return;

        const file = new File([blob], `${number}.pdf`, { type: 'application/pdf' });
        url = URL.createObjectURL(file);
        setPdf({ file, downloadUrl: url });

        const library = await import('pdfjs-dist/legacy/build/pdf.mjs');
        const data = new Uint8Array(await file.arrayBuffer());
        if (controller.signal.aborted) return;
        library.GlobalWorkerOptions.workerSrc = `/staff/pdf-worker?v=${library.version}`;
        loadingTask = library.getDocument({ data, useWasm: false, useSystemFonts: true });
        const invoice = await loadingTask.promise;
        if (!controller.signal.aborted) setDocument(invoice);
      } catch {
        if (!controller.signal.aborted) setLoadError('The PDF could not be displayed. You can still download it from the toolbar.');
      }
    }

    void load();
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
      void loadingTask?.destroy().catch(() => {});
    };
  }, [endpoint, number]);

  async function sharePdf() {
    if (!pdf) return;
    const files = [pdf.file];
    setShareMessage('');
    try {
      if (!navigator.share || !navigator.canShare?.({ files })) {
        setShareMessage('Download the PDF to share it from your device.');
        return;
      }
      await navigator.share({ files, title: `Mini Splash invoice ${number}` });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setShareMessage('Sharing could not open. Download the PDF to share it from your device.');
      }
    }
  }

  function changePage(nextPage: number) {
    setPage(nextPage);
    window.scrollTo({ top: 0 });
  }

  return (
    <section className="staff-pdf-viewer" aria-label={`Invoice ${number} PDF viewer`}>
      <div className="staff-pdf-toolbar">
        <div className="staff-pdf-actions">
          <a href={backHref} className="button small light" aria-label={backLabel}><Icon name="back" /> Back</a>
          <a className="button small light" href={pdf?.downloadUrl ?? endpoint} download={`${number}.pdf`}>
            <Icon name="down" /> Download
          </a>
          <button className="button small dark" type="button" disabled={!pdf} onClick={sharePdf}>
            <Icon name="share" /> Share
          </button>
        </div>
        {!pdf && !loadError && <small role="status">Share will be available when the PDF is ready.</small>}
        {shareMessage && <p className="muted" role="status">{shareMessage}</p>}
        {document && document.numPages > 1 && <nav className="staff-pdf-actions" aria-label="PDF pages">
          <button className="button small light" type="button" disabled={page === 1} onClick={() => changePage(page - 1)}>
            <Icon name="previous" /> Previous
          </button>
          <span role="status">Page {page} of {document.numPages}</span>
          <button className="button small light" type="button" disabled={page === document.numPages} onClick={() => changePage(page + 1)}>
            Next <Icon name="next" />
          </button>
        </nav>}
      </div>
      {loadError ? <p className="field-error" role="status">{loadError}</p>
        : document ? <PdfPage key={page} document={document} page={page} />
        : <p className="muted" role="status">Loading PDF…</p>}
    </section>
  );
}

function PdfPage({ document, page }: { document: PDFDocumentProxy; page: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');

  useEffect(() => {
    const target = canvas.current;
    if (!target) return;
    let active = true;
    let task: RenderTask | undefined;

    async function render(target: HTMLCanvasElement) {
      try {
        const pdfPage = await document.getPage(page);
        if (!active) return;
        const size = pdfPage.getViewport({ scale: 1 });
        const viewport = pdfPage.getViewport({ scale: Math.min(3, 1560 / size.width, 2400 / size.height) });
        target.width = Math.ceil(viewport.width);
        target.height = Math.ceil(viewport.height);
        task = pdfPage.render({ canvas: target, viewport });
        await task.promise;
        if (active) setStatus('ready');
      } catch {
        if (active) setStatus('failed');
      }
    }

    void render(target);
    return () => {
      active = false;
      task?.cancel();
    };
  }, [document, page]);

  return <>
    {status === 'loading' && <p className="muted" role="status">Loading page {page}…</p>}
    {status === 'failed' && <p className="field-error" role="status">This page could not be displayed. Download the PDF to view it.</p>}
    <canvas ref={canvas} role="img" aria-label={`Invoice PDF, page ${page}`} hidden={status !== 'ready'} />
  </>;
}
