/**
 * @jest-environment node
 *
 * This repo is public. Beta testers' and the owner's personal addresses were
 * once committed in database/*.sql, where anyone could read them. Any real
 * address on a personal mail provider fails here; use example.com instead.
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const PERSONAL =
  /[a-z0-9._%+-]+@(?:gmail|googlemail|hotmail|outlook|live|yahoo|ymail|icloud|me|aol|proton|protonmail|comcast)\.[a-z.]{2,}/gi;
// Obvious stand-ins shown as form hints. Never add a real person here.
const PLACEHOLDERS = new Set(['someone@gmail.com']);

test('no personal email addresses in tracked files', () => {
  const files = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 })
    .split('\0')
    .filter((f) => /\.(sql|js|jsx|ts|tsx|json|md|toml|yml|yaml|html|csv|txt|sh|prisma|example)$/.test(f))
    .filter((f) => f !== 'package-lock.json');
  expect(files.length).toBeGreaterThan(100);

  const hits = [];
  for (const file of files) {
    const full = path.join(ROOT, file);
    if (!fs.existsSync(full)) continue;
    const lines = fs.readFileSync(full, 'utf8').split('\n');
    lines.forEach((line, i) => {
      for (const match of line.match(PERSONAL) || []) {
        // Report the place, never the address, so CI logs do not repeat it.
        if (!PLACEHOLDERS.has(match.toLowerCase())) hits.push(`${file}:${i + 1}`);
      }
    });
  }
  expect(hits).toEqual([]);
});
