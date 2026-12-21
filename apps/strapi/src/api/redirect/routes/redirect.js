'use strict';
// For the website only: the controller checks WEBSITE_SYNC_KEY, because the full list of targets is private.
module.exports = {
  routes: [{ method: 'GET', path: '/redirect-rules', handler: 'redirect.rules', config: { auth: false } }],
};
