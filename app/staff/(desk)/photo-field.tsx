'use client';

import { useRef, useState } from 'react';

export function PhotoField({ label, capture }: { label: string; capture?: "environment" }) {
  const [photo, setPhoto] = useState('');
  const [status, setStatus] = useState('');
  const request = useRef(0);
  const source = useRef<HTMLInputElement>(null);

  async function resize(input: HTMLInputElement) {
    const id = ++request.current;
    setPhoto('');
    setStatus('');
    input.setCustomValidity('');
    const file = input.files?.[0];
    if (!file) return;
    input.setCustomValidity('Wait for the photo to finish preparing.');
    setStatus('Preparing photo…');
    try {
      if (file.size > 25_000_000) throw new Error();
      const image = await createImageBitmap(file);
      const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext('2d');
      if (!context) { image.close(); throw new Error(); }
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      image.close();
      if (id !== request.current) return;
      let jpeg = canvas.toDataURL('image/jpeg', 0.75).split(',')[1];
      if (jpeg.length > 340_000) jpeg = canvas.toDataURL('image/jpeg', 0.5).split(',')[1];
      if (jpeg.length > 340_000) throw new Error();
      setPhoto(jpeg);
      setStatus('Photo ready');
      input.setCustomValidity('');
    } catch {
      if (id !== request.current) return;
      input.setCustomValidity('Choose another photo or remove this attachment.');
      setStatus('Could not open this photo. Choose a smaller JPG, PNG or WebP.');
    }
  }

  return <div>
    <label className="field">{label}
      <input ref={source} type="file" accept="image/*" capture={capture} onChange={event => void resize(event.currentTarget)} />
    </label>
    <input type="hidden" name="photo" value={photo} />
    {photo && <img src={`data:image/jpeg;base64,${photo}`} width={96} height={72} style={{ objectFit: "contain" }} alt="Selected photo preview" />}
    {status && <div>
      <small role="status">{status}</small>
      <button type="button" className="button small light" onClick={() => {
        if (!source.current) return;
        source.current.value = '';
        void resize(source.current);
      }}>Remove photo</button>
    </div>}
  </div>;
}
