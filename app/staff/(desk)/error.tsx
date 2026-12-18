'use client';

export default function DeskError({ reset }: { reset: () => void }) {
  return <section className="panel" role="alert">
    <h1>Couldn’t load this page</h1>
    <p>Check your connection and try again. If you were saving a change, check the record before submitting again.</p>
    <button type="button" className="button dark" onClick={reset}>Try again</button>
  </section>;
}
