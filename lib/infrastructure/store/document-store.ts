import { assertOperationAccess, type StaffIdentity } from '../../staff/roles';
import { bookingPhotoId, inventoryImagePath } from '../../operations/evidence';
import { createHash, randomUUID } from 'node:crypto';
import { applySummerCatalog } from '../../operations/summer-catalog';
import { seedCatalogStock, syncChairStock } from '../../operations/catalog-stock';
import { applyOperation } from '../../operations/commands';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { freshState } from '../../domain/booking';
import { applyVerifiedPayment, captureForQuote, factFromSettlement, payableAmount, receiptFor } from '../../payments/apply-payment';
import { applyAdmin, applyAvailability, applyBooking } from './commands';
import {
  assertVersion,
  parseClubState,
  StaleVersionError,
  StoreError,
  type AdminRequest,
  type AvailabilityRequest,
  type BookingRequest,
  type BookedClub,
  type ClubSnapshot,
  type ClubState,
  type ClubStore,
  type LoginFailureRow,
  type PaymentAttemptRecord,
  type PaymentAttemptStatus,
  type PaymentEventRecord,
  type PaymentSettlementInput,
  type PaymentSettlementResult,
} from './types';

const schemaSql = readFileSync(join(process.cwd(), 'lib/infrastructure/store/schema.sql'), 'utf8');

export type SqlValue = string | number | bigint | null;

export type SqlTx = {
  get(sql: string, args?: readonly SqlValue[]): Promise<Record<string, unknown> | undefined>;
  all(sql: string, args?: readonly SqlValue[]): Promise<Record<string, unknown>[]>;
  run(sql: string, args?: readonly SqlValue[]): Promise<number>;
};

export type SqlDriver = {
  migrate(sql: string): Promise<void>;
  transaction<T>(run: (tx: SqlTx) => Promise<T>): Promise<T>;
  close(): void;
};

export function createDocumentStore(driver: SqlDriver, catalogInventory = false): ClubStore {
  const ready = driver.migrate(schemaSql);
  let tail: Promise<void> = Promise.resolve();

  function inTx<T>(run: (tx: SqlTx) => Promise<T>): Promise<T> {
    const result = tail.then(async () => {
      await ready;
      return driver.transaction(run);
    });
    tail = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  return {
    async load(): Promise<ClubSnapshot> {
      return inTx(readOrSeed);
    },
    async save(expectedVersion: number, state: ClubState): Promise<ClubSnapshot> {
      assertVersion(expectedVersion);
      const next = copyState(state);
      if (catalogInventory) seedCatalogStock(next);
      return inTx(async (tx) => {
        const current = await readOrSeed(tx);
        if (current.version !== expectedVersion) throw new StaleVersionError();
        await persist(tx, expectedVersion, next);
        return { state: next, version: expectedVersion + 1 };
      });
    },
    async book(expectedVersion: number, input: BookingRequest): Promise<BookedClub> {
      assertVersion(expectedVersion);
      return inTx(async (tx) => {
        const current = await readOrSeed(tx);
        const outcome = applyBooking(current.state, input);
        if (!outcome.changed) return { state: current.state, version: current.version, receipt: outcome.receipt, confirm: outcome.confirm };
        if (current.version !== expectedVersion) throw new StaleVersionError();
        await persist(tx, expectedVersion, outcome.state);
        return { state: outcome.state, version: expectedVersion + 1, receipt: outcome.receipt, confirm: outcome.confirm };
      });
    },
    async settlePayment(input: PaymentSettlementInput): Promise<PaymentSettlementResult> {
      return inTx((tx) => settlePaymentTx(tx, input));
    },
    async ensurePaymentAttempt(input): Promise<void> {
      if (!payableAmount(input.amountFils)) throw new StoreError('Invalid payment amount.', 400);
      await inTx(async (tx) => {
        await tx.run(
          `INSERT OR IGNORE INTO payment_attempt (booking_id, provider, amount_fils, status, created_at, updated_at)
           VALUES (?, ?, ?, 'started', ?, ?)`,
          [input.bookingId, input.provider, input.amountFils, input.now, input.now],
        );
      });
    },
    async listPaymentAttempts(): Promise<PaymentAttemptRecord[]> {
      return inTx((tx) => readAttempts(tx));
    },
    async listPaymentEvents(bookingId?: string): Promise<PaymentEventRecord[]> {
      return inTx((tx) => readEvents(tx, bookingId));
    },
    async setAvailability(expectedVersion: number, input: AvailabilityRequest): Promise<ClubSnapshot> {
      return replace(expectedVersion, (state) => applyAvailability(state, input));
    },
    async operate(command, actor, now = Date.now(), expectedVersion?: number, photo?: string | string[], principal?: StaffIdentity): Promise<ClubSnapshot> {
      return inTx(async tx => {
        const current = await readOrSeed(tx);
        if (expectedVersion != null) {
          assertVersion(expectedVersion);
          if (current.version !== expectedVersion) throw new StaleVersionError();
        }
        if (principal) assertOperationAccess(principal, command, current.state);
        const next = applyOperation(current.state, command, actor, now);
        if (next === current.state) return current;
        if (command.type === 'onsite' || command.type === 'remark' || command.type === 'stock-details') {
          const photos = Array.isArray(photo) ? photo : photo ? [photo] : [];
          const customerPhoto = command.type === 'stock-details' && command.item.imageUrl === inventoryImagePath(command.id);
          const expectedPhotos = command.type === 'stock-details' ? Number(customerPhoto) + (command.inventoryPhotoCount ?? 0) : command.photoCount ?? Number(Boolean(photo));
          if (photos.length !== expectedPhotos
            || Boolean(photo) !== Boolean(command.photoHash)
            || (photo && createHash('sha256').update(typeof photo === 'string' ? photo : JSON.stringify(photo)).digest('hex') !== command.photoHash)) {
            throw new StoreError('The photo could not be saved.', 400);
          }
          if (command.type === 'stock-details') {
            for (const [index, jpeg] of photos.entries()) {
              const id = customerPhoto && index === 0 ? command.id : `${command.id}-stock-${index + (customerPhoto ? 0 : 1)}`;
              await tx.run('INSERT INTO inventory_photo (id, jpeg) VALUES (?, ?)', [id, jpeg]);
            }
            for (const id of command.removeInventoryPhotos ?? []) await tx.run('DELETE FROM inventory_photo WHERE id = ?', [id]);
            if (command.item.imageUrl !== undefined && command.originalSku) {
              const previousImage = current.state.operations?.stock.find(item => item.sku === command.originalSku)?.imageUrl;
              const previousId = previousImage?.split('/').at(-1);
              if (previousId && previousImage === inventoryImagePath(previousId) && previousImage !== command.item.imageUrl) {
                await tx.run('DELETE FROM inventory_photo WHERE id = ?', [previousId]);
              }
            }
          } else if (photo) {
            for (const [index, jpeg] of photos.entries()) {
              await tx.run('INSERT INTO booking_photo (booking_id, id, jpeg) VALUES (?, ?, ?)', [command.bookingId, bookingPhotoId(command.id, index), jpeg]);
            }
          }
        }
        await persist(tx, current.version, next);
        return { state: next, version: current.version + 1 };
      });
    },
    async getInventoryPhoto(id) {
      const row = await inTx(tx => tx.get('SELECT jpeg FROM inventory_photo WHERE id = ?', [id]));
      return typeof row?.jpeg === 'string' ? row.jpeg : null;
    },
    async getBookingPhoto(bookingId, id) {
      const row = await inTx(tx => tx.get('SELECT jpeg FROM booking_photo WHERE booking_id = ? AND id = ?', [bookingId, id]));
      return typeof row?.jpeg === 'string' ? row.jpeg : null;
    },
    async updateAdmin(expectedVersion: number, input: AdminRequest): Promise<ClubSnapshot> {
      const cover = input.coverPhoto;
      return replace(expectedVersion, state => applyAdmin(state, input), cover && (async (tx, current, next) => {
        const index = next.packages.findIndex(row => row.id === cover.packageId);
        const existing = next.packages[index];
        if (!existing) throw new StoreError('Package not found.', 404);
        const pkg = { ...existing };
        const previous = current.packages.find(row => row.id === cover.packageId)?.coverImageId;

        if (cover.jpeg !== null) {
          const raw = cover.jpeg;
          if (raw.length > 340_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) {
            throw new StoreError('Choose a smaller JPEG cover image.', 400);
          }
          const jpeg = Buffer.from(raw, 'base64');
          if (jpeg.length < 4 || jpeg[0] !== 255 || jpeg[1] !== 216 || jpeg.at(-2) !== 255 || jpeg.at(-1) !== 217) {
            throw new StoreError('Choose a valid cover image.', 400);
          }
          pkg.coverImageId = randomUUID();
          await tx.run('INSERT INTO inventory_photo (id, jpeg) VALUES (?, ?)', [pkg.coverImageId, raw]);
        } else {
          delete pkg.coverImageId;
        }
        if (previous) await tx.run('DELETE FROM inventory_photo WHERE id = ?', [previous]);
        next.packages = next.packages.map((row, position) => position === index ? pkg : row);
      }));
    },
    async putStaffSession(tokenHash: string, expiresAt: number, secretTag: string, now: number): Promise<void> {
      assertSessionHash(tokenHash);
      assertSessionTag(secretTag);
      assertSessionTime(expiresAt);
      assertSessionTime(now);
      await inTx(async (tx) => {
        await tx.run('DELETE FROM staff_session WHERE expires_at <= ?', [now]);
        await tx.run(
          'INSERT INTO staff_session (token_hash, expires_at, secret_tag) VALUES (?, ?, ?)',
          [tokenHash, expiresAt, secretTag],
        );
      });
    },
    async readStaffSession(tokenHash: string): Promise<{ expiresAt: number; secretTag: string } | null> {
      if (!SESSION_HASH.test(tokenHash)) return null;
      return inTx(async (tx) => {
        const row = await tx.get('SELECT expires_at, secret_tag FROM staff_session WHERE token_hash = ?', [tokenHash]);
        if (!row || typeof row.secret_tag !== 'string') return null;
        const expiresAt = integerValue(row.expires_at);
        if (expiresAt == null) return null;
        return { expiresAt, secretTag: row.secret_tag };
      });
    },
    async deleteStaffSession(tokenHash: string): Promise<void> {
      if (!SESSION_HASH.test(tokenHash)) return;
      await inTx(async (tx) => {
        await tx.run('DELETE FROM staff_session WHERE token_hash = ?', [tokenHash]);
      });
    },
    async bumpLoginFailure(subject: string, now: number, windowMs: number): Promise<LoginFailureRow> {
      assertLoginSubject(subject);
      assertSessionTime(now);
      if (!Number.isInteger(windowMs) || windowMs < 1) throw new StoreError('Invalid login subject.', 400);
      return inTx(async (tx) => {
        await tx.run(
          `INSERT INTO staff_login_failure (subject, failures, window_started) VALUES (?, 1, ?)
           ON CONFLICT(subject) DO UPDATE SET
             failures = CASE
               WHEN excluded.window_started - staff_login_failure.window_started >= ? THEN 1
               ELSE staff_login_failure.failures + 1
             END,
             window_started = CASE
               WHEN excluded.window_started - staff_login_failure.window_started >= ? THEN excluded.window_started
               ELSE staff_login_failure.window_started
             END`,
          [subject, now, windowMs, windowMs],
        );
        const row = await tx.get('SELECT failures, window_started FROM staff_login_failure WHERE subject = ?', [subject]);
        const failures = integerValue(row?.failures);
        const windowStarted = integerValue(row?.window_started);
        if (failures == null || windowStarted == null) throw new StoreError('Invalid login subject.', 500);
        return { failures, windowStarted };
      });
    },
    async readLoginFailure(subject: string): Promise<LoginFailureRow | null> {
      if (!LOGIN_SUBJECT.test(subject)) return null;
      return inTx(async (tx) => {
        const row = await tx.get('SELECT failures, window_started FROM staff_login_failure WHERE subject = ?', [subject]);
        if (!row) return null;
        const failures = integerValue(row.failures);
        const windowStarted = integerValue(row.window_started);
        if (failures == null || windowStarted == null) return null;
        return { failures, windowStarted };
      });
    },
    async clearLoginFailure(subject: string): Promise<void> {
      if (!LOGIN_SUBJECT.test(subject)) return;
      await inTx(async (tx) => {
        await tx.run('DELETE FROM staff_login_failure WHERE subject = ?', [subject]);
      });
    },
    close(): void {
      driver.close();
    },
  };

  async function replace(
    expectedVersion: number,
    change: (state: ClubState) => ClubState,
    updateRelated?: (tx: SqlTx, current: ClubState, next: ClubState) => Promise<void>,
  ): Promise<ClubSnapshot> {
    assertVersion(expectedVersion);
    return inTx(async (tx) => {
      const current = await readOrSeed(tx);
      if (current.version !== expectedVersion) throw new StaleVersionError();
      const next = change(current.state);
      await updateRelated?.(tx, current.state, next);
      if (catalogInventory) seedCatalogStock(next);
      await persist(tx, expectedVersion, next);
      return { state: next, version: expectedVersion + 1 };
    });
  }

  async function readOrSeed(tx: SqlTx): Promise<ClubSnapshot> {
    const meta = await tx.get('SELECT version FROM meta WHERE id = 1');
    const doc = await tx.get('SELECT body FROM club_document WHERE id = 1');
    if (!meta && !doc) {
      const state = freshState();
      if (catalogInventory) {
        applySummerCatalog(state);
        seedCatalogStock(state);
      }
      await tx.run('INSERT INTO meta (id, version) VALUES (1, 1)');
      await tx.run('INSERT INTO club_document (id, body) VALUES (1, ?)', [JSON.stringify(state)]);
      return { state, version: 1 };
    }
    if (!meta || !doc || typeof doc.body !== 'string') throw new StoreError('Stored club state is unreadable.', 500);
    let parsed: unknown;
    try {
      parsed = JSON.parse(doc.body);
    } catch {
      throw new StoreError('Stored club state is unreadable.', 500);
    }
    const state = parseClubState(parsed);
    const version = readVersion(meta.version);
    if (catalogInventory) {
      const catalogChanged = applySummerCatalog(state);
      const stockChanged = catalogChanged ? seedCatalogStock(state) : syncChairStock(state);
      if (catalogChanged || stockChanged) {
        await persist(tx, version, state);
        return { state, version: version + 1 };
      }
    }
    return { state, version };
  }

  async function settlePaymentTx(tx: SqlTx, input: PaymentSettlementInput): Promise<PaymentSettlementResult> {
    const current = await readOrSeed(tx);
    let state = current.state;
    let wroteBooking = false;
    if (input.channel === 'demo') {
      const outcome = applyBooking(current.state, input.book.input);
      if (outcome.changed && current.version !== input.book.expectedVersion) throw new StaleVersionError();
      state = outcome.state;
      wroteBooking = outcome.changed;
    }
    const bookingId = input.channel === 'demo' ? input.book.input.id : input.bookingId;
    const booking = state.bookings.find((row) => row.id === bookingId);
    if (!booking) return { ok: false, status: 404, message: 'Booking was not found.' };
    const confirm = typeof booking.confirmToken === 'string' ? booking.confirmToken : '';

    let attempt = await readAttempt(tx, bookingId);
    if (!attempt && input.channel === 'demo') {
      const amount = captureForQuote(booking.quote ?? 0);
      if (!payableAmount(amount)) return { ok: false, status: 409, message: 'Card payment is not available.' };
      await insertAttempt(tx, bookingId, 'demo', amount, input.now);
      attempt = await readAttempt(tx, bookingId);
    }
    if (!attempt) {
      if (input.channel === 'demo') throw new StoreError('Card payment is not available.', 500);
      return { ok: true, version: current.version, confirm, receipt: receiptFor(booking, booking.payment ?? 'Pending'), settled: false, duplicate: false, flagged: null };
    }

    const fact = factFromSettlement(input, bookingId, attempt.amountFils);
    const amountFils = fact.amountFils;
    if (!payableAmount(amountFils)) {
      return { ok: true, version: current.version, confirm, receipt: receiptFor(booking, booking.payment ?? 'Pending'), settled: false, duplicate: false, flagged: null };
    }

    const decision = applyVerifiedPayment(state, fact, attempt);
    const inserted = decision.recordEvent ? await insertEvent(tx, { ...fact, amountFils }, decision.flagged) : 0;
    if (decision.recordEvent && inserted === 0) {
      const saved = current.state.bookings.find((row) => row.id === bookingId) ?? booking;
      const paid = Boolean(current.state.operations?.invoices.some((invoice) =>
        invoice.bookingId === bookingId && invoice.entries.some((row) => row.type === 'payment' && row.method === 'Card online'),
      ));
      const held = saved.payment === 'Payment received';
      return {
        ok: true,
        version: current.version,
        confirm: typeof saved.confirmToken === 'string' ? saved.confirmToken : confirm,
        receipt: receiptFor(saved, held ? 'Payment received' : paid ? 'Card online' : (saved.payment ?? 'Pending')),
        settled: paid && !held,
        duplicate: true,
        flagged: null,
      };
    }

    if (decision.nextStatus !== attempt.status) {
      await tx.run('UPDATE payment_attempt SET status = ?, updated_at = ? WHERE booking_id = ?', [decision.nextStatus, fact.now, bookingId]);
    }

    let version = current.version;
    const nextState = decision.changed ? decision.state : state;
    if (wroteBooking || decision.changed) {
      const expected = wroteBooking && input.channel === 'demo' ? input.book.expectedVersion : current.version;
      await persist(tx, expected, nextState);
      version = expected + 1;
    }
    const saved = nextState.bookings.find((row) => row.id === bookingId) ?? booking;
    return {
      ok: true,
      version,
      confirm,
      receipt: receiptFor(saved, decision.customerPayment),
      settled: decision.settled,
      duplicate: false,
      flagged: decision.flagged,
    };
  }
}

async function persist(tx: SqlTx, expectedVersion: number, state: ClubState): Promise<void> {
  const versionChanges = await tx.run('UPDATE meta SET version = version + 1 WHERE id = 1 AND version = ?', [expectedVersion]);
  if (versionChanges !== 1) throw new StaleVersionError();
  await tx.run('UPDATE club_document SET body = ? WHERE id = 1', [JSON.stringify(state)]);
}

function copyState(state: ClubState): ClubState {
  try {
    return parseClubState(JSON.parse(JSON.stringify(state)));
  } catch (error) {
    if (error instanceof StoreError) throw error;
    throw new StoreError('Invalid club state.', 400);
  }
}

function readVersion(value: unknown): number {
  const version = integerValue(value);
  if (version == null || version < 1) throw new StoreError('Stored club version is unreadable.', 500);
  return version;
}

const SESSION_HASH = /^[a-f0-9]{64}$/;
const SESSION_TAG = /^[a-f0-9]{64}$/;
const LOGIN_SUBJECT = /^(u:|ip:)[A-Za-z0-9_-]{0,120}$/;

function assertLoginSubject(subject: string): void {
  if (!LOGIN_SUBJECT.test(subject)) throw new StoreError('Invalid login subject.', 400);
}

function assertSessionHash(tokenHash: string): void {
  if (!SESSION_HASH.test(tokenHash)) throw new StoreError('Invalid staff session.', 400);
}

function assertSessionTag(secretTag: string): void {
  if (!SESSION_TAG.test(secretTag)) throw new StoreError('Invalid staff session.', 400);
}

function assertSessionTime(value: number): void {
  if (!Number.isInteger(value) || value < 0) throw new StoreError('Invalid staff session.', 400);
}

const ATTEMPT_STATUSES = new Set(['started', 'processing', 'failed', 'paid']);

async function readAttempt(tx: SqlTx, bookingId: string): Promise<PaymentAttemptRecord | null> {
  const row = await tx.get(
    'SELECT booking_id, provider, amount_fils, status, created_at, updated_at FROM payment_attempt WHERE booking_id = ?',
    [bookingId],
  );
  if (!row || (row.provider !== 'demo' && row.provider !== 'sadad') || !ATTEMPT_STATUSES.has(String(row.status))) return null;
  const amountFils = integerValue(row.amount_fils);
  const createdAt = integerValue(row.created_at);
  const updatedAt = integerValue(row.updated_at);
  if (amountFils == null || createdAt == null || updatedAt == null) return null;
  return {
    bookingId,
    provider: row.provider,
    amountFils,
    status: String(row.status) as PaymentAttemptStatus,
    createdAt,
    updatedAt,
  };
}

async function readAttempts(tx: SqlTx): Promise<PaymentAttemptRecord[]> {
  const rows = await tx.all('SELECT booking_id, provider, amount_fils, status, created_at, updated_at FROM payment_attempt ORDER BY created_at');
  const attempts: PaymentAttemptRecord[] = [];
  for (const row of rows) {
    if (typeof row.booking_id !== 'string') continue;
    const attempt = await readAttempt(tx, row.booking_id);
    if (attempt) attempts.push(attempt);
  }
  return attempts;
}

async function readEvents(tx: SqlTx, bookingId?: string): Promise<PaymentEventRecord[]> {
  const rows = await tx.all(
    bookingId
      ? 'SELECT event_key, booking_id, channel, outcome, amount_fils, reference, flag, created_at FROM payment_event WHERE booking_id = ? ORDER BY created_at'
      : 'SELECT event_key, booking_id, channel, outcome, amount_fils, reference, flag, created_at FROM payment_event ORDER BY created_at',
    bookingId ? [bookingId] : [],
  );
  const events: PaymentEventRecord[] = [];
  for (const row of rows) {
    if (typeof row.event_key !== 'string' || typeof row.booking_id !== 'string' || typeof row.reference !== 'string') continue;
    if (row.channel !== 'callback' && row.channel !== 'webhook' && row.channel !== 'demo') continue;
    const createdAt = integerValue(row.created_at);
    if (createdAt == null) continue;
    const amountFils = row.amount_fils == null ? null : integerValue(row.amount_fils);
    events.push({
      eventKey: row.event_key,
      bookingId: row.booking_id,
      channel: row.channel,
      outcome: String(row.outcome),
      amountFils,
      reference: row.reference,
      flag: row.flag === 'amount_mismatch' || row.flag === 'manual_refund' ? row.flag : null,
      createdAt,
    });
  }
  return events;
}

async function insertAttempt(tx: SqlTx, bookingId: string, provider: 'demo' | 'sadad', amountFils: number, now: number): Promise<void> {
  await tx.run(
    `INSERT OR IGNORE INTO payment_attempt (booking_id, provider, amount_fils, status, created_at, updated_at)
     VALUES (?, ?, ?, 'started', ?, ?)`,
    [bookingId, provider, amountFils, now, now],
  );
}

async function insertEvent(
  tx: SqlTx,
  fact: { eventKey: string; bookingId: string; channel: string; outcome: string; amountFils: number; reference: string; now: number },
  flag: 'amount_mismatch' | 'manual_refund' | null,
): Promise<number> {
  return tx.run(
    `INSERT OR IGNORE INTO payment_event (event_key, booking_id, channel, outcome, amount_fils, reference, flag, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [fact.eventKey, fact.bookingId, fact.channel, fact.outcome, fact.amountFils, fact.reference, flag, fact.now],
  );
}

function integerValue(value: unknown): number | null {
  if (typeof value === 'bigint') {
    if (value < BigInt(0) || value > BigInt(Number.MAX_SAFE_INTEGER)) return null;
    return Number(value);
  }
  if (typeof value === 'number' && Number.isInteger(value)) return value;
  return null;
}
