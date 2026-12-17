'use strict';

module.exports = ({ env }) => {
  // The Pages editor shows the public website in a frame.
  const website = new URL(env('STRAPI_ADMIN_WEBSITE_URL') || 'http://127.0.0.1:3000').origin;
  return [
    'strapi::logger',
    'strapi::errors',
    {
      name: 'strapi::security',
      config: { contentSecurityPolicy: { useDefaults: true, directives: { 'frame-src': ["'self'", website] } } },
    },
    'strapi::cors',
    'strapi::poweredBy',
    'strapi::query',
    'strapi::body',
    'strapi::session',
    'strapi::favicon',
    'strapi::public',
  ];
};
