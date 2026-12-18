'use client';

import { useParams } from 'next/navigation';

export default function CustomerError({ reset }: { reset: () => void }) {
  const arabic = useParams().locale === 'ar';
  return <main className="club customer-shell booking wrap">
    <div className="panel success" role="alert">
      <h1>{arabic ? 'تعذّر تحميل الصفحة' : 'We couldn’t load this page'}</h1>
      <p>{arabic ? 'تحقق من اتصالك بالإنترنت ثم حاول مجدداً.' : 'Check your connection and try again.'}</p>
      <button className="button dark" type="button" onClick={reset}>{arabic ? 'حاول مجدداً' : 'Try again'}</button>
    </div>
  </main>;
}
