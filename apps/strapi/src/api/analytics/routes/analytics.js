'use strict';

// The controller does its own checks: the website proves itself with WEBSITE_SYNC_KEY, and reports are for signed-in staff.
module.exports = {
  routes: [
    { method: 'POST', path: '/analytics-hit', handler: 'analytics.hit', config: { auth: false } },
    { method: 'GET', path: '/analytics-report', handler: 'analytics.report', config: { auth: false } },
    { method: 'GET', path: '/analytics-live', handler: 'analytics.live', config: { auth: false } },
    { method: 'GET', path: '/analytics-search', handler: 'analytics.search', config: { auth: false } },
  ],
};
