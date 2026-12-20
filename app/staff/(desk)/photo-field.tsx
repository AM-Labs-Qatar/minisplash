'use client';

import { useEffect, useRef, useState, type ChangeEvent } from 'react';

const MAX_PHOTOS = 6;

async function preparePhoto(file: File, limit: number): Promise<string> {
  if (file.size > 25_000_000) throw new Error('Photo is too large.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image processing is unavailable.');
    for (const size of [1200, 960, 720, 540]) {
      const scale = Math.min(1, size / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.8, 0.65, 0.5]) {
        const jpeg = canvas.toDataURL('image/jpeg', quality).split(',')[1];
        if (jpeg && jpeg.length <= limit) return jpeg;
      }
    }
    throw new Error('Photo is too large.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function PhotoField({ label, multiple = false, required = false, buttonLabel, fieldName = "photo", maxPhotos = MAX_PHOTOS }: { label: string; multiple?: boolean; required?: boolean; buttonLabel?: string; fieldName?: string; maxPhotos?: number }) {
  const [photos, setPhotos] = useState<string[]>([]);
  const [status, setStatus] = useState('');
  const preparing = useRef(false);
  const busyInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!preparing.current) busyInput.current?.setCustomValidity(required && photos.length === 0 ? 'Choose at least one photo.' : '');
  }, [required, photos]);

  async function addPhotos(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (preparing.current || !files.length) return;
    const slots = multiple ? maxPhotos - photos.length : 1;
    if (files.length > slots) {
      setStatus(multiple ? `Choose up to ${slots} more photos (${maxPhotos} total).` : 'Choose one photo.');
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
          prepared.push(await preparePhoto(file, fieldName === "inventoryPhoto" ? 100_000 : multiple ? 140_000 : 340_000));
        } catch {
          failed++;
        }
      }
      preparedCount = prepared.length;
      if (prepared.length) setPhotos(current => multiple ? [...current, ...prepared] : prepared);
      setStatus(failed ? `${failed} photo(s) could not be opened. Try exporting them as JPEG.` : '');
    } finally {
      preparing.current = false;
      busyInput.current?.setCustomValidity(required && !(photos.length || preparedCount) ? 'Choose at least one photo.' : '');
    }
  }

  return <fieldset className="photo-picker">
    <legend>{label}</legend>
    <div className="photo-picker-actions">
      <button type="button" className="button small light" disabled={multiple && photos.length >= maxPhotos} onClick={() => busyInput.current?.click()}>{buttonLabel ?? (multiple ? 'Add photos' : 'Choose image')}</button>
        <input className="native-photo-input" aria-label="Select image file" ref={busyInput} aria-required={required || undefined} type="file" accept="image/*" multiple={multiple} disabled={multiple && photos.length >= maxPhotos} onChange={event => void addPhotos(event)} />
    </div>
    {multiple && photos.length >= maxPhotos && <p role="status">Photo limit reached. Remove a photo to add another.</p>}
    {multiple && photos.length > 0 && <p className="muted photo-batch-help">Review your photos. They upload together when you save.</p>}
    {photos.length > 0 && <div className={multiple ? "photo-gallery photo-batch-gallery" : "photo-gallery"}>{photos.map((jpeg, index) => <div key={index}>
      <input type="hidden" name={fieldName} value={jpeg} />
      <img src={`data:image/jpeg;base64,${jpeg}`} alt={`Selected photo ${index + 1}`} />
      <button type="button" className="button small light" aria-label={`Remove photo ${index + 1}`}
        onClick={() => { if (!preparing.current && window.confirm("Remove this photo from the draft? You’ll need to select it again to include it.")) setPhotos(current => current.filter((_, i) => i !== index)); }}>Remove</button>
    </div>)}</div>}
    <small role="status">{status || (multiple ? `${photos.length} of ${maxPhotos} photos` : '')}</small>
  </fieldset>;
}
