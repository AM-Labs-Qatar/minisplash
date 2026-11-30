import { randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { ClubState } from '../infrastructure/store/types';
import { StoreError } from '../infrastructure/store/types';
import { emptyOperations } from '../operations/model';
import { isStaffRole, type StaffIdentity, type StaffUser } from './roles';

const scrypt = promisify(scryptCallback);
export async function hashStaffPassword(password: string): Promise<string> {
  if (password.length < 12 || password.length > 200) throw new StoreError('Use a password between 12 and 200 characters.', 400);
  const salt = randomBytes(16).toString('hex');
  const hash = await scrypt(password, salt, 64) as Buffer;
  return `scrypt:${salt}:${hash.toString('hex')}`;
}
export async function verifyStaffPassword(password: string, stored: string): Promise<boolean> {
  const match = /^scrypt:([a-f0-9]{32}):([a-f0-9]{128})$/.exec(stored);
  if (!match || password.length > 200) return false;
  const hash = await scrypt(password, match[1]!, 64) as Buffer;
  return timingSafeEqual(hash, Buffer.from(match[2]!, 'hex'));
}
export type StaffAccountEdit = { id?: string; name: string; username: string; role: string; enabled: boolean; passwordHash?: string };
export function editStaffAccount(state: ClubState, input: StaffAccountEdit, actor: StaffIdentity, reservedUsername?: string, now = Date.now()): ClubState {
  if (actor.role !== 'management') throw new StoreError('Management access is required.', 403);
  if (actor.id !== 'legacy-management' && !state.staffUsers?.some(user => user.id === actor.id && user.enabled && user.role === 'management' && user.username === actor.username)) {
    throw new StoreError('Your account changed. Sign in again.', 403);
  }
  const name = input.name.trim();
  const username = input.username.trim().toLowerCase();
  if (!name || name.length > 80 || !/^[a-z0-9][a-z0-9._-]{2,39}$/.test(username) || !isStaffRole(input.role)) {
    throw new StoreError('Enter a name, a valid role and a username of 3–40 letters, numbers, dots, dashes or underscores.', 400);
  }
  const users = state.staffUsers ?? [];
  const existing = input.id ? users.find(row => row.id === input.id) : undefined;
  if (input.id && !existing) throw new StoreError('Staff account not found.', 404);
  if (users.some(row => row.username === username && row.id !== input.id) || username === reservedUsername?.trim().toLowerCase()) {
    throw new StoreError('That username is already in use.', 409);
  }
  if (input.id === actor.id && (!input.enabled || input.role !== 'management')) throw new StoreError('Another manager must change your own access.', 409);
  if (!existing && !input.passwordHash) throw new StoreError('Set a password for the new account.', 400);
  if (input.passwordHash && !/^scrypt:[a-f0-9]{32}:[a-f0-9]{128}$/.test(input.passwordHash)) throw new StoreError('Invalid password.', 400);
  const next = structuredClone(state);
  const at = new Date(now).toISOString();
  const user: StaffUser = {
    id: existing?.id ?? randomUUID(), name, username, role: input.role,
    enabled: input.enabled, passwordHash: input.passwordHash ?? existing!.passwordHash,
    revision: randomUUID(), createdAt: existing?.createdAt ?? at,
  };
  next.staffUsers = [...users.filter(row => row.id !== user.id), user];
  // Keep past assignments and records when an account is disabled or changes role.
  const ops = next.operations ??= emptyOperations();
  ops.activity.push({ id: randomUUID(), actor: `${actor.name} (@${actor.username})`, at, text: `${existing ? 'Updated' : 'Created'} staff account @${username}: ${input.role}, ${input.enabled ? 'active' : 'disabled'}` });
  return next;
}
