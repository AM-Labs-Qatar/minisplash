'use client';

import { useState } from 'react';
import { qatarLocalToUtcIso, utcToQatarLocal } from '../../../../../lib/domain/qatar-time';
import type { Schedule } from '../../../../../lib/operations/model';

const fields = [
  { name: 'delivery', label: 'Delivery' },
  { name: 'eventTime', label: 'Party starts' },
  { name: 'collection', label: 'Collection' },
] as const;

function partsFor(value: string | undefined, fallbackDate: string, fallbackTime = '') {
  if (!value) return { date: fallbackDate, time: fallbackTime };
  const local = utcToQatarLocal(value);
  return {
    date: local.date || fallbackDate,
    time: local.time || fallbackTime,
  };
}

export function ScheduleFields({ date, eventTime, schedule }: { date: string; eventTime?: string; schedule?: Schedule }) {
  const [dates, setDates] = useState({
    delivery: partsFor(schedule?.delivery, date).date,
    eventTime: partsFor(schedule?.eventTime, date).date,
    collection: partsFor(schedule?.collection, date).date,
  });
  const [times, setTimes] = useState({
    delivery: partsFor(schedule?.delivery, date).time,
    eventTime: partsFor(schedule?.eventTime, date, eventTime ?? '').time,
    collection: partsFor(schedule?.collection, date).time,
  });

  function hiddenValue(name: (typeof fields)[number]['name']) {
    const day = dates[name];
    const clock = times[name];
    if (!day || !clock) return '';
    try {
      return qatarLocalToUtcIso(day, clock);
    } catch {
      return '';
    }
  }

  return (
    <div className="schedule-edit">
      <p className="muted">Enter Qatar local time.</p>
      {fields.map(({ name, label }) => (
        <div className="schedule-edit-row" key={name}>
          <strong className="schedule-edit-label">{label}</strong>
          <div className="field-grid">
            <label className="field">Date
              <input type="date" required value={dates[name]} onChange={(event) => {
                const next = event.target.value;
                setDates((current) => ({ ...current, [name]: next }));
              }} />
            </label>
            <label className="field">Time
              <input type="time" required value={times[name]} onChange={(event) => {
                const next = event.target.value;
                setTimes((current) => ({ ...current, [name]: next }));
              }} />
            </label>
          </div>
          <input type="hidden" name={name} value={hiddenValue(name)} />
        </div>
      ))}
    </div>
  );
}
