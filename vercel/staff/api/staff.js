const { createHash, timingSafeEqual } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const digest = value => createHash('sha256').update(value).digest();

module.exports = function staff(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  const username = process.env.STAFF_USERNAME;
  const password = process.env.STAFF_PASSWORD;
  const hash = process.env.STAFF_CREDENTIAL_SHA256 || '';
  const expected = /^[a-f0-9]{64}$/i.test(hash)
    ? Buffer.from(hash, 'hex')
    : username && password ? digest(username + ':' + password) : null;

  if (!expected) {
    res.statusCode = 503;
    return res.end('The staff preview requires staff credentials.');
  }

  const header = req.headers.authorization || '';
  const credentials = /^Basic (\S+)$/i.exec(header);
  const received = credentials ? Buffer.from(credentials[1], 'base64').toString('utf8') : '';
  if (!timingSafeEqual(digest(received), expected)) {
    res.statusCode = 401;
    res.setHeader('WWW-Authenticate', 'Basic realm="Mini Splash staff preview", charset="UTF-8"');
    return res.end('Staff sign-in required.');
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET, HEAD');
    return res.end();
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.end(req.method === 'HEAD' ? undefined : readFileSync(path.join(__dirname, '..', 'private', 'staff.html')));
};
