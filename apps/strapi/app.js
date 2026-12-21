'use strict';

process.chdir(__dirname);
try {
  process.loadEnvFile();
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

// When PUBLIC_URL has a path (for example https://school.example/admin1995), requests arrive with that
// prefix. Strapi's routes are defined without it, so strip it before Strapi sees the request.
const prefix = process.env.PUBLIC_URL ? new URL(process.env.PUBLIC_URL).pathname.replace(/\/+$/, '') : '';
if (prefix) {
  const http = require('node:http');
  const emit = http.Server.prototype.emit;
  http.Server.prototype.emit = function (event, req, res) {
    if (event === 'request' && (req.url === prefix || req.url.startsWith(`${prefix}/`) || req.url.startsWith(`${prefix}?`))) {
      const rest = req.url.slice(prefix.length);
      if (rest === '' || rest === '/' || rest.startsWith('?')) {
        res.writeHead(302, { Location: `${prefix}/admin/` });
        res.end();
        return true;
      }
      req.url = rest;
    }
    return emit.apply(this, arguments);
  };
}
const { createStrapi } = require('@strapi/strapi');

createStrapi({ appDir: __dirname, distDir: __dirname }).start().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
