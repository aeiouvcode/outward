// Recompute the inline-script CSP hash in index.html.
// The hash covers the exact text between <script> and </script>, newlines included;
// any edit to that inline script silently blanks the page until this is rerun.
// usage: node tests/csp-hash.mjs [--write]
import fs from 'node:fs';
import crypto from 'node:crypto';
const file = process.argv[2] === '--write' || process.argv[2] === undefined ? 'index.html' : process.argv[2];
const s = fs.readFileSync(file, 'utf8');
const open = s.indexOf('<script>');
if (open < 0) throw new Error('no <script> block');
const i = open + '<script>'.length, j = s.indexOf('</script>', i);
if (j < 0) throw new Error('no </script>');
const computed = crypto.createHash('sha256').update(s.slice(i, j), 'utf8').digest('base64');
const m = s.match(/script-src 'sha256-([A-Za-z0-9+/=]+)'/);
if (!m) throw new Error('no script-src hash in the CSP meta');
const match = m[1] === computed;
console.log(JSON.stringify({file, computed, declared: m[1], match}));
if (!match && process.argv.includes('--write')) {
  fs.writeFileSync(file, s.replace(m[1], computed));
  console.log('rewrote the declared hash');
} else if (!match) {
  process.exit(1);
}
