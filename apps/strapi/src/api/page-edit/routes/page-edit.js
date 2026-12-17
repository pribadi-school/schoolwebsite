'use strict';
// Read-only and public: these are the published wording and photos of public pages.
module.exports = {
  routes: [{ method: 'GET', path: '/page-overrides', handler: 'page-edit.overrides', config: { auth: false } }],
};
