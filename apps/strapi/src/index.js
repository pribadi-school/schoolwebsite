'use strict';
const synapse = require('./synapse');

module.exports = {
  register({ strapi }) {
    const signIn = synapse({ strapi });
    if (signIn) strapi.server.use(signIn);
  },
};
