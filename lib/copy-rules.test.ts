import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

// No all-caps UI: no uppercase transform in CSS or inline styles, and no
// all-caps copy (4+ capitals, no lowercase) in JSX text. Acronyms of up to
// three letters (QAR, SKU) are fine. Write copy in sentence case.
function files(dir: string, ext: RegExp): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : files(path, ext);
    return ext.test(entry.name) ? [path] : [];
  });
}

function casingHits(text: string): string[] {
  const hits: string[] = [];
  for (const match of text.matchAll(/text-transform\s*:\s*uppercase|textTransform\s*:\s*['"]uppercase['"]/gi)) hits.push(match[0]);
  for (const match of text.matchAll(/(?<![=-])>([^<>{}=;()]+)</g)) {
    if (/[A-Z]{4,}/.test(match[1]!) && !/[a-z]/.test(match[1]!)) hits.push(match[0].trim());
  }
  return hits;
}

it('flags all-caps UI and leaves sentence case and short acronyms', () => {
  expect(casingHits('.x{text-transform:uppercase}')).toHaveLength(1);
  expect(casingHits('<span>BOOK NOW</span>')).toHaveLength(1);
  expect(casingHits('<span>Book now</span><b>QAR</b>')).toEqual([]);
});

it('has no all-caps UI text in styles, app or components', () => {
  const found = [...files('styles', /\.css$/), ...files('app', /\.tsx$/), ...files('components', /\.tsx$/)]
    .flatMap((file) => casingHits(readFileSync(file, 'utf8')).map((hit) => `${file}: ${hit}`));
  expect(found).toEqual([]);
});
