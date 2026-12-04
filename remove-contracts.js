'use strict';
// Run in the VerSans repository root. Does not connect to any database.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = __dirname;
const server = path.join(root, 'server.js');
const admin = path.join(root, 'admin.html');
const before = fs.readFileSync(server, 'utf8');
const adminBefore = fs.readFileSync(admin, 'utf8');
let s = before.replace(/^[ \t]*\/\/ VERSANS_PRIVATE_CONTRACTS_V1[ \t]*\r?\n/m, '')
  .replace(/^[ \t]*const privateContracts = require\('\.\/lib\/contracts'\)\.createContracts\(\{ database, getAdminUser \}\);[ \t]*\r?\n/m, '')
  .replace(/^[ \t]*if \(await privateContracts\(req,res,pathname\)\) return;[ \t]*\r?\n/m, '');
if (/\bprivateContracts\b|require\(['"]\.\/lib\/contracts(?:\/[^'"]*)?['"]\)/.test(s)) throw Error('Unknown contracts integration; no files changed.');
const marker = '// VERSANS_CONTRACTS_REMOVED';
const anchor = '    if (await creatorRoutes(req,res,pathname,parsed.searchParams)) return;';
if (!s.includes(marker)) {
  if (s.split(anchor).length !== 2) throw Error('Server integration anchor missing or duplicated; no files changed.');
  s = s.replace(anchor, `    ${marker}
    // Former private contracts endpoints must not fall through to the storefront.
    if (/^\\/(?:contracts|admin\\/contracts|api\\/admin\\/contracts|api\\/contracts|lib\\/contracts)(?:\\/|$)/i.test(pathname)) {
      res.statusCode = 404;
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end(req.method === 'HEAD' ? undefined : 'Not found');
      return;
    }
${anchor}`);
}
const a = adminBefore.replace(/^[ \t]*<a\b(?=[^>]*\bhref=["']\/admin\/contracts\/?["'])[^>]*>[\s\S]*?<\/a>[ \t]*(?:\r?\n|$)/gm, '');
if (/href\s*=\s*['"]\/admin\/contracts(?:\/|['"])/i.test(a)) throw Error('Unknown contracts navigation; no files changed.');
new vm.Script(s, {filename: 'server.js'});
// Check known paths before any mutations. Do not follow symlinks.
for (const rel of ['lib', 'lib/contracts', 'install-contracts.js', 'tests', 'tests/contracts.test.js']) {
  const p = path.join(root, rel);
  if (fs.existsSync(p) && fs.lstatSync(p).isSymbolicLink()) throw Error('Unexpected symlink: ' + rel);
}
if (s !== before) fs.writeFileSync(server, s);
if (a !== adminBefore) fs.writeFileSync(admin, a);
fs.rmSync(path.join(root, 'lib/contracts'), {recursive: true, force: true});
for (const rel of ['install-contracts.js', 'tests/contracts.test.js']) fs.rmSync(path.join(root, rel), {force: true});
console.log('Contracts area removed. Existing encrypted database records are retained; no database or Google Sheets changes.');
