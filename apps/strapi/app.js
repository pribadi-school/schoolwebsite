'use strict';

process.chdir(__dirname);
try {
  process.loadEnvFile();
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const { createStrapi } = require('@strapi/strapi');

createStrapi({ appDir: __dirname, distDir: __dirname }).start().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
