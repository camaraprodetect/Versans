'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const HOSTED_MARKERS = /^(?:RENDER(?:_|$)|VERCEL(?:_|$)|NETLIFY(?:_|$)|FLY_APP_NAME$|RAILWAY(?:_|$)|DYNO$|K_SERVICE$|AWS_LAMBDA_FUNCTION_NAME$)/i;
function requestedDemo(env = process.env) {
  return String(env.VERSANS_CHECKOUT_MODE || '').trim().toLowerCase().replace(/^["']|["']$/g, '') === 'demo';
}
function inside(parent, child) {
  const rel = path.relative(parent, child);
  return !!rel && !path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep);
}
// Demo is exclusively for isolated local tests; missing or invalid settings
// default to the real checkout. Never select a mode from request data.
function checkoutMode(env = process.env) {
  if (!requestedDemo(env) || env.NODE_ENV !== 'test' || env.HOST !== '127.0.0.1' ||
      Object.keys(env).some(key => HOSTED_MARKERS.test(key)) ||
      env.DATABASE_URL || !env.VERSANS_DATA_DIR || !env.VERSANS_DB_PATH) return 'live';
  try {
    if (!path.isAbsolute(env.VERSANS_DATA_DIR) || !path.isAbsolute(env.VERSANS_DB_PATH)) return 'live';
    const dir = fs.realpathSync(env.VERSANS_DATA_DIR);
    const tmp = fs.realpathSync(os.tmpdir());
    const db = path.resolve(env.VERSANS_DB_PATH);
    if (!inside(tmp, dir) || fs.realpathSync(path.dirname(db)) !== dir || !inside(dir, db)) return 'live';
    // Do not allow an existing symlink or a hard-linked production database.
    try {
      const stat = fs.lstatSync(db);
      if (!stat.isFile() || stat.nlink !== 1 || !inside(dir, fs.realpathSync(db))) return 'live';
    } catch (error) { if (error.code !== 'ENOENT') return 'live'; }
    return 'demo';
  } catch { return 'live'; }
}
function hasDemoReturn(params) {
  return params.has('versans_demo') || params.getAll('Order').some(ref => /^VS-DEMO-/i.test(ref.trim()));
}
module.exports = { checkoutMode, requestedDemo, hasDemoReturn };
