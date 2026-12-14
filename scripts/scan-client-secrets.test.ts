import { expect, it } from 'vitest';
import { secretAssignmentFindings } from './scan-client-secrets.mjs';

const secretNames = ['SADAD_SECRET_KEY', 'SADAD_MERCHANT_ID', 'SADAD_WEBHOOK_SECRET'];

it('allows empty and placeholder Sadad assignments', () => {
  const text = [
    `${secretNames[0]}=`,
    `${secretNames[1]}=replace-with-merchant`,
    `# ${secretNames[2]}=not-a-real-secret-value`,
    `export const ${secretNames[0]} = ''`,
  ].join('\n');
  expect(secretAssignmentFindings('.env.example', text)).toEqual([]);
});

it('flags a real assignment without repeating the value', () => {
  const secret = 'live-value-should-not-appear';
  const name = secretNames[0];
  const findings = secretAssignmentFindings('fixture.ts', `export const ${name} = '${secret}'`);
  expect(findings).toEqual([`fixture.ts assigns ${name}`]);
  expect(findings.join('\n')).not.toContain(secret);
});
