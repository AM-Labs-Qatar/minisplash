'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../../../../components/ui/icons';

type PhotoFile = { source: string; file: File; url: string };

export function BookingPhotoGallery({ sources, label, filename }: {
  sources: string[];
  label: string;
  filename: string;
}) {
  const [index, setIndex] = useState<number | null>(null);
  const [loaded, setLoaded] = useState<PhotoFile | null>(null);
  const [message, setMessage] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const source = index === null ? undefined : sources[index];
  const downloadName = `${filename}-${(index ?? 0) + 1}.jpg`;
  const ready = loaded?.source === source ? loaded : null;

  useEffect(() => {
    if (!source) return;
    const controller = new AbortController();
    let url: string | undefined;

    async function loadPhoto(path: string) {
      try {
        const response = await fetch(path, { signal: controller.signal, redirect: 'error' });
        if (!response.ok || !response.headers.get('content-type')?.startsWith('image/jpeg')) {
          throw new Error('Photo unavailable.');
        }
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        const file = new File([blob], downloadName, { type: 'image/jpeg' });
        url = URL.createObjectURL(file);
        setLoaded({ source: path, file, url });
      } catch {
        if (!controller.signal.aborted) setMessage('The photo could not be loaded for sharing. Try Save photo.');
      }
    }

    void loadPhoto(source);
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [source, downloadName]);

  function openPhoto(position: number) {
    const modal = dialog.current;
    const slides = rail.current;
    if (!modal || !slides) return;
    setMessage('');
    setIndex(position);
    modal.showModal();
    slides.scrollTo({ left: position * slides.clientWidth, behavior: 'auto' });
  }

  function movePhoto(position: number) {
    const slides = rail.current;
    if (!slides || position < 0 || position >= sources.length) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    slides.scrollTo({ left: position * slides.clientWidth, behavior: reduceMotion ? 'auto' : 'smooth' });
  }

  async function sharePhoto() {
    if (!ready) return;
    const files = [ready.file];
    setMessage('');
    try {
      if (!navigator.share || !navigator.canShare?.({ files })) {
        setMessage('Save the photo to share it from your device.');
        return;
      }
      await navigator.share({ files });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setMessage('Sharing could not open. Save the photo to share it from your device.');
      }
    }
  }

  return (
    <div className="booking-photo-gallery">
      <div className="photo-gallery">
        {sources.map((path, position) => (
          <button className="booking-photo-thumb" key={path} type="button" onClick={() => openPhoto(position)}
            aria-label={`View photo ${position + 1} of ${sources.length}`}>
            <img src={path} alt="" loading="lazy" />
          </button>
        ))}
      </div>
      <dialog ref={dialog} className="booking-photo-viewer" aria-label={label}
        onClose={() => { setIndex(null); setLoaded(null); }}
        onKeyDown={event => {
          if (index !== null && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
            event.preventDefault();
            movePhoto(index + (event.key === 'ArrowLeft' ? -1 : 1));
          }
        }}>
        <div className="booking-photo-viewer-head">
          <strong>{label}</strong>
          <button type="button" autoFocus className="button small light" onClick={() => dialog.current?.close()}>
            <Icon name="close" /> Close
          </button>
        </div>
        <div className="booking-photo-slides" ref={rail} onScroll={event => {
          const slides = event.currentTarget;
          if (!dialog.current?.open || !slides.clientWidth) return;
          const position = Math.max(0, Math.min(sources.length - 1, Math.round(slides.scrollLeft / slides.clientWidth)));
          if (position !== index) {
            setMessage('');
            setIndex(position);
          }
        }}>
          {sources.map((path, position) => (
            <div className="booking-photo-slide" key={path} aria-hidden={position !== index}>
              {index !== null && <img src={path} alt={`${label}, photo ${position + 1}`} draggable={false} loading={position === index ? 'eager' : 'lazy'} />}
            </div>
          ))}
        </div>
        <div className="booking-photo-viewer-footer">
          <div className="booking-photo-controls">
            {sources.length > 1 && <>
              <button type="button" className="button small light" aria-label="Previous photo" disabled={!index} onClick={() => movePhoto((index ?? 0) - 1)}>
                <Icon name="previous" />
              </button>
              <span role="status">{(index ?? 0) + 1} / {sources.length}</span>
              <button type="button" className="button small light" aria-label="Next photo" disabled={index === sources.length - 1} onClick={() => movePhoto((index ?? 0) + 1)}>
                <Icon name="next" />
              </button>
            </>}
          </div>
          <div className="booking-photo-controls">
            <a className="button small light" href={ready?.url ?? (source ? `${source}?download=1` : undefined)} download={downloadName}>
              <Icon name="down" /> Save photo
            </a>
            <button type="button" className="button small dark" disabled={!ready} onClick={sharePhoto}>
              <Icon name="share" /> Share
            </button>
          </div>
          {message && <p role="status">{message}</p>}
        </div>
      </dialog>
    </div>
  );
}
