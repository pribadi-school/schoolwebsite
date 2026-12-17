'use strict';
// Read-only and public: these numbers are already shown on the homepage.
module.exports = {
  routes: [{ method: 'GET', path: '/homepage-achievement-numbers', handler: 'homepage-stat.numbers', config: { auth: false } }],
};
