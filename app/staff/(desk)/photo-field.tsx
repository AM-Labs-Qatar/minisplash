'use client';

import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react';

const MAX_PHOTOS = 6;

async function preparePhoto(file: File, limit: number): Promise<string> {
  if (file.size > 25_000_000) throw new Error('Photo is too large.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return encodePhoto(image, image.naturalWidth, image.naturalHeight, limit);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function encodePhoto(source: CanvasImageSource, width: number, height: number, limit: number): string {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Image processing is unavailable.');
  for (const size of [1200, 960, 720, 540]) {
    const scale = Math.min(1, size / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.8, 0.65, 0.5]) {
      const jpeg = canvas.toDataURL('image/jpeg', quality).split(',')[1];
      if (jpeg && jpeg.length <= limit) return jpeg;
    }
  }
  throw new Error('Photo is too large.');
}

function BatchCamera({ count, onCapture, onClose }: {
  count: number;
  onCapture: (video: HTMLVideoElement) => void;
  onClose: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let closed = false;
    let stream: MediaStream | undefined;
    const preview = video.current;
    async function startCamera() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
        if (closed || !preview) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }
        preview.srcObject = stream;
        await preview.play();
        if (!closed) setReady(true);
      } catch {
        stream?.getTracks().forEach(track => track.stop());
        if (!closed) setUnavailable(true);
      }
    }
    void startCamera();
    return () => {
      closed = true;
      stream?.getTracks().forEach(track => track.stop());
      if (preview) preview.srcObject = null;
    };
  }, []);

  return <div className="batch-camera">
    <video ref={video} autoPlay muted playsInline hidden={unavailable} aria-label="Camera preview" />
    {unavailable && <p role="status">Camera unavailable. Use your phone’s Camera app, then select the photos together.</p>}
    <div className="photo-picker-actions">
      {!unavailable && <button type="button" className="button small dark" disabled={!ready || count >= MAX_PHOTOS}
        onClick={() => { if (video.current?.videoWidth) onCapture(video.current); }}>Take photo</button>}
      <button type="button" className="button small light" onClick={onClose}>Done with camera</button>
    </div>
  </div>;
}

export function PhotoField({ label, multiple = false, required = false }: { label: string; multiple?: boolean; required?: boolean }) {
  const [photos, setPhotos] = useState<string[]>([]);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const sourcesId = useId();
  const [cameraOpen, setCameraOpen] = useState(false);
  const [status, setStatus] = useState('');
  const preparing = useRef(false);
  const busyInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!preparing.current) busyInput.current?.setCustomValidity(required && photos.length === 0 ? 'Choose a customer image.' : '');
  }, [required, photos]);

  async function addPhotos(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (preparing.current || !files.length) return;
    const slots = multiple ? MAX_PHOTOS - photos.length : 1;
    if (files.length > slots) {
      setStatus(multiple ? `Choose up to ${slots} more photos (six total).` : 'Choose one photo.');
      return;
    }
    preparing.current = true;
    busyInput.current?.setCustomValidity('Wait for the photos to finish preparing.');
    setStatus('Preparing photos…');
    let preparedCount = 0;
    try {
      const prepared: string[] = [];
      let failed = 0;
      for (const file of files) {
        try {
          prepared.push(await preparePhoto(file, multiple ? 140_000 : 340_000));
        } catch {
          failed++;
        }
      }
      preparedCount = prepared.length;
      if (prepared.length) setPhotos(current => multiple ? [...current, ...prepared] : prepared);
      setStatus(failed ? `${failed} photo(s) could not be opened. Try exporting them as JPEG.` : '');
    } finally {
      preparing.current = false;
      busyInput.current?.setCustomValidity(required && !(photos.length || preparedCount) ? 'Choose a customer image.' : '');
    }
  }

  function capturePhoto(video: HTMLVideoElement) {
    if (preparing.current || photos.length >= MAX_PHOTOS) return;
    try {
      const jpeg = encodePhoto(video, video.videoWidth, video.videoHeight, 140_000);
      setPhotos(current => current.length < MAX_PHOTOS ? [...current, jpeg] : current);
      setStatus('');
    } catch {
      setStatus('Could not capture that photo. Try again.');
    }
  }

  return <fieldset className="photo-picker">
    <legend>{label}</legend>
    {multiple && !cameraOpen && <button type="button" className="button small light" aria-expanded={sourcesOpen}
      aria-controls={sourcesId} disabled={photos.length >= MAX_PHOTOS}
      onClick={() => { if (!preparing.current) setSourcesOpen(open => !open); }}>Add photos</button>}
    <div id={sourcesId} hidden={multiple && (!sourcesOpen || cameraOpen)}>
    <div className="photo-picker-actions">
      <label className="button small light">Choose from Photos
        <input ref={busyInput} aria-required={required || undefined} type="file" accept="image/*" multiple={multiple} onChange={event => {
          void addPhotos(event).finally(() => setSourcesOpen(false));
        }} />
      </label>
      {multiple && <button type="button" className="button small light"
        onClick={() => { if (!preparing.current) { setSourcesOpen(false); setCameraOpen(true); } }}>Take photos</button>}
    </div>
    </div>
    {cameraOpen && <BatchCamera count={photos.length} onCapture={capturePhoto} onClose={() => setCameraOpen(false)} />}
    {multiple && photos.length > 0 && <p className="muted photo-batch-help">Review your photos. They upload together when you save.</p>}
    {photos.length > 0 && <div className={multiple ? "photo-gallery photo-batch-gallery" : "photo-gallery"}>{photos.map((jpeg, index) => <div key={index}>
      <input type="hidden" name="photo" value={jpeg} />
      <img src={`data:image/jpeg;base64,${jpeg}`} alt={`Selected photo ${index + 1}`} />
      <button type="button" className="button small light" aria-label={`Remove photo ${index + 1}`}
        onClick={() => { if (!preparing.current) setPhotos(current => current.filter((_, i) => i !== index)); }}>Remove</button>
    </div>)}</div>}
    <small role="status">{status || (multiple ? `${photos.length} of ${MAX_PHOTOS} photos` : '')}</small>
  </fieldset>;
}
