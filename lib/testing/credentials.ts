import { randomUUID } from 'node:crypto';

/** A fresh password for a test account. Never write one out in a test. */
export function testPassword(): string {
  return `pw-${randomUUID()}`;
}
