'use client';

import { useEffect, useRef, useState } from 'react';
import type { CircleMarker, Map as LeafletMap } from 'leaflet';
import { parseLocationPin, QATAR_BOUNDS } from '../../lib/domain/booking';
import { Icon } from '../ui/icons';

const LEAFLET_CSS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
const LEAFLET_SRI = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';

type Handle = { map: LeafletMap; marker: CircleMarker };

export function DeliveryPin({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Handle | null>(null);
  const onChangeRef = useRef(onChange);
  const valueRef = useRef(value);
  const [open,setOpen]=useState(false);
  const [loading,setLoading]=useState(false);
  const [locating,setLocating]=useState(false);
  const requestedLocation=useRef(false);
  const [status, setStatus] = useState(() => pinStatus(value));
  onChangeRef.current = onChange;
  valueRef.current = value;

  useEffect(() => {
    if (!open || !canvasRef.current) return;
    const canvas = canvasRef.current;
    let cancelled = false;
    let created: Handle | null = null;
    setLoading(true);setStatus('Loading map…');
    (async () => {
      try {
        ensureLeafletCss();
        const imported = await import('leaflet');
        const L = typeof imported.map === 'function' ? imported : imported.default;
        if (cancelled) return;
        const pin = parseLocationPin(valueRef.current);
        const map = L.map(canvas, {
          scrollWheelZoom: false,
          maxBounds: L.latLngBounds(
            [QATAR_BOUNDS.minLat, QATAR_BOUNDS.minLng],
            [QATAR_BOUNDS.maxLat, QATAR_BOUNDS.maxLng],
          ),
          maxBoundsViscosity: 1,
        }).setView(pin ? [pin.lat, pin.lng] : [25.32, 51.38], pin ? 16 : 10);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        }).addTo(map);
        const marker = L.circleMarker([0, 0], {
          radius: 9,
          color: '#fff',
          weight: 3,
          fillColor: '#c72f68',
          fillOpacity: 1,
          interactive: false,
        });
        map.on('click', (event) => {
          const next = `${event.latlng.lat.toFixed(6)}, ${event.latlng.lng.toFixed(6)}`;
          if (!parseLocationPin(next)) {
            setStatus('Choose a delivery point in Qatar.');
            return;
          }
          onChangeRef.current(next);
        });
        if (cancelled) {
          map.remove();
          return;
        }
        created = { map, marker };
        mapRef.current = created;
        paint(created, valueRef.current);
        setStatus(pinStatus(valueRef.current));
        map.invalidateSize();
        canvas.focus();
      } catch {
        if(!cancelled)setStatus('Map unavailable. Close and reopen the map to try again.');
      } finally {if(!cancelled)setLoading(false);}
    })();
    return () => {
      cancelled = true;
      created?.map.remove();
      if (mapRef.current === created) mapRef.current = null;
    };
  }, [open]);

  useEffect(() => {
    const handle = mapRef.current;
    if(handle){paint(handle,value);const pin=parseLocationPin(value);if(pin)handle.map.setView([pin.lat,pin.lng],Math.max(16,handle.map.getZoom()));}
    setStatus(pinStatus(value));
  }, [value]);

  function locate() {
    if(locating)return;
    if (!navigator.geolocation) {
      setStatus('Location unavailable. Tap the map to place your pin.');
      return;
    }
    setLocating(true);setStatus('Finding your location…');
    navigator.geolocation.getCurrentPosition((position) => {
      setLocating(false);
      const next = `${position.coords.latitude.toFixed(6)}, ${position.coords.longitude.toFixed(6)}`;
      if (!parseLocationPin(next)) {
        setStatus('Your location is outside Qatar. Tap the map to drop your delivery pin.');
        return;
      }
      onChange(next);
      const handle = mapRef.current;
      if (handle) handle.map.setView([position.coords.latitude, position.coords.longitude], Math.max(16, handle.map.getZoom()));
      setStatus('Pin dropped at your location. Tap the map to adjust it.');
    }, () => {
      setLocating(false);setStatus('Location unavailable. Tap the map to drop your delivery pin.');
    }, { enableHighAccuracy: true, timeout: 12000 });
  }

  return (
    <fieldset className="pin-fields full">
      <legend>Delivery pin</legend>
      <div className="pin-actions"><button type="button" className="button small light" data-field="pin" disabled={loading||locating} aria-expanded={open} onClick={()=>{if(!open){setOpen(true);if(!requestedLocation.current){requestedLocation.current=true;locate();}}else setOpen(false);}}><Icon name="pin"/>{loading?'Loading map…':locating?'Finding your location…':open?'Hide map':parseLocationPin(value)?'Change delivery pin':'Drop a delivery pin'}</button></div>
      <div ref={canvasRef} className="pin-map" hidden={!open} tabIndex={-1} aria-label="Map to drop your delivery pin"/>
      <p className="muted pin-status" role="status">{status}</p>
      <input type="hidden" name="pin" value={value}/>
    </fieldset>
  );
}

function paint(handle: Handle, value: string) {
  const pin = parseLocationPin(value);
  if (!pin) {
    handle.marker.remove();
    return;
  }
  handle.marker.setLatLng(pin).addTo(handle.map);
}

function pinStatus(value: string): string {
  if (parseLocationPin(value)) return 'Delivery pin saved.';
  if (value.trim()) return 'Drop a pin on the map for your Qatar delivery point.';
  return 'Tap the map to drop a pin where the party will take place.';
}

function ensureLeafletCss() {
  if (document.querySelector('link[data-leaflet]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = LEAFLET_CSS;
  link.integrity = LEAFLET_SRI;
  link.crossOrigin = 'anonymous';
  link.dataset.leaflet = 'true';
  document.head.append(link);
}
