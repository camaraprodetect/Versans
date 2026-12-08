'use strict';
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const scrypt = promisify(crypto.scrypt);

// Keep the original on-disk format and work factor. Limit admission before
// submitting work to libuv so password traffic cannot fill its worker pool.
const MAX_PASSWORD_LENGTH = 128;
const OPTIONS = Object.freeze({ N: 16384, r: 8, p: 1 });
const PREFIX = 'scrypt$16384$8$1$';
function validPasswordInput(value) {
  return typeof value === 'string' && value.length <= MAX_PASSWORD_LENGTH;
}
function busyError() {
  return Object.assign(new Error('password_work_busy'), { status: 503, passwordWorkBusy: true });
}
function createPasswordWork({ concurrency = 2, maxWaiting = 24 } = {}) {
  if (!Number.isSafeInteger(concurrency) || concurrency < 1 || !Number.isSafeInteger(maxWaiting) || maxWaiting < 0) throw new TypeError('invalid_password_queue');
  let active = 0;
  const waiting = [];
  function pump() {
    while (active < concurrency && waiting.length) {
      const job = waiting.shift();
      active++;
      Promise.resolve().then(job.run).then(job.resolve, job.reject).finally(() => {
        active--;
        pump();
      });
    }
  }
  function submit(run) {
    if (active >= concurrency && waiting.length >= maxWaiting) return Promise.reject(busyError());
    return new Promise((resolve, reject) => {
      waiting.push({ run, resolve, reject });
      pump();
    });
  }
  async function hashPassword(password) {
    if (!validPasswordInput(password) || password.length < 8) throw Object.assign(new Error('invalid_password'), { status: 400 });
    return submit(async () => {
      const salt = crypto.randomBytes(16);
      const derived = await scrypt(password, salt, 64, OPTIONS);
      return PREFIX + salt.toString('base64') + '$' + derived.toString('base64');
    });
  }
  async function verifyPassword(password, encoded) {
    if (!validPasswordInput(password) || typeof encoded !== 'string' || encoded.length > 160 || !encoded.startsWith(PREFIX)) return false;
    const fields = encoded.slice(PREFIX.length).split('$');
    if (fields.length !== 2) return false;
    const salt = Buffer.from(fields[0], 'base64'), expected = Buffer.from(fields[1], 'base64');
    if (salt.length !== 16 || expected.length !== 64 || salt.toString('base64') !== fields[0] || expected.toString('base64') !== fields[1]) return false;
    return submit(async () => {
      const actual = await scrypt(password, salt, expected.length, OPTIONS);
      return crypto.timingSafeEqual(expected, actual);
    });
  }
  return { hashPassword, verifyPassword, stats: () => ({ active, waiting: waiting.length }) };
}
const shared = createPasswordWork();
module.exports = { ...shared, validPasswordInput, MAX_PASSWORD_LENGTH, createPasswordWork };
