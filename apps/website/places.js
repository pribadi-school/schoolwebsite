'use strict';

// Town and country for a visitor's address, read from a file on this server (DB-IP City Lite, CC BY 4.0).
// Without the file or its reader the website runs as usual and visits are counted without a place.
function createPlaces(file) {
  let reader;
  return async (ip) => {
    if (!file) return {};
    try {
      reader ||= require('maxmind').open(file, { watchForUpdates: false });
      const found = (await reader).get(ip.replace(/^::ffff:/, ''));
      return {
        // The file adds districts in brackets, as in "Jakarta (Menteng)".
        city: String(found?.city?.names?.en || '').replace(/\s*\(.*\)\s*$/, '').slice(0, 60),
        country: String(found?.country?.names?.en || '').slice(0, 60),
      };
    } catch (error) {
      if (reader) reader.catch(() => { reader = undefined; });
      console.error('Could not look up a place:', error.message);
      return {};
    }
  };
}

module.exports = { createPlaces };
