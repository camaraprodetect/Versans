'use strict';

const fs = require('node:fs');
const path = require('node:path');

// Only the public storefront documents are eligible for generic static serving.
// admin.html and content.html deliberately require their dedicated auth routes.
const PUBLIC_ROOT_FILES = new Set([
  'index.html', 'product.html', 'account.html', 'login.html', 'register.html',
  'forgot-password.html', 'reset-password.html', 'my-orders.html', 'track.html',
  'cancel-order.html', 'privacy-request.html', 'policies.html', 'warranty.html',
  'bracelet-size-guide.html', 'necklace-size-guide.html', 'ring-size-guide.html',
  'prizes.html', 'greeting-editor.html', 'necklaces.html', 'hats-index.html',
  'hot.html', 'thank-you.html', 'robots.txt', 'favicon.ico', 'admin-sw.js',
  'admin-manifest.webmanifest', 'sitemap.xml', 'sitemap_products_1.xml',
  'sitemap_collections_1.xml', 'sitemap_pages_1.xml'
]);
const MEDIA_EXTENSIONS = new Set(['.png','.webp','.jpg','.jpeg','.svg','.gif','.mp4','.ico','.avif','.webm']);
const ASSET_EXTENSIONS = new Set([...MEDIA_EXTENSIONS, '.css','.js','.ttf','.woff','.woff2']);
const RESERVED_DIR = /^(?:data|backups?|exports?|node_modules|\.git|lib|scripts|tests|secrets?|private)$/i;

// Reject ambiguous request paths before the URL parser can normalize them.
// Query strings are not part of the filesystem path and are left untouched.
function decodeRequestPath(requestTarget) {
  if (typeof requestTarget !== 'string' || !requestTarget.startsWith('/') || requestTarget.startsWith('//')) return null;
  const raw = requestTarget.split('?')[0];
  if (raw.includes('#') || /%(?:2f|5c)/i.test(raw)) return null;
  let decoded;
  try { decoded = decodeURIComponent(raw); } catch (_) { return null; }
  if (!isCleanPath(decoded)) return null;
  return decoded;
}
function isCleanPath(value) {
  return typeof value === 'string' && value.startsWith('/') &&
    !value.includes('//') && !/[\\%\u0000-\u001f\u007f]/.test(value) &&
    !value.split('/').some(segment => segment === '.' || segment === '..');
}
function permittedRelative(relative, indexNowKeyPath) {
  if (typeof relative !== 'string' || relative.startsWith('/') || !isCleanPath('/' + relative)) return false;
  if (PUBLIC_ROOT_FILES.has(relative)) return true;
  if (relative === 'assets/fonts/OFL.txt') return true;
  if (typeof indexNowKeyPath === 'string' && /^\/[a-f0-9]{32}\.txt$/i.test(indexNowKeyPath) && '/' + relative === indexNowKeyPath) return true;
  const parts = relative.split('/');
  if (parts.length < 2 || parts.some(p => !p || p.startsWith('.') || p.endsWith('.') || p.endsWith(' ') || p.includes(':') || RESERVED_DIR.test(p))) return false;
  const ext = path.extname(parts.at(-1)).toLowerCase();
  if (parts[0] === 'images') return MEDIA_EXTENSIONS.has(ext);
  if (parts[0] === 'assets') return ASSET_EXTENSIONS.has(ext);
  return false;
}
function within(parent, candidate) {
  const rel = path.relative(parent, candidate);
  return rel === '' || (!path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep));
}

// A resolved pathname is authorized, not just the URL prefix. Refuse symlinks
// (including parent directories) and files outside the allowed physical tree.
// Private storage must be outside the public directories, even if configured otherwise.
function resolvePublicFile(root, relative, { indexNowKeyPath, privatePaths = [] } = {}) {
  if (!permittedRelative(relative, indexNowKeyPath)) return null;
  try {
    const realRoot = fs.realpathSync(root);
    let candidate = realRoot;
    const parts = relative.split('/');
    for (let i = 0; i < parts.length; i++) {
      candidate = path.join(candidate, parts[i]);
      if (!within(realRoot, candidate)) return null;
      const info = fs.lstatSync(candidate);
      if (info.isSymbolicLink() || (i < parts.length - 1 ? !info.isDirectory() : !info.isFile())) return null;
    }
    const realFile = fs.realpathSync(candidate);
    if (realFile !== candidate || !within(realRoot, realFile)) return null;
    const publicBase = parts.length > 1 ? path.join(realRoot, parts[0]) : realRoot;
    if (!within(publicBase, realFile)) return null;
    for (const privatePath of privatePaths.filter(Boolean)) {
      const absolute = path.resolve(privatePath);
      let physical = absolute;
      try { physical = fs.realpathSync(absolute); } catch (_) { /* nonexistent path */ }
      if (within(absolute, realFile) || within(physical, realFile)) return null;
    }
    const stat = fs.statSync(realFile);
    if (!stat.isFile() || stat.nlink !== 1) return null;
    return { filePath: realFile, stat };
  } catch (_) { return null; }
}

module.exports = { decodeRequestPath, resolvePublicFile };
