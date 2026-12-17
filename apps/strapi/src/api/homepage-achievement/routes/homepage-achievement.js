'use strict';
// Read-only and public: everything returned here is already shown on the homepage.
module.exports = {
  routes: [{ method: 'GET', path: '/homepage-achievement-tiles', handler: 'homepage-achievement.tiles', config: { auth: false } }],
};
