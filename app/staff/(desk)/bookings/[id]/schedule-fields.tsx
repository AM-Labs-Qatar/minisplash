'use client';

import { useState } from 'react';
import type { Schedule } from '../../../../../lib/operations/model';

const fields = [
  { name: 'delivery', label: 'Delivery' },
  { name: 'eventTime', label: 'Party starts' },
  { name: 'collection', label: 'Collection' },
] as const;

export function ScheduleFields({ date, eventTime, schedule }: { date: string; eventTime?: string; schedule?: Schedule }) {
  const [dates, setDates] = useState({
    delivery: schedule?.delivery.slice(0, 10) ?? date,
    eventTime: schedule?.eventTime.slice(0, 10) ?? date,
    collection: schedule?.collection.slice(0, 10) ?? date,
  });
  const [times, setTimes] = useState({
    delivery: schedule?.delivery.slice(11) ?? '',
    eventTime: schedule?.eventTime.slice(11) ?? eventTime ?? '',
    collection: schedule?.collection.slice(11) ?? '',
  });

  return (
    <>
      <p className="muted">Times are in Qatar. Set collection to the following date if it happens after midnight.</p>
      {fields.map(({ name, label }) => (
        <fieldset className="ops-inspection" key={name}>
          <legend>{label}</legend>
          <div className="field-grid">
            <label className="field">{label} date
              <input type="date" required value={dates[name]} onChange={event => {
                const date = event.target.value;
                setDates(current => ({ ...current, [name]: date }));
              }} />
            </label>
            <label className="field">{label} time
              <input type="time" required value={times[name]} onChange={event => {
                const time = event.target.value;
                setTimes(current => ({ ...current, [name]: time }));
              }} />
            </label>
          </div>
          <input type="hidden" name={name} value={dates[name] && times[name] ? `${dates[name]}T${times[name]}` : ''} />
        </fieldset>
      ))}
    </>
  );
}
