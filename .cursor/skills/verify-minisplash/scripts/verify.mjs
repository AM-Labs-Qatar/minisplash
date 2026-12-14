#!/usr/bin/env node
import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:net';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createClient } from '@libsql/client';
import { chromium } from '@playwright/test';

const root = process.cwd();
const verifyDir = join(root, '.verify');
const runPath = join(verifyDir, 'run.json');
const logPath = join(verifyDir, 'server.log');
const databasePath = join(verifyDir, 'club.db');
const databaseUrl = `file:${databasePath}`;
const port = 4181;
const baseUrl = `http://127.0.0.1:${port}`;
function evidenceDirFor(name) {
  return join(verifyDir, 'evidence', name === 'done' ? 'done' : 'booking');
}

const command = process.argv[2];
const feature = process.argv[3];

try {
  if (command === 'launch') await launch();
  else if (command === 'doctor') await doctor();
  else if (command === 'drive') await drive(feature);
  else if (command === 'cleanup') cleanup();
  else {
    console.error('Use launch, doctor, drive <feature>, or cleanup.');
    process.exitCode = 1;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Verification command failed.');
  process.exitCode = 1;
}

function refuseRemote() {
  const configured = process.env.TURSO_DATABASE_URL?.trim() ?? '';
  if (/^(libsql|https?|wss?):/i.test(configured)) {
    throw new Error('Refusing to launch. TURSO_DATABASE_URL is a remote database.');
  }
}

async function launch() {
  refuseRemote();
  const existing = readRun();
  if (existing && alive(existing.pid)) {
    throw new Error(`A verification server is already running as pid ${existing.pid}. Run cleanup before launching another.`);
  }
  if (!(await portFree(port))) throw new Error(`Refusing to launch. Port ${port} is already in use.`);
  mkdirSync(verifyDir, { recursive: true });
  await prepareFileDatabase(databaseUrl);
  const logFd = openSync(logPath, 'w');
  const env = { ...process.env, APP_ENV: 'dev', TURSO_DATABASE_URL: databaseUrl };
  delete env.TURSO_AUTH_TOKEN;
  delete env.STRIPE_SECRET_KEY;
  delete env.STRIPE_WEBHOOK_SECRET;
  const child = spawn('npm', ['run', 'dev', '--', '--port', String(port)], {
    cwd: root,
    env,
    detached: true,
    stdio: ['ignore', logFd, logFd],
  });
  child.unref();
  closeSync(logFd);
  if (!child.pid) throw new Error('The verification server did not start.');
  const run = { pid: child.pid, port, databasePath, url: baseUrl, appEnv: 'dev' };
  writeFileSync(runPath, JSON.stringify(run, null, 2));
  try {
    await waitUntilReady(baseUrl, child.pid);
    await applyScratchStock(databaseUrl);
    await waitUntilBookable(baseUrl, child.pid);
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'The book page was not ready.';
    cleanup();
    throw new Error(reason);
  }
  console.log(`Ready ${baseUrl} APP_ENV=dev marker=dev`);
}

async function doctor() {
  const run = requireRun();
  if (!alive(run.pid)) throw new Error(`Verification server pid ${run.pid} is not running.`);
  const listeners = listenPids(run.port);
  if (!listeners.some((pid) => descendsFrom(pid, run.pid))) {
    throw new Error(`Port ${run.port} is not owned by verification pid ${run.pid}.`);
  }
  const page = await fetch(`${run.url}/book`);
  const body = await page.text();
  if (page.status !== 200 || !body.includes('Choose a date')) {
    throw new Error(`The book page is not usable (HTTP ${page.status}).`);
  }
  const marker = await readMarker(databaseUrl);
  if (marker === 'prod') throw new Error('Refusing to drive. The file database marker is prod.');
  if (marker !== 'dev') throw new Error('The file database marker is not dev.');
  if (run.appEnv !== 'dev') throw new Error('The recorded APP_ENV is not dev.');
  console.log(`Doctor ok ${run.url} pid ${run.pid} marker ${marker}`);
}

async function drive(name) {
  if (name === 'staff-sign-in') {
    throw new Error('Staff sign-in needs a staff account in the file database. This launch does not seed one.');
  }
  if (name !== 'booking' && name !== 'done') {
    throw new Error('Drive booking, done, or staff-sign-in.');
  }
  await doctor();
  const run = requireRun();
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      geolocation: { latitude: 25.285447, longitude: 51.53104 },
      permissions: ['geolocation'],
    });
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    await page.goto(`${run.url}/book`);
    await page.getByRole('button', { name: /, Available$/ }).first().click();
    await page.getByRole('button', { name: 'See available packages' }).click();
    await page.getByRole('link', { name: /Mini Play/ }).click();
    await page.getByRole('heading', { name: 'Choose your items' }).waitFor();
    await page.getByRole('button', { name: 'Continue to add-ons' }).click();
    await page.getByRole('heading', { name: 'Add-ons', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Continue to details' }).click();
    await page.getByRole('heading', { name: 'Party details' }).waitFor();
    await page.getByRole('textbox', { name: 'Full name' }).fill('Lina Haddad');
    await page.getByRole('textbox', { name: 'Phone number' }).fill('55551234');
    await page.getByRole('button', { name: 'Search or choose an area' }).click();
    await page.getByRole('searchbox', { name: 'Search delivery area' }).fill('Al Sadd');
    await page.getByRole('button', { name: 'Al Sadd', exact: true }).click();
    await page.getByRole('textbox', { name: 'Building No.' }).fill('8');
    await page.getByRole('textbox', { name: 'Zone' }).fill('54');
    await page.getByRole('textbox', { name: 'Street' }).fill('87');
    await page.getByRole('button', { name: 'Drop a delivery pin' }).click();
    await page.getByRole('status').filter({ hasText: 'Delivery pin saved.' }).waitFor();
    await page.getByRole('button', { name: 'Review booking' }).click();
    await page.getByRole('heading', { name: 'Review booking' }).waitFor();
    await page.getByRole('checkbox', { name: /customer policy/ }).check();
    await page.getByRole('button', { name: 'Pay now' }).click();
    await page.getByRole('heading', { name: 'Pay Mini Splash' }).waitFor();
    await page.getByRole('button', { name: /^Pay / }).click();
    await page.waitForURL(/\/book\/mini\/done\/MS-/);
    await page.getByRole('heading', { name: 'Booking confirmed' }).waitFor();
    const shown = await page.locator('main').innerText();
    const reference = shown.match(/MS-[A-F0-9]{10}/)?.[0];
    if (!reference) throw new Error('The done page did not show a booking reference.');
    const evidenceDir = evidenceDirFor(name);
    mkdirSync(evidenceDir, { recursive: true });
    await page.screenshot({ path: join(evidenceDir, 'done.png'), fullPage: true });
    const aria = await page.locator('main').ariaSnapshot();
    writeFileSync(join(evidenceDir, 'done.aria.txt'), aria);
    const stored = await readStoredBooking(databaseUrl, reference);
    const pageUrl = new URL(page.url());
    pageUrl.search = '';
    const evidence = {
      feature: name,
      entryPoint: '/book',
      url: pageUrl.toString(),
      booking: stored.booking,
      invoice: stored.invoice,
      ledger: stored.ledger,
    };
    writeFileSync(join(evidenceDir, 'state.json'), JSON.stringify(evidence, null, 2));
    console.log(`Evidence ${join(evidenceDir, 'state.json')}`);
  } finally {
    await browser.close();
  }
}

function cleanup() {
  const run = readRun();
  if (run?.pid) killGroup(run.pid);
  for (const suffix of ['', '-wal', '-shm']) {
    rmSync(`${databasePath}${suffix}`, { force: true });
  }
  rmSync(logPath, { force: true });
  rmSync(runPath, { force: true });
  console.log('Cleanup removed the verification server and the scratch database.');
}

async function prepareFileDatabase(url) {
  const client = createClient({ url });
  try {
    await client.execute(markerStatement());
    const existing = await client.execute('SELECT environment FROM env_marker WHERE id = 1');
    const marker = existing.rows[0]?.environment;
    if (marker === 'prod') throw new Error('Refusing to launch. The file database marker is prod.');
    if (marker == null) await client.execute("INSERT INTO env_marker (id, environment) VALUES (1, 'dev')");
    else if (String(marker) !== 'dev') throw new Error('Refusing to launch. The file database marker is not dev.');
  } finally {
    client.close();
  }
}

async function readMarker(url) {
  const client = createClient({ url });
  try {
    const result = await client.execute('SELECT environment FROM env_marker WHERE id = 1');
    const marker = result.rows[0]?.environment;
    return marker == null ? null : String(marker);
  } finally {
    client.close();
  }
}

async function readStoredBooking(url, reference) {
  const client = createClient({ url });
  try {
    let body;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const result = await client.execute('SELECT body FROM club_document WHERE id = 1');
      body = result.rows[0]?.body;
      if (typeof body === 'string' && body.includes(reference)) break;
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    if (typeof body !== 'string') throw new Error('The file database has no club document.');
    const state = JSON.parse(body);
    const booking = state.bookings?.find((row) => row.id === reference);
    if (!booking) throw new Error(`The file database has no booking ${reference}.`);
    const invoice = state.operations?.invoices?.find((row) => row.bookingId === reference);
    if (!invoice) throw new Error(`The file database has no invoice for ${reference}.`);
    const ledger = invoice.entries?.find((row) => row.type === 'payment' && row.method === 'Card online');
    if (!ledger) throw new Error(`The file database has no Card online ledger entry for ${reference}.`);
    return {
      booking: { id: booking.id, date: booking.date, packageName: booking.packageName ?? null, name: booking.name ?? null },
      invoice: { number: invoice.number, bookingId: invoice.bookingId, total: invoice.total },
      ledger: { type: ledger.type, method: ledger.method, amount: ledger.amount },
    };
  } finally {
    client.close();
  }
}

function markerStatement() {
  const schema = readFileSync(join(root, 'lib/infrastructure/store/schema.sql'), 'utf8');
  const statement = schema.match(/CREATE TABLE IF NOT EXISTS env_marker \([^;]*\);/)?.[0];
  if (!statement) throw new Error('schema.sql is missing the env_marker statement.');
  return statement.replace(/;\s*$/, '');
}

function readRun() {
  if (!existsSync(runPath)) return null;
  return JSON.parse(readFileSync(runPath, 'utf8'));
}

function requireRun() {
  const run = readRun();
  if (!run) throw new Error('No verification server is recorded. Run launch first.');
  return run;
}

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function killGroup(pid) {
  try {
    process.kill(-pid, 'SIGTERM');
  } catch {
    try {
      process.kill(pid, 'SIGTERM');
    } catch {
      return;
    }
  }
}

function listenPids(listenPort) {
  try {
    const text = execFileSync('lsof', ['-nP', `-iTCP:${listenPort}`, '-sTCP:LISTEN', '-t'], { encoding: 'utf8' });
    return text.split('\n').map((line) => Number(line.trim())).filter(Boolean);
  } catch {
    return [];
  }
}

function descendsFrom(pid, ancestor) {
  let current = pid;
  for (let hop = 0; hop < 8; hop += 1) {
    if (current === ancestor) return true;
    let parent = 0;
    try {
      parent = Number(execFileSync('ps', ['-o', 'ppid=', '-p', String(current)], { encoding: 'utf8' }).trim());
    } catch {
      return false;
    }
    if (!parent || parent === 1) return false;
    current = parent;
  }
  return false;
}

function portFree(listenPort) {
  return new Promise((resolve) => {
    const server = createServer();
    server.once('error', () => resolve(false));
    server.once('listening', () => server.close(() => resolve(true)));
    server.listen(listenPort, '127.0.0.1');
  });
}

async function waitUntilReady(url, pid) {
  await waitForBookPage(url, pid, (body) => body.includes('Choose a date'), 'the date page');
}

async function waitUntilBookable(url, pid) {
  await waitForBookPage(url, pid, (body) => body.includes(', Available'), 'an available date');
}

async function waitForBookPage(url, pid, ready, label) {
  const deadline = Date.now() + 180_000;
  let last = 'no response';
  while (Date.now() < deadline) {
    if (!alive(pid)) throw new Error(safeServerFailure());
    try {
      const response = await fetch(`${url}/book`);
      const body = await response.text();
      if (response.status === 200 && ready(body)) return;
      last = `HTTP ${response.status}`;
    } catch (error) {
      last = error instanceof Error ? error.name : 'failed';
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`The book page had no ${label} (${last}). ${safeServerFailure()}`);
}

async function applyScratchStock(url) {
  const client = createClient({ url });
  try {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const tx = await client.transaction('write');
      try {
        const result = await tx.execute('SELECT body FROM club_document WHERE id = 1');
        const body = result.rows[0]?.body;
        if (typeof body !== 'string') throw new Error('The scratch database has no club document yet.');
        const state = JSON.parse(body);
        const stock = state.operations?.stock;
        if (!Array.isArray(stock) || stock.length === 0) throw new Error('The scratch database has no catalog stock yet.');
        for (const item of stock) {
          if (item.kind === 'equipment' && item.quantity < 10) item.quantity = 10;
          if (item.kind === 'consumable' && item.quantity < 40) item.quantity = 40;
        }
        await tx.execute({ sql: 'UPDATE club_document SET body = ? WHERE id = 1', args: [JSON.stringify(state)] });
        await tx.commit();
        return;
      } catch (error) {
        const busy = error instanceof Error && 'code' in error && error.code === 'SQLITE_BUSY';
        if (!busy || attempt === 4) throw error;
        await new Promise((resolve) => setTimeout(resolve, 50 * (attempt + 1)));
      } finally {
        tx.close();
      }
    }
  } finally {
    client.close();
  }
}

function safeServerFailure() {
  if (!existsSync(logPath)) return 'The verification server exited.';
  const lines = readFileSync(logPath, 'utf8').split('\n').map((line) => line.trim()).filter(Boolean);
  const line = lines.reverse().find((item) => /Error|EADDRINUSE|APP_ENV|marker/i.test(item));
  if (!line) return 'The verification server log has no error line.';
  return line.replace(/libsql:\/\/\S+/gi, '[remote]').replace(/https?:\/\/\S+/gi, '[remote]').replace(/file:\S+/gi, '[file]').slice(0, 240);
}
