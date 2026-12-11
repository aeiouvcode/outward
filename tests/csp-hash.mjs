// Recompute the inline-script AND inline-style CSP hashes in index.html.
// Each hash covers the exact text between its tags, newlines included. An edit to
// either block silently disables it - no CSS means an unstyled page, no JS means a
// dead page - until this is rerun. usage: node tests/csp-hash.mjs [--write]
import fs from 'node:fs';
import crypto from 'node:crypto';
const file = process.argv[2] && process.argv[2] !== '--write' ? process.argv[2] : 'index.html';
let s = fs.readFileSync(file, 'utf8');
const hashOf = (open, close) => {
  const i = s.indexOf(open);
  if (i < 0) throw new Error('no ' + open);
  const a = i + open.length, b = s.indexOf(close, a);
  if (b < 0) throw new Error('no ' + close);
  return crypto.createHash('sha256').update(s.slice(a, b), 'utf8').digest('base64');
};
const report = {};
let wrote = false;
for (const [kind, open, close, re] of [
  ['script', '<script>', '</script>', /script-src 'sha256-([A-Za-z0-9+/=]+)'/],
  ['style', '<style>', '</style>', /style-src 'sha256-([A-Za-z0-9+/=]+)'/]
]) {
  const computed = hashOf(open, close);
  const m = s.match(re);
  if (!m) throw new Error('no ' + kind + ' hash in the CSP meta');
  const match = m[1] === computed;
  report[kind] = {computed, declared: m[1], match};
  if (!match && process.argv.includes('--write')) { s = s.replace(m[1], computed); report[kind].rewritten = true; wrote = true; }
  else if (!match) report[kind].needsWrite = true;
}
if (wrote) fs.writeFileSync(file, s);
console.log(JSON.stringify({file, ...report}));
if (Object.values(report).some(r => r.needsWrite)) process.exit(1);
