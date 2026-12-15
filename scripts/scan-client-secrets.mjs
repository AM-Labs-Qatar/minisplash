import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const secretNames = ['SADAD_SECRET_KEY', 'SADAD_MERCHANT_ID', 'SADAD_WEBHOOK_SECRET'];
const textFile = /\.(?:ts|tsx|js|jsx|mjs|cjs|json|md|yml|yaml|sql|css|html|txt|example|env)$/;

// Written-out passwords, tests included. Tests use testPassword() (lib/testing/credentials.ts).
// Values under 6 characters are below the staff minimum, so they can only be rejection inputs.
const passwordLiterals = [
  /\b\w*pass(?:word|wd)\w*['"]?(?::|\s*=)\s*(['"`])[^'"`\s$]{6,}\1/i,
  /\bhashStaffPassword\(\s*(['"`])[^'"`]{6,}\1/,
  /\bloginStaff\([^,()]*,\s*(['"`])[^'"`]{6,}\1/,
];

export function secretAssignmentFindings(file, text) {
  const findings = [];
  for (const line of text.split(/\r?\n/)) {
    if (isComment(line)) continue;
    if (passwordLiterals.some((pattern) => pattern.test(line))) findings.push(`${file} writes out a password`);
    for (const name of secretNames) {
      const value = assignedValue(line, name);
      if (value === null || isPlaceholder(value)) continue;
      findings.push(`${file} assigns ${name}`);
    }
  }
  return findings;
}

function isComment(line) {
  const trimmed = line.trim();
  return trimmed.startsWith('#') || trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*');
}

function assignedValue(line, name) {
  const source = line.trim();
  const patterns = [
    new RegExp(`^${name}\\s*=\\s*(.*)$`),
    new RegExp(`^(?:export\\s+)?(?:const|let|var)\\s+${name}\\s*=\\s*(.*)$`),
    new RegExp(`^process\\.env\\.${name}\\s*=\\s*(.*)$`),
  ];
  for (const pattern of patterns) {
    const match = source.match(pattern);
    if (match) return match[1];
  }
  return null;
}

function isPlaceholder(raw) {
  let value = raw.trim().replace(/;+\s*$/, '');
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")) || (value.startsWith('`') && value.endsWith('`'))) {
    value = value.slice(1, -1).trim();
  }
  if (!value) return true;
  return /^(?:replace-with|your-|placeholder|example|changeme|xxx+|todo|dummy|test)(?:[\s._-].*)?$/i.test(value)
    || /placeholder|replace-with|example\.com|your-/i.test(value)
    || /^<[^>]+>$/.test(value);
}

function walk(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walk(path));
    else if (entry.isFile()) files.push(path);
  }
  return files;
}

function scanClientBundles() {
  const staticDir = join(root, '.next', 'static');
  if (!statSync(staticDir, { throwIfNoEntry: false })?.isDirectory()) {
    return ['Client bundle directory .next/static is missing.'];
  }
  const findings = [];
  for (const file of walk(staticDir)) {
    const source = readFileSync(file).toString('utf8');
    for (const name of secretNames) {
      if (source.includes(name)) findings.push(`Client bundle names ${name} in ${relative(root, file)}`);
    }
  }
  return findings;
}

function scanTrackedSource() {
  const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
  const findings = [];
  for (const file of tracked) {
    if (!textFile.test(file)) continue;
    findings.push(...secretAssignmentFindings(file, readFileSync(join(root, file), 'utf8')));
  }
  return findings;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const findings = [...scanClientBundles(), ...scanTrackedSource()];
  for (const finding of findings) console.error(finding);
  if (findings.length) process.exit(1);
}
