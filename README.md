# Pribadi School Depok website

This repository contains the Node.js visitor website and the Strapi staff dashboard. The visitor website uses the bilingual design, interaction code, articles, and media from `Sekolah Pribadi Website latest.zip`. It runs independently of the WordPress application and database.

## Run locally

Use Node.js 22 and a dedicated MySQL 8 or compatible MariaDB database. Keep that database separate from any WordPress or other school application database. The local build was tested with Node.js 22.24.0 and MariaDB through the `mysql2` driver.

1. Copy each app's `.env.example` to `.env`. Set the dedicated database credentials and generate independent random values for the Strapi secrets. `APP_KEYS` takes four comma-separated values.
2. In `apps/strapi`, run `npm ci`, `npm run build`, `npm run import`, and `npm start`. Open [Strapi Admin](http://127.0.0.1:1337/admin) and create the first administrator if prompted.
3. In the dashboard, create a Content API token with read access to the five school content types. Set `STRAPI_URL` and `STRAPI_API_TOKEN` in `apps/website/.env`.
4. In `apps/website`, run `npm ci`, `npm run build`, and `npm start`. Open the [local website](http://127.0.0.1:3000). Run `npm run verify` in another terminal to check its public routes. `TEST_WEBSITE_URL` can point the smoke test at another localhost port.

Leave both website Strapi variables empty to preview the bundled ZIP content. With a Strapi connection configured, the site reads published entries and refreshes them after `CMS_CACHE_SECONDS`. A draft or an unpublished article is excluded from the public website.

## Staff editing

The dashboard opens to the school-branded Website overview. Its totals, publishing workflow, and recent entries come from Strapi and respect staff permissions. Set `STRAPI_ADMIN_WEBSITE_URL` before building the admin panel to show the **View website** shortcut.

| Dashboard entry | Website content |
| --- | --- |
| Admissions | Welcome message, scheduling link and details, registration URL, contact details, and scholarship copy |
| Admission FAQ | Questions, answers, and display order |
| Article | Title, slug, summary, content, featured image, and original publication timestamp |
| Homepage Highlight | English and Indonesian captions, image, optional destination, and carousel order |
| Site Media | Replacement file for an existing public media group |

Use **Editor** for staff who maintain and publish shared content. **Author** can create and edit their own drafts. Reserve **Super Admin** for managing staff accounts, tokens, and settings. Use Markdown or ordinary HTML in the rich text fields. In Site Media, select a replacement file in the entry and publish the entry to update its image or file references across the website. Keep published article slugs and Site Media keys stable to preserve addresses.

The import can be run again against the same database. It adds missing entries and reuses previously uploaded archive files. It skips existing entries, including draft edits and intentionally unpublished entries. Run it from one terminal per database. Uploads are stored under `apps/strapi/public/uploads/` and are ignored by Git.

See [archive inventory](docs/archive.md) for coverage and missing media, and [cPanel setup](docs/cpanel.md) for the deployment plan after approval.
