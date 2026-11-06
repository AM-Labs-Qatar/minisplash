const { readFileSync } = require('node:fs');
const path = require('node:path');

const { staffAccess } = require('../lib/auth.cjs');

module.exports = function staff(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (!staffAccess(req, res)) return;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET, HEAD');
    return res.end();
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.end(req.method === 'HEAD' ? undefined : readFileSync(path.join(__dirname, '..', 'private', 'staff.html')));
};
