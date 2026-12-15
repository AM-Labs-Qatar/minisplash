import { afterEach, expect, it, vi } from 'vitest';
import { createMemoryStore } from '../infrastructure/store/memory-store';
import type { ClubState, PaymentAttemptRecord, PaymentAttemptStatus } from '../infrastructure/store/types';
import { invoiceBalance } from '../operations/model';
import { ensureDemoRequest } from '../staff/desk';
import { applyVerifiedPayment, forwardAttemptStatus, type PaymentFact } from './apply-payment';

// Property tests: seeded random sequences of duplicate, failed, late and
// wrong-amount payment notices through the real settlement decision.
const RUNS = 200;
const RANK: Record<PaymentAttemptStatus, number> = { started: 0, processing: 1, failed: 2, paid: 3 };
const STATUSES = Object.keys(RANK) as PaymentAttemptStatus[];

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T>(rand: () => number, list: readonly T[]) => list[Math.floor(rand() * list.length)]!;

afterEach(() => vi.unstubAllEnvs());

it('attempt status only moves forward and paid is final', () => {
  for (let seed = 1; seed <= RUNS; seed += 1) {
    const rand = rng(seed);
    let status: PaymentAttemptStatus = 'started';
    for (let step = 0; step < 20; step += 1) {
      const next = forwardAttemptStatus(status, pick(rand, STATUSES));
      expect(RANK[next], `seed ${seed}`).toBeGreaterThanOrEqual(RANK[status]);
      if (status === 'paid') expect(next).toBe('paid');
      status = next;
    }
  }
});

it('a booking is paid online at most once and never above its invoice', async () => {
  vi.stubEnv('APP_ENV', 'dev');
  const store = createMemoryStore(true);
  await ensureDemoRequest(store);
  const base = (await store.load()).state;
  const booking = base.bookings.find((row) => row.status !== 'Cancelled')!;
  expect(booking).toBeDefined();
  const amount = 125_000;
  let settledRuns = 0;
  for (let seed = 1; seed <= RUNS; seed += 1) {
    const rand = rng(seed);
    let state: ClubState = structuredClone(base);
    const attempt: PaymentAttemptRecord = { bookingId: booking.id, provider: 'sadad', amountFils: amount, status: 'started', createdAt: 0, updatedAt: 0 };
    let last: PaymentFact | null = null;
    for (let step = 0; step < 12; step += 1) {
      const fact: PaymentFact = last && rand() < 0.4 ? last : {
        bookingId: booking.id,
        eventKey: `evt-${seed}-${step}`,
        channel: pick(rand, ['callback', 'webhook'] as const),
        amountFils: pick(rand, [amount, amount, amount - 1, amount + 1, null]),
        outcome: pick(rand, ['paid', 'paid', 'failed'] as const),
        attempt: pick(rand, STATUSES),
        reference: `ref-${seed}`,
        now: Date.UTC(2026, 11, 15, 12, step),
      };
      last = fact;
      const before = attempt.status;
      const decision = applyVerifiedPayment(state, fact, attempt);
      state = decision.state;
      attempt.status = decision.nextStatus;
      expect(RANK[attempt.status], `seed ${seed} step ${step}`).toBeGreaterThanOrEqual(RANK[before]);
      const invoices = (state.operations?.invoices ?? []).filter((invoice) => invoice.bookingId === booking.id);
      const cardEntries = invoices.flatMap((invoice) => invoice.entries.filter((entry) => entry.type === 'payment' && entry.method === 'Card online'));
      expect(cardEntries.length, `seed ${seed}: card entries`).toBeLessThanOrEqual(1);
      for (const invoice of invoices) {
        expect(invoiceBalance(invoice, invoice.issued).balance, `seed ${seed}: overpaid`).toBeGreaterThanOrEqual(0);
      }
      if (cardEntries.length) expect(attempt.status).toBe('paid');
    }
    if (attempt.status === 'paid') settledRuns += 1;
  }
  // Not vacuous: many runs really settle.
  expect(settledRuns).toBeGreaterThan(RUNS / 4);
});
