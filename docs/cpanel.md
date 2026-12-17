# cPanel setup after approval

The account's repository directory was verified with `realpath "$HOME/repositories"` during the initial read-only SSH check on December 17, 2026. It returned `/home/pribadisch/repositories`. The account offered CloudLinux Node.js **22.24.0** and MariaDB **10.11.20**. `schoolwebsite` below is the planned repository checkout name. Staging URLs are placeholders and require an approved choice of domains. The ZIP-only build makes no cPanel or live-site changes.

| Setting | Visitor website | Staff dashboard |
| --- | --- | --- |
| Application root relative to account home | `repositories/schoolwebsite/apps/website` | `repositories/schoolwebsite/apps/strapi` |
| Absolute root after checkout | `/home/pribadisch/repositories/schoolwebsite/apps/website` | `/home/pribadisch/repositories/schoolwebsite/apps/strapi` |
| Node.js | 22 | 22 |
| Environment | Production | Production |
| Passenger startup file | `app.js` | `app.js` |
| Direct startup equivalent | `npm start` | `npm start` |
| Application URL | Approved website staging URL | Approved CMS HTTPS URL, with staff at `/admin` |

## Database and environment

In cPanel's database tool, use a separate database and a service user granted access only to that database. A dedicated Strapi database and user were created and tested over TCP before the migration was paused. Confirm which database to use after approval. Use `127.0.0.1` for the verified TCP connection and store secrets in cPanel environment settings or in a protected app `.env` file outside the public document root. Both `.env.example` files list the full variables and contain placeholders.

For Strapi, configure `PUBLIC_URL` with the dashboard's HTTPS origin, all database settings, and unique values for `APP_KEYS`, `API_TOKEN_SALT`, `ADMIN_JWT_SECRET`, `TRANSFER_TOKEN_SALT`, `JWT_SECRET`, and `ENCRYPTION_KEY`. Use cPanel's Node environment and let Passenger manage the listener. Set `STRAPI_ADMIN_WEBSITE_URL` to the approved visitor URL before building the Strapi dashboard if staff need the **View website** shortcut. The public app needs `PUBLIC_URL`, `STRAPI_URL`, `STRAPI_API_TOKEN`, and optionally `CMS_CACHE_SECONDS`.

Create the website's token under **Settings → API Tokens** in the new Strapi app. Grant only the Content API `find` permission for Article, Admissions, Admission FAQ, Homepage Highlight, and Site Media. Keep the Content API Public role without read or write permissions. Staff Admin Panel roles are managed separately under Administration Panel settings.

## Install and verify

1. After approval, clone the selected branch under the verified repository directory. Register the two separate applications in **Setup Node.js App** with their own app roots and approved staging URLs.
2. In the Strapi app's activated Node environment, run `npm ci`, `npm run build`, and `npm run import`. Start the app through cPanel and finish the first administrator setup at `/admin`.
3. Issue the public website's API token. In the website app's activated Node environment run `npm ci` and `npm run build`. Start the website through cPanel and check `/healthz` for `content: "strapi"`.
4. Verify a draft and a published change, staff permissions, mobile navigation, both languages, the university map, media, and the registration and scheduling flows on staging. Verify linked third-party downloads and form handoffs with the relevant provider before any production cutover.
5. Preserve `apps/strapi/public/uploads/` across Git updates, and back it up with the dedicated Strapi database. The visitor site serves the bundled archive assets from `apps/website/public/assets/`. Strapi serves staff-uploaded replacements from its own `/uploads/` URL.

The live domain remains on WordPress until the school approves a separate cutover. The repository contains no automated cPanel deployment target.

[Official cPanel Node.js setup](https://docs.cpanel.net/knowledge-base/web-services/how-to-install-a-node.js-application/) · [Strapi database compatibility](https://docs.strapi.io/cms/configurations/database) · [Strapi administrator roles](https://docs.strapi.io/cms/features/rbac)
