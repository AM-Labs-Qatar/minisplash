'use client';

import { useEffect, useRef, useState } from 'react';
import type { CircleMarker, Map as LeafletMap } from 'leaflet';
import { parseLocationPin, QATAR_BOUNDS } from '../../lib/domain/booking';
import type { AppLocale } from '../../lib/i18n/config';
import { messages } from '../../lib/i18n/messages';
import { Icon } from '../ui/icons';

const LEAFLET_CSS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
const LEAFLET_SRI = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';

type Handle = { map: LeafletMap; marker: CircleMarker };

export function DeliveryPin({ value, onChange, locale = 'en' }: { value: string; onChange: (value: string) => void; locale?: AppLocale }) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Handle | null>(null);
  const onChangeRef = useRef(onChange);
  const valueRef = useRef(value);
  const [open,setOpen]=useState(false);
  const [loading,setLoading]=useState(false);
  const [locating,setLocating]=useState(false);
  const requestedLocation=useRef(false);
  const pin = messages(locale).wizard.pin;
  const [status, setStatus] = useState(() => pinStatus(value, locale));
  onChangeRef.current = onChange;
  valueRef.current = value;

  useEffect(() => {
    if (!open || !canvasRef.current) return;
    const canvas = canvasRef.current;
    let cancelled = false;
    let created: Handle | null = null;
    setLoading(true);setStatus(pin.loading);
    (async () => {
      try {
        ensureLeafletCss();
        const imported = await import('leaflet');
        const L = typeof imported.map === 'function' ? imported : imported.default;
        if (cancelled) return;
        const point = parseLocationPin(valueRef.current);
        const map = L.map(canvas, {
          scrollWheelZoom: false,
          maxBounds: L.latLngBounds(
            [QATAR_BOUNDS.minLat, QATAR_BOUNDS.minLng],
            [QATAR_BOUNDS.maxLat, QATAR_BOUNDS.maxLng],
          ),
          maxBoundsViscosity: 1,
        }).setView(point ? [point.lat, point.lng] : [25.32, 51.38], point ? 16 : 10);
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
            setStatus(pin.outsideQatarClick);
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
        setStatus(pinStatus(valueRef.current, locale));
        map.invalidateSize();
        canvas.focus();
      } catch {
        if(!cancelled)setStatus(pin.mapFailed);
      } finally {if(!cancelled)setLoading(false);}
    })();
    return () => {
      cancelled = true;
      created?.map.remove();
      if (mapRef.current === created) mapRef.current = null;
    };
  }, [open, locale, pin.loading, pin.outsideQatarClick, pin.mapFailed]);

  useEffect(() => {
    const handle = mapRef.current;
    if(handle){paint(handle,value);const point=parseLocationPin(value);if(point)handle.map.setView([point.lat,point.lng],Math.max(16,handle.map.getZoom()));}
    setStatus(pinStatus(value, locale));
  }, [value, locale]);

  function locate() {
    if(locating)return;
    if (!navigator.geolocation) {
      setStatus(pin.locationPlace);
      return;
    }
    setLocating(true);setStatus(pin.finding);
    navigator.geolocation.getCurrentPosition((position) => {
      setLocating(false);
      const next = `${position.coords.latitude.toFixed(6)}, ${position.coords.longitude.toFixed(6)}`;
      if (!parseLocationPin(next)) {
        setStatus(pin.outsideQatar);
        return;
      }
      onChange(next);
      const handle = mapRef.current;
      if (handle) handle.map.setView([position.coords.latitude, position.coords.longitude], Math.max(16, handle.map.getZoom()));
      setStatus(pin.pinDropped);
    }, () => {
      setLocating(false);setStatus(pin.locationDrop);
    }, { enableHighAccuracy: true, timeout: 12000 });
  }

  return (
    <fieldset className="pin-fields full">
      <legend>{pin.legend}</legend>
      <div className="pin-actions"><button type="button" className="button small light" data-field="pin" disabled={loading||locating} aria-expanded={open} onClick={()=>{if(!open){setOpen(true);if(!requestedLocation.current && !value){requestedLocation.current=true;locate();}}else setOpen(false);}}><Icon name="pin"/>{loading?pin.loading:locating?pin.finding:open?pin.hide:parseLocationPin(value)?pin.change:pin.drop}</button></div>
      <div ref={canvasRef} className="pin-map" hidden={!open} tabIndex={-1} aria-label={pin.mapAria}/>
      {open && !loading && mapRef.current && <button type="button" className="button light small" onClick={() => {
        const point = mapRef.current?.map.getCenter();
        if (!point) return;
        const coords = point.lat.toFixed(6) + ', ' + point.lng.toFixed(6);
        if (parseLocationPin(coords)) onChange(coords);
        else setStatus(pin.outsideQatarClick);
      }}>{messages(locale).wizard.placeCentre}</button>}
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

function pinStatus(value: string, locale: AppLocale): string {
  const pin = messages(locale).wizard.pin;
  if (parseLocationPin(value)) return pin.saved;
  if (value.trim()) return pin.invalidPin;
  return pin.tapToDrop;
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
