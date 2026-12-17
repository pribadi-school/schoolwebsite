'use strict';
// Read-only and public: the website needs the rules, and every rule is visible by visiting it.
module.exports = {
  routes: [{ method: 'GET', path: '/redirect-rules', handler: 'redirect.rules', config: { auth: false } }],
};
