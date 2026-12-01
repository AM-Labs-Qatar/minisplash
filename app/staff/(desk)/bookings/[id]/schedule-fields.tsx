'use client';

import { useState } from 'react';
import { formatQatarTime, utcToQatarLocal } from '../../../../../lib/domain/qatar-time';
import type { Schedule } from '../../../../../lib/operations/model';

const fields = [
  { name: 'delivery', label: 'Delivery' },
  { name: 'eventTime', label: 'Party starts' },
  { name: 'collection', label: 'Collection' },
] as const;

const halfHourTimes = Array.from({ length: 48 }, (_, slot) =>
  `${String(Math.floor(slot / 2)).padStart(2, '0')}:${slot % 2 === 0 ? '00' : '30'}`,
);

const halfHourOptions = halfHourTimes.map(value => ({ value, label: formatQatarTime(value) }));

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

  return (
    <div className="schedule-edit">
      <p className="muted">Qatar local time · 30-minute increments</p>
      {fields.map(({ name, label }) => (
        <div className="schedule-edit-row" key={name}>
          <strong className="schedule-edit-label">{label}</strong>
          <div className="field-grid">
            <label className="field">Date
              <input type="date" name={`${name}Date`} required value={dates[name]} onChange={(event) => {
                const next = event.target.value;
                setDates((current) => ({ ...current, [name]: next }));
              }} />
            </label>
            <label className="field">Time
              <select name={`${name}Time`} required value={times[name]} onChange={event => {
                const next = event.target.value;
                setTimes(current => ({ ...current, [name]: next }));
              }}>
                <option value="" disabled>Choose a time</option>
                {times[name] && !halfHourTimes.includes(times[name]) && (
                  <option value={times[name]}>{formatQatarTime(times[name])} (existing)</option>
                )}
                {halfHourOptions.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
          </div>
        </div>
      ))}
    </div>
  );
}
